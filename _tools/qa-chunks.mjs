// Quick quality audit of translated chunk files
import fs from 'node:fs';
import path from 'node:path';
const dir = path.join(process.cwd(), '_work', 'batches');
const files = fs.readdirSync(dir).filter((f) => /^p\d{3}\.vi\.json$/.test(f)).sort();
const VI = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđĐ]/;
let count = 0;
const issues = [];
for (const f of files) {
  const vi = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).entries;
  const src = JSON.parse(fs.readFileSync(path.join(dir, f.replace('.vi.json', '.json')), 'utf8')).entries;
  const sm = new Map(src.map((e) => [e.id, e]));
  for (const e of vi) {
    count++;
    const s = sm.get(e.id);
    if (!s) { issues.push(`${f} ${e.id}: unknown id`); continue; }
    if (e.vi.includes('(') || /[.;:]$/.test(e.vi)) issues.push(`${f} ${e.id}: dirty vi headword: ${e.vi}`);
    if (!e.viMd.startsWith(`**${e.vi}**`)) issues.push(`${f} ${e.id}: viMd does not start with **vi**`);
    if (!VI.test(e.viMd)) issues.push(`${f} ${e.id}: no Vietnamese diacritics`);
    if (e.viMd.length < s.enMd.length * 0.25) issues.push(`${f} ${e.id}: suspiciously short (${e.viMd.length} vs ${s.enMd.length})`);
    if (/\[\[[^\]|]+\]\]/.test(e.viMd)) issues.push(`${f} ${e.id}: xref without label`);
    if (/\*\*(INDICATIONS|CONTRAINDICATIONS|ADVERSE EFFECTS|DOSAGE AND ADMINISTRATION|See also)\b/.test(e.viMd)) issues.push(`${f} ${e.id}: untranslated label`);
    const imgs = (s.enMd.match(/!\[[^\]]*\]\(([^)\s]+)/g) || []).map((m) => m.match(/\(([^)\s]+)/)[1]);
    for (const u of imgs) if (!e.viMd.includes(u)) issues.push(`${f} ${e.id}: missing image ${u}`);
  }
}
console.log(`Audited ${count} entries in ${files.length} files; issues: ${issues.length}`);
for (const x of issues.slice(0, 40)) console.log('  ' + x);
