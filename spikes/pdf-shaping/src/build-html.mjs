import { mkdirSync, writeFileSync } from 'node:fs';
import { contractHtml, labelsHtml, linesHtml } from './fixtures.mjs';

mkdirSync('out', { recursive: true });
writeFileSync('out/contract.html', contractHtml());
writeFileSync('out/labels.html', await labelsHtml());
writeFileSync('out/lines.html', linesHtml());
