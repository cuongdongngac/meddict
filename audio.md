# eAudio.md — Chuyển đổi phát âm từ MP3 sang Web Speech API

## 1. Mục tiêu
Thay thế toàn bộ cơ chế phát âm thanh từ tệp `.mp3` tĩnh sang **Web Speech API (`window.speechSynthesis`)** để giảm dung lượng bản build, tránh giới hạn số lượng tệp trên nền tảng deploy (Vercel/Cloudflare Pages) và hỗ trợ phát âm trực tiếp trên mọi thiết bị (Web & Mobile PWA).

## 2. Yêu cầu kỹ thuật

### 2.1. Logic phát âm (`speakWord`)
Tạo hoặc cập nhật hàm/composable xử lý phát âm tiếng Anh với các tiêu chí:
- **Chỉ phát âm từ tiếng Anh** (headword/term tiếng Anh, không phát âm nghĩa tiếng Việt).
- **An toàn SSR (VitePress):** Luôn kiểm tra `typeof window !== 'undefined' && 'speechSynthesis' in window` trước khi thực thi.
- **Chống kẹt hàng đợi trên Mobile PWA (iOS/Android):** Gọi `window.speechSynthesis.cancel()` ngay trước khi gọi `.speak()`.
- **Cấu hình giọng đọc:**
  - `utterance.lang = 'en-US'` (hoặc `'en-GB'` nếu mục từ có phân biệt).
  - `utterance.rate = 0.95`
  - Ưu tiên chọn voice có `lang === 'en-US'` (ưu tiên `localService === true`), fallback sang `voice.lang.startsWith('en')` để tránh trình duyệt tự dùng giọng tiếng Việt mặc định của thiết bị.
- **Trạng thái UI:** Quản lý biến reactive `isSpeaking` (`onstart`, `onend`, `onerror`) để hiển thị hiệu ứng nút loa đang phát.

### 2.2. Giao diện nút loa (Speaker Button)
- Đặt nút loa ngay cạnh từ vựng tiếng Anh.
- Chỉ hiển thị nút loa khi trình duyệt hỗ trợ `speechSynthesis` (tránh nút chết trên thiết bị không hỗ trợ).
- Kích hoạt phát âm trực tiếp trong sự kiện `@click` của người dùng (không bọc qua `async/await` hay `setTimeout` để đảm bảo hoạt động trên iOS Safari).
- Kích thước vùng chạm tối thiểu `28px x 28px` để dễ thao tác trên điện thoại.

### 2.3. Dọn dẹp tài nguyên cũ
- Xóa các đoạn code khởi tạo `new Audio(...)` hoặc fetch đường dẫn `.mp3`.
- Kiểm tra và loại bỏ các tệp `.mp3` trong thư mục `public/` (hoặc thư mục chứa audio tĩnh) nếu không còn sử dụng.
- Cập nhật cấu hình PWA / Workbox (nếu có trong `.vitepress/config.*`): xóa rule cache liên quan đến `*.mp3`.

## 3. Code mẫu tham khảo

```ts
// docs/.vitepress/theme/composables/useSpeak.ts
import { ref, onMounted } from 'vue'

export function useSpeak() {
  const isSupported = ref(false)
  const isSpeaking = ref(false)

  onMounted(() => {
    isSupported.value = typeof window !== 'undefined' && 'speechSynthesis' in window
  })

  const speak = (word: string, lang: 'en-US' | 'en-GB' = 'en-US') => {
    if (!isSupported.value || !word?.trim()) return

    const synth = window.speechSynthesis
    synth.cancel()

    const utterance = new SpeechSynthesisUtterance(word.trim())
    utterance.lang = lang
    utterance.rate = 0.95

    const voices = synth.getVoices()
    const voice =
      voices.find((v) => v.lang === lang && v.localService) ||
      voices.find((v) => v.lang === lang) ||
      voices.find((v) => v.lang.startsWith('en'))

    if (voice) utterance.voice = voice

    utterance.onstart = () => (isSpeaking.value = true)
    utterance.onend = () => (isSpeaking.value = false)
    utterance.onerror = () => (isSpeaking.value = false)

    synth.speak(utterance)
  }

  return { isSupported, isSpeaking, speak }
}
```

## 4. Tiêu chí nghiệm thu (Acceptance Criteria)
1. `npm run build` (hoặc `vitepress build`) thành công, không lỗi SSR (`window is not defined`).
2. Không còn request mạng tải tệp `.mp3` khi bấm nút loa.
3. Nút loa hoạt động mượt trên trình duyệt desktop và PWA mobile (iOS Safari, Android Chrome), bấm liên tiếp nhiều từ không bị treo âm thanh.
4. Ở chế độ tra cứu Việt → Anh, nút loa vẫn đọc đúng từ tiếng Anh tương ứng.
