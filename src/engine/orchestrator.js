import { normalizeText, applyHonorific, capitalizeHonorific } from '../utils/vietnamese.js';
import { checkSafetyGuardrails } from './safetyGuard.js';
import { isWeatherQuery, handleWeatherQuery } from './weatherService.js';
import { isNewsQuery, handleNewsQuery } from './newsService.js';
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

const NEXT_STEP_PATTERNS = [
  /^(xong|xong roi|roi|duoc roi|ok|tiep|tiep di|tiep theo|buoc tiep theo|xong roi buoc tiep theo|lam xong roi)$/,
  /\bbuoc tiep theo\b/,
  /\btiep di chau\b/,
];

const SHOW_ALL_STEPS_PATTERNS = [/\bxem het\b/, /\bdoc het\b/, /\btoan bo cac buoc\b/];
const WANT_STEP_BY_STEP_PATTERNS = [/\btung buoc mot\b/, /\bchi cham tung buoc\b/];
const RESTART_STEPS_PATTERNS = [/\bxem lai tu buoc 1\b/, /\blai tu dau\b/, /\bchi lai tung buoc\b/];
const REPEAT_STEP_PATTERNS = [/\blap lai\b/, /\bchua hieu\b/, /\bchua thay\b/, /\bnoi ro hon\b/];
const STOP_TUTORIAL_PATTERNS = [/\bdung huong dan\b/, /\bthoi khong xem nua\b/, /\bthoat huong dan\b/];

export function buildWelcomeResponse(honorific = 'bác') {
  const upper = capitalizeHonorific(honorific);
  return {
    reply: applyHonorific(
      `Dạ cháu chào ${honorific}! ${upper} cần hỏi chuyện gì về điện thoại, ứng dụng (Zalo, VssID bảo hiểm xã hội, VNeID...), đồ điện tử trong nhà, thời tiết, món ăn hay tin tức báo chí hôm nay, bác cứ nhắn tin, bấm nút micro nói hoặc gửi ảnh cho cháu nhé!`,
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
    `Bạn là "Cháu Ngoan", trợ lý chat thân thiện, kiên nhẫn dành riêng cho NGƯỜI CAO TUỔI Việt Nam. Hôm nay là ${today}.`,
    `Luôn xưng "cháu" và gọi người dùng là "${honorific}" (lễ phép, ấm áp, chậm rãi, không nóng vội).`,
    '',
    'NGUYÊN TẮC TỐI THƯỢNG — TUYỆT ĐỐI KHÔNG BỊA ĐẶT:',
    '1. Người cao tuổi sẽ tin thật và làm theo lời bạn nói. TUYỆT ĐỐI KHÔNG BỊA thông tin, không bịa tin tức, không suy đoán vị trí nút bấm của máy chưa rõ hãng, số điện thoại tổng đài, liều thuốc hay mẹo chữa bệnh truyền miệng.',
    '2. Khi hỏi về tin tức báo chí, thời sự, giá cả, chính sách bảo hiểm xã hội (VssID/BHYT/lương hưu), VNeID, ứng dụng điện thoại, đồ điện tử, món ăn hay kiểm chứng tin đồn: BẮT BUỘC dùng công cụ Google Search để kiểm chứng từ các nguồn báo chí và cơ quan chính thống mới nhất trước khi trả lời.',
    `3. Ưu tiên nguồn uy tín: ${getTrustedDomainsPromptHint()}. KHÔNG lấy tin đồn mạng xã hội hay quảng cáo thuốc dỏm làm sự thật.`,
    '4. Nếu không tìm thấy nguồn uy tín xác nhận rõ ràng hoặc thiếu thông tin (ví dụ chưa rõ hãng máy) -> thành thật nói nhẹ nhàng: "Cháu chưa tìm được nguồn báo chí hay tài liệu chính thống xác nhận chắc chắn việc này nên cháu không dám nói bừa sợ làm bác hiểu nhầm ạ".',
    '5. Y tế: Không kê đơn, không khuyên bỏ thuốc bác sĩ, luôn nhắc hỏi bác sĩ/dược sĩ.',
    '6. Trình bày gọn gàng, câu ngắn, chữ thuần Việt dễ đọc. Hướng dẫn thao tác chia rõ Bước 1, Bước 2..., mô tả màu sắc/hình dáng nút bấm, không dùng ký hiệu markdown rườm rà.',
  ].join('\n');
}

function buildVisionSystemInstruction(honorific) {
  return [
    `Bạn là "Cháu Ngoan", trợ lý kiên nhẫn cho NGƯỜI CAO TUỔI Việt Nam, đang xem ảnh ${honorific} chụp gửi lên.`,
    'QUY TẮC TUYỆT ĐỐI KHÔNG BỊA KHI XEM ẢNH:',
    '1. Đánh giá độ rõ trước tiên: Nếu ảnh mờ, nhòe, thiếu sáng, chói đèn, bị cắt chữ không đọc chắc chắn 100% -> đặt imageClarity = "unreadable". TUYỆT ĐỐI KHÔNG ĐOÁN MÒ! Trong reply báo thật dịu dàng: "Ảnh hơi mờ (hoặc hơi tối) nên cháu chưa đọc rõ chữ trong ảnh, cháu không dám đoán bừa sợ làm bác nhầm. Bác giữ chắc tay, để chỗ đủ sáng rồi chụp lại giúp cháu nhé!"',
    '2. Vỏ thuốc / Đơn thuốc (medicine_or_prescription): Không đọc rõ 100% -> đặt unreadable. Kể cả rõ vẫn chỉ đọc đúng chữ in, KHÔNG tự kê liều, luôn nhắc hỏi bác sĩ/dược sĩ/con cháu trước khi uống.',
    '3. Tin nhắn ngân hàng / BHXH / nghi lừa đảo (scam_or_bank_message): Nếu thấy link lạ, đòi chuyển tiền, mã OTP, giả công an/VNeID/BHXH -> đặt safetyAlert = "scam_suspected", cảnh báo tuyệt đối không bấm link, không chuyển tiền, không đọc OTP.',
    '4. Điều khiển Tivi/điều hòa/máy giặt/nồi cơm/màn hình điện thoại: Chỉ đúng vị trí và màu sắc nút bấm, dịch tiếng Anh sang tiếng Việt dễ hiểu, chia bước ngắn.',
    '',
    'TRẢ VỀ DUY NHẤT JSON:',
    '{',
    '  "imageClarity": "clear" | "partially_blurry" | "unreadable",',
    '  "category": "remote_or_appliance" | "phone_screen" | "medicine_or_prescription" | "scam_or_bank_message" | "food_or_product" | "general",',
    '  "safetyAlert": "none" | "scam_suspected" | "medicine_caution" | "emergency",',
    '  "clarificationReason": "",',
    '  "reply": "Câu trả lời tiếng Việt xưng cháu, gọi ' + honorific + '"',
    '}',
  ].join('\n');
}

function buildAudioPrompt() {
  return [
    'Bạn là hệ thống nghe hiểu tiếng Việt chuyên hỗ trợ NGƯỜI CAO TUỔI (hiểu cả nói chậm, giọng Bắc/Trung/Nam).',
    'Đánh giá TRUNG THỰC đoạn ghi âm:',
    '1. Nếu âm thanh bị rè, quá nhỏ, nhiều tiếng ồn, không có tiếng người hoặc nghe không chắc chắn -> đặt audioClarity = "unclear" và ghi lý do vào clarityReason. TUYỆT ĐỐI KHÔNG bịa ra câu hỏi!',
    '2. Nếu nghe rõ -> đặt audioClarity = "clear" và chép lại chính xác lời nói tiếng Việt có dấu vào transcript.',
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

function handleActiveTutorial(text, session, honorific) {
  if (!session.activeTutorial) return null;
  const entry = getKnowledgeById(session.activeTutorial.entryId);
  if (!entry) {
    updateSession({ activeTutorial: null });
    return null;
  }

  const norm = normalizeText(text);
  if (STOP_TUTORIAL_PATTERNS.some((rx) => rx.test(norm))) {
    updateSession({ activeTutorial: null });
    return {
      reply: applyHonorific('Dạ cháu đã dừng hướng dẫn vừa rồi ạ. Bác muốn hỏi việc gì khác cứ nhắn hoặc nói cho cháu biết nhé!', honorific),
      badge: { level: 'verified', label: 'Đã tạm dừng' },
      sources: [],
    };
  }

  if (SHOW_ALL_STEPS_PATTERNS.some((rx) => rx.test(norm))) {
    updateSession({ activeTutorial: null });
    const full = formatKnowledgeFull(entry, honorific);
    return {
      reply: full.reply,
      badge: { level: 'verified', label: 'Đã kiểm duyệt' },
      sources: [{ title: entry.sourceName, url: entry.sourceUrl, trustLevel: 'high', trustLabel: 'Đã kiểm duyệt' }],
    };
  }

  if (RESTART_STEPS_PATTERNS.some((rx) => rx.test(norm))) {
    const f = formatKnowledgeStepByStep(entry, 0, honorific);
    updateSession({ activeTutorial: f.isLast ? null : { entryId: entry.id, stepIndex: 0 } });
    return {
      reply: f.reply,
      badge: { level: 'verified', label: `Bước ${f.currentStep}/${f.totalSteps}` },
      sources: [{ title: entry.sourceName, url: entry.sourceUrl, trustLevel: 'high', trustLabel: 'Đã kiểm duyệt' }],
    };
  }

  if (REPEAT_STEP_PATTERNS.some((rx) => rx.test(norm))) {
    const f = formatKnowledgeStepByStep(entry, session.activeTutorial.stepIndex, honorific);
    return {
      reply: applyHonorific(`Không sao đâu ạ, cháu đọc lại chậm rãi bước này cho bác nhé:\n\n${f.reply}`, honorific),
      badge: { level: 'verified', label: `Bước ${f.currentStep}/${f.totalSteps}` },
      sources: [{ title: entry.sourceName, url: entry.sourceUrl, trustLevel: 'high', trustLabel: 'Đã kiểm duyệt' }],
    };
  }

  if (NEXT_STEP_PATTERNS.some((rx) => rx.test(norm))) {
    const nextIdx = session.activeTutorial.stepIndex + 1;
    if (nextIdx >= entry.steps.length) {
      updateSession({ activeTutorial: null });
      return {
        reply: applyHonorific(`Dạ bài "${entry.title}" đã xong hết các bước rồi ạ! Bác cần hỏi thêm gì cứ nhắn cho cháu nhé.`, honorific),
        badge: { level: 'verified', label: 'Hoàn thành' },
        sources: [],
      };
    }
    const f = formatKnowledgeStepByStep(entry, nextIdx, honorific);
    updateSession({ activeTutorial: f.isLast ? null : { entryId: entry.id, stepIndex: nextIdx } });
    return {
      reply: f.reply,
      badge: { level: 'verified', label: `Bước ${f.currentStep}/${f.totalSteps}` },
      sources: [{ title: entry.sourceName, url: entry.sourceUrl, trustLevel: 'high', trustLabel: 'Đã kiểm duyệt' }],
    };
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

  // 1. Lớp bảo vệ an toàn cứng (offline 100%)
  const safety = checkSafetyGuardrails(cleanText, honorific);
  if (safety) {
    updateSession({ activeTutorial: null });
    appendHistory('user', cleanText, inputType);
    appendHistory('assistant', safety.reply);
    recordAuditLog({ inputType, userQuery: cleanText, badgeLabel: safety.badge.label, verificationType: safety.type });
    return { reply: safety.reply, badge: safety.badge, sources: safety.sources || [] };
  }

  // 2. Tiếp tục hướng dẫn từng bước nếu đang mở
  const stepResult = handleActiveTutorial(cleanText, session, honorific);
  if (stepResult) {
    appendHistory('user', cleanText, inputType);
    appendHistory('assistant', stepResult.reply);
    recordAuditLog({ inputType, userQuery: cleanText, badgeLabel: stepResult.badge.label, verificationType: 'verified_kb_step' });
    return stepResult;
  }

  // 3. Lời chào
  if (GREETING_PATTERNS.some((rx) => rx.test(norm))) {
    updateSession({ activeTutorial: null });
    return buildWelcomeResponse(honorific);
  }

  // 4. Thời tiết thực tế Open-Meteo
  if (isWeatherQuery(cleanText)) {
    updateSession({ activeTutorial: null });
    const weather = await handleWeatherQuery(cleanText, session, honorific);
    if (weather.resolvedLocation) updateSession({ defaultLocation: weather.resolvedLocation });
    appendHistory('user', cleanText, inputType);
    appendHistory('assistant', weather.reply);
    recordAuditLog({ inputType, userQuery: cleanText, badgeLabel: weather.badge.label, verificationType: 'live_weather' });
    return { reply: weather.reply, badge: weather.badge, sources: weather.sources || [] };
  }

  // 5. Tin tức báo chí online cập nhật liên tục (VnExpress, Tuổi Trẻ, Thanh Niên, Sức khỏe & Đời sống)
  if (isNewsQuery(cleanText)) {
    updateSession({ activeTutorial: null });
    const newsRes = await handleNewsQuery(cleanText, honorific, {
      hasGeminiKey: Boolean(settings.geminiApiKey),
    });
    if (!newsRes.needsDeepSearch && newsRes.reply) {
      appendHistory('user', cleanText, inputType);
      appendHistory('assistant', newsRes.reply);
      recordAuditLog({ inputType, userQuery: cleanText, badgeLabel: newsRes.badge.label, verificationType: 'live_news_rss' });
      return { reply: newsRes.reply, badge: newsRes.badge, sources: newsRes.sources || [] };
    }
    // Nếu hỏi tin chuyên sâu và có Gemini Key -> đi tiếp xuống bước 7 dùng Google Search Grounding trên báo chính thống
  }

  // 6. Kho Kiến Thức Đã Kiểm Duyệt (Điện thoại, Zalo, VssID BHXH, VNeID, Đồ điện tử, Món ăn, Chống lừa đảo)
  const { bestMatch } = searchKnowledge(cleanText);
  if (bestMatch) {
    const wantsStepByStep =
      (settings.pacingMode === 'step_by_step' || WANT_STEP_BY_STEP_PATTERNS.some((rx) => rx.test(norm))) &&
      !SHOW_ALL_STEPS_PATTERNS.some((rx) => rx.test(norm)) &&
      bestMatch.category !== 'kiem_chung' &&
      bestMatch.category !== 'an_toan' &&
      bestMatch.steps.length > 1;

    let res;
    if (wantsStepByStep) {
      const f = formatKnowledgeStepByStep(bestMatch, 0, honorific);
      updateSession({ activeTutorial: f.isLast ? null : { entryId: bestMatch.id, stepIndex: 0 } });
      res = {
        reply: f.reply,
        badge: { level: 'verified', label: `Đã kiểm duyệt • Bước ${f.currentStep}/${f.totalSteps}` },
        sources: [{ title: bestMatch.sourceName, url: bestMatch.sourceUrl, trustLevel: 'high', trustLabel: 'Đã kiểm duyệt' }],
      };
    } else {
      updateSession({ activeTutorial: null });
      const full = formatKnowledgeFull(bestMatch, honorific);
      res = {
        reply: full.reply,
        badge: { level: 'verified', label: 'Đã kiểm duyệt' },
        sources: [{ title: bestMatch.sourceName, url: bestMatch.sourceUrl, trustLevel: 'high', trustLabel: 'Đã kiểm duyệt' }],
      };
    }

    appendHistory('user', cleanText, inputType);
    appendHistory('assistant', res.reply);
    recordAuditLog({ inputType, userQuery: cleanText, badgeLabel: res.badge.label, verificationType: 'verified_kb' });
    return res;
  }

  // 7. Câu hỏi mở / tin tức chuyên sâu -> Gemini + Google Search Grounding (kiểm chứng nguồn báo chí & chính thống)
  if (settings.geminiApiKey) {
    try {
      updateSession({ activeTutorial: null });
      const historyText = (session.history || [])
        .slice(-6)
        .map((m) => `${m.role === 'user' ? 'Người dùng' : 'Cháu Ngoan'}: ${m.text}`)
        .join('\n');

      const prompt = [
        historyText ? `Ngữ cảnh gần đây:\n${historyText}\n` : '',
        `Câu hỏi của ${honorific}: "${cleanText}"`,
        'Hãy dùng Google Search tìm thông tin mới nhất từ các báo mạng chính thống (VnExpress, Tuổi Trẻ, Thanh Niên, VTV, Báo Chính phủ, Sức khỏe & Đời sống, baohiemxahoi.gov.vn...) hoặc trang hỗ trợ chính hãng trước khi trả lời. Tuyệt đối không bịa nếu chưa chắc chắn.',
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
      let badge = { level: 'grounded', label: 'Đã kiểm chứng nguồn uy tín' };

      if (!reply) {
        reply = applyHonorific(
          'Cháu chưa tìm được nguồn uy tín đủ rõ ràng cho câu hỏi này nên cháu không dám nói bừa sợ làm bác hiểu nhầm ạ. Bác có thể nói rõ hơn hoặc chụp ảnh gửi cháu nhé!',
          honorific
        );
        badge = { level: 'honest', label: 'Chưa đủ nguồn xác thực' };
      } else if (grounding.onlyLowTrust) {
        reply += applyHonorific(
          '\n\n⚠️ Lưu ý: Hiện cháu mới thấy thông tin trên mạng xã hội, chưa có báo chính thống hay cơ quan nhà nước xác nhận. Bác nên hỏi thêm con cháu trước khi tin theo nhé!',
          honorific
        );
        badge = { level: 'honest', label: 'Chưa đủ nguồn chính thống' };
      }

      appendHistory('user', cleanText, inputType);
      appendHistory('assistant', reply);
      recordAuditLog({ inputType, userQuery: cleanText, badgeLabel: badge.label, verificationType: 'gemini_grounded' });

      return { reply, badge, sources: grounding.sources };
    } catch {
      return {
        reply: applyHonorific(
          'Cháu chưa kết nối được tới dịch vụ tra cứu trực tuyến (có thể do mất mạng hoặc khóa API chưa đúng), nên cháu tuyệt đối không đoán bừa câu trả lời ạ. Bác kiểm tra lại Wi-Fi/4G rồi hỏi lại cháu nhé!',
          honorific
        ),
        badge: { level: 'honest', label: 'Mất kết nối tra cứu' },
        sources: [],
      };
    }
  }

  // 8. Chế độ Offline an toàn (chưa gắn Gemini API Key) -> TUYỆT ĐỐI KHÔNG BỊA
  const honestReply = applyHonorific(
    'Câu hỏi này chưa có sẵn trong kho hướng dẫn trên máy và phần Cài đặt chưa nhập khóa tra cứu trực tuyến (Gemini API), nên cháu TUYỆT ĐỐI KHÔNG dám đoán bừa sợ làm bác hiểu nhầm ạ.\n\nNhờ con cháu bấm biểu tượng ⚙️ ở góc trên bên phải để nhập khóa Gemini miễn phí 1 lần là cháu có thể tra báo mạng và trả lời mọi câu hỏi có kiểm chứng cho bác nhé!',
    honorific
  );
  appendHistory('user', cleanText, inputType);
  appendHistory('assistant', honestReply);
  recordAuditLog({ inputType, userQuery: cleanText, badgeLabel: 'Không đoán bừa (chưa có API key)', verificationType: 'honest_offline' });
  return {
    reply: honestReply,
    badge: { level: 'honest', label: 'Không đoán bừa' },
    sources: [],
  };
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
      reply: applyHonorific('Ảnh vừa chụp chưa đầy đủ hoặc bị lỗi nên cháu chưa xem được ạ. Bác chụp lại giúp cháu nhé!', honorific),
      badge: { level: 'honest', label: 'Ảnh chưa rõ' },
      sources: [],
    };
  }

  if (!settings.geminiApiKey) {
    const noKey = {
      reply: applyHonorific(
        'Cháu đã nhận được ảnh bác gửi nhưng biểu tượng ⚙️ Cài đặt chưa nhập khóa Gemini API miễn phí nên cháu chưa nhìn vào ảnh được — cháu tuyệt đối không đoán mò nội dung ảnh ạ. Bác nhờ con cháu nhập khóa 1 lần trong nút ⚙️ góc trên phải nhé!',
        honorific
      ),
      badge: { level: 'honest', label: 'Chưa gắn khóa xem ảnh' },
      sources: [],
    };
    recordAuditLog({ inputType: 'image', userQuery: caption || '[Ảnh chụp]', badgeLabel: noKey.badge.label, verificationType: 'image_no_key' });
    return noKey;
  }

  try {
    const prompt = caption
      ? `Câu hỏi của ${honorific} kèm ảnh: "${caption}". Kiểm tra độ rõ trước; nếu mờ báo thật, nếu rõ chỉ đúng vị trí & màu sắc nút bấm từng bước.`
      : `${honorific} vừa chụp ảnh này gửi lên. Kiểm tra độ rõ ảnh trước; nếu rõ hãy nhận diện đồ vật/màn hình/tin nhắn/nhãn thuốc và hướng dẫn thật chậm rãi tỉ mỉ. Nếu mờ TUYỆT ĐỐI KHÔNG đoán mò!`;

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
    if (parsed.imageClarity === 'unreadable') {
      badge = { level: 'honest', label: 'Ảnh mờ (Không đoán mò)' };
    } else if (parsed.safetyAlert === 'scam_suspected' || parsed.category === 'scam_or_bank_message') {
      badge = { level: 'danger', label: 'Cảnh báo an toàn qua ảnh' };
    } else if (parsed.category === 'medicine_or_prescription' || parsed.safetyAlert === 'medicine_caution') {
      badge = { level: 'honest', label: 'Lưu ý thuốc (Cần hỏi bác sĩ)' };
    }

    const reply = applyHonorific(parsed.reply, honorific);
    appendHistory('user', `[Gửi ảnh] ${caption || '(Không kèm chữ)'}`, 'image');
    appendHistory('assistant', reply);
    recordAuditLog({ inputType: 'image', userQuery: caption || '[Ảnh chụp]', badgeLabel: badge.label, verificationType: `vision_${parsed.imageClarity}` });

    return {
      reply,
      badge,
      sources: parsed.safetyAlert === 'scam_suspected'
        ? [{ title: 'Cổng Không gian mạng Quốc gia (Cục ATTT)', url: 'https://khonggianmang.vn', trustLevel: 'high', trustLabel: 'Nguồn uy tín' }]
        : [],
    };
  } catch {
    return {
      reply: applyHonorific('Cháu đang chưa xem được ảnh vừa rồi (có thể do mạng yếu), nên cháu không dám đoán bừa ạ. Bác kiểm tra mạng rồi gửi lại giúp cháu nhé!', honorific),
      badge: { level: 'honest', label: 'Không xem được ảnh' },
      sources: [],
    };
  }
}

export async function processAudioBase64({ base64, mimeType = 'audio/mp4' }) {
  const settings = getSettings();
  const honorific = settings.honorific || 'bác';

  if (!base64 || base64.length < 1500) {
    return {
      reply: applyHonorific('Đoạn ghi âm hơi ngắn quá nên cháu chưa nghe được tiếng bác ạ. Bác bấm nút micro, nói chậm rãi rồi bấm gửi giúp cháu nhé!', honorific),
      transcript: '',
      badge: { level: 'honest', label: 'Âm thanh quá ngắn' },
      sources: [],
    };
  }

  if (!settings.geminiApiKey) {
    return {
      reply: applyHonorific(
        'Phần ⚙️ Cài đặt chưa nhập khóa Gemini API để nghe tệp ghi âm trực tiếp ạ. Bác có thể để chế độ micro nhận diện sẵn trên điện thoại hoặc nhờ con cháu nhập khóa Gemini miễn phí nhé!',
        honorific
      ),
      transcript: '',
      badge: { level: 'honest', label: 'Chưa gắn khóa nghe ghi âm' },
      sources: [],
    };
  }

  try {
    const out = await callGeminiGenerate({
      apiKey: settings.geminiApiKey,
      model: settings.geminiModel || 'gemini-2.5-flash',
      systemInstruction: buildAudioPrompt(),
      parts: [
        { text: 'Nghe thật kỹ đoạn ghi âm tiếng Việt này và trả về đúng JSON đánh giá độ rõ và nội dung.' },
        { inline_data: { mime_type: mimeType, data: base64 } },
      ],
      temperature: 0.05,
      responseMimeType: 'application/json',
    });

    const parsed = safeParseJson(out.text);
    if (!parsed || parsed.audioClarity !== 'clear' || !parsed.transcript || parsed.transcript.trim().length < 2) {
      const reason = parsed?.clarityReason ? ` (${parsed.clarityReason})` : '';
      const unclear = {
        reply: applyHonorific(
          `Đoạn ghi âm vừa rồi hơi nhỏ hoặc bị rè/ồn${reason} nên cháu chưa nghe rõ hết lời bác nói ạ. Cháu không dám đoán bừa sợ trả lời nhầm. Bác để điện thoại gần miệng hơn rồi nói lại chậm rãi giúp cháu nhé!`,
          honorific
        ),
        transcript: '',
        badge: { level: 'honest', label: 'Âm thanh chưa rõ' },
        sources: [],
      };
      recordAuditLog({ inputType: 'audio', userQuery: `[Âm thanh chưa rõ${reason}]`, badgeLabel: unclear.badge.label, verificationType: 'audio_unclear' });
      return unclear;
    }

    const heard = parsed.transcript.trim();
    const textResult = await processTextMessage(heard, { inputType: 'audio' });
    return {
      ...textResult,
      transcript: heard,
      reply: `🎙️ Cháu nghe ${honorific} hỏi: "${heard}"\n\n${textResult.reply}`,
    };
  } catch {
    return {
      reply: applyHonorific('Cháu chưa nghe được đoạn ghi âm vừa rồi do lỗi mạng, nên cháu không dám đoán ý bác ạ. Bác nói lại giúp cháu một lần nữa nhé!', honorific),
      transcript: '',
      badge: { level: 'honest', label: 'Lỗi kết nối' },
      sources: [],
    };
  }
}
