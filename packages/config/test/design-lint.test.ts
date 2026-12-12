import path from 'node:path';
import { ESLint } from 'eslint';
import type { Linter } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, expect, it } from 'vitest';
import { copyLintRules, designLintRules, fieldCopyRules, findThirdPartyFontHosts, gearlivoPlugin, i18nPlugin } from '../eslint.js';
import { repoRoot } from './helpers.ts';

async function lint(rules: unknown, code: string, filePath = 'packages/ui-web/src/planted.tsx') {
  const eslint = new ESLint({
    cwd: repoRoot,
    overrideConfigFile: true,
    overrideConfig: [
      {
        files: ['**/*.ts', '**/*.tsx'],
        languageOptions: { parser: tseslint.parser },
        plugins: { gearlivo: gearlivoPlugin, i18next: i18nPlugin },
        rules: rules as Linter.RulesRecord,
      },
    ],
  });
  const [result] = await eslint.lintText(code, { filePath: path.join(repoRoot, filePath) });
  return result?.messages ?? [];
}

const ids = (messages: Linter.LintMessage[]) => messages.map((m) => m.ruleId);

describe('spacing lint', () => {
  it('DST-009: p-3, mt-[13px] and gap-1 on a block container are errors', async () => {
    const messages = await lint(designLintRules, 'export const Sample = () => <div className="p-3 mt-[13px] gap-1">x</div>;');
    expect(messages.filter((m) => m.ruleId === 'gearlivo/spacing-grid')).toHaveLength(3);
  });

  it('DST-009: gap-1 between an icon and its label passes when marked data-inline-gap', async () => {
    const messages = await lint(designLintRules, 'export const Sample = () => <span data-inline-gap className="gap-1 inline-flex">x</span>;');
    expect(ids(messages)).not.toContain('gearlivo/spacing-grid');
  });

  it('DST-009: gap-x-1 and gap-y-1 pass on a marked element', async () => {
    const messages = await lint(designLintRules, 'export const Sample = () => <span data-inline-gap className="gap-x-1 md:gap-y-1">x</span>;');
    expect(ids(messages)).not.toContain('gearlivo/spacing-grid');
  });

  it('DST-009: p-1, m-1 and space-x-1 fail even on a marked element', async () => {
    const messages = await lint(designLintRules, 'export const Sample = () => <span data-inline-gap className="p-1 mx-1 space-x-1">x</span>;');
    expect(messages.filter((m) => m.ruleId === 'gearlivo/spacing-grid')).toHaveLength(3);
  });

  it('DST-009: a marked element still rejects an off-grid value', async () => {
    const messages = await lint(designLintRules, 'export const Sample = () => <span data-inline-gap className="gap-3">x</span>;');
    expect(ids(messages)).toContain('gearlivo/spacing-grid');
  });

  it('DST-009: 8px multiples, negative margins and variants on the grid pass', async () => {
    const code = 'export const Sample = () => <div className="p-2 mx-4 gap-6 md:p-8 -mt-2 hover:px-4 gap-[16px] m-auto">x</div>;';
    expect(ids(await lint(designLintRules, code))).not.toContain('gearlivo/spacing-grid');
  });

  it('DST-009: cva and cn strings are checked too', async () => {
    const code = "export const base = cva('flex p-5');";
    expect(ids(await lint(designLintRules, code, 'packages/ui-web/src/planted.ts'))).toContain('gearlivo/spacing-grid');
  });
});

describe('raw colour lint', () => {
  it('DST-011: #0f766e in source is an error', async () => {
    const messages = await lint(designLintRules, "export const color = '#0f766e';");
    expect(ids(messages)).toContain('gearlivo/no-raw-colour');
  });

  it('DST-011: rgb(15,118,110) in source is an error', async () => {
    const messages = await lint(designLintRules, "export const color = 'rgb(15,118,110)';");
    expect(ids(messages)).toContain('gearlivo/no-raw-colour');
  });

  it('DST-011: an arbitrary Tailwind colour and a JSX attribute are errors', async () => {
    const code = 'export const Sample = () => <svg fill="#fff" className="bg-[#0f766e]" />;';
    expect(ids(await lint(designLintRules, code)).filter((id) => id === 'gearlivo/no-raw-colour')).toHaveLength(2);
  });

  it('DST-011: token classes pass', async () => {
    const code = 'export const Sample = () => <div className="bg-primary text-foreground border-border">x</div>;';
    expect(ids(await lint(designLintRules, code))).not.toContain('gearlivo/no-raw-colour');
  });
});

describe('copy lint', () => {
  it('DST-052: a literal in JSX text fails i18next/no-literal-string', async () => {
    const messages = await lint(copyLintRules, 'export const Sample = () => <p>Add asset</p>;');
    expect(ids(messages)).toContain('i18next/no-literal-string');
  });

  it('DST-052: a literal in an accessibility attribute fails', async () => {
    const messages = await lint(copyLintRules, 'export const Sample = () => <button aria-label="Close" />;');
    expect(ids(messages)).toContain('i18next/no-literal-string');
  });

  it('DST-052: copy keys through t() and non-copy attributes pass', async () => {
    const code = "export const Sample = () => <button className=\"p-2\" data-testid=\"x\" aria-label={t('common.close')}>{t('common.save')}</button>;";
    expect(ids(await lint(copyLintRules, code))).toEqual([]);
  });

  it('DS-039: copy-key props hold a literal key and pass, a plain title prop still fails', async () => {
    const keyed = 'export const Sample = () => <X copyKey="a.b.c" titleKey="a.b" bodyKey="a.c" actionKey="a.d" reasonKey="a.e" errorKey="a.f" labelKey="a.g" />;';
    expect(ids(await lint(copyLintRules, keyed))).toEqual([]);
    const plain = 'export const Sample = () => <X title="Hello" />;';
    expect(ids(await lint(copyLintRules, plain))).toContain('i18next/no-literal-string');
  });

  it('DST-079: tracking-tight and uppercase on a copy-key element fail', async () => {
    const code = "export const Sample = () => <p className=\"tracking-wide uppercase text-sm\">{t('cat.s02.title')}</p>;";
    expect(ids(await lint(designLintRules, code)).filter((id) => id === 'gearlivo/no-copy-tracking-or-case')).toHaveLength(2);
  });

  it('DST-079: the same classes on a data-latin-only element pass', async () => {
    const code = "export const Sample = () => <code data-latin-only className=\"tracking-wide uppercase\">{t('cat.s02.serial')}</code>;";
    expect(ids(await lint(designLintRules, code))).not.toContain('gearlivo/no-copy-tracking-or-case');
  });

  it('DST-079: a native style with letterSpacing or textTransform on a copy-key element fails', async () => {
    const code = "export const Sample = () => <Text style={{ letterSpacing: 1, textTransform: 'uppercase' }}>{t('cat.s02.title')}</Text>;";
    expect(ids(await lint(designLintRules, code)).filter((id) => id === 'gearlivo/no-copy-tracking-or-case')).toHaveLength(2);
  });

  it('DST-079: tracking-tight at 24 px and above passes only on an element marked data-script="latin"', async () => {
    const latin = "export const Sample = () => <h1 data-script=\"latin\" className=\"text-2xl tracking-tight\">{t('shl.home.title')}</h1>;";
    const unmarked = "export const Sample = () => <h1 className=\"text-2xl tracking-tight\">{t('shl.home.title')}</h1>;";
    const small = "export const Sample = () => <h1 data-script=\"latin\" className=\"text-lg tracking-tight\">{t('shl.home.title')}</h1>;";
    expect(ids(await lint(designLintRules, latin))).not.toContain('gearlivo/no-copy-tracking-or-case');
    expect(ids(await lint(designLintRules, unmarked))).toContain('gearlivo/no-copy-tracking-or-case');
    expect(ids(await lint(designLintRules, small))).toContain('gearlivo/no-copy-tracking-or-case');
  });

  it('DST-094: the word "task" in a field-app string is a warning, "job" is not', async () => {
    const task = await lint(fieldCopyRules, "export const copy = 'Open your task list';", 'apps/mobile/src/copy.ts');
    const job = await lint(fieldCopyRules, "export const copy = 'Open your job list';", 'apps/mobile/src/copy.ts');
    expect(task.map((m) => [m.ruleId, m.severity])).toEqual([['gearlivo/no-task-word', 1]]);
    expect(job).toEqual([]);
  });
});

describe('icon lint', () => {
  it('DST-055: an icon library other than lucide fails', async () => {
    const code = "import { FaHome } from 'react-icons/fa';\nexport const Sample = () => <FaHome aria-hidden />;";
    expect(ids(await lint(designLintRules, code))).toContain('no-restricted-imports');
  });

  it('DST-055: a lucide icon without aria-hidden fails', async () => {
    const code = "import { Plus } from 'lucide-react';\nexport const Sample = () => <Plus />;";
    expect(ids(await lint(designLintRules, code))).toContain('gearlivo/lucide-icon-a11y');
  });

  it('DST-055: a hidden decorative lucide icon passes', async () => {
    const code = "import { Plus } from 'lucide-react';\nexport const Sample = () => <Plus aria-hidden />;";
    expect(ids(await lint(designLintRules, code))).toEqual([]);
  });

  it('DST-055: a status icon without an adjacent text label fails, with one it passes', async () => {
    const alone = "import { Check } from 'lucide-react';\nexport const Sample = () => <span><Check data-status-icon aria-hidden /></span>;";
    const labelled = "import { Check } from 'lucide-react';\nexport const Sample = () => <span><Check data-status-icon aria-hidden /><span>{t('common.state.ok')}</span></span>;";
    expect(ids(await lint(designLintRules, alone))).toContain('gearlivo/lucide-icon-a11y');
    expect(ids(await lint(designLintRules, labelled))).toEqual([]);
  });

  it('DST-055: native lucide icons accept accessibilityElementsHidden', async () => {
    const code = "import { Plus } from 'lucide-react-native';\nexport const Sample = () => <Plus accessibilityElementsHidden />;";
    expect(ids(await lint(designLintRules, code))).toEqual([]);
  });
});

describe('overlap names lint', () => {
  it.each(['Board', 'Kanban', 'CommentInput', 'Composer', 'Inbox', 'NotificationBell', 'Chat'])('DST-057: an export named %s fails', async (name) => {
    const messages = await lint(designLintRules, `export const ${name} = () => null;`, 'packages/ui-web/src/planted.ts');
    expect(ids(messages)).toContain('gearlivo/no-overlap-names');
  });

  it('DST-057: a function export, an export specifier and a story title fail', async () => {
    expect(ids(await lint(designLintRules, 'export function KanbanColumn() { return null; }', 'packages/ui-web/src/a.ts'))).toContain('gearlivo/no-overlap-names');
    expect(ids(await lint(designLintRules, 'const x = 1;\nexport { x as InboxList };', 'packages/ui-web/src/b.ts'))).toContain('gearlivo/no-overlap-names');
    expect(ids(await lint(designLintRules, "export default { title: 'Composites/Chat' };", 'apps/workbench/src/a.stories.ts'))).toContain('gearlivo/no-overlap-names');
  });

  it('DST-057: ordinary composite names pass', async () => {
    const code = "export const StateBadge = () => null;\nexport default { title: 'Composites/StateBadge' };";
    expect(ids(await lint(designLintRules, code, 'packages/ui-web/src/a.stories.ts'))).not.toContain('gearlivo/no-overlap-names');
  });
});

describe('font host lint', () => {
  it('DST-081: a Google Fonts URL in source fails', async () => {
    const code = "export const css = 'https://fonts.googleapis.com/css2?family=Inter';";
    expect(ids(await lint(designLintRules, code))).toContain('gearlivo/no-third-party-font-host');
  });

  it('DST-081: the scanner finds third-party font hosts in built html, css and js text', () => {
    const html = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter">';
    const css = "@font-face { src: url('https://fonts.gstatic.com/s/inter/v1/a.woff2'); }";
    const js = 'import("https://use.typekit.net/abc.js")';
    expect(findThirdPartyFontHosts(html)).toEqual(['fonts.googleapis.com']);
    expect(findThirdPartyFontHosts(css)).toEqual(['fonts.gstatic.com']);
    expect(findThirdPartyFontHosts(js)).toEqual(['use.typekit.net']);
  });

  it('DST-081: self-hosted font files pass', () => {
    expect(findThirdPartyFontHosts("@font-face { src: url('/fonts/inter-var.woff2'); }")).toEqual([]);
  });
});
