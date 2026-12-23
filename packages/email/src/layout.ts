// NTF-015 and NTF-049: the one fixed layout. No images, no scripts, nothing loaded from anywhere.
import { emailColours } from './theme.ts';

export interface LayoutInput {
  readonly locale: string;
  readonly subject: string;
  readonly orgName: string;
  /** The body cut around its link: text, then the link and the text after it. */
  readonly body: string;
  readonly link?: string;
  readonly footer: string;
  readonly footerAddress?: string | undefined;
  readonly supportPhone?: string | undefined;
  readonly optOut?: { readonly label: string; readonly url: string } | undefined;
}

export const LINK_MARK = '\u0000link\u0000';

const ENTITIES: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ENTITIES[character] ?? character);
}

// A run of name-like characters, and what makes such a run look like a domain.
const RUN = /([\p{L}\p{M}\p{N}@._%+'-]+)/u;
const DOMAIN = /[\p{L}\p{M}\p{N}-]\.\p{L}[\p{L}\p{M}]/u;

// A name such as "Acme.in" sits in an anchor with no target: mail apps tend not to make a second link inside one, and the
// visible and copied text do not change. Email addresses are left alone. Takes raw text and escapes it: escaping first would
// cut a run at an apostrophe.
const escapeUnlinked = (value: string): string =>
  value
    .split(RUN)
    .map((part) => (DOMAIN.test(part) && !part.includes('@') ? `<a style="color:inherit;text-decoration:none">${escapeHtml(part)}</a>` : escapeHtml(part)))
    .join('');

const { light, dark } = emailColours;
const TEXT = 'font-size:16px;line-height:1.5;margin:0 0 16px;overflow-wrap:anywhere';

const anchor = (url: string, text: string): string =>
  `<a class="gl-link" href="${escapeHtml(url)}" style="color:${light.link};text-decoration:underline">${escapeHtml(text)}</a>`;

const paragraph = (inner: string, style = TEXT): string => `<p style="${style}">${inner}</p>`;

export function renderHtml(input: LayoutInput): string {
  const body = escapeUnlinked(input.body).replace(LINK_MARK, () => (input.link === undefined ? '' : anchor(input.link, input.link)));
  const footer = [
    ...(input.optOut === undefined ? [] : [paragraph(anchor(input.optOut.url, input.optOut.label))]),
    ...[input.footerAddress, input.supportPhone, input.footer].flatMap((line) => (line === undefined ? [] : [paragraph(escapeUnlinked(line))])),
  ];
  return `<!doctype html>
<html lang="${escapeHtml(input.locale)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escapeHtml(input.subject)}</title>
<style>
@media (prefers-color-scheme: dark) {
  .gl-page { background-color: ${dark.background} !important; color: ${dark.foreground} !important; }
  .gl-muted { color: ${dark.muted} !important; border-color: ${dark.border} !important; }
  .gl-link { color: ${dark.link} !important; }
}
</style>
</head>
<body class="gl-page" style="margin:0;padding:24px;background-color:${light.background};color:${light.foreground};font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif;font-size:16px">
<div style="max-width:560px;margin:0 auto">
<header>${paragraph(`<strong>${escapeUnlinked(input.orgName)}</strong>`)}</header>
<main>${paragraph(body)}</main>
<footer class="gl-muted" style="border-top:1px solid ${light.border};padding-top:16px;color:${light.muted}">
${footer.join('\n')}
</footer>
</div>
</body>
</html>
`;
}

export function renderText(input: LayoutInput): string {
  const blocks = [
    input.orgName,
    input.body.replace(LINK_MARK, () => input.link ?? ''),
    input.optOut === undefined ? undefined : `${input.optOut.label}: ${input.optOut.url}`,
    [input.footerAddress, input.supportPhone, input.footer].filter((line) => line !== undefined).join('\n'),
  ];
  return `${blocks.filter((block) => block !== undefined).join('\n\n')}\n`;
}
