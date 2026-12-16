import { normalizeText, applyHonorific, capitalizeHonorific } from '../utils/vietnamese.js';
import { checkSafetyGuardrails } from './safetyGuard.js';
import { isWeatherQuery, handleWeatherQuery } from './weatherService.js';
import {
  isNewsQuery,
  handleNewsQuery,
  formatNextNewsBatch,
  formatSingleNewsDetail,
} from './newsService.js';
import {
  searchKnowledge,
  getKnowledgeById,
  formatKnowledgeStepByStep,
  formatKnowledgeFull,
} from './knowledgeBase.js';
import { sanitizeGroundingSources, getTrustedDomainsPromptHint } from './trustedSources.js';
import { callGeminiGenerate } from './geminiClient.js';
import {
  getSettings,
  getSession,
  updateSession,
  appendHistory,
  recordAuditLog,
} from './localStore.js';

const GREETING_PATTERNS = [
  /^(xin )?(chao|hello|hi|alo|chau oi|bot oi|bat dau|menu|tro giup|giup do)$/,
  /^(chau )?(giup duoc gi|lam duoc gi|co the giup gi)/,
];

const CONTINUE_PATTERNS = [
  /^(xong|xong roi|roi|duoc|duoc roi|ok|oke|u|uh|vang|da|co|tiep|tiep di|tiep theo|buoc tiep theo|lam xong|lam xong roi|da xong|xem them|them|them nua)$/,
  /\bbuoc tiep theo\b/,
  /\btiep di chau\b/,
  /\bxem them tin\b/,
];

const TOMORROW_PATTERNS = [
  /^(co|u|uh|vang|ok|xem|ngay mai|thoi tiet ngay mai|xem ngay mai|co chu|xem luon)$/,
  /\bngay mai\b/,
];

const SHOW_ALL_STEPS_PATTERNS = [/\bxem het\b/, /\bdoc het\b/, /\btoan bo\b/];
const RESTART_STEPS_PATTERNS = [/\bxem lai\b/, /\blai tu dau\b/, /\bbuoc 1\b/];
const REPEAT_STEP_PATTERNS = [/\blap lai\b/, /\bchua hieu\b/, /\bchua thay\b/, /\bnoi ro hon\b/, /\bkhong thay\b/];
const STOP_PATTERNS = [/\bdung\b/, /\bthoi\b/, /\bkhong can\b/, /\bkhong xem\b/];

export function buildWelcomeResponse(honorific = 'bác') {
  const upper = capitalizeHonorific(honorific);
  return {
    reply: applyHonorific(
      `Dạ cháu chào ${honorific}! ${upper} cần hỏi gì cứ nhắn tin, bấm nút micro nói hoặc gửi ảnh cho cháu nhé.`,
      honorific
    ),
    badge: { level: 'verified', label: 'Cháu Ngoan' },
    sources: [],
  };
}

function buildTextSystemInstruction(honorific) {
  const today = new Date().toLocaleDateString('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  return [
    `Bạn là "Cháu Ngoan", trợ lý chat cho NGƯỜI CAO TUỔI Việt Nam. Hôm nay là ${today}.`,
    `Xưng "cháu", gọi "${honorific}".`,
    '',
    'QUY TẮC BẮT BUỘC — VIẾT CỰC KỲ NGẮN GỌN & CHIA TỪNG BƯỚC NHỎ:',
    '1. Người già rất ngại đọc chữ dài. MỖI tin nhắn trả lời CHỈ viết tối đa 3 đến 4 dòng ngắn (dưới 70 chữ), đi thẳng vào ý chính, KHÔNG mở bài dài dòng.',
    '2. Nếu là HƯỚNG DẪN LÀM MỘT VIỆC GÌ ĐÓ có nhiều bước: CHỈ gửi ĐÚNG BƯỚC 1 trước (1–2 câu ngắn, in đậm **tên nút** và màu sắc), rồi dừng lại hỏi: "Bác làm xong chưa ạ? Xong thì nhắn **Tiếp** để cháu chỉ bước tiếp theo nhé!". Khi lịch sử trò chuyện cho thấy bác vừa nhắn "Tiếp" / "Xong" / "Rồi", mới gửi tiếp BƯỚC TIẾP THEO.',
    '3. Nếu trả lời tin tức hoặc câu hỏi thông tin: tóm gọn 2–3 ý ngắn nhất, cuối câu hỏi "Bác có muốn cháu nói kỹ thêm không ạ?".',
    '',
    'QUY TẮC TUYỆT ĐỐI KHÔNG BỊA ĐẶT:',
    '4. Dùng Google Search kiểm chứng từ báo chí và nguồn chính thống trước khi trả lời tin tức, BHXH/VssID, VNeID, ứng dụng, đồ điện tử, món ăn.',
    `5. Ưu tiên nguồn uy tín: ${getTrustedDomainsPromptHint()}. KHÔNG lấy tin đồn mạng xã hội làm sự thật.`,
    '6. Nếu không tìm thấy nguồn uy tín xác nhận rõ -> nói thật ngắn gọn: "Cháu chưa tìm được nguồn uy tín xác nhận việc này nên cháu không dám đoán bừa ạ."',
    '7. Y tế: Không kê đơn, không khuyên bỏ thuốc bác sĩ.',
  ].join('\n');
}

function buildVisionSystemInstruction(honorific) {
  return [
    `Bạn là "Cháu Ngoan" xem ảnh giúp ${honorific} (người cao tuổi).`,
    'QUY TẮC NGẮN GỌN & KHÔNG ĐOÁN MÒ:',
    '1. Nếu ảnh mờ, thiếu sáng, chói đèn không đọc chắc 100% -> đặt imageClarity = "unreadable", trả lời ngắn 2 câu: "Ảnh hơi mờ nên cháu chưa đọc rõ chữ, cháu không dám đoán bừa ạ. Bác giữ chắc tay chỗ đủ sáng chụp lại giúp cháu nhé!"',
    '2. Nếu ảnh rõ: trả lời THẬT NGẮN (3–4 dòng, dưới 65 chữ). Nếu cần bấm nhiều bước, CHỈ chỉ nút cần bấm ĐẦU TIÊN (nêu rõ vị trí & màu sắc, in đậm **tên nút**) rồi hỏi: "Bác thấy nút đó chưa ạ? Xong bác nhắn **Tiếp** nhé!"',
    '3. Vỏ thuốc/đơn thuốc: Mờ -> từ chối đọc. Rõ -> chỉ đọc tên/hướng dẫn in trên hộp và nhắc hỏi bác sĩ/con cháu.',
    '4. Tin nhắn ngân hàng/nghi lừa đảo: Nếu có dấu hiệu lừa đảo -> đặt safetyAlert = "scam_suspected", cảnh báo ngắn gọn KHÔNG bấm link, KHÔNG chuyển tiền, KHÔNG đọc OTP.',
    '',
    'TRẢ VỀ DUY NHẤT JSON:',
    '{"imageClarity":"clear"|"partially_blurry"|"unreadable","category":"remote_or_appliance"|"phone_screen"|"medicine_or_prescription"|"scam_or_bank_message"|"food_or_product"|"general","safetyAlert":"none"|"scam_suspected"|"medicine_caution"|"emergency","clarificationReason":"","reply":""}',
  ].join('\n');
}

function buildAudioPrompt() {
  return [
    'Nghe đoạn ghi âm tiếng Việt của người cao tuổi (hiểu nói chậm, giọng Bắc/Trung/Nam).',
    'Nếu rè, quá nhỏ, nhiều tạp âm hoặc không chắc nghe đúng -> đặt audioClarity = "unclear". TUYỆT ĐỐI KHÔNG bịa!',
    'Nếu nghe rõ -> đặt audioClarity = "clear" và chép đúng tiếng Việt có dấu vào transcript.',
    'Trả về DUY NHẤT JSON: {"audioClarity":"clear"|"unclear","clarityReason":"","transcript":""}',
  ].join('\n');
}

function safeParseJson(raw = '') {
  const s = String(raw || '').trim();
  if (!s) return null;
  try {
    return JSON.parse(s);
  } catch {
    const fenced = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced) {
      try { return JSON.parse(fenced[1].trim()); } catch { /* continue */ }
    }
    const i = s.indexOf('{');
    const j = s.lastIndexOf('}');
    if (i !== -1 && j > i) {
      try { return JSON.parse(s.slice(i, j + 1)); } catch { return null; }
    }
    return null;
  }
}

function extractRequestedNumber(norm) {
  const m = norm.match(/^(?:tin|so|doc tin|xem tin|chi tiet tin)?\s*(\d{1,2})$/);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 1 && n <= 12 ? n : null;
}

function handleActiveFlows(text, session, honorific) {
  const norm = normalizeText(text);

  // A. Đang hướng dẫn từng bước 1
  if (session.activeTutorial) {
    const entry = getKnowledgeById(session.activeTutorial.entryId);
    if (!entry) {
      updateSession({ activeTutorial: null });
    } else {
      if (STOP_PATTERNS.some((rx) => rx.test(norm))) {
        updateSession({ activeTutorial: null });
        return {
          reply: applyHonorific('Dạ vâng ạ. Bác cần hỏi việc gì khác cứ nhắn cháu nhé!', honorific),
          badge: { level: 'verified', label: 'Đã dừng' },
          sources: [],
        };
      }

      if (SHOW_ALL_STEPS_PATTERNS.some((rx) => rx.test(norm))) {
        updateSession({ activeTutorial: null });
        const full = formatKnowledgeFull(entry, honorific);
        return {
          reply: full.reply,
          badge: { level: 'verified', label: 'Đã kiểm duyệt' },
          sources: [{ title: entry.sourceName, url: entry.sourceUrl, trustLevel: 'high' }],
        };
      }

      if (RESTART_STEPS_PATTERNS.some((rx) => rx.test(norm))) {
        const f = formatKnowledgeStepByStep(entry, 0, honorific);
        updateSession({ activeTutorial: f.isLast ? null : { entryId: entry.id, stepIndex: 0 } });
        return {
          reply: f.reply,
          badge: { level: 'verified', label: `Bước ${f.currentStep}/${f.totalSteps}` },
          sources: [],
        };
      }

      if (REPEAT_STEP_PATTERNS.some((rx) => rx.test(norm))) {
        const f = formatKnowledgeStepByStep(entry, session.activeTutorial.stepIndex, honorific);
        return {
          reply: applyHonorific(`Không sao đâu ạ, cháu nhắc lại nhé:\n\n${f.reply}\n\n📷 Nếu máy nhìn khác, bác chụp ảnh gửi cháu chỉ tận tay ạ!`, honorific),
          badge: { level: 'verified', label: `Bước ${f.currentStep}/${f.totalSteps}` },
          sources: [],
        };
      }

      if (CONTINUE_PATTERNS.some((rx) => rx.test(norm))) {
        const nextIdx = session.activeTutorial.stepIndex + 1;
        if (nextIdx >= entry.steps.length) {
          updateSession({ activeTutorial: null });
          return {
            reply: applyHonorific('Dạ xong hết các bước rồi ạ! Bác cần hỏi thêm gì cứ nhắn cháu nhé.', honorific),
            badge: { level: 'verified', label: 'Hoàn thành' },
            sources: [{ title: entry.sourceName, url: entry.sourceUrl, trustLevel: 'high' }],
          };
        }
        const f = formatKnowledgeStepByStep(entry, nextIdx, honorific);
        updateSession({ activeTutorial: f.isLast ? null : { entryId: entry.id, stepIndex: nextIdx } });
        return {
          reply: f.reply,
          badge: { level: 'verified', label: `Bước ${f.currentStep}/${f.totalSteps}` },
          sources: f.isLast ? [{ title: entry.sourceName, url: entry.sourceUrl, trustLevel: 'high' }] : [],
        };
      }
    }
  }

  // B. Đang hỏi có xem thêm thời tiết ngày mai không
  if (session.activeWeatherTomorrow) {
    if (STOP_PATTERNS.some((rx) => rx.test(norm))) {
      updateSession({ activeWeatherTomorrow: null });
      return {
        reply: applyHonorific('Dạ vâng ạ. Bác cần hỏi gì thêm cứ nhắn cháu nhé!', honorific),
        badge: { level: 'verified', label: 'OK' },
        sources: [],
      };
    }
    if (TOMORROW_PATTERNS.some((rx) => rx.test(norm))) {
      const info = session.activeWeatherTomorrow;
      updateSession({ activeWeatherTomorrow: null });
      return {
        reply: info.text,
        badge: { level: 'live', label: 'Thời tiết ngày mai' },
        sources: info.source ? [info.source] : [],
      };
    }
  }

  // C. Đang đọc điểm tin báo mạng (bấm số 1, 2, 3 để nghe kỹ hoặc nhắn "Tiếp" xem thêm 3 tin)
  if (session.activeNews) {
    if (STOP_PATTERNS.some((rx) => rx.test(norm))) {
      updateSession({ activeNews: null });
      return {
        reply: applyHonorific('Dạ vâng ạ. Bác cần hỏi gì khác cứ nhắn cháu nhé!', honorific),
        badge: { level: 'verified', label: 'OK' },
        sources: [],
      };
    }

    const pickedNum = extractRequestedNumber(norm);
    if (pickedNum !== null) {
      const detail = formatSingleNewsDetail(session.activeNews, pickedNum, honorific);
      if (detail) {
        return {
          reply: detail.reply,
          badge: { level: 'live', label: 'Chi tiết tin báo' },
          sources: detail.sources,
        };
      }
    }

    if (CONTINUE_PATTERNS.some((rx) => rx.test(norm))) {
      const next = formatNextNewsBatch(session.activeNews, honorific);
      updateSession({
        activeNews: next.done ? null : { ...session.activeNews, shownCount: next.nextShownCount },
      });
      return {
        reply: next.reply,
        badge: { level: 'live', label: 'Tin báo tiếp theo' },
        sources: next.sources,
      };
    }
  }

  return null;
}

export async function processTextMessage(text = '', { inputType = 'text' } = {}) {
  const settings = getSettings();
  const session = getSession();
  const honorific = settings.honorific || 'bác';
  const cleanText = String(text || '').trim();
  if (!cleanText) return buildWelcomeResponse(honorific);

  const norm = normalizeText(cleanText);

  // 1. Bảo vệ an toàn cứng (ngắn gọn, 3 giây đọc hiểu ngay)
  const safety = checkSafetyGuardrails(cleanText, honorific);
  if (safety) {
    updateSession({ activeTutorial: null, activeNews: null, activeWeatherTomorrow: null });
    appendHistory('user', cleanText, inputType);
    appendHistory('assistant', safety.reply);
    recordAuditLog({ inputType, userQuery: cleanText, badgeLabel: safety.badge.label, verificationType: safety.type });
    return { reply: safety.reply, badge: safety.badge, sources: safety.sources || [] };
  }

  // 2. Xử lý tiếp tục các luồng chia nhỏ (Bước tiếp theo / Tin tiếp theo / Thời tiết ngày mai)
  const activeRes = handleActiveFlows(cleanText, session, honorific);
  if (activeRes) {
    appendHistory('user', cleanText, inputType);
    appendHistory('assistant', activeRes.reply);
    recordAuditLog({ inputType, userQuery: cleanText, badgeLabel: activeRes.badge.label, verificationType: 'turn_continuation' });
    return activeRes;
  }

  // Nếu người dùng bắt đầu hỏi câu mới -> xóa trạng thái luồng cũ
  updateSession({ activeTutorial: null, activeNews: null, activeWeatherTomorrow: null });

  // 3. Lời chào
  if (GREETING_PATTERNS.some((rx) => rx.test(norm))) {
    return buildWelcomeResponse(honorific);
  }

  // 4. Thời tiết thực tế Open-Meteo (ngắn gọn hôm nay + hỏi có xem ngày mai không)
  if (isWeatherQuery(cleanText)) {
    const weather = await handleWeatherQuery(cleanText, session, honorific);
    updateSession({
      defaultLocation: weather.resolvedLocation || session.defaultLocation,
      activeWeatherTomorrow: weather.tomorrowInfo || null,
    });
    appendHistory('user', cleanText, inputType);
    appendHistory('assistant', weather.reply);
    recordAuditLog({ inputType, userQuery: cleanText, badgeLabel: weather.badge.label, verificationType: 'live_weather' });
    return { reply: weather.reply, badge: weather.badge, sources: weather.sources || [] };
  }

  // 5. Tin tức báo mạng cập nhật liên tục (mỗi lần 3 tiêu đề ngắn + hỏi xem kỹ số nào / xem tiếp)
  if (isNewsQuery(cleanText)) {
    const newsRes = await handleNewsQuery(cleanText, honorific, {
      hasGeminiKey: Boolean(settings.geminiApiKey),
    });
    if (!newsRes.needsDeepSearch && newsRes.reply) {
      updateSession({ activeNews: newsRes.newsSession || null });
      appendHistory('user', cleanText, inputType);
      appendHistory('assistant', newsRes.reply);
      recordAuditLog({ inputType, userQuery: cleanText, badgeLabel: newsRes.badge.label, verificationType: 'live_news_rss' });
      return { reply: newsRes.reply, badge: newsRes.badge, sources: newsRes.sources || [] };
    }
  }

  // 6. Kho Kiến Thức Đã Kiểm Duyệt — MẶC ĐỊNH CHIA TỪNG BƯỚC NHỎ (1 bước/lần)
  const { bestMatch } = searchKnowledge(cleanText);
  if (bestMatch) {
    const isShortChecklist =
      bestMatch.category === 'kiem_chung' ||
      bestMatch.category === 'an_toan' ||
      bestMatch.id === 'food-healthy-elderly-principles' ||
      SHOW_ALL_STEPS_PATTERNS.some((rx) => rx.test(norm)) ||
      bestMatch.steps.length <= 1;

    let res;
    if (isShortChecklist) {
      const full = formatKnowledgeFull(bestMatch, honorific);
      res = {
        reply: full.reply,
        badge: { level: 'verified', label: 'Đã kiểm duyệt' },
        sources: [{ title: bestMatch.sourceName, url: bestMatch.sourceUrl, trustLevel: 'high' }],
      };
    } else {
      const f = formatKnowledgeStepByStep(bestMatch, 0, honorific);
      updateSession({ activeTutorial: f.isLast ? null : { entryId: bestMatch.id, stepIndex: 0 } });
      res = {
        reply: f.reply,
        badge: { level: 'verified', label: `Bước ${f.currentStep}/${f.totalSteps}` },
        sources: f.isLast ? [{ title: bestMatch.sourceName, url: bestMatch.sourceUrl, trustLevel: 'high' }] : [],
      };
    }

    appendHistory('user', cleanText, inputType);
    appendHistory('assistant', res.reply);
    recordAuditLog({ inputType, userQuery: cleanText, badgeLabel: res.badge.label, verificationType: 'verified_kb' });
    return res;
  }

  // 7. Câu hỏi mở / tin tức chuyên sâu -> Gemini + Google Search Grounding (rất ngắn gọn, chia từng bước)
  if (settings.geminiApiKey) {
    try {
      const historyText = (session.history || [])
        .slice(-6)
        .map((m) => `${m.role === 'user' ? 'Bác' : 'Cháu Ngoan'}: ${m.text}`)
        .join('\n');

      const prompt = [
        historyText ? `Hội thoại gần đây:\n${historyText}\n` : '',
        `Tin nhắn mới của ${honorific}: "${cleanText}"`,
        'Nhớ quy tắc: Trả lời NGẮN GỌN dưới 4 dòng (khoảng 50-70 chữ). Nếu hướng dẫn nhiều bước thì chỉ gửi ĐÚNG 1 bước rồi hỏi bác khi nào tiếp. Kiểm chứng nguồn báo chí/chính thống bằng Google Search, tuyệt đối không bịa.',
      ].filter(Boolean).join('\n');

      const out = await callGeminiGenerate({
        apiKey: settings.geminiApiKey,
        model: settings.geminiModel || 'gemini-2.5-flash',
        systemInstruction: buildTextSystemInstruction(honorific),
        parts: [{ text: prompt }],
        temperature: 0.15,
        enableGoogleSearch: true,
      });

      const grounding = sanitizeGroundingSources(out.groundingMetadata?.groundingChunks || []);
      let reply = out.text;
      let badge = { level: 'grounded', label: 'Đã kiểm chứng' };

      if (!reply) {
        reply = applyHonorific(
          'Cháu chưa tìm được nguồn uy tín xác nhận việc này nên cháu không dám đoán bừa ạ.',
          honorific
        );
        badge = { level: 'honest', label: 'Chưa đủ nguồn' };
      } else if (grounding.onlyLowTrust) {
        reply += applyHonorific('\n\n⚠️ Lưu ý: Tin này mới thấy trên mạng xã hội, chưa có báo chính thống xác nhận bác nhé.', honorific);
        badge = { level: 'honest', label: 'Chưa đủ nguồn chính thống' };
      }

      appendHistory('user', cleanText, inputType);
      appendHistory('assistant', reply);
      recordAuditLog({ inputType, userQuery: cleanText, badgeLabel: badge.label, verificationType: 'gemini_grounded' });

      return { reply, badge, sources: grounding.sources };
    } catch {
      return {
        reply: applyHonorific(
          'Cháu đang chưa kết nối được mạng để tra cứu, nên không dám đoán bừa ạ. Bác kiểm tra Wi-Fi/4G rồi hỏi lại cháu nhé!',
          honorific
        ),
        badge: { level: 'honest', label: 'Mất kết nối' },
        sources: [],
      };
    }
  }

  // 8. Chế độ Offline an toàn (ngắn gọn, tuyệt đối không bịa)
  const honestReply = applyHonorific(
    'Câu này chưa có sẵn trong máy và mục ⚙️ Cài đặt chưa nhập khóa Gemini nên cháu không dám đoán bừa ạ. Bác nhờ con cháu nhập khóa Gemini miễn phí trong nút ⚙️ góc trên phải để cháu tra báo mạng trả lời mọi câu hỏi nhé!',
    honorific
  );
  appendHistory('user', cleanText, inputType);
  appendHistory('assistant', honestReply);
  recordAuditLog({ inputType, userQuery: cleanText, badgeLabel: 'Không đoán bừa', verificationType: 'honest_offline' });
  return { reply: honestReply, badge: { level: 'honest', label: 'Không đoán bừa' }, sources: [] };
}

export async function processImageBase64({ base64, mimeType = 'image/jpeg', caption = '' }) {
  const settings = getSettings();
  const honorific = settings.honorific || 'bác';

  if (caption) {
    const capSafety = checkSafetyGuardrails(caption, honorific);
    if (capSafety && capSafety.type === 'emergency_medical') {
      return { reply: capSafety.reply, badge: capSafety.badge, sources: capSafety.sources || [] };
    }
  }

  if (!base64 || base64.length < 700) {
    return {
      reply: applyHonorific('Ảnh chưa rõ hoặc bị lỗi nên cháu chưa xem được ạ. Bác chụp lại giúp cháu nhé!', honorific),
      badge: { level: 'honest', label: 'Ảnh chưa rõ' },
      sources: [],
    };
  }

  if (!settings.geminiApiKey) {
    const noKey = {
      reply: applyHonorific(
        'Mục ⚙️ Cài đặt chưa nhập khóa Gemini miễn phí nên cháu chưa xem được ảnh, cháu không dám đoán mò ạ. Bác nhờ con cháu dán khóa trong nút ⚙️ góc trên phải nhé!',
        honorific
      ),
      badge: { level: 'honest', label: 'Chưa gắn khóa xem ảnh' },
      sources: [],
    };
    recordAuditLog({ inputType: 'image', userQuery: caption || '[Ảnh]', badgeLabel: noKey.badge.label, verificationType: 'image_no_key' });
    return noKey;
  }

  try {
    const prompt = caption
      ? `${honorific} hỏi kèm ảnh: "${caption}". Kiểm tra ảnh rõ trước; nếu mờ báo thật. Nếu rõ chỉ ngắn gọn (3-4 dòng), chỉ trước nút đầu tiên rồi hỏi khi nào tiếp.`
      : `${honorific} gửi ảnh này. Kiểm tra ảnh rõ trước; nếu mờ báo thật không đoán mò. Nếu rõ giải thích ngắn gọn (3-4 dòng) và chỉ trước bước đầu tiên rồi hỏi khi nào tiếp.`;

    const out = await callGeminiGenerate({
      apiKey: settings.geminiApiKey,
      model: settings.geminiModel || 'gemini-2.5-flash',
      systemInstruction: buildVisionSystemInstruction(honorific),
      parts: [
        { text: prompt },
        { inline_data: { mime_type: mimeType, data: base64 } },
      ],
      temperature: 0.1,
      responseMimeType: 'application/json',
    });

    const parsed = safeParseJson(out.text);
    if (!parsed || !parsed.reply) throw new Error('Invalid JSON');

    let badge = { level: 'vision', label: 'Đã xem ảnh' };
    if (parsed.imageClarity === 'unreadable') badge = { level: 'honest', label: 'Ảnh mờ' };
    else if (parsed.safetyAlert === 'scam_suspected' || parsed.category === 'scam_or_bank_message') badge = { level: 'danger', label: 'Cảnh báo lừa đảo' };

    const reply = applyHonorific(parsed.reply, honorific);
    appendHistory('user', `[Gửi ảnh] ${caption || ''}`, 'image');
    appendHistory('assistant', reply);
    recordAuditLog({ inputType: 'image', userQuery: caption || '[Ảnh]', badgeLabel: badge.label, verificationType: `vision_${parsed.imageClarity}` });

    return {
      reply,
      badge,
      sources: parsed.safetyAlert === 'scam_suspected'
        ? [{ title: 'Cục An toàn thông tin', url: 'https://khonggianmang.vn', trustLevel: 'high' }]
        : [],
    };
  } catch {
    return {
      reply: applyHonorific('Cháu chưa xem được ảnh do mạng yếu, nên không dám đoán bừa ạ. Bác gửi lại giúp cháu nhé!', honorific),
      badge: { level: 'honest', label: 'Lỗi xem ảnh' },
      sources: [],
    };
  }
}

export async function processAudioBase64({ base64, mimeType = 'audio/mp4' }) {
  const settings = getSettings();
  const honorific = settings.honorific || 'bác';

  if (!base64 || base64.length < 1500) {
    return {
      reply: applyHonorific('Đoạn ghi âm ngắn quá nên cháu chưa nghe được tiếng bác. Bác bấm micro nói chậm rồi bấm Gửi nhé!', honorific),
      transcript: '',
      badge: { level: 'honest', label: 'Âm thanh ngắn' },
      sources: [],
    };
  }

  if (!settings.geminiApiKey) {
    return {
      reply: applyHonorific('Mục ⚙️ Cài đặt chưa nhập khóa Gemini để nghe ghi âm ạ. Bác nhờ con cháu cài 1 lần nhé!', honorific),
      transcript: '',
      badge: { level: 'honest', label: 'Chưa gắn khóa' },
      sources: [],
    };
  }

  try {
    const out = await callGeminiGenerate({
      apiKey: settings.geminiApiKey,
      model: settings.geminiModel || 'gemini-2.5-flash',
      systemInstruction: buildAudioPrompt(),
      parts: [
        { text: 'Nghe đoạn ghi âm tiếng Việt này và trả về đúng JSON.' },
        { inline_data: { mime_type: mimeType, data: base64 } },
      ],
      temperature: 0.05,
      responseMimeType: 'application/json',
    });

    const parsed = safeParseJson(out.text);
    if (!parsed || parsed.audioClarity !== 'clear' || !parsed.transcript || parsed.transcript.trim().length < 2) {
      const unclear = {
        reply: applyHonorific('Tin nhắn thoại hơi nhỏ hoặc bị rè nên cháu chưa nghe rõ, cháu không dám đoán bừa ạ. Bác để máy gần miệng nói lại chậm giúp cháu nhé!', honorific),
        transcript: '',
        badge: { level: 'honest', label: 'Âm thanh chưa rõ' },
        sources: [],
      };
      recordAuditLog({ inputType: 'audio', userQuery: '[Âm thanh chưa rõ]', badgeLabel: unclear.badge.label, verificationType: 'audio_unclear' });
      return unclear;
    }

    const heard = parsed.transcript.trim();
    const textResult = await processTextMessage(heard, { inputType: 'audio' });
    return {
      ...textResult,
      transcript: heard,
      reply: `🎙️ "${heard}"\n\n${textResult.reply}`,
    };
  } catch {
    return {
      reply: applyHonorific('Cháu chưa nghe được đoạn ghi âm do mạng yếu ạ. Bác nói lại giúp cháu nhé!', honorific),
      transcript: '',
      badge: { level: 'honest', label: 'Lỗi kết nối' },
      sources: [],
    };
  }
}
