import { orgNoticeCatalogue, orgNoticeTypes } from '@gearlivo/contracts';
import type { OrgNoticeType } from '@gearlivo/contracts';
import { describe, expect, it } from 'vitest';
import { escapeHtml } from '../src/layout.ts';
import { renderFrom, renderNotice } from '../src/render.ts';
import { layoutCopy, noticeTemplates } from '../src/templates.ts';
import { emailColours } from '../src/theme.ts';
import { everyTemplate, inputFor, optOutUrl, rendered, sender } from './helpers.ts';

const optional = orgNoticeTypes.filter((type) => orgNoticeCatalogue[type].optOut);
const essential = orgNoticeTypes.filter((type) => !orgNoticeCatalogue[type].optOut);

const errorOf = (result: ReturnType<typeof renderNotice>) => (result.ok ? undefined : result.error);

function contrast(one: string, two: string): number {
  const luminance = (hex: string): number => {
    const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => {
      const channel = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [high = 0, low = 0] = [luminance(one), luminance(two)].sort((a, b) => b - a);
  return (high + 0.05) / (low + 0.05);
}

describe('renderNotice', () => {
  it('returns subject, html, text and the template used', () => {
    const result = renderNotice(inputFor('rental_reserved'));
    expect(result).toMatchObject({
      ok: true,
      value: { type: 'rental_reserved', locale: 'en-IN', version: 1, subject: 'Your rental R-1042 with Acme Rentals is reserved' },
    });
    expect(result.ok && result.value.text).toContain(
      'Acme Rentals has reserved 2 devices for you, from 3 Nov 2026 to 10 Nov 2026. Nothing has been handed over yet.',
    );
  });

  it.each(orgNoticeTypes)('NTF-004: %s renders with no placeholder left', (type) => {
    const { subject, html, text } = rendered(type);
    const visible = `${subject}\n${text}\n${html.replace(/<style>[\s\S]*<\/style>/, '')}`;
    expect(visible).not.toMatch(/[{}\u0000]|undefined|\[object/);
  });

  it('NTF-012: refuses a draft template and a missing one, with no other in its place', () => {
    expect(errorOf(renderNotice(inputFor('return_due_soon')))).toEqual({ code: 'TEMPLATE_NOT_APPROVED', type: 'return_due_soon', locale: 'en-IN', version: 1 });
    expect(errorOf(renderNotice(inputFor('member_invite')))?.code).toBe('TEMPLATE_NOT_APPROVED');
    expect(errorOf(renderNotice(inputFor('action_status_changed')))?.code).toBe('TEMPLATE_NOT_APPROVED');
    expect(errorOf(renderNotice(inputFor('otp', { locale: 'hi-IN' })))).toEqual({ code: 'TEMPLATE_MISSING', type: 'otp', locale: 'hi-IN' });
    expect(errorOf(renderNotice({ ...inputFor('otp'), type: 'trial_ending' }))?.code).toBe('TEMPLATE_MISSING');
  });

  it('NTF-004: refuses bad fields and names them without their values', () => {
    const result = renderNotice(inputFor('otp', { fields: { code: '99-secret', minutes: 10, note: 'x' } }));
    expect(errorOf(result)).toEqual({ code: 'INVALID_FIELDS', fields: ['code', 'note'] });
    expect(JSON.stringify(result)).not.toContain('99-secret');
  });

  it('NTF-004: refuses a purpose that has no title', () => {
    const fields = { purposeTitle: 'vendor_upload', expiry: '2026-11-05T12:30:00Z', link: 'https://app.example/l/x' };
    expect(errorOf(renderFrom(everyTemplate, inputFor('link_issued', { fields })))).toEqual({ code: 'INVALID_FIELDS', fields: ['purposeTitle'] });
  });

  it('NTF-039: refuses a sender with a line break or a link in the footer, and an unknown time zone', () => {
    expect(errorOf(renderNotice(inputFor('otp', { sender: { ...sender, displayName: 'A\r\nBcc: x@evil.example' } })))).toEqual({ code: 'INVALID_SENDER', fields: ['displayName'] });
    expect(errorOf(renderNotice(inputFor('otp', { sender: { ...sender, footerAddress: 'see https://evil.example' } })))).toEqual({ code: 'INVALID_SENDER', fields: ['footerAddress'] });
    expect(errorOf(renderNotice(inputFor('otp', { timeZone: 'Mars/Olympus' })))?.code).toBe('INVALID_TIME_ZONE');
  });

  it('NTF-014 / NTT-016: a calendar date never shifts, an instant is shown in the org zone, digits are Latin and grouped en-IN', () => {
    expect(rendered('contact_changed', { timeZone: 'Pacific/Kiritimati' }).text).toContain('On 3 Nov 2026,');
    expect(rendered('contact_changed', { timeZone: 'America/Los_Angeles' }).text).toContain('On 3 Nov 2026,');
    expect(rendered('link_issued').text).toContain('Open this link before 5 Nov 2026, 6:00 pm: https://app.example/l/secret-token?a=1&b=2');
    const many = rendered('rental_reserved', { fields: { ref: 'R-1', count: 150000, startDate: '2026-11-03', endDate: '2026-11-03' } });
    expect(many.text).toContain('1,50,000 devices');
    expect(rendered('rental_reserved', { fields: { ref: 'R-1', count: 1, startDate: '2026-11-03', endDate: '2026-11-03' } }).text).toContain('1 device for you');
  });
});

describe('NTF-015 / NTT-017: fixed layout', () => {
  it.each(orgNoticeTypes)('%s holds the org name, footer address, phone and reply line', (type) => {
    const { html, text } = rendered(type);
    for (const part of [html, text]) {
      expect(part).toContain('Acme Rentals');
      expect(part).toContain('12 Test Road, Hyderabad 500001');
      expect(part).toContain('+91 40 0000 0000');
      expect(part).toContain('Sent for Acme Rentals. Replies go to accounts@acme.example. Gearlivo does not read replies.');
    }
  });

  it('never asks anyone to reply to this email', () => {
    const copy = JSON.stringify([noticeTemplates, layoutCopy]);
    const output = orgNoticeTypes.map((type) => rendered(type).text).join('\n');
    expect(`${copy}\n${output}`).not.toMatch(/reply to this|respond to this|reply to gearlivo|just reply|hit reply/i);
  });

  it('leaves out an address and phone the org has not set', () => {
    const bare = rendered('otp', { sender: { displayName: 'Acme Rentals', replyTo: 'a@acme.example' } });
    expect(bare.html).not.toContain('undefined');
    expect(bare.text).not.toContain('undefined');
  });
});

describe('NTF-035: stop link', () => {
  it.each(optional)('optional %s shows it, and cannot be rendered without it', (type) => {
    expect(rendered(type).html).toContain(`href="${optOutUrl}"`);
    expect(rendered(type).text).toContain(`Stop this kind of notice: ${optOutUrl}`);
    expect(errorOf(renderFrom(everyTemplate, inputFor(type, { optOutUrl: undefined })))).toEqual({ code: 'OPT_OUT_URL_REQUIRED' });
    expect(errorOf(renderFrom(everyTemplate, inputFor(type, { optOutUrl: 'http://app.example/stop' })))).toEqual({ code: 'OPT_OUT_URL_INVALID' });
  });

  it.each(essential)('essential %s refuses one', (type: OrgNoticeType) => {
    expect(errorOf(renderFrom(everyTemplate, inputFor(type, { optOutUrl })))).toEqual({ code: 'OPT_OUT_URL_NOT_ALLOWED' });
    expect(rendered(type).text).not.toContain('Stop this kind of notice');
  });
});

describe('escaping', () => {
  const hostile = `<script>alert("x")</script><img src=x onerror=1> & 'O' {ref} $& $1`;

  it('NTF-004: a hostile name stays text in the HTML and is never read as a template', () => {
    const notice = rendered('handover_acknowledged', {
      fields: { ref: 'R-1', recipientName: hostile, model: hostile, serial4: '<b>', date: '2026-11-03' },
      sender: { ...sender, displayName: '"><img src=x>', footerAddress: '<a href=x>', supportPhone: '<i>' },
    });
    expect(notice.html).not.toMatch(/<script|<img|<a href=x|<i>|<b>/);
    expect(notice.html).toContain(escapeHtml(hostile));
    expect(notice.text).toContain(hostile);
  });

  it('keeps a link with quotes and ampersands inside its attribute', () => {
    const link = 'https://app.example/l/x?a="onmouseover=1&b=$&';
    const notice = rendered('link_issued', { fields: { purposeTitle: 'handover_ack', expiry: '2026-11-05T12:30:00Z', link } });
    expect(notice.html).toContain(`href="${escapeHtml(link)}"`);
  });
});

describe('NTF-049 / NTT-052: accessible in light and dark', () => {
  it.each(['light', 'dark'] as const)('%s text and link colours reach 4.5:1 on the background', (mode) => {
    const colours = emailColours[mode];
    for (const text of [colours.foreground, colours.muted, colours.link]) expect(contrast(text, colours.background)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(orgNoticeTypes)('%s uses only the checked colours, at 16px or more, with no image, script or remote asset', (type) => {
    const { html, text } = rendered(type);
    const declared = new Set<string>([...Object.values(emailColours.light), ...Object.values(emailColours.dark)]);
    for (const colour of html.match(/#[0-9a-fA-F]{6}\b/g) ?? []) expect(declared).toContain(colour);
    const sizes = [...html.matchAll(/font-size:(\d+)px/g)].map((match) => Number(match[1]));
    expect(sizes.length).toBeGreaterThan(0);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(16);
    expect(html).not.toMatch(/<img|<script|<link|<iframe|<object|<form|src=|url\(|@import|\son\w+=/i);
    expect(html).toMatch(/<main>[\s\S]*<\/main>/);
    expect(html).toContain('prefers-color-scheme: dark');
    expect(text.trim()).not.toBe('');
    expect(text).not.toMatch(/<\/?[a-z]/i);
  });

  it.each(orgNoticeTypes)('%s gives every action a visible text link, repeated in the plain text', (type) => {
    const { html, text } = rendered(type);
    for (const [, href = '', label = ''] of html.matchAll(/<a [^>]*href="([^"]*)"[^>]*>([^<]*)<\/a>/g)) {
      expect(label.trim()).not.toBe('');
      expect(text).toContain(href.replaceAll('&amp;', '&'));
    }
  });
});
