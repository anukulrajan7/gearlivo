import type { Page } from '@playwright/test';

export interface FocusRing {
  source: 'outline' | 'box-shadow' | 'none';
  ring: string;
  background: string;
  ratio: number;
}

// DST-048: the focus indicator of the focused element (or of the element a selector names, for a composite that draws its own ring) against the colour behind it, WCAG 2.1 relative luminance.
function measure(selector: string | null): FocusRing {
  type Rgba = [number, number, number, number];

  function parse(value: string): Rgba | undefined {
    const match = /(rgba?|color)\(([^)]*)\)/.exec(value);
    if (match === null) return undefined;
    const parts = (match[2] ?? '').replace('srgb', '').split(/[\s,/]+/).filter((part) => part !== '');
    const numbers = parts.map(Number);
    if (numbers.some(Number.isNaN)) return undefined;
    if (match[1] === 'color') return [(numbers[0] ?? 0) * 255, (numbers[1] ?? 0) * 255, (numbers[2] ?? 0) * 255, numbers[3] ?? 1];
    return [numbers[0] ?? 0, numbers[1] ?? 0, numbers[2] ?? 0, numbers[3] ?? 1];
  }

  function luminance([r, g, b]: Rgba): number {
    const linear = (channel: number) => {
      const unit = channel / 255;
      return unit <= 0.03928 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
  }

  function backgroundBehind(element: Element): Rgba {
    for (let node: Element | null = element; node !== null; node = node.parentElement) {
      const colour = parse(getComputedStyle(node).backgroundColor);
      if (colour !== undefined && colour[3] > 0.99) return colour;
    }
    return parse(getComputedStyle(document.body).backgroundColor) ?? [255, 255, 255, 1];
  }

  const element = selector === null ? document.activeElement : document.querySelector(selector);
  if (element === null) return { source: 'none', ring: '', background: '', ratio: 0 };
  const style = getComputedStyle(element);
  let source: FocusRing['source'] = 'none';
  let ring: Rgba | undefined;
  if (style.outlineStyle !== 'none' && Number.parseFloat(style.outlineWidth) > 0) {
    source = 'outline';
    ring = parse(style.outlineColor);
  } else {
    const shadow = parse(style.boxShadow);
    if (shadow !== undefined && style.boxShadow !== 'none') {
      source = 'box-shadow';
      ring = shadow;
    }
  }
  const background = backgroundBehind(element);
  if (ring === undefined) return { source: 'none', ring: '', background: background.join(','), ratio: 0 };
  const light = Math.max(luminance(ring), luminance(background));
  const dark = Math.min(luminance(ring), luminance(background));
  return { source, ring: ring.join(','), background: background.join(','), ratio: (light + 0.05) / (dark + 0.05) };
}

export function focusRing(page: Page, selector: string | null = null): Promise<FocusRing> {
  return page.evaluate(measure, selector);
}
