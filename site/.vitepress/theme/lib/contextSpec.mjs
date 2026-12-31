// Nhận diện ngữ cảnh chuyên khoa từ nội dung mục từ (EN + VI).
// Heuristic offline: khớp từ khóa chuyên ngành trong hw/vi/en/viBody.
// Không cần dữ liệu mới — chạy trực tiếp trên entries.json hiện có.

export const SPECIALTIES = [
  { id: 'cardio', vi: 'Tim mạch', en: 'Cardiology', keys: ['cardiac', 'heart', 'aort', 'arter', 'venous', 'vein', 'coronary', 'myocard', 'pericard', 'valvular', 'hypertens', 'tim', 'động mạch', 'tĩnh mạch', 'cơ tim', 'van tim', 'huyết áp'] },
  { id: 'neuro', vi: 'Thần kinh', en: 'Neurology', keys: ['neur', 'brain', 'cerebr', 'spinal cord', 'mening', 'epilep', 'seizure', 'parkinson', 'alzheimer', 'aphasia', 'não', 'tủy sống', 'màng não', 'động kinh', 'co giật'] },
  { id: 'resp', vi: 'Hô hấp', en: 'Respiratory', keys: ['pulmon', 'lung', 'bronch', 'alveol', 'pneumon', 'asthma', 'dyspnea', 'phổi', 'phế quản', 'phế nang', 'viêm phổi', 'hen', 'khó thở'] },
  { id: 'digest', vi: 'Tiêu hóa', en: 'Gastroenterology', keys: ['gastr', 'hepat', 'liver', 'intestin', 'colon', 'rectal', 'pancrea', 'bili', 'dạ dày', 'gan', 'ruột', 'đại tràng', 'trực tràng', 'tụy', 'mật'] },
  { id: 'renal', vi: 'Thận–Tiết niệu', en: 'Nephrology–Urology', keys: ['renal', 'kidney', 'nephr', 'ureter', 'bladder', 'urethr', 'prostat', 'thận', 'niệu quản', 'bàng quang', 'niệu đạo', 'tiền liệt tuyến'] },
  { id: 'obgyn', vi: 'Sản–Phụ khoa', en: 'Obstetrics–Gynecology', keys: ['uter', 'ovari', 'placent', 'pregnan', 'fetus', 'fetal', 'gestation', 'obstet', 'tử cung', 'buồng trứng', 'nhau thai', 'thai', 'sản khoa'] },
  { id: 'peds', vi: 'Nhi khoa', en: 'Pediatrics', keys: ['pediatr', 'neonat', 'infant', 'newborn', 'fetus', 'trẻ sơ sinh', 'trẻ em', 'nhi '] },
  { id: 'onc', vi: 'Ung thư', en: 'Oncology', keys: ['cancer', 'tumor', 'tumour', 'carcinoma', 'sarcoma', 'oncolog', 'metasta', 'chemotherap', 'ung thư', 'u ', 'di căn', 'hóa trị'] },
  { id: 'infect', vi: 'Truyền nhiễm', en: 'Infectious disease', keys: ['infect', 'virus', 'bacteri', 'fungal', 'parasit', 'sepsis', 'vaccine', 'nhiễm trùng', 'vi rút', 'vi khuẩn', 'nấm', 'ký sinh', 'nhiễm khuẩn huyết'] },
  { id: 'endo', vi: 'Nội tiết', en: 'Endocrinology', keys: ['diabet', 'thyroid', 'hormon', 'insulin', 'adrenal', 'pituitary', 'đái tháo đường', 'tuyến giáp', 'nội tiết', 'tuyến yên'] },
  { id: 'msc', vi: 'Cơ–Xương–Khớp', en: 'Musculoskeletal', keys: ['muscle', 'bone', 'fracture', 'joint', 'arthritis', 'tendon', 'ligament', 'cơ ', 'xương', 'gãy xương', 'khớp', 'viêm khớp', 'gân', 'dây chằng'] },
  { id: 'derm', vi: 'Da liễu', en: 'Dermatology', keys: ['skin', 'dermat', 'eczema', 'psorias', 'rash', 'da ', 'viêm da', 'vảy nến', 'phát ban'] },
  { id: 'oph', vi: 'Mắt', en: 'Ophthalmology', keys: ['ophthal', 'ocular', 'retin', 'cornea', 'cataract', 'glaucoma', 'mắt', 'võng mạc', 'giác mạc', 'đục thủy tinh thể', 'glôcôm'] },
  { id: 'ent', vi: 'Tai–Mũi–Họng', en: 'ENT', keys: ['otitis', 'nasal', 'sinus', 'pharynx', 'larynx', 'tai', 'mũi', 'xoang', 'họng', 'thanh quản'] },
  { id: 'psych', vi: 'Tâm thần', en: 'Psychiatry', keys: ['psych', 'depress', 'anxiet', 'schizophren', 'delusion', 'tâm thần', 'trầm cảm', 'lo âu', 'hoang tưởng'] },
  { id: 'hem', vi: 'Huyết học', en: 'Hematology', keys: ['blood', 'anemia', 'hemogl', 'platelet', 'leukem', 'lymphoma', 'máu', 'thiếu máu', 'huyết sắc tố', 'tiểu cầu'] },
  { id: 'pharm', vi: 'Dược lý', en: 'Pharmacology', keys: ['drug', 'dose', 'tablet', 'inject', 'vaccine', 'antibiotic', 'thuốc', 'liều', 'tiêm', 'kháng sinh'] },
  { id: 'surg', vi: 'Ngoại khoa', en: 'Surgery', keys: ['surg', 'incision', 'suture', 'transplant', 'anesthes', 'phẫu thuật', 'rạch', 'khâu', 'ghép', 'gây mê'] },
];

function textOf(e) {
  return [e.hw, e.vi, stripHtml(e.en), stripHtml(e.viBody)].join('\n').toLowerCase();
}

function stripHtml(s) {
  return String(s || '').replace(/<[^>]+>/g, ' ');
}

// Trả về danh sách chuyên khoa phù hợp, kèm điểm khớp để sắp xếp.
export function detectSpecialties(e, limit = 3) {
  if (!e) return [];
  const t = textOf(e);
  const out = [];
  for (const s of SPECIALTIES) {
    let score = 0;
    const hits = [];
    for (const k of s.keys) {
      if (k && t.includes(k.toLowerCase())) { score += k.length > 6 ? 2 : 1; hits.push(k); }
    }
    if (score > 0) out.push({ spec: s, score, hits: hits.slice(0, 5) });
  }
  out.sort((a, b) => b.score - a.score);
  return out.slice(0, limit);
}

export function specialtyById(id) {
  return SPECIALTIES.find((s) => s.id === id) || null;
}

// Lọc danh sách mục từ theo một chuyên khoa (dùng cho bộ lọc ngữ cảnh).
export function filterBySpecialty(entries, specId) {
  if (!specId) return entries;
  return entries.filter((e) => detectSpecialties(e, 1).some((d) => d.spec.id === specId));
}

export function contextHint(entry) {
  const ds = detectSpecialties(entry, 2);
  if (!ds.length) return '';
  return ds.map((d) => d.spec.vi).join(' · ');
}
