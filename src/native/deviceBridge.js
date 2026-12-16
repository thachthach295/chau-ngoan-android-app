import { Capacitor, registerPlugin } from '@capacitor/core';
import { Camera, CameraResultType, CameraSource, CameraDirection } from '@capacitor/camera';

/**
 * Cầu nối thiết bị Android Native (Capacitor 7) & dự phòng trình duyệt Web:
 * - Camera sau & Thư viện ảnh (@capacitor/camera)
 * - Đọc giọng nói tiếng Việt chậm rãi (Android TextToSpeech native qua ElderlyVoicePlugin)
 * - Ghi âm giọng nói (.m4a gửi Gemini Audio) & Nhận diện giọng nói tiếng Việt (Android SpeechRecognizer)
 */

const ElderlyVoice = registerPlugin('ElderlyVoice');

export function isNativeAndroid() {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export function cleanTextForSpeech(raw = '') {
  return String(raw)
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\*\*/g, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    .replace(/[•👉⚠️🛑📘🌤️💚💡🎙️📷🎉✅📰]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Chụp ảnh bằng camera sau hoặc chọn ảnh từ thư viện điện thoại Android.
 */
export async function pickOrCapturePhoto(source = 'prompt') {
  if (isNativeAndroid()) {
    const capSource =
      source === 'camera'
        ? CameraSource.Camera
        : source === 'gallery'
        ? CameraSource.Photos
        : CameraSource.Prompt;

    const photo = await Camera.getPhoto({
      quality: 85,
      width: 1440,
      allowEditing: false,
      resultType: CameraResultType.Base64,
      source: capSource,
      direction: CameraDirection.Rear,
      promptLabelHeader: 'Gửi ảnh cho Cháu Ngoan',
      promptLabelPhoto: 'Chọn ảnh có sẵn',
      promptLabelPicture: 'Chụp ảnh mới',
      promptLabelCancel: 'Hủy',
    });
    const format = (photo.format || 'jpeg').toLowerCase();
    const mimeType = format === 'png' ? 'image/png' : format === 'webp' ? 'image/webp' : 'image/jpeg';
    return {
      base64: photo.base64String,
      mimeType,
      dataUrl: `data:${mimeType};base64,${photo.base64String}`,
    };
  }
  return null;
}

/**
 * Đọc câu trả lời bằng giọng tiếng Việt chậm rãi, rõ chữ.
 */
export async function speakVietnamese(text, { onStart, onEnd } = {}) {
  const cleaned = cleanTextForSpeech(text);
  if (!cleaned) return;

  if (isNativeAndroid()) {
    try {
      if (onStart) onStart();
      await ElderlyVoice.speak({ text: cleaned, rate: 0.85 });
      if (onEnd) onEnd();
      return;
    } catch (err) {
      if (onEnd) onEnd();
      throw err;
    }
  }

  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(cleaned);
    utter.lang = 'vi-VN';
    utter.rate = 0.88;
    const voices = window.speechSynthesis.getVoices() || [];
    const vi = voices.find((v) => /vi/i.test(v.lang));
    if (vi) utter.voice = vi;
    if (onStart) onStart();
    utter.onend = () => onEnd && onEnd();
    utter.onerror = () => onEnd && onEnd();
    window.speechSynthesis.speak(utter);
  }
}

export async function stopSpeakingVietnamese() {
  if (isNativeAndroid()) {
    try {
      await ElderlyVoice.stopSpeaking();
    } catch {
      // ignore
    }
  }
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

/**
 * Ghi âm Native Android (.m4a AAC) để gửi thẳng cho Gemini Audio.
 */
export async function startNativeAudioRecording() {
  return ElderlyVoice.startRecording();
}

export async function stopNativeAudioRecording(cancel = false) {
  return ElderlyVoice.stopRecording({ cancel });
}

/**
 * Nhận diện giọng nói tiếng Việt Native Android (chạy ngay không cần Gemini API Key).
 */
export async function startNativeSpeechRecognition() {
  return ElderlyVoice.recognizeSpeechOnce({ language: 'vi-VN' });
}

export async function stopNativeSpeechRecognition() {
  try {
    await ElderlyVoice.cancelSpeechRecognition();
  } catch {
    // ignore
  }
}
