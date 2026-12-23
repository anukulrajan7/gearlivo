// The characters packages/email refuses, so that a stored name can never stop a notice. ZWJ and ZWNJ are not among them: Indic names need them.
const UNSAFE = /[\p{Cc}\p{Zl}\p{Zp}\p{Cs}\p{Bidi_Control}]/gu;
// At least one character that draws something. U+2800 is a blank Braille cell.
const VISIBLE = /(?!\p{Default_Ignorable_Code_Point}|\u2800)[\p{L}\p{N}\p{P}\p{S}]/u;

/** NTF-004. Undefined when nothing visible is left. */
export function cleanNoticeText(value: string, maxCodePoints: number): string | undefined {
  const cut = Array.from(value.replace(UNSAFE, '').trim()).slice(0, maxCodePoints).join('').trimEnd();
  return VISIBLE.test(cut) ? cut : undefined;
}
