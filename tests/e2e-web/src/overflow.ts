/// <reference lib="dom" />
// DST-053: with en-XA (at least 40% longer text) no text container clips or overflows horizontally, and no heading or button hides
// wrapped lines. Same technique as apps/workbench/gates/overflow.spec.ts: a text node's nearest non-inline ancestor is the container
// that has to hold it. Runs inside the page (page.evaluate), so it must not use anything from this module.
export function findOffenders(): string[] {
  const offenders: string[] = [];
  const seen = new Set<Element>();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    if ((node as Text).data.trim() === '') continue;
    let box: Element | null = node.parentElement;
    while (box !== null && getComputedStyle(box).display === 'inline') box = box.parentElement;
    if (box === null || seen.has(box)) continue;
    seen.add(box);
    const style = getComputedStyle(box);
    if (style.visibility === 'hidden' || box.getClientRects().length === 0) continue;
    const screenReaderOnly = style.position === 'absolute' && box.clientWidth <= 1;
    if (screenReaderOnly) continue;
    const label = box.textContent.trim().slice(0, 40);
    if (box.scrollWidth > box.clientWidth + 1) {
      offenders.push(`<${box.tagName.toLowerCase()}> "${label}" scrollWidth ${String(box.scrollWidth)} > clientWidth ${String(box.clientWidth)}`);
    }
    const clipsLines = style.overflowY !== 'visible' && box.scrollHeight > box.clientHeight + 1;
    if (clipsLines && box.closest('h1, h2, h3, h4, h5, h6, button, [role="button"], a') !== null) {
      offenders.push(`<${box.tagName.toLowerCase()}> "${label}" scrollHeight ${String(box.scrollHeight)} > clientHeight ${String(box.clientHeight)}`);
    }
  }
  if (document.documentElement.scrollWidth > window.innerWidth) {
    offenders.push(`page scrolls sideways: ${String(document.documentElement.scrollWidth)} > ${String(window.innerWidth)}`);
  }
  return offenders;
}
