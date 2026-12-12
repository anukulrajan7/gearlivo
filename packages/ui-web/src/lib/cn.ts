import { clsx } from 'clsx';
import type { ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

const merge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [
        {
          text: ['display-number', 'title-page', 'title-section', 'title-card', 'body', 'body-lg', 'label', 'caption', 'mono-sm', 'mono-lg'],
        },
      ],
      shadow: [{ shadow: ['elev-0', 'elev-1', 'elev-2', 'elev-3'] }],
    },
  },
});

export function cn(...inputs: ClassValue[]): string {
  return merge(clsx(inputs));
}
