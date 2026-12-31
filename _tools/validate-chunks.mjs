// Validate translated chunk files against source chunks (agent-batch workflow)
// Usage: node _tools/validate-chunks.mjs [p001 p002 ...]
import fs from 'node:fs';
import path from 'node:path';
import { validateTranslationItem } from './translate-llm.mjs';

const BATCH_DIR = path.join(process.cwd(), '_work', 'batches');
const prefixes = process.argv.slice(2);
const files = prefixes.length
  ? prefixes.map((p) => (p.endsWith('.json') ? p.replace(/\.json$/, '') : p))
  : fs.readdirSync(BATCH_DIR)
      .filter((f) => /^p\d{3}\.json$/.test(f))
      .map((f) => f.replace(/\.json$/, ''));

let totalEntries = 0;
let okEntries = 0;
let badFiles = 0;

for (const id of files) {
  const srcPath = path.join(BATCH_DIR, id + '.json');
  const viPath = path.join(BATCH_DIR, id + '.vi.json');
  if (!fs.existsSync(srcPath) || !fs.existsSync(viPath)) {
    console.log(`MISSING ${id}: src=${fs.existsSync(srcPath)} vi=${fs.existsSync(viPath)}`);
    badFiles++;
    continue;
  }
  const src = JSON.parse(fs.readFileSync(srcPath, 'utf8')).entries;
  const vi = JSON.parse(fs.readFileSync(viPath, 'utf8')).entries;
  const map = new Map(vi.map((e) => [e.id, e]));
  const errs = [];
  for (const s of src) {
    totalEntries++;
    const t = map.get(s.id);
    if (!t) {
      errs.push(`${s.id}: missing translation`);
      continue;
    }
    const e = validateTranslationItem(s, t);
    if (e.length) errs.push(`${s.id}: ${e.join('; ')}`);
    else okEntries++;
  }
  if (errs.length) {
    badFiles++;
    console.log(`FAIL ${id}: ${errs.length} issue(s)`);
    for (const e of errs.slice(0, 10)) console.log('  ' + e);
  } else {
    console.log(`OK   ${id}: ${src.length}/${src.length}`);
  }
}

console.log(`TOTAL ${okEntries}/${totalEntries} valid; files with issues: ${badFiles}`);
if (badFiles > 0 || okEntries !== totalEntries) process.exit(1);
