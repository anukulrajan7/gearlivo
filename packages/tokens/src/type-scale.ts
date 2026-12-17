export const scripts = ['latin', 'devanagari', 'bengali', 'tamil', 'telugu', 'kannada'] as const;
export type Script = (typeof scripts)[number];

export const scriptMultiplier: Record<Exclude<Script, 'latin'>, number> = {
  devanagari: 1.6,
  bengali: 1.6,
  tamil: 1.6,
  telugu: 1.7,
  kannada: 1.7,
};

const latinLineHeight: Record<number, number> = { 12: 16, 13: 20, 14: 20, 15: 20, 16: 24, 17: 24, 18: 28, 22: 28, 24: 32, 28: 36, 32: 40 };

function roundUpToFour(value: number): number {
  return Math.ceil((value - 1e-9) / 4) * 4;
}

export function lineHeightFor(size: number, script: Script): number {
  if (script === 'latin') return latinLineHeight[size] ?? roundUpToFour(size * 1.5);
  return roundUpToFour(size * scriptMultiplier[script]);
}
