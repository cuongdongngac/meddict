// Optimize EPUB images into ultra-compact WebP files using ffmpeg (libwebp)
// Reads _work/image-map.json and extracts + compresses referenced images from the EPUB.
// Usage:
//   node _tools/optimize-epub-images.mjs --from-bilingual   (only images used in data/bilingual.jsonl)
//   node _tools/optimize-epub-images.mjs --limit 20         (test compression ratio on first 20)
//   node _tools/optimize-epub-images.mjs --all              (convert all unique images)
// Options: --width 640 --quality 50
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT_DIR, WORK_DIR, DATA_DIR, parseArgs } from './lib/config.mjs';
import { readJsonl } from './lib/jsonl.mjs';

const IMAGE_MAP_PATH = path.join(WORK_DIR, 'image-map.json');
const RAW_DIR = path.join(WORK_DIR, 'epub_raw_images');
const OUT_DIR = path.join(ROOT_DIR, 'source', 'images', 'mosby');
const EPUB_PATH = path.join(ROOT_DIR, 'source', '19312093-Mosbys Medical Dictionary E Book Mosby-git.ir.epub');

function main() {
  const { flags } = parseArgs();
  if (!fs.existsSync(IMAGE_MAP_PATH)) {
    console.error('FATAL: _work/image-map.json not found. Run parse-mosby-epub.mjs first.');
    process.exit(1);
  }
  const imageMap = JSON.parse(fs.readFileSync(IMAGE_MAP_PATH, 'utf8'));
  let keys = Object.keys(imageMap);

  if (flags['from-bilingual']) {
    const bi = readJsonl(path.join(DATA_DIR, 'bilingual.jsonl'));
    const needed = new Set();
    for (const r of bi) {
      for (const img of r.images || []) needed.add(img);
    }
    keys = keys.filter((k) => needed.has(k));
  }
  if (flags.limit) {
    keys = keys.slice(0, Number(flags.limit));
  }

  const maxWidth = Number(flags.width || 640);
  const quality = Number(flags.quality || 50);

  fs.mkdirSync(RAW_DIR, { recursive: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });

  // Filter keys that aren't already converted
  const todo = [];
  for (const k of keys) {
    const outFile = path.join(OUT_DIR, path.basename(k));
    if (!fs.existsSync(outFile)) todo.push({ key: k, zipPath: imageMap[k], outFile });
  }

  console.log(`images requested: ${keys.length}, to convert: ${todo.length} (width<=${maxWidth}, webp q=${quality})`);
  if (!todo.length) return;

  // Write list of zip paths to extract in ONE fast PowerShell call
  const listFile = path.join(WORK_DIR, 'extract-list.json');
  fs.writeFileSync(listFile, JSON.stringify(todo.map((t) => ({ zipPath: t.zipPath, outName: path.basename(t.zipPath) }))), 'utf8');

  const psScript = `
Add-Type -AssemblyName System.IO.Compression.FileSystem
$list = Get-Content -Raw '${listFile.replace(/\\/g, '/')}' | ConvertFrom-Json
$rawDir = '${RAW_DIR.replace(/\\/g, '/')}'
$zip = [System.IO.Compression.ZipFile]::OpenRead('${EPUB_PATH.replace(/\\/g, '/')}')
$map = @{}
foreach ($e in $zip.Entries) { $map[$e.FullName] = $e }
$extracted = 0
$missing = 0
foreach ($item in $list) {
  $dest = Join-Path $rawDir $item.outName
  if (Test-Path $dest) { $extracted++; continue }
  $entry = $map[$item.zipPath]
  if (-not $entry) {
    # case-insensitive fallback
    $entry = $zip.Entries | Where-Object { $_.FullName -ieq $item.zipPath } | Select-Object -First 1
  }
  if ($entry) {
    [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $dest, $true)
    $extracted++
  } else {
    Write-Warning ("Missing in EPUB: " + $item.zipPath)
    $missing++
  }
}
$zip.Dispose()
Write-Output ("extracted=$extracted missing=$missing")
`;
  const psFile = path.join(WORK_DIR, 'extract-images.ps1');
  fs.writeFileSync(psFile, psScript, 'utf8');
  const extractOut = execFileSync('pwsh', ['-NoProfile', '-File', psFile], { encoding: 'utf8' });
  console.log(extractOut.trim());

  let totalRaw = 0;
  let totalWebp = 0;
  let converted = 0;
  let failed = 0;

  for (const t of todo) {
    const rawFile = path.join(RAW_DIR, path.basename(t.zipPath));
    if (!fs.existsSync(rawFile)) {
      failed++;
      continue;
    }
    const rawSize = fs.statSync(rawFile).size;
    try {
      execFileSync(
        'ffmpeg',
        [
          '-y', '-loglevel', 'error',
          '-i', rawFile,
          '-vf', `scale='min(${maxWidth},iw)':-2`,
          '-c:v', 'libwebp',
          '-q:v', String(quality),
          '-compression_level', '6',
          '-preset', 'picture',
          t.outFile,
        ],
        { stdio: 'pipe' }
      );
      totalRaw += rawSize;
      totalWebp += fs.statSync(t.outFile).size;
      converted++;
    } catch (err) {
      console.error(`ERR convert ${path.basename(t.zipPath)}: ${err.message}`);
      failed++;
    } finally {
      // Remove raw extracted image immediately to avoid filling disk
      try { fs.unlinkSync(rawFile); } catch {}
    }
  }

  const rawMB = (totalRaw / 1024 / 1024).toFixed(2);
  const webpMB = (totalWebp / 1024 / 1024).toFixed(2);
  const pct = totalRaw > 0 ? ((1 - totalWebp / totalRaw) * 100).toFixed(1) : '0';
  console.log(`converted=${converted} failed=${failed}`);
  console.log(`size: ${rawMB} MB raw -> ${webpMB} MB webp (-${pct}% reduction)`);
}

main();
