// Custom EPUB XHTML parser for Mosby's Medical Dictionary (Elsevier structured XHTML)
// Extracts all <div class="def_term"> entries from _work/epub_xhtml/*.xhtml into data/source.jsonl
// and writes _work/image-map.json mapping compact .webp paths -> original EPUB zip entry paths.
// Usage:
//   node _tools/parse-mosby-epub.mjs [--inspect] [--out data/source.jsonl]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DATA_DIR, WORK_DIR, parseArgs } from './lib/config.mjs';
import { writeJsonl, hashEntry } from './lib/jsonl.mjs';

const XHTML_DIR = path.join(WORK_DIR, 'epub_xhtml');
const IMAGE_MAP_PATH = path.join(WORK_DIR, 'image-map.json');

const NAMED_ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”',
  hellip: '…', times: '×', divide: '÷', plusmn: '±', deg: '°', micro: 'µ',
  middot: '·', copy: '©', reg: '®', trade: '™', sect: '§', para: '¶',
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', mu: 'μ',
  lambda: 'λ', kappa: 'κ', sigma: 'σ', omega: 'ω', pi: 'π', rho: 'ρ',
  tau: 'τ', theta: 'θ', phi: 'φ', psi: 'ψ', chi: 'χ', eta: 'η',
  le: '≤', ge: '≥', ne: '≠', approx: '≈', infin: '∞', minus: '−',
  rarr: '→', larr: '←', harr: '↔',
};

function decodeEntities(s) {
  return String(s || '')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&([a-zA-Z]+);/g, (m, name) => (name in NAMED_ENTITIES ? NAMED_ENTITIES[name] : m));
}

const SUB_MAP = {
  '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄',
  '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
  '+': '₊', '-': '₋', '−': '₋', '=': '₌', '(': '₍', ')': '₎',
  'a': 'ₐ', 'e': 'ₑ', 'h': 'ₕ', 'i': 'ᵢ', 'j': 'ⱼ', 'k': 'ₖ',
  'l': 'ₗ', 'm': 'ₘ', 'n': 'ₙ', 'o': 'ₒ', 'p': 'ₚ', 'r': 'ᵣ',
  's': 'ₛ', 't': 'ₜ', 'u': 'ᵤ', 'v': 'ᵥ', 'x': 'ₓ',
};
const SUP_MAP = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
  '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
  '+': '⁺', '-': '⁻', '−': '⁻', '=': '⁼', '(': '⁽', ')': '⁾',
  'n': 'ⁿ', 'i': 'ⁱ',
};

function toUnicodeScript(text, map, fallbackPrefix) {
  const clean = decodeEntities(text.replace(/<[^>]+>/g, '')).trim();
  if (!clean) return '';
  const chars = [...clean];
  if (chars.every((c) => c in map)) return chars.map((c) => map[c]).join('');
  return fallbackPrefix + clean;
}

// Balanced extraction of <div class="def_term">...</div> blocks
function extractDefTerms(html) {
  const blocks = [];
  const marker = '<div class="def_term">';
  let pos = 0;
  while (true) {
    const start = html.indexOf(marker, pos);
    if (start === -1) break;
    let i = start + marker.length;
    let depth = 1;
    while (i < html.length && depth > 0) {
      const nextOpen = html.indexOf('<div', i);
      const nextClose = html.indexOf('</div>', i);
      if (nextClose === -1) {
        i = html.length;
        break;
      }
      if (nextOpen !== -1 && nextOpen < nextClose) {
        const afterOpen = html[nextOpen + 4];
        if (afterOpen === '>' || afterOpen === ' ' || afterOpen === '\n' || afterOpen === '\t') {
          depth++;
        }
        i = nextOpen + 4;
      } else {
        depth--;
        i = nextClose + 6;
      }
    }
    const inner = html.slice(start + marker.length, Math.max(start + marker.length, i - 6));
    blocks.push(inner);
    pos = i;
  }
  return blocks;
}

function makeWebpName(epubRelSrc) {
  const base = path.basename(epubRelSrc, path.extname(epubRelSrc));
  const cleanBase = base
    .replace(/^CH_[A-Z]_0+[A-Z]+_Fig/i, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 48) || 'fig';
  const h = crypto.createHash('sha1').update(epubRelSrc).digest('hex').slice(0, 6);
  return `${cleanBase}-${h}.webp`;
}

function resolveEpubZipPath(src, chapterFile) {
  // src is like ../../../IMAGES/A/CH_A_...jpg from OEBPS/XHTML/Chapters/A/A_a.xhtml
  const letter = chapterFile.split(/[_.]/)[0];
  const virtualDir = `OEBPS/XHTML/Chapters/${letter}`;
  return path.posix.normalize(path.posix.join(virtualDir, src));
}

function stripTagsClean(s) {
  return decodeEntities(String(s || '').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
}

function htmlTableToMarkdown(tableHtml) {
  const rows = [];
  for (const rm of tableHtml.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [];
    for (const cm of rm[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)) {
      const text = stripTagsClean(
        cm[1]
          .replace(/<br\s*\/?>/gi, ' / ')
          .replace(/\|/g, '\\|')
          .replace(/<sub[^>]*>([\s\S]*?)<\/sub>/gi, (_, inner) => toUnicodeScript(inner, SUB_MAP, '_'))
          .replace(/<sup[^>]*>([\s\S]*?)<\/sup>/gi, (_, inner) => toUnicodeScript(inner, SUP_MAP, '^'))
      );
      cells.push(text);
    }
    if (cells.length) rows.push(cells);
  }
  if (!rows.length) return '';
  const colCount = Math.max(...rows.map((r) => r.length));
  if (colCount < 2) return rows.map((r) => r.join(' ')).join('\n');
  const norm = (r) => {
    const out = r.slice(0, colCount);
    while (out.length < colCount) out.push('');
    return '| ' + out.join(' | ') + ' |';
  };
  const sep = '| ' + Array(colCount).fill('---').join(' | ') + ' |';
  return '\n\n' + norm(rows[0]) + '\n' + sep + '\n' + rows.slice(1).map(norm).join('\n') + '\n\n';
}

function convertInlineFragment(raw) {
  let s = raw;
  // Remove anchors and icons
  s = s.replace(/<a\b[^>]*\/>/gi, '').replace(/<a\b[^>]*>([\s\S]*?)<\/a>/gi, '$1');
  s = s.replace(/<br\s*\/?>/gi, ' ');
  s = s.replace(/<sub[^>]*>([\s\S]*?)<\/sub>/gi, (_, inner) => toUnicodeScript(inner, SUB_MAP, '_'));
  s = s.replace(/<sup[^>]*>([\s\S]*?)<\/sup>/gi, (_, inner) => toUnicodeScript(inner, SUP_MAP, '^'));

  // Handle bold & italic spans carefully (trimming inner spaces outside markers)
  s = s.replace(/<span class="bold">([\s\S]*?)<\/span>/gi, (_, inner) => {
    const t = inner.replace(/<[^>]+>/g, '');
    const lead = /^\s+/.test(t) ? ' ' : '';
    const trail = /\s+$/.test(t) ? ' ' : '';
    const core = t.trim();
    return core ? `${lead}**${core}**${trail}` : ' ';
  });
  s = s.replace(/<span class="italic">([\s\S]*?)<\/span>/gi, (_, inner) => {
    const t = inner.replace(/<[^>]+>/g, '');
    const lead = /^\s+/.test(t) ? ' ' : '';
    const trail = /\s+$/.test(t) ? ' ' : '';
    const core = t.trim();
    return core ? `${lead}*${core}*${trail}` : ' ';
  });
  s = s.replace(/<span class="blue">([\s\S]*?)<\/span>/gi, (_, inner) => {
    const t = inner.replace(/<[^>]+>/g, '');
    const lead = /^\s+/.test(t) ? ' ' : '';
    const trail = /\s+$/.test(t) ? ' ' : '';
    const core = t.trim();
    return core ? `${lead}**${core}**${trail}` : ' ';
  });
  s = s.replace(/<span class="smallcaps">([\s\S]*?)<\/span>/gi, '$1');
  s = s.replace(/<span class="[^"]*">([\s\S]*?)<\/span>/gi, '$1');
  s = s.replace(/<\/?(?:p|div|span|section|header|footer)[^>]*>/gi, ' ');
  // Normalize whitespace around markdown markers cleanly
  s = s.replace(/<[^>]+>/g, '');
  s = decodeEntities(s);
  s = s.replace(/ {2,}/g, ' ');
  // Move any leading/trailing spaces inside ** ... ** to outside
  s = s.replace(/\*\*([\s\S]*?)\*\*/g, (_, inner) => {
    const lead = /^\s/.test(inner) ? ' ' : '';
    const trail = /\s$/.test(inner) ? ' ' : '';
    const core = inner.trim();
    return core ? `${lead}**${core}**${trail}` : ' ';
  });
  s = s.replace(/([a-zA-Z0-9.,;:!?)\]])(\*\*[a-zA-Z0-9])/g, '$1 $2');
  s = s.replace(/([a-zA-Z0-9.,;:!?)\]])(\*[a-zA-Z0-9])/g, '$1 $2');
  s = s.replace(/\*\*\s*\*\*/g, ' ');
  s = s.replace(/ {2,}/g, ' ');
  return s.trim();
}

function parseEntry(blockHtml, chapterFile, imageMap) {
  // 1. Extract headword from first <span class="blue">
  const blueMatch = blockHtml.match(/<span class="blue">([\s\S]*?)<\/span>/i);
  if (!blueMatch) return null;
  let rawHw = blueMatch[1]
    .replace(/<sub[^>]*>([\s\S]*?)<\/sub>/gi, (_, inner) => toUnicodeScript(inner, SUB_MAP, '_'))
    .replace(/<sup[^>]*>([\s\S]*?)<\/sup>/gi, (_, inner) => toUnicodeScript(inner, SUP_MAP, '^'));
  let hw = stripTagsClean(rawHw)
    .replace(/[,;:.]+$/, '')
    .trim();
  if (!hw) return null;

  // 2. Remove duplicate small_device table divs
  let bodyHtml = blockHtml.replace(/<div class="small_device">[\s\S]*?<\/div>/gi, '');

  // 3. Extract figures and replace with placeholders
  const images = [];
  const figBlocks = [];
  bodyHtml = bodyHtml.replace(/<figure\b[^>]*>([\s\S]*?)<\/figure>/gi, (_, figInner) => {
    const imgMatch = figInner.match(/<img\b[^>]*src="([^"]+)"/i);
    if (!imgMatch) return '';
    const rawSrc = imgMatch[1].trim();
    if (!/\.(jpg|jpeg|png|gif|webp)$/i.test(rawSrc)) return '';
    const zipPath = resolveEpubZipPath(rawSrc, chapterFile);
    const webpName = makeWebpName(zipPath);
    const mdImgSrc = `images/mosby/${webpName}`;
    imageMap[mdImgSrc] = zipPath;
    images.push(mdImgSrc);

    let caption = '';
    const capMatch = figInner.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/i);
    if (capMatch) {
      caption = stripTagsClean(capMatch[1].replace(/<span class="figcredit">[\s\S]*?<\/span>/gi, ''));
      caption = caption.replace(/[[\]()]/g, ' ').replace(/\s+/g, ' ').trim();
    }
    const alt = caption || hw;
    figBlocks.push(`\n\n![${alt}](${mdImgSrc})\n\n`);
    return ` FIGPLACEHOLDER${figBlocks.length - 1}END `;
  });

  // 4. Extract standalone inline <img> (if any outside <figure>)
  bodyHtml = bodyHtml.replace(/<img\b[^>]*src="([^"]+)"[^>]*\/?>/gi, (_, rawSrc) => {
    const trimmed = rawSrc.trim();
    if (!/\.(jpg|jpeg|png|gif|webp)$/i.test(trimmed)) return '';
    const zipPath = resolveEpubZipPath(trimmed, chapterFile);
    const webpName = makeWebpName(zipPath);
    const mdImgSrc = `images/mosby/${webpName}`;
    imageMap[mdImgSrc] = zipPath;
    images.push(mdImgSrc);
    figBlocks.push(`\n\n![${hw}](${mdImgSrc})\n\n`);
    return ` FIGPLACEHOLDER${figBlocks.length - 1}END `;
  });

  // 5. Extract tables and replace with placeholders
  const tableBlocks = [];
  bodyHtml = bodyHtml.replace(/<table\b[^>]*>[\s\S]*?<\/table>/gi, (tbl) => {
    const mdTbl = htmlTableToMarkdown(tbl);
    if (!mdTbl) return '';
    tableBlocks.push(mdTbl);
    return ` TBLPLACEHOLDER${tableBlocks.length - 1}END `;
  });

  // 6. Convert remaining HTML to Markdown text
  let enMd = convertInlineFragment(bodyHtml);

  // Clean stray spaces/newlines around numbered senses
  enMd = enMd.replace(/(\s|\*\*)\*\*(\d+)\.\*\*\s*/g, (m, p1, n) => (p1 === '**' ? `**\n\n**${n}.** ` : `\n\n**${n}.** `));
  enMd = enMd.replace(/\*\*\s*(\d+)\.\s*\*\*\s*/g, '\n\n**$1.** ');
  enMd = enMd.replace(/^\n+/, '');

  // 7. Restore tables & figures
  enMd = enMd.replace(/\s*TBLPLACEHOLDER(\d+)END\s*/g, (_, idx) => tableBlocks[Number(idx)] || '');
  enMd = enMd.replace(/\s*FIGPLACEHOLDER(\d+)END\s*/g, (_, idx) => figBlocks[Number(idx)] || '');

  // Clean excess blank lines
  enMd = enMd.replace(/\n{3,}/g, '\n\n').trim();

  // Escape raw '$' outside LaTeX so KaTeX regex in build-dict never misfires on currency
  enMd = enMd.replace(/\$(?!\d)/g, 'USD ');

  return { hw, enMd, images };
}

function main() {
  const { flags } = parseArgs();
  if (!fs.existsSync(XHTML_DIR)) {
    console.error(`FATAL: ${XHTML_DIR} not found. Extract A-Z XHTML files from EPUB first.`);
    process.exit(1);
  }
  const files = fs
    .readdirSync(XHTML_DIR)
    .filter((f) => f.endsWith('.xhtml'))
    .sort((a, b) => a.localeCompare(b));

  const entries = [];
  const imageMap = {};
  let skipped = 0;
  let withTable = 0;
  let withImg = 0;

  for (const f of files) {
    const html = fs.readFileSync(path.join(XHTML_DIR, f), 'utf8');
    const blocks = extractDefTerms(html);
    for (const blk of blocks) {
      const parsed = parseEntry(blk, f, imageMap);
      if (!parsed) {
        skipped++;
        continue;
      }
      const id = 'm' + String(entries.length + 1).padStart(5, '0');
      if (parsed.images.length) withImg++;
      if (parsed.enMd.includes('\n| --- |')) withTable++;
      entries.push({
        id,
        hw: parsed.hw,
        enMd: parsed.enMd,
        images: parsed.images,
        sourceHash: hashEntry(parsed.hw, parsed.enMd),
      });
    }
  }

  console.log(`files: ${files.length}`);
  console.log(`entries: ${entries.length} (skipped=${skipped})`);
  console.log(`withImages: ${withImg}, uniqueImages: ${Object.keys(imageMap).length}`);
  console.log(`withTables: ${withTable}`);
  console.log('Sample first 5 entries:');
  for (const e of entries.slice(0, 5)) {
    console.log(`  [${e.id}] ${e.hw}: ${e.enMd.slice(0, 120).replace(/\n/g, ' ')}`);
  }

  if (flags.inspect) {
    console.log('--inspect mode: no files written.');
    return;
  }

  const outPath = flags.out ? path.resolve(flags.out) : path.join(DATA_DIR, 'source.jsonl');
  writeJsonl(outPath, entries);
  fs.mkdirSync(WORK_DIR, { recursive: true });
  fs.writeFileSync(IMAGE_MAP_PATH, JSON.stringify(imageMap, null, 2) + '\n', 'utf8');
  console.log(`wrote: ${outPath}`);
  console.log(`wrote: ${IMAGE_MAP_PATH}`);
}

main();
