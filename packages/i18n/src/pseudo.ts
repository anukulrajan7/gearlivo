import { TYPE, parse } from '@formatjs/icu-messageformat-parser';
import type { MessageFormatElement, PluralOrSelectOption } from '@formatjs/icu-messageformat-parser';
import { printAST } from '@formatjs/icu-messageformat-parser/printer.js';

const ACCENTS: Record<string, string> = {
  a: 'à', b: 'ƀ', c: 'ç', d: 'ď', e: 'é', f: 'ƒ', g: 'ĝ', h: 'ĥ', i: 'î', j: 'ĵ', k: 'ķ', l: 'ľ', m: 'ɱ',
  n: 'ñ', o: 'ô', p: 'þ', q: 'ǫ', r: 'ŕ', s: 'š', t: 'ť', u: 'û', v: 'ṽ', w: 'ŵ', x: 'ẋ', y: 'ý', z: 'ž',
  A: 'À', B: 'Ɓ', C: 'Ç', D: 'Ď', E: 'É', F: 'Ƒ', G: 'Ĝ', H: 'Ĥ', I: 'Î', J: 'Ĵ', K: 'Ķ', L: 'Ľ', M: 'Ṁ',
  N: 'Ñ', O: 'Ô', P: 'Þ', Q: 'Ǫ', R: 'Ŕ', S: 'Š', T: 'Ť', U: 'Û', V: 'Ṽ', W: 'Ŵ', X: 'Ẋ', Y: 'Ý', Z: 'Ž',
};

const GROWTH = 1.4;
const PAD_RATIO = 0.45;
const PAD = '~';
const BREAK = '\u200b';
const BREAK_EVERY = 6;

// A zero-width space after every few pad characters lets the padding wrap like real words (DST-053).
function padding(count: number): string {
  return Array.from({ length: count }, (_, index) => (index % BREAK_EVERY === BREAK_EVERY - 1 ? PAD + BREAK : PAD)).join('');
}

function accent(text: string): string {
  return text.replace(/[A-Za-z]/g, (char) => ACCENTS[char] ?? char);
}

function expandLiteral(text: string): string {
  return accent(text) + padding(Math.ceil(text.length * PAD_RATIO));
}

function transformOptions<K extends string>(options: Record<K, PluralOrSelectOption>): Record<K, PluralOrSelectOption> {
  const result = { ...options };
  for (const name of Object.keys(result) as K[]) {
    result[name] = { ...result[name], value: transform(result[name].value) };
  }
  return result;
}

function transform(elements: readonly MessageFormatElement[]): MessageFormatElement[] {
  return elements.map((element) => {
    switch (element.type) {
      case TYPE.literal:
        return { ...element, value: expandLiteral(element.value) };
      case TYPE.tag:
        return { ...element, children: transform(element.children) };
      case TYPE.plural:
        return { ...element, options: transformOptions(element.options) };
      case TYPE.select:
        return { ...element, options: transformOptions(element.options) };
      case TYPE.argument:
      case TYPE.number:
      case TYPE.date:
      case TYPE.time:
      case TYPE.pound:
        return element;
    }
  });
}

// DS-039, DST-052, ADR-0016: accented letters, [ ] markers and at least 40% extra length. Placeholders,
// plural and select structure are kept, so the output is still valid ICU and still formats.
export function pseudoLocalise(message: string): string {
  // The printer subpath ships its own copy of the TYPE enum, so the two enums do not match by type only.
  // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment
  const body = printAST(transform(parse(message)));
  const wrapped = `[${body}]`;
  const missing = Math.ceil(message.length * GROWTH) - wrapped.replaceAll(BREAK, '').length;
  return missing > 0 ? `[${body}${padding(missing)}]` : wrapped;
}

export function pseudoCatalogue(catalogue: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(catalogue).map(([key, message]) => [key, pseudoLocalise(message)]));
}
