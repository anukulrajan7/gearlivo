import { readFileSync } from 'node:fs';
import { orgNoticeTypes } from '@gearlivo/contracts';
import { canonicalJson, sha256Hex, utf8Bytes } from '@gearlivo/domain';
import { describe, expect, it } from 'vitest';
import { layoutCopy, noticeTemplates } from '../src/templates.ts';

const spec = readFileSync(new URL('../../../docs/specs/notifications/spec.md', import.meta.url), 'utf8');

const specCopy = (key: string): string | undefined =>
  spec
    .split('\n')
    .find((line) => line.startsWith(`| \`${key}\` |`))
    ?.split('|')[2]
    ?.trim();

const camel = (type: string): string => type.replace(/_(\w)/g, (_, letter: string) => letter.toUpperCase());

const pins = Object.fromEntries(
  Object.entries(noticeTemplates).flatMap(([type, locales]) =>
    Object.entries(locales).map(([locale, { version, subject, body, labels }]) => [
      `${type}/${locale}/v${String(version)}`,
      sha256Hex(utf8Bytes(canonicalJson({ subject, body: body ?? null, labels: labels ?? null, layout: layoutCopy[locale as 'en-IN'] ?? null }))),
    ]),
  ),
);

describe('NTF-012: versioned templates', () => {
  it.each(orgNoticeTypes)('%s en-IN is the Approved spec copy, character for character', (type) => {
    const template = noticeTemplates[type]['en-IN'];
    expect(template.subject).toBe(specCopy(`ntf.email.${camel(type)}.subject`));
    expect(template.body).toBe(specCopy(`ntf.email.${camel(type)}.body`));
  });

  it('NTF-015: the layout lines are the spec copy', () => {
    expect(layoutCopy['en-IN']).toEqual({ footer: specCopy('ntf.email.footer'), stop: specCopy('ntf.email.optout') });
  });

  it('a text changes only with a new version', () => {
    // Changing a text means raising its version and adding the new pin. Never edit the hash of a version already sent.
    expect(pins).toEqual({
      'action_status_changed/en-IN/v1': '5646fa8164b073eff93f64479135eb96a8f314c86faeb23fe6d1412a7488b674',
      'contact_changed/en-IN/v1': '54be04c3f2671f7fda6e35703f8236bd37733fdf32b1bcdc62b1a48f841b3888',
      'handover_acknowledged/en-IN/v1': 'b6de9d5c55e3ab9b278852e84b343868e535e705e468b30d87c6148e280299e9',
      'line_returned/en-IN/v1': '1cecda9138f8cbae5e481a5d0ea7cac0a578230fb414065f37747169fe4d55b2',
      'link_issued/en-IN/v1': '3d3bb1e3be39ed0c74a7e455cff4d47d3e142af1c516651e8204d55b21c41882',
      'member_invite/en-IN/v1': 'd6d300397b9479627ffd43d7389638e6a89f14e7862d5723f9b401029716c722',
      'otp/en-IN/v1': 'bc5a2d11ed88fba9f25ba2071e86bb64c2b21af4524bb596051a11612c237d1c',
      'rental_reserved/en-IN/v1': '5f7a46e30553f7553f2a4f96c8b2ab6a895b3db12109dbd6c209e9d1ed23011e',
      'return_due_soon/en-IN/v1': 'ec69032a526078e353872ce2d8f0ac25e318fb9820beb758e10295ac01f8213a',
      'return_overdue/en-IN/v1': '9199718cdb855e94591d494a7fe01fb045409bd951192a1faa67711331f779c2',
    });
  });

  it('has no hi-IN text, because no human has translated any', () => {
    expect(Object.values(noticeTemplates).flatMap((locales) => Object.keys(locales))).toEqual(orgNoticeTypes.map(() => 'en-IN'));
    expect(Object.keys(layoutCopy)).toEqual(['en-IN']);
  });

  it('keeps as draft what cannot be sent yet', () => {
    const drafts = orgNoticeTypes.filter((type) => noticeTemplates[type]['en-IN'].status === 'draft');
    expect(drafts).toEqual(['return_due_soon', 'action_status_changed', 'member_invite', 'link_issued']);
  });
});
