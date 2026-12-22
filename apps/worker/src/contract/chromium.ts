import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import type { Browser } from 'playwright-core';

// The contract job knows only this port, so tests can swap the engine and a later WeasyPrint fallback (H-39) needs no change in the job.
export interface PdfRenderer {
  /** `fontsUrl` is a file: URL ending in "/", the folder the template's @font-face rules point at. */
  readonly fontsUrl: string;
  render(html: string): Promise<Uint8Array>;
  close(): Promise<void>;
}

export interface ChromiumOptions {
  fontsDir: string;
  timeoutMs: number;
  executablePath?: string | undefined;
  /** Off only inside the hardened container, where Docker's default seccomp profile stops the browser sandbox (spikes/pdf-shaping/RESULT.md). */
  sandbox?: boolean;
  recycleAfter?: number;
}

export function chromiumAvailable(executablePath?: string): boolean {
  try {
    return existsSync(executablePath ?? chromium.executablePath());
  } catch {
    return false;
  }
}

function withTimeout<T>(work: Promise<T>, ms: number, what: string, onTimeout: () => Promise<void>): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      void onTimeout().finally(() => {
        reject(new Error(`${what} timed out after ${String(ms)} ms`));
      });
    }, ms);
  });
  return Promise.race([work, timeout]).finally(() => {
    clearTimeout(timer);
  });
}

// H-39, DS-060: headless Chromium prints HTML, because it shapes Indic scripts correctly and its PDF text round-trips. One long-lived browser, one
// fresh offline context and page per job, with page script off (the CSP already forbids it; page.evaluate still runs, so fonts.ready can be awaited). Every request that is not file:, data: or about: is aborted, so a render can never reach the network.
export function createChromiumRenderer(options: ChromiumOptions): PdfRenderer {
  const fontsUrl = `${pathToFileURL(path.resolve(options.fontsDir)).href}/`;
  const recycleAfter = options.recycleAfter ?? 200;
  let browser: Promise<Browser> | undefined;
  let jobs = 0;
  let running = 0;

  const launch = (): Promise<Browser> => {
    const started = chromium.launch({
      ...(options.executablePath === undefined ? {} : { executablePath: options.executablePath }),
      chromiumSandbox: options.sandbox ?? true,
      args: ['--disable-gpu', '--font-render-hinting=none', '--disable-dev-shm-usage'],
      timeout: options.timeoutMs,
    });
    void started.then(
      (instance) => {
        instance.on('disconnected', () => {
          if (browser === started) browser = undefined;
        });
      },
      () => undefined,
    );
    return started;
  };

  const current = async (): Promise<Browser> => {
    // Two queues share this renderer, so the old browser is closed only when the caller is the one job in progress.
    if (browser !== undefined && jobs >= recycleAfter && running === 1) {
      const old = browser;
      browser = undefined;
      jobs = 0;
      await old.then((instance) => instance.close()).catch(() => undefined);
    }
    browser ??= launch();
    try {
      return await browser;
    } catch (error) {
      browser = undefined;
      throw error;
    }
  };

  async function print(html: string): Promise<Uint8Array> {
    const instance = await current();
    jobs += 1;
    const dir = await mkdtemp(path.join(tmpdir(), 'contract-'));
    const context = await instance.newContext({ offline: true, javaScriptEnabled: false });
    try {
      await context.route('**/*', async (route) => {
        const url = route.request().url();
        if (url.startsWith('file:') || url.startsWith('data:') || url.startsWith('about:')) await route.continue();
        else await route.abort();
      });
      const page = await context.newPage();
      const file = path.join(dir, 'contract.html');
      await writeFile(file, html, 'utf8');
      const work = (async () => {
        await page.goto(pathToFileURL(file).href, { waitUntil: 'load', timeout: options.timeoutMs });
        await page.evaluate('document.fonts.ready');
        return page.pdf({ preferCSSPageSize: true, printBackground: true });
      })();
      return await withTimeout(work, options.timeoutMs, 'contract render', () => context.close().catch(() => undefined));
    } finally {
      await context.close().catch(() => undefined);
      await rm(dir, { recursive: true, force: true });
    }
  }

  return {
    fontsUrl,
    async render(html) {
      running += 1;
      try {
        return await print(html);
      } finally {
        running -= 1;
      }
    },
    async close() {
      const old = browser;
      browser = undefined;
      await old?.then((instance) => instance.close()).catch(() => undefined);
    },
  };
}
