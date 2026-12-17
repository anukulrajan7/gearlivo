# @gearlivo/workbench: How it works

Storybook (React and Vite) for the web composites in `@gearlivo/ui-web`. It will host the accessibility, contrast, visual and parity gates.

State of this app: Storybook starts with one placeholder story (client slice 1, task T0). A story per composite state, keyboard tests, `@axe-core/playwright`, visual baselines, the `en-XA` overflow check and the parity script come in T14.

- `.storybook/`: Storybook config (`main.ts`, `preview.ts`).
- `src/*.stories.tsx`: stories. Lint ignores copy literals in stories but still checks story titles for the banned product shapes (DST-057).
- The same boundaries as every app apply: no other app, no `react-native`, no sync engine, no `fetch`.

Pinned versions (2026-12-12): storybook and @storybook/react-vite 11.0.5, react and react-dom 19.3.1, vite 8.4.0 (the root pin, inside the Storybook peer range).

Run it: `pnpm --filter @gearlivo/workbench dev` (http://localhost:6006). Build it: `pnpm --filter @gearlivo/workbench build` (output `storybook-static/`, ignored by git).
