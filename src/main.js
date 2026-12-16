import './styles.css';
import {
  buildWelcomeResponse,
  processTextMessage,
  processImageBase64,
  processAudioBase64,
} from './engine/orchestrator.js';
import {
  listKnowledgeEntries,
  saveKnowledgeEntry,
  deleteKnowledgeEntry,
} from './engine/knowledgeBase.js';
import {
  getSettings,
  updateSettings,
  resetSession,
  getAuditLogs,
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

const FONT_CYCLE = ['medium', 'large', 'xlarge', 'huge'];

let pendingPhoto = null; // { base64, mimeType, dataUrl }
let activeTtsBtn = null;
let isVoiceActive = false;
let activeVoiceKind = null; // 'native-record' | 'native-speech' | 'web-record' | 'web-speech'
let voiceTimer = null;
let voiceSeconds = 0;
let webMediaRecorder = null;
let webMediaStream = null;
let webAudioChunks = [];
let webSpeechRec = null;
let webCancelFlag = false;
let activeGuideCat = 'all';

// DOM refs
const chatMessages = document.getElementById('chat-messages');
const chatForm = document.getElementById('chat-form');
const chatInput = document.getElementById('chat-input');
const btnMic = document.getElementById('btn-mic');
const btnCamera = document.getElementById('btn-camera');
const btnGallery = document.getElementById('btn-gallery');
const fallbackCamInput = document.getElementById('fallback-camera-input');
const fallbackGalInput = document.getElementById('fallback-gallery-input');
const imagePreviewBar = document.getElementById('image-preview-bar');
const previewImg = document.getElementById('preview-img');
const btnClearPreview = document.getElementById('btn-clear-preview');
const voiceBar = document.getElementById('voice-bar');
const voiceTitle = document.getElementById('voice-title');
const voiceSub = document.getElementById('voice-sub');
const btnVoiceStop = document.getElementById('btn-voice-stop');
const btnVoiceCancel = document.getElementById('btn-voice-cancel');
const btnQuickFont = document.getElementById('btn-quick-font');
const btnReset = document.getElementById('btn-reset');
const headerSub = document.getElementById('header-sub');

// ==================== NAVIGATION ====================
function switchView(name) {
  document.querySelectorAll('.nav-item').forEach((n) => n.classList.toggle('active', n.dataset.view === name));
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${name}`));
  if (name === 'guides') renderGuides();
  if (name === 'settings') renderSettingsAndAudit();
}

document.querySelectorAll('.nav-item').forEach((btn) => {
  btn.addEventListener('click', () => switchView(btn.dataset.view));
});

// ==================== FONT SIZE ====================
function applySettingsToUi() {
  const s = getSettings();
  document.body.dataset.fontSize = s.fontSize || 'large';
  headerSub.textContent = s.geminiApiKey
    ? 'Đã bật tra cứu Google, xem ảnh & giọng nói'
    : 'Chế độ Offline an toàn • Thời tiết thật';
}

btnQuickFont.addEventListener('click', () => {
  const s = getSettings();
  const idx = FONT_CYCLE.indexOf(s.fontSize || 'large');
  const next = FONT_CYCLE[(idx + 1) % FONT_CYCLE.length];
  updateSettings({ fontSize: next });
  applySettingsToUi();
});

// ==================== TTS (ĐỌC CHẬM RÃI) ====================
async function stopCurrentTts() {
  await stopSpeakingVietnamese();
  if (activeTtsBtn) {
    activeTtsBtn.classList.remove('speaking');
    activeTtsBtn.textContent = '🔊 Nghe cháu đọc';
    activeTtsBtn = null;
  }
}

async function handleTtsClick(text, btn) {
  if (activeTtsBtn === btn) {
    await stopCurrentTts();
    return;
  }
  await stopCurrentTts();
  activeTtsBtn = btn;
  btn.classList.add('speaking');
  btn.textContent = '⏹️ Dừng đọc';

  try {
    await speakVietnamese(text, {
      onEnd: () => {
        if (activeTtsBtn === btn) {
          btn.classList.remove('speaking');
          btn.textContent = '🔊 Nghe cháu đọc';
          activeTtsBtn = null;
        }
      },
    });
  } catch {
    btn.classList.remove('speaking');
    btn.textContent = '🔊 Nghe cháu đọc';
    activeTtsBtn = null;
  }
}

// ==================== MESSAGE RENDERING ====================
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
    img.alt = 'Ảnh bác chụp';
    bubble.appendChild(img);
  }
  const p = document.createElement('div');
  p.textContent = isVoice ? `🎙️ ${text || 'Đã gửi tin nhắn thoại...'}` : text || '📷 Đã gửi ảnh';
  bubble.appendChild(p);

  const tm = document.createElement('div');
  tm.className = 'msg-time';
  tm.textContent = timeNow();

  row.appendChild(bubble);
  row.appendChild(tm);
  chatMessages.appendChild(row);
  scrollToBottom();
}

function addTyping(msg = 'Cháu đang kiểm tra kỹ nguồn thông tin, bác chờ một chút nhé...') {
  removeTyping();
  const row = document.createElement('div');
  row.className = 'msg-row bot';
  row.id = 'typing-row';
  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble';
  bubble.style.fontStyle = 'italic';
  bubble.textContent = msg;
  row.appendChild(bubble);
  chatMessages.appendChild(row);
  scrollToBottom();
}

function removeTyping() {
  const el = document.getElementById('typing-row');
  if (el) el.remove();
}

function addBotBubble(data) {
  removeTyping();
  const row = document.createElement('div');
  row.className = 'msg-row bot';

  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble';

  if (data.badge?.label) {
    const pill = document.createElement('div');
    const level = data.badge.level || 'verified';
    pill.className = `verify-pill pill-${level}`;
    const icons = { verified: '🟢', live: '🔵', grounded: '🟣', vision: '🟠', danger: '🔴', honest: '🟡' };
    pill.textContent = `${icons[level] || '🟢'} ${data.badge.label}`;
    bubble.appendChild(pill);
  }

  const content = document.createElement('div');
  content.textContent = data.reply || '';
  bubble.appendChild(content);

  if (Array.isArray(data.sources) && data.sources.length > 0) {
    const box = document.createElement('div');
    box.className = 'sources-box';
    const heading = document.createElement('strong');
    heading.textContent = '📚 Nguồn kiểm chứng uy tín:';
    box.appendChild(heading);

    data.sources.forEach((src) => {
      if (src.url) {
        const a = document.createElement('a');
        a.href = src.url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.className = 'source-link';
        a.textContent = `• ${src.title || src.url}`;
        box.appendChild(a);
      } else {
        const div = document.createElement('div');
        div.textContent = `• ${src.title}`;
        box.appendChild(div);
      }
    });
    bubble.appendChild(box);
  }

  const ttsRow = document.createElement('div');
  ttsRow.className = 'tts-row';
  const ttsBtn = document.createElement('button');
  ttsBtn.type = 'button';
  ttsBtn.className = 'tts-btn';
  ttsBtn.textContent = '🔊 Nghe cháu đọc';
  ttsBtn.addEventListener('click', () => handleTtsClick(data.reply || '', ttsBtn));
  ttsRow.appendChild(ttsBtn);
  bubble.appendChild(ttsRow);

  row.appendChild(bubble);

  if (Array.isArray(data.quickReplies) && data.quickReplies.length > 0) {
    const qrWrap = document.createElement('div');
    qrWrap.className = 'quick-replies';
    data.quickReplies.forEach((label) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'qr-btn';
      btn.textContent = label;
      btn.addEventListener('click', () => handleSendText(label));
      qrWrap.appendChild(btn);
    });
    row.appendChild(qrWrap);
  }

  const tm = document.createElement('div');
  tm.className = 'msg-time';
  tm.textContent = timeNow();
  row.appendChild(tm);

  chatMessages.appendChild(row);
  scrollToBottom();

  if (getSettings().autoTts && data.reply) {
    handleTtsClick(data.reply, ttsBtn);
  }
}

// ==================== CHAT ACTIONS ====================
async function handleSendText(text, { fromVoice = false } = {}) {
  const clean = String(text || '').trim();
  if (!clean) return;
  await stopCurrentTts();
  addUserBubble({ text: clean, isVoice: fromVoice });
  chatInput.value = '';
  addTyping();
  const res = await processTextMessage(clean, { inputType: fromVoice ? 'audio' : 'text' });
  addBotBubble(res);
}

async function handleSendPhoto(photoObj, caption = '') {
  await stopCurrentTts();
  addUserBubble({ text: caption || 'Cháu xem giúp bác ảnh này với ạ', imageUrl: photoObj.dataUrl });
  clearPendingPhoto();
  chatInput.value = '';
  addTyping('📷 Cháu đang quan sát kỹ ảnh (nếu ảnh mờ cháu sẽ báo thật để bác chụp lại nhé)...');
  const res = await processImageBase64({
    base64: photoObj.base64,
    mimeType: photoObj.mimeType,
    caption,
  });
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

// ==================== CAMERA & GALLERY ====================
function setPendingPhoto(photo) {
  pendingPhoto = photo;
  previewImg.src = photo.dataUrl;
  imagePreviewBar.classList.remove('hidden');
}

function clearPendingPhoto() {
  pendingPhoto = null;
  previewImg.src = '';
  imagePreviewBar.classList.add('hidden');
  fallbackCamInput.value = '';
  fallbackGalInput.value = '';
}

function fileToBase64Photo(file) {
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

btnCamera.addEventListener('click', async () => {
  if (isNativeAndroid()) {
    try {
      const photo = await pickOrCapturePhoto('camera');
      if (photo) setPendingPhoto(photo);
    } catch {
      // user canceled camera
    }
  } else {
    fallbackCamInput.click();
  }
});

btnGallery.addEventListener('click', async () => {
  if (isNativeAndroid()) {
    try {
      const photo = await pickOrCapturePhoto('gallery');
      if (photo) setPendingPhoto(photo);
    } catch {
      // user canceled picker
    }
  } else {
    fallbackGalInput.click();
  }
});

fallbackCamInput.addEventListener('change', async (e) => {
  const f = e.target.files?.[0];
  if (f) setPendingPhoto(await fileToBase64Photo(f));
});

fallbackGalInput.addEventListener('change', async (e) => {
  const f = e.target.files?.[0];
  if (f) setPendingPhoto(await fileToBase64Photo(f));
});

btnClearPreview.addEventListener('click', clearPendingPhoto);

document.querySelectorAll('.mini-chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    if (pendingPhoto) handleSendPhoto(pendingPhoto, chip.dataset.caption);
  });
});

// ==================== TWO-WAY VOICE ====================
function setVoiceUi(active, title = '', sub = '') {
  isVoiceActive = active;
  btnMic.classList.toggle('active', active);
  btnMic.textContent = active ? '⏹️ Đang nghe...' : '🎙️ Bấm để Nói';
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
        setVoiceUi(true, '🎙️ Đang ghi âm giọng bác (0 giây)...', 'Nói chậm rãi rồi bấm nút "Gửi" nhé!');
        voiceTimer = setInterval(() => {
          voiceSeconds += 1;
          voiceTitle.textContent = `🎙️ Đang ghi âm giọng bác (${voiceSeconds} giây)...`;
        }, 1000);
      } catch {
        addBotBubble({
          reply: 'Ứng dụng cần bác bấm "Cho phép" quyền Micro để nghe giọng nói ạ. Bác thử bấm nút Nói lại giúp cháu nhé!',
          badge: { level: 'honest', label: 'Cần cấp quyền Micro' },
        });
      }
    } else {
      try {
        activeVoiceKind = 'native-speech';
        setVoiceUi(true, '🎙️ Cháu đang nghe bác nói (Tiếng Việt)...', 'Bác nói chậm rãi câu hỏi của mình ạ.');
        const result = await startNativeSpeechRecognition();
        setVoiceUi(false);
        activeVoiceKind = null;
        if (result?.text && result.text.trim().length >= 2) {
          handleSendText(result.text.trim(), { fromVoice: true });
        } else {
          addBotBubble({
            reply: 'Cháu chưa nghe rõ tiếng bác nói vừa rồi nên không dám đoán bừa ạ. Bác để máy gần miệng hơn rồi bấm nút Nói lại nhé!',
            badge: { level: 'honest', label: 'Âm thanh chưa rõ (Không đoán mò)' },
          });
        }
      } catch {
        setVoiceUi(false);
        activeVoiceKind = null;
      }
    }
    return;
  }

  // Fallback trên trình duyệt Web (khi chạy thử trên máy tính)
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
    setVoiceUi(true, '🎙️ Cháu đang nghe bác nói...', 'Nói xong bấm "Gửi" ạ.');

    rec.onresult = (ev) => {
      transcript = '';
      for (let i = 0; i < ev.results.length; i += 1) {
        transcript += ev.results[i][0].transcript + ' ';
      }
      voiceSub.textContent = `Đang nghe: "${transcript.trim()}"`;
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
        const photoLike = await fileToBase64Photo(blob);
        addUserBubble({ text: 'Đã gửi tin nhắn thoại...', isVoice: true });
        addTyping('🎙️ Cháu đang nghe kỹ tin nhắn thoại của bác...');
        const res = await processAudioBase64({ base64: photoLike.base64, mimeType: blob.type || 'audio/webm' });
        addBotBubble(res);
      };

      webMediaRecorder.start();
      setVoiceUi(true, '🎙️ Đang ghi âm (0 giây)...', 'Nói xong bấm "Gửi" ạ.');
      voiceTimer = setInterval(() => {
        voiceSeconds += 1;
        voiceTitle.textContent = `🎙️ Đang ghi âm (${voiceSeconds} giây)...`;
      }, 1000);
    } catch {
      setVoiceUi(false);
      addBotBubble({ reply: 'Chưa cấp quyền Micro nên cháu chưa nghe được ạ.', badge: { level: 'honest', label: 'Cần quyền Micro' } });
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
        addUserBubble({ text: 'Đã gửi tin nhắn thoại...', isVoice: true });
        addTyping('🎙️ Cháu đang nghe kỹ lời bác nói...');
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

// ==================== GUIDES TAB ====================
const guidesListEl = document.getElementById('guides-list');
const guideForm = document.getElementById('guide-form');

document.getElementById('btn-add-guide').addEventListener('click', () => {
  guideForm.reset();
  document.getElementById('g-id').value = '';
  guideForm.classList.remove('hidden');
});

document.getElementById('btn-cancel-guide').addEventListener('click', () => {
  guideForm.classList.add('hidden');
});

document.querySelectorAll('.filter-chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    document.querySelectorAll('.filter-chip').forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
    activeGuideCat = chip.dataset.cat;
    renderGuides();
  });
});

guideForm.addEventListener('submit', (e) => {
  e.preventDefault();
  saveKnowledgeEntry({
    id: document.getElementById('g-id').value.trim() || undefined,
    title: document.getElementById('g-title').value.trim(),
    category: document.getElementById('g-cat').value,
    keywords: document.getElementById('g-keywords').value.trim(),
    steps: document.getElementById('g-steps').value.trim(),
    importantNote: document.getElementById('g-note').value.trim(),
    sourceName: document.getElementById('g-source').value.trim() || 'Gia đình kiểm duyệt',
  });
  guideForm.classList.add('hidden');
  renderGuides();
});

function renderGuides() {
  const entries = listKnowledgeEntries(activeGuideCat);
  guidesListEl.innerHTML = '';
  entries.forEach((entry) => {
    const card = document.createElement('div');
    card.className = 'guide-card';
    card.innerHTML = `
      <span class="guide-cat">${escapeHtml(entry.categoryLabel || entry.category)}</span>
      <h4>${escapeHtml(entry.title)}</h4>
      <div class="guide-source">✓ ${escapeHtml(entry.sourceName || 'Đã kiểm duyệt')}</div>
      <div class="guide-actions">
        <button type="button" class="primary-btn btn-ask">Xem hướng dẫn từng bước</button>
        <button type="button" class="secondary-btn btn-del">Xóa</button>
      </div>
    `;
    card.querySelector('.btn-ask').addEventListener('click', () => {
      switchView('chat');
      handleSendText(entry.title);
    });
    card.querySelector('.btn-del').addEventListener('click', () => {
      if (confirm(`Xóa bài "${entry.title}"?`)) {
        deleteKnowledgeEntry(entry.id);
        renderGuides();
      }
    });
    guidesListEl.appendChild(card);
  });
}

// ==================== SETTINGS & AUDIT ====================
function renderSettingsAndAudit() {
  const s = getSettings();
  document.getElementById('set-font').value = s.fontSize || 'large';
  document.getElementById('set-honorific').value = s.honorific || 'bác';
  document.getElementById('set-pacing').value = s.pacingMode || 'step_by_step';
  document.getElementById('set-auto-tts').checked = Boolean(s.autoTts);
  document.getElementById('set-mic-mode').value = s.micMode || 'auto';
  document.getElementById('set-api-key').value = s.geminiApiKey || '';

  const auditEl = document.getElementById('audit-list');
  const logs = getAuditLogs(30);
  if (logs.length === 0) {
    auditEl.innerHTML = '<div class="helper-text">Chưa có câu hỏi nào trong nhật ký.</div>';
    return;
  }
  auditEl.innerHTML = logs
    .map((l) => {
      const dt = new Date(l.timestamp).toLocaleString('vi-VN');
      const icon = l.inputType === 'image' ? '📷' : l.inputType === 'audio' ? '🎙️' : '💬';
      return `<div class="audit-item"><div class="audit-meta">${escapeHtml(dt)} • ${icon} ${escapeHtml(l.badgeLabel || '')}</div><div>${escapeHtml(l.userQuery || '')}</div></div>`;
    })
    .join('');
}

document.getElementById('btn-toggle-key').addEventListener('click', () => {
  const inp = document.getElementById('set-api-key');
  inp.type = inp.type === 'password' ? 'text' : 'password';
});

document.getElementById('btn-save-settings').addEventListener('click', () => {
  updateSettings({
    fontSize: document.getElementById('set-font').value,
    honorific: document.getElementById('set-honorific').value,
    pacingMode: document.getElementById('set-pacing').value,
    autoTts: document.getElementById('set-auto-tts').checked,
    micMode: document.getElementById('set-mic-mode').value,
    geminiApiKey: document.getElementById('set-api-key').value.trim(),
  });
  applySettingsToUi();
  const msg = document.getElementById('settings-saved-msg');
  msg.classList.remove('hidden');
  setTimeout(() => msg.classList.add('hidden'), 2600);
});

btnReset.addEventListener('click', async () => {
  await stopCurrentTts();
  clearPendingPhoto();
  resetSession();
  chatMessages.innerHTML = '';
  addBotBubble(buildWelcomeResponse(getSettings().honorific));
});

function escapeHtml(str = '') {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ==================== INIT ====================
applySettingsToUi();
addBotBubble(buildWelcomeResponse(getSettings().honorific));
