import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface StoryEntry {
  id: string;
  title: string;
  name: string;
}

interface IndexFile {
  entries: Record<string, { id: string; title: string; name: string; type: string }>;
}

export const STORYBOOK_DIR = join(import.meta.dirname, '..', 'storybook-static');

// Read from the static build, so the gates test exactly what was built (test:gates builds first).
export function listStories(): StoryEntry[] {
  const index = JSON.parse(readFileSync(join(STORYBOOK_DIR, 'index.json'), 'utf8')) as IndexFile;
  return Object.values(index.entries)
    .filter((entry) => entry.type === 'story')
    .map(({ id, title, name }) => ({ id, title, name }));
}

export const THEMES = ['light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];

export type Locale = 'en-IN' | 'en-XA';

export const SIZES = {
  compact: { width: 375, height: 640 },
  regular: { width: 1024, height: 640 },
} as const;
export type SizeName = keyof typeof SIZES;
