// Web Speech API pronunciation helper (no MP3 assets, no backend).
// Offline-capable: uses the browser/OS voices installed on the device.
// Build-time `say` text is already normalized, so a click maps to exactly one speak() call.

export function isSpeechSupported() {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

let cachedVoice = null;
let cachedVoiceLang = '';
let voicesHooked = false;

function scoreVoice(v, targetLang) {
  const lang = String(v.lang || '').toLowerCase();
  const name = String(v.name || '').toLowerCase();
  if (lang !== targetLang) return -1;
  let score = 1;
  if (/natural|neural/.test(name)) score += 40;
  if (/enhanced|premium/.test(name)) score += 35;
  if (/google/.test(name)) score += 25;
  if (/samantha|ava|aria|jenny|allison|daniel|serena|guy|sonia|libby|maisie/.test(name)) score += 15;
  if (v.default) score += 5;
  return score;
}

function pickVoice(targetLang) {
  if (cachedVoice && cachedVoiceLang === targetLang) return cachedVoice;
  let best = null;
  let bestScore = -1;
  try {
    for (const v of window.speechSynthesis.getVoices() || []) {
      const s = scoreVoice(v, targetLang);
      if (s > bestScore) {
        bestScore = s;
        best = v;
      }
    }
  } catch {
    best = null;
  }
  if (best) {
    cachedVoice = best;
    cachedVoiceLang = targetLang;
  }
  return best;
}

function ensureVoicesHooked() {
  if (voicesHooked || !isSpeechSupported()) return;
  voicesHooked = true;
  try {
    window.speechSynthesis.addEventListener?.('voiceschanged', () => {
      cachedVoice = null;
      cachedVoiceLang = '';
    });
  } catch {
    // ignore
  }
}

export function stopSpeech() {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

export function speakTerm(rawText, { lang = 'en-US', rate = 0.95, onEnd, onError } = {}) {
  if (!isSpeechSupported()) {
    onError?.(new Error('speechSynthesis not supported'));
    return false;
  }
  // Light guard only: entries carry a pre-normalized `say`; sample titles from the guide may not.
  const text = String(rawText || '')
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return false;

  ensureVoicesHooked();
  stopSpeech(); // flush the queue so rapid taps never stack on iOS/Android

  const utter = new window.SpeechSynthesisUtterance(text);
  utter.lang = lang;
  utter.rate = rate;
  const voice = pickVoice(lang);
  if (voice) utter.voice = voice;
  utter.onend = () => onEnd?.();
  utter.onerror = (ev) => onError?.(ev);

  try {
    window.speechSynthesis.speak(utter);
    return true;
  } catch (err) {
    onError?.(err);
    return false;
  }
}
