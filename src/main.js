import './styles.css';
import {
  buildWelcomeResponse,
  processTextMessage,
  processImageBase64,
  processAudioBase64,
} from './engine/orchestrator.js';
import {
  getSettings,
  updateSettings,
  resetSession,
} from './engine/localStore.js';
import {
  isNativeAndroid,
  pickOrCapturePhoto,
  speakVietnamese,
  stopSpeakingVietnamese,
  startNativeAudioRecording,
  stopNativeAudioRecording,
  startNativeSpeechRecognition,
  stopNativeSpeechRecognition,
} from './native/deviceBridge.js';
import { getVisualGuide } from './ui/visualGuides.js';
import { annotatePhotoWithBox } from './ui/photoAnnotator.js';

let pendingPhoto = null;
let activeTtsBtn = null;
let isVoiceActive = false;
let activeVoiceKind = null;
let voiceTimer = null;
let voiceSeconds = 0;
let webMediaRecorder = null;
let webMediaStream = null;
let webAudioChunks = [];
let webSpeechRec = null;
let webCancelFlag = false;

const chatMessages = document.getElementById('chat-messages');
const chatForm = document.getElementById('chat-form');
const chatInput = document.getElementById('chat-input');
const btnPhoto = document.getElementById('btn-photo');
const fallbackPhotoInput = document.getElementById('fallback-photo-input');
const btnMic = document.getElementById('btn-mic');
const imagePreviewBar = document.getElementById('image-preview-bar');
const previewImg = document.getElementById('preview-img');
const btnClearPreview = document.getElementById('btn-clear-preview');
const voiceBar = document.getElementById('voice-bar');
const voiceTitle = document.getElementById('voice-title');
const voiceSub = document.getElementById('voice-sub');
const btnVoiceStop = document.getElementById('btn-voice-stop');
const btnVoiceCancel = document.getElementById('btn-voice-cancel');

// Settings modal (dành cho con cháu)
const settingsModal = document.getElementById('settings-modal');
const btnOpenSettings = document.getElementById('btn-open-settings');
const btnCloseSettings = document.getElementById('btn-close-settings');
const btnSaveSettings = document.getElementById('btn-save-settings');
const btnResetChat = document.getElementById('btn-reset-chat');
const savedToast = document.getElementById('saved-toast');

// Hộp phóng to hình ảnh toàn màn hình
const zoomModal = document.getElementById('zoom-modal');
const zoomImg = document.getElementById('zoom-img');
const zoomCaption = document.getElementById('zoom-caption');
const btnCloseZoom = document.getElementById('btn-close-zoom');

function openZoomModal(src, caption = '') {
  zoomImg.src = src;
  zoomCaption.textContent = caption;
  zoomModal.classList.remove('hidden');
}

function closeZoomModal() {
  zoomModal.classList.add('hidden');
  zoomImg.src = '';
}

btnCloseZoom.addEventListener('click', closeZoomModal);
zoomModal.addEventListener('click', (e) => {
  if (e.target === zoomModal) closeZoomModal();
});

function applyFontSetting() {
  const s = getSettings();
  document.body.dataset.fontSize = s.fontSize || 'large';
}

// ==================== ĐỌC GIỌNG NÓI CHẬM RÃI ====================
async function stopCurrentTts() {
  await stopSpeakingVietnamese();
  if (activeTtsBtn) {
    activeTtsBtn.classList.remove('speaking');
    activeTtsBtn.textContent = '🔊 Nghe đọc';
    activeTtsBtn = null;
  }
}

async function toggleTts(text, btn) {
  if (activeTtsBtn === btn) {
    await stopCurrentTts();
    return;
  }
  await stopCurrentTts();
  activeTtsBtn = btn;
  btn.classList.add('speaking');
  btn.textContent = '⏹️ Dừng';

  try {
    await speakVietnamese(text, {
      onEnd: () => {
        if (activeTtsBtn === btn) {
          btn.classList.remove('speaking');
          btn.textContent = '🔊 Nghe đọc';
          activeTtsBtn = null;
        }
      },
    });
  } catch {
    btn.classList.remove('speaking');
    btn.textContent = '🔊 Nghe đọc';
    activeTtsBtn = null;
  }
}

// ==================== HIỂN THỊ TIN NHẮN (KHÔNG ĐỀ XUẤT CÂU HỎI) ====================
function timeNow() {
  return new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

function scrollToBottom() {
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function addUserBubble({ text = '', imageUrl = null, isVoice = false }) {
  const row = document.createElement('div');
  row.className = 'msg-row user';

  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble';
  if (imageUrl) {
    const img = document.createElement('img');
    img.src = imageUrl;
    img.className = 'msg-photo';
    img.alt = 'Ảnh bác gửi';
    bubble.appendChild(img);
  }
  const content = document.createElement('div');
  content.textContent = isVoice ? `🎙️ ${text || 'Tin nhắn thoại'}` : text || '📷 Đã gửi ảnh';
  bubble.appendChild(content);

  const tm = document.createElement('div');
  tm.className = 'msg-time';
  tm.textContent = timeNow();

  row.appendChild(bubble);
  row.appendChild(tm);
  chatMessages.appendChild(row);
  scrollToBottom();
}

function addTyping(label = 'Cháu đang tìm thông tin chính xác...') {
  removeTyping();
  const row = document.createElement('div');
  row.className = 'msg-row bot';
  row.id = 'typing-row';

  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble';
  bubble.style.fontStyle = 'italic';
  bubble.style.color = '#4b5563';
  bubble.textContent = label;

  row.appendChild(bubble);
  chatMessages.appendChild(row);
  scrollToBottom();
}

function removeTyping() {
  const el = document.getElementById('typing-row');
  if (el) el.remove();
}

function renderFormattedText(container, rawText = '') {
  const parts = String(rawText).split(/(\*\*[^*]+\*\*)/g);
  parts.forEach((part) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      const strong = document.createElement('strong');
      strong.textContent = part.slice(2, -2);
      container.appendChild(strong);
    } else if (part) {
      container.appendChild(document.createTextNode(part));
    }
  });
}

function addBotBubble(data) {
  removeTyping();
  const row = document.createElement('div');
  row.className = `msg-row bot${data.badge?.level === 'danger' ? ' danger' : ''}`;

  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble';

  // 1. Ảnh bác vừa chụp đã được KHOANH ĐỎ + MŨI TÊN CHỈ THẲNG VÀO NÚT
  if (data.annotatedPhotoUrl) {
    const wrap = document.createElement('div');
    wrap.className = 'visual-card-wrap';
    const img = document.createElement('img');
    img.src = data.annotatedPhotoUrl;
    img.alt = 'Ảnh đã khoanh đỏ nút cần bấm';
    img.className = 'annotated-photo-img';
    const hint = document.createElement('div');
    hint.className = 'visual-zoom-hint';
    hint.textContent = '🔍 Chạm vào ảnh để phóng to';
    wrap.appendChild(img);
    wrap.appendChild(hint);
    wrap.addEventListener('click', () => openZoomModal(data.annotatedPhotoUrl, data.annotation?.label || 'Chỗ cháu khoanh đỏ'));
    bubble.appendChild(wrap);
  } else if (data.visualId) {
    // 2. Hình minh họa trực quan có vòng tròn đỏ & mũi tên đỏ chỉ nút bấm
    const guide = getVisualGuide(data.visualId);
    if (guide) {
      const svgDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(guide.svg)}`;
      const wrap = document.createElement('div');
      wrap.className = 'visual-card-wrap';
      const img = document.createElement('img');
      img.src = svgDataUrl;
      img.alt = guide.caption;
      img.className = 'visual-card-img';
      const hint = document.createElement('div');
      hint.className = 'visual-zoom-hint';
      hint.textContent = '🔍 Chạm vào hình để phóng to';
      wrap.appendChild(img);
      wrap.appendChild(hint);
      wrap.addEventListener('click', () => openZoomModal(svgDataUrl, guide.caption));
      bubble.appendChild(wrap);
    }
  }

  const textEl = document.createElement('div');
  renderFormattedText(textEl, data.reply || '');
  bubble.appendChild(textEl);

  // Chỉ hiển thị nguồn báo chí / cơ quan uy tín thật gọn gàng ở cuối tin nhắn
  if (Array.isArray(data.sources) && data.sources.length > 0) {
    const srcWrap = document.createElement('div');
    srcWrap.className = 'msg-sources';
    const label = document.createElement('div');
    label.textContent = 'Nguồn tham khảo:';
    srcWrap.appendChild(label);

    data.sources.slice(0, 3).forEach((src) => {
      if (src.url) {
        const a = document.createElement('a');
        a.href = src.url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = src.title || src.url;
        srcWrap.appendChild(a);
      } else if (src.title) {
        const span = document.createElement('div');
        span.textContent = src.title;
        srcWrap.appendChild(span);
      }
    });
    bubble.appendChild(srcWrap);
  }

  const footer = document.createElement('div');
  footer.className = 'msg-footer';

  const ttsBtn = document.createElement('button');
  ttsBtn.type = 'button';
  ttsBtn.className = 'tts-btn';
  ttsBtn.textContent = '🔊 Nghe đọc';
  ttsBtn.addEventListener('click', () => toggleTts(data.reply || '', ttsBtn));
  footer.appendChild(ttsBtn);

  bubble.appendChild(footer);
  row.appendChild(bubble);

  const tm = document.createElement('div');
  tm.className = 'msg-time';
  tm.textContent = timeNow();
  row.appendChild(tm);

  chatMessages.appendChild(row);
  scrollToBottom();

  if (getSettings().autoTts && data.reply) {
    toggleTts(data.reply, ttsBtn);
  }
}

// ==================== GỬI TIN NHẮN & ẢNH ====================
async function handleSendText(text, { fromVoice = false } = {}) {
  const clean = String(text || '').trim();
  if (!clean) return;
  await stopCurrentTts();
  addUserBubble({ text: clean, isVoice: fromVoice });
  chatInput.value = '';
  autoResizeInput();
  addTyping();
  const res = await processTextMessage(clean, { inputType: fromVoice ? 'audio' : 'text' });
  addBotBubble(res);
}

async function handleSendPhoto(photo, caption = '') {
  await stopCurrentTts();
  addUserBubble({ text: caption || 'Cháu xem giúp bác ảnh này với', imageUrl: photo.dataUrl });
  clearPendingPhoto();
  chatInput.value = '';
  autoResizeInput();
  addTyping('Cháu đang xem kỹ ảnh để khoanh đỏ nút giúp bác...');
  const res = await processImageBase64({
    base64: photo.base64,
    mimeType: photo.mimeType,
    caption,
  });

  if (res.annotation?.box2d) {
    const annotatedUrl = await annotatePhotoWithBox(
      photo.dataUrl,
      res.annotation.box2d,
      res.annotation.label || 'Bấm vào đây'
    );
    if (annotatedUrl) {
      res.annotatedPhotoUrl = annotatedUrl;
    }
  }

  addBotBubble(res);
}

chatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const caption = chatInput.value.trim();
  if (pendingPhoto) {
    handleSendPhoto(pendingPhoto, caption);
  } else if (caption) {
    handleSendText(caption);
  }
});

function autoResizeInput() {
  chatInput.style.height = 'auto';
  chatInput.style.height = `${Math.min(chatInput.scrollHeight, 110)}px`;
}

chatInput.addEventListener('input', autoResizeInput);
chatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    chatForm.requestSubmit();
  }
});

// ==================== CHỤP / CHỌN ẢNH ====================
function setPendingPhoto(photo) {
  pendingPhoto = photo;
  previewImg.src = photo.dataUrl;
  imagePreviewBar.classList.remove('hidden');
}

function clearPendingPhoto() {
  pendingPhoto = null;
  previewImg.src = '';
  imagePreviewBar.classList.add('hidden');
  fallbackPhotoInput.value = '';
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      resolve({ base64, mimeType: file.type || 'image/jpeg', dataUrl });
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

btnPhoto.addEventListener('click', async () => {
  if (isNativeAndroid()) {
    try {
      const photo = await pickOrCapturePhoto('prompt');
      if (photo) setPendingPhoto(photo);
    } catch {
      // user canceled
    }
  } else {
    fallbackPhotoInput.click();
  }
});

fallbackPhotoInput.addEventListener('change', async (e) => {
  const f = e.target.files?.[0];
  if (f) setPendingPhoto(await fileToBase64(f));
});

btnClearPreview.addEventListener('click', clearPendingPhoto);

// ==================== GIỌNG NÓI (MIC) ====================
function setVoiceUi(active, title = '', sub = '') {
  isVoiceActive = active;
  btnMic.classList.toggle('active', active);
  voiceBar.classList.toggle('hidden', !active);
  if (title) voiceTitle.textContent = title;
  if (sub) voiceSub.textContent = sub;
}

async function startVoice() {
  await stopCurrentTts();
  const s = getSettings();
  const wantRecord = s.micMode === 'record' || (s.micMode === 'auto' && Boolean(s.geminiApiKey));

  if (isNativeAndroid()) {
    if (wantRecord) {
      try {
        await startNativeAudioRecording();
        activeVoiceKind = 'native-record';
        voiceSeconds = 0;
        setVoiceUi(true, 'Đang nghe bác nói (0 giây)...', 'Nói xong bấm "Gửi"');
        voiceTimer = setInterval(() => {
          voiceSeconds += 1;
          voiceTitle.textContent = `Đang nghe bác nói (${voiceSeconds} giây)...`;
        }, 1000);
      } catch {
        addBotBubble({
          reply: 'Bác bấm "Cho phép" quyền Micro để nói chuyện với cháu nhé!',
          badge: { level: 'honest', label: 'Cần quyền Micro' },
        });
      }
    } else {
      try {
        activeVoiceKind = 'native-speech';
        setVoiceUi(true, 'Đang nghe bác nói...', 'Bác cứ nói bình thường ạ');
        const result = await startNativeSpeechRecognition();
        setVoiceUi(false);
        activeVoiceKind = null;
        if (result?.text && result.text.trim().length >= 2) {
          handleSendText(result.text.trim(), { fromVoice: true });
        } else {
          addBotBubble({
            reply: 'Cháu chưa nghe rõ tiếng bác nói vừa rồi ạ. Bác để máy gần hơn rồi bấm nút micro nói lại giúp cháu nhé!',
            badge: { level: 'honest', label: 'Chưa nghe rõ' },
          });
        }
      } catch {
        setVoiceUi(false);
        activeVoiceKind = null;
      }
    }
    return;
  }

  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!wantRecord && SpeechRec) {
    webCancelFlag = false;
    activeVoiceKind = 'web-speech';
    let transcript = '';
    const rec = new SpeechRec();
    rec.lang = 'vi-VN';
    rec.interimResults = true;
    rec.continuous = true;
    webSpeechRec = rec;
    setVoiceUi(true, 'Đang nghe bác nói...', 'Nói xong bấm "Gửi"');

    rec.onresult = (ev) => {
      transcript = '';
      for (let i = 0; i < ev.results.length; i += 1) {
        transcript += ev.results[i][0].transcript + ' ';
      }
      voiceSub.textContent = transcript.trim() || 'Đang nghe...';
    };
    rec.onend = () => {
      setVoiceUi(false);
      activeVoiceKind = null;
      webSpeechRec = null;
      if (!webCancelFlag && transcript.trim().length >= 2) {
        handleSendText(transcript.trim(), { fromVoice: true });
      }
    };
    rec.start();
    return;
  }

  if (navigator.mediaDevices?.getUserMedia && window.MediaRecorder) {
    try {
      webCancelFlag = false;
      webAudioChunks = [];
      webMediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      webMediaRecorder = new MediaRecorder(webMediaStream);
      activeVoiceKind = 'web-record';
      voiceSeconds = 0;

      webMediaRecorder.ondataavailable = (ev) => {
        if (ev.data?.size > 0) webAudioChunks.push(ev.data);
      };
      webMediaRecorder.onstop = async () => {
        clearInterval(voiceTimer);
        if (webMediaStream) webMediaStream.getTracks().forEach((t) => t.stop());
        setVoiceUi(false);
        activeVoiceKind = null;
        if (webCancelFlag) return;
        const blob = new Blob(webAudioChunks, { type: webMediaRecorder.mimeType || 'audio/webm' });
        const encoded = await fileToBase64(blob);
        addUserBubble({ text: 'Tin nhắn thoại', isVoice: true });
        addTyping('Cháu đang nghe lời bác nói...');
        const res = await processAudioBase64({ base64: encoded.base64, mimeType: blob.type || 'audio/webm' });
        addBotBubble(res);
      };

      webMediaRecorder.start();
      setVoiceUi(true, 'Đang ghi âm (0 giây)...', 'Nói xong bấm "Gửi"');
      voiceTimer = setInterval(() => {
        voiceSeconds += 1;
        voiceTitle.textContent = `Đang ghi âm (${voiceSeconds} giây)...`;
      }, 1000);
    } catch {
      setVoiceUi(false);
    }
  }
}

async function stopVoice(cancel = false) {
  clearInterval(voiceTimer);
  if (activeVoiceKind === 'native-record') {
    setVoiceUi(false);
    activeVoiceKind = null;
    try {
      const res = await stopNativeAudioRecording(cancel);
      if (!cancel && res?.base64) {
        addUserBubble({ text: 'Tin nhắn thoại', isVoice: true });
        addTyping('Cháu đang nghe lời bác nói...');
        const reply = await processAudioBase64({ base64: res.base64, mimeType: res.mimeType || 'audio/mp4' });
        addBotBubble(reply);
      }
    } catch {
      // ignore
    }
    return;
  }

  if (activeVoiceKind === 'native-speech') {
    await stopNativeSpeechRecognition();
    setVoiceUi(false);
    activeVoiceKind = null;
    return;
  }

  if (activeVoiceKind === 'web-speech' && webSpeechRec) {
    webCancelFlag = cancel;
    webSpeechRec.stop();
    return;
  }

  if (activeVoiceKind === 'web-record' && webMediaRecorder) {
    webCancelFlag = cancel;
    webMediaRecorder.stop();
  }
}

btnMic.addEventListener('click', () => (isVoiceActive ? stopVoice(false) : startVoice()));
btnVoiceStop.addEventListener('click', () => stopVoice(false));
btnVoiceCancel.addEventListener('click', () => stopVoice(true));

// ==================== CÀI ĐẶT ẨN (CON CHÁU) ====================
function openSettings() {
  const s = getSettings();
  document.getElementById('set-font').value = s.fontSize || 'large';
  document.getElementById('set-honorific').value = s.honorific || 'bác';
  document.getElementById('set-auto-tts').checked = Boolean(s.autoTts);
  document.getElementById('set-mic-mode').value = s.micMode || 'auto';
  document.getElementById('set-api-key').value = s.geminiApiKey || '';
  savedToast.classList.add('hidden');
  settingsModal.classList.remove('hidden');
}

function closeSettings() {
  settingsModal.classList.add('hidden');
}

btnOpenSettings.addEventListener('click', openSettings);
btnCloseSettings.addEventListener('click', closeSettings);
settingsModal.addEventListener('click', (e) => {
  if (e.target === settingsModal) closeSettings();
});

btnSaveSettings.addEventListener('click', () => {
  updateSettings({
    fontSize: document.getElementById('set-font').value,
    honorific: document.getElementById('set-honorific').value,
    autoTts: document.getElementById('set-auto-tts').checked,
    micMode: document.getElementById('set-mic-mode').value,
    geminiApiKey: document.getElementById('set-api-key').value.trim(),
  });
  applyFontSetting();
  savedToast.classList.remove('hidden');
  setTimeout(closeSettings, 800);
});

btnResetChat.addEventListener('click', async () => {
  await stopCurrentTts();
  resetSession();
  chatMessages.innerHTML = '';
  addBotBubble(buildWelcomeResponse(getSettings().honorific));
  closeSettings();
});

// ==================== KHỞI TẠO ====================
applyFontSetting();
addBotBubble(buildWelcomeResponse(getSettings().honorific));
