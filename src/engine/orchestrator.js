import { normalizeText, applyHonorific, capitalizeHonorific } from '../utils/vietnamese.js';
import { checkSafetyGuardrails } from './safetyGuard.js';
import { isWeatherQuery, handleWeatherQuery } from './weatherService.js';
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
  /^(quay lai menu|menu chinh|hoi chuyen khac)$/,
];

const NEXT_STEP_PATTERNS = [
  /^(xong|xong roi|roi|duoc roi|ok|tiep|tiep di|tiep theo|buoc tiep theo|xong roi buoc tiep theo|lam xong roi)$/,
  /\bbuoc tiep theo\b/,
  /\btiep di chau\b/,
];

const SHOW_ALL_STEPS_PATTERNS = [/\bxem het\b/, /\bdoc het\b/, /\btoan bo cac buoc\b/];
const RESTART_STEPS_PATTERNS = [/\bxem lai tu buoc 1\b/, /\blai tu dau\b/, /\bchi lai tung buoc\b/];
const REPEAT_STEP_PATTERNS = [/\blap lai\b/, /\bchua hieu\b/, /\bchua thay\b/, /\bnoi ro hon\b/];
const STOP_TUTORIAL_PATTERNS = [/\bdung huong dan\b/, /\bthoi khong xem nua\b/, /\bthoat huong dan\b/];

export function buildWelcomeResponse(honorific = 'bác') {
  const upper = capitalizeHonorific(honorific);
  return {
    reply: applyHonorific(
      [
        `Dạ cháu chào ${honorific}! Cháu là Cháu Ngoan — trợ lý riêng ngay trên điện thoại luôn sẵn sàng hướng dẫn bác thật chậm rãi, tỉ mỉ từng bước ạ.`,
        '',
        'Bác có thể hỏi cháu mọi chuyện hằng ngày:',
        '📱 Điện thoại & App: Tăng cỡ chữ, gọi video Zalo, xem YouTube, bật Wi-Fi...',
        '📺 Đồ điện tử trong nhà: Điều hòa, Tivi, máy giặt, nồi cơm, bếp từ, máy đo huyết áp...',
        '🌤️ Thời tiết thực tế ở nơi bác đang sống.',
        '🍲 Món ăn mềm dễ tiêu & dinh dưỡng cho người lớn tuổi.',
        '🛡️ Kiểm tra cuộc gọi, tin nhắn nghi lừa đảo & tin đồn trên mạng.',
        '',
        '🎙️ Ngại gõ chữ? Bác cứ bấm nút "Nói" to màu xanh để nói bình thường ạ.',
        '📷 Điều khiển hay màn hình khó hiểu? Bác bấm "Chụp ảnh" gửi lên để cháu chỉ đúng màu sắc, vị trí nút bấm nhé!',
        '',
        `${upper} muốn cháu giúp việc gì trước ạ?`,
      ].join('\n'),
      honorific
    ),
    badge: { level: 'verified', label: 'Chào bác • Sẵn sàng hỗ trợ' },
    sources: [],
    quickReplies: [
      'Thời tiết Hà Nội hôm nay',
      'Cách tăng cỡ chữ điện thoại',
      'Cách gọi video trên Zalo',
      'Cách dùng điều hòa tốt cho sức khỏe',
      'Cách nấu cháo mềm dễ tiêu',
    ],
  };
}

function buildTextSystemInstruction(honorific) {
  return [
    `Bạn là "Cháu Ngoan", trợ lý điện thoại hiếu thảo, kiên nhẫn dành riêng cho NGƯỜI CAO TUỔI Việt Nam.`,
    `Luôn xưng "cháu" và gọi người dùng là "${honorific}" (lễ phép, ấm áp, chậm rãi, không nóng vội).`,
    '',
    'NGUYÊN TẮC TỐI THƯỢNG — TUYỆT ĐỐI KHÔNG BỊA ĐẶT:',
    '1. Người cao tuổi sẽ tin thật và làm theo lời bạn nói. TUYỆT ĐỐI KHÔNG BỊA thông tin, vị trí nút của máy chưa rõ hãng, số điện thoại, liều thuốc hay mẹo chữa bệnh truyền miệng.',
    '2. Dùng công cụ Google Search để kiểm chứng từ các nguồn chính thống uy tín trước khi trả lời câu hỏi thực tế, đồ điện tử, món ăn hay tin đồn.',
    `3. Ưu tiên nguồn uy tín: ${getTrustedDomainsPromptHint()}. KHÔNG tin bài quảng cáo thuốc dỏm hay tin đồn mạng xã hội.`,
    '4. Nếu không tìm thấy nguồn uy tín xác nhận rõ ràng hoặc thiếu tên hãng máy -> thành thật nói: "Cháu chưa tìm được nguồn uy tín xác nhận chắc chắn việc này nên cháu không dám nói bừa sợ làm bác hiểu nhầm ạ", và mời bác nói rõ hơn hoặc chụp ảnh gửi lên.',
    '5. Y tế: Không kê đơn, không khuyên bỏ thuốc bác sĩ, luôn nhắc hỏi bác sĩ/dược sĩ.',
    '6. Trình bày câu ngắn, thuần Việt giản dị, chia Bước 1, Bước 2 rõ ràng, mô tả màu sắc/hình dáng nút bấm, không dùng markdown rườm rà.',
  ].join('\n');
}

function buildVisionSystemInstruction(honorific) {
  return [
    `Bạn là "Cháu Ngoan", trợ lý kiên nhẫn cho NGƯỜI CAO TUỔI Việt Nam, đang xem ảnh ${honorific} chụp gửi lên.`,
    'QUY TẮC TUYỆT ĐỐI KHÔNG BỊA KHI XEM ẢNH:',
    '1. Đánh giá độ rõ trước tiên: Nếu ảnh mờ, nhòe, thiếu sáng, chói đèn, bị cắt chữ không đọc chắc chắn 100% -> đặt imageClarity = "unreadable". TUYỆT ĐỐI KHÔNG ĐOÁN MÒ! Trong reply báo thật dịu dàng: "Ảnh hơi mờ (hoặc hơi tối) nên cháu chưa đọc rõ chữ trên nút bấm/nhãn, cháu không dám đoán bừa sợ làm bác nhầm. Bác nhờ giữ chắc tay, để chỗ đủ sáng rồi chụp lại giúp cháu nhé!"',
    '2. Vỏ thuốc / Đơn thuốc (medicine_or_prescription): Không đọc rõ 100% -> đặt unreadable. Kể cả rõ vẫn chỉ đọc đúng chữ in, KHÔNG tự kê liều, luôn nhắc hỏi bác sĩ/dược sĩ/con cháu trước khi uống.',
    '3. Tin nhắn ngân hàng / nghi lừa đảo (scam_or_bank_message): Nếu thấy link lạ, đòi chuyển tiền, mã OTP, giả công an/VNeID -> đặt safetyAlert = "scam_suspected", cảnh báo tuyệt đối không bấm link, không chuyển tiền, không đọc OTP.',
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
      reply: applyHonorific('Dạ cháu đã dừng hướng dẫn vừa rồi ạ. Bác muốn hỏi việc gì khác cứ nói hoặc nhắn cho cháu nhé!', honorific),
      badge: { level: 'verified', label: 'Đã tạm dừng hướng dẫn' },
      sources: [],
      quickReplies: ['Thời tiết hôm nay', 'Cách gọi video Zalo', 'Cách dùng điều hòa'],
    };
  }

  if (SHOW_ALL_STEPS_PATTERNS.some((rx) => rx.test(norm))) {
    updateSession({ activeTutorial: null });
    const full = formatKnowledgeFull(entry, honorific);
    return {
      reply: full.reply,
      badge: { level: 'verified', label: 'Đã kiểm duyệt (Kho kiến thức chuẩn)' },
      sources: [{ title: entry.sourceName, url: entry.sourceUrl, trustLevel: 'high', trustLabel: 'Đã kiểm duyệt' }],
      quickReplies: full.quickReplies,
    };
  }

  if (RESTART_STEPS_PATTERNS.some((rx) => rx.test(norm))) {
    const f = formatKnowledgeStepByStep(entry, 0, honorific);
    updateSession({ activeTutorial: f.isLast ? null : { entryId: entry.id, stepIndex: 0 } });
    return {
      reply: f.reply,
      badge: { level: 'verified', label: `Đã kiểm duyệt • Bước ${f.currentStep}/${f.totalSteps}` },
      sources: [{ title: entry.sourceName, url: entry.sourceUrl, trustLevel: 'high', trustLabel: 'Đã kiểm duyệt' }],
      quickReplies: f.quickReplies,
    };
  }

  if (REPEAT_STEP_PATTERNS.some((rx) => rx.test(norm))) {
    const f = formatKnowledgeStepByStep(entry, session.activeTutorial.stepIndex, honorific);
    return {
      reply: applyHonorific(`Không sao đâu ạ, cháu đọc lại chậm rãi bước này cho bác nhé:\n\n${f.reply}\n\n📷 Nếu trên máy nhìn hơi khác, bác bấm "Chụp ảnh" gửi cháu xem tận mắt ạ!`, honorific),
      badge: { level: 'verified', label: `Đã kiểm duyệt • Nhắc lại Bước ${f.currentStep}/${f.totalSteps}` },
      sources: [{ title: entry.sourceName, url: entry.sourceUrl, trustLevel: 'high', trustLabel: 'Đã kiểm duyệt' }],
      quickReplies: f.quickReplies,
    };
  }

  if (NEXT_STEP_PATTERNS.some((rx) => rx.test(norm))) {
    const nextIdx = session.activeTutorial.stepIndex + 1;
    if (nextIdx >= entry.steps.length) {
      updateSession({ activeTutorial: null });
      return {
        reply: applyHonorific(`Dạ bài "${entry.title}" đã xong hết các bước rồi ạ! Bác cần hỏi thêm chuyện gì cứ bảo cháu nhé.`, honorific),
        badge: { level: 'verified', label: 'Hoàn thành hướng dẫn' },
        sources: [],
        quickReplies: ['Xem lại từ Bước 1', 'Quay lại menu chính'],
      };
    }
    const f = formatKnowledgeStepByStep(entry, nextIdx, honorific);
    updateSession({ activeTutorial: f.isLast ? null : { entryId: entry.id, stepIndex: nextIdx } });
    return {
      reply: f.reply,
      badge: { level: 'verified', label: `Đã kiểm duyệt • Bước ${f.currentStep}/${f.totalSteps}` },
      sources: [{ title: entry.sourceName, url: entry.sourceUrl, trustLevel: 'high', trustLabel: 'Đã kiểm duyệt' }],
      quickReplies: f.quickReplies,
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
    return safety;
  }

  // 2. Hướng dẫn từng bước đang mở
  const stepResult = handleActiveTutorial(cleanText, session, honorific);
  if (stepResult) {
    appendHistory('user', cleanText, inputType);
    appendHistory('assistant', stepResult.reply);
    recordAuditLog({ inputType, userQuery: cleanText, badgeLabel: stepResult.badge.label, verificationType: 'verified_kb_step' });
    return stepResult;
  }

  // 3. Lời chào / Menu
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
    return weather;
  }

  // 5. Kho Kiến Thức Đã Kiểm Duyệt (offline 100%)
  const { bestMatch, related } = searchKnowledge(cleanText);
  if (bestMatch) {
    const wantsFull =
      settings.pacingMode === 'full' ||
      SHOW_ALL_STEPS_PATTERNS.some((rx) => rx.test(norm)) ||
      bestMatch.category === 'kiem_chung' ||
      bestMatch.category === 'an_toan' ||
      bestMatch.steps.length <= 1;

    let res;
    if (wantsFull) {
      updateSession({ activeTutorial: null });
      const full = formatKnowledgeFull(bestMatch, honorific);
      res = {
        reply: full.reply,
        badge: { level: 'verified', label: 'Đã kiểm duyệt (Kho kiến thức chuẩn)' },
        sources: [{ title: bestMatch.sourceName, url: bestMatch.sourceUrl, trustLevel: 'high', trustLabel: 'Đã kiểm duyệt' }],
        quickReplies: full.quickReplies,
      };
    } else {
      const f = formatKnowledgeStepByStep(bestMatch, 0, honorific);
      updateSession({ activeTutorial: f.isLast ? null : { entryId: bestMatch.id, stepIndex: 0 } });
      res = {
        reply: f.reply,
        badge: { level: 'verified', label: `Đã kiểm duyệt • Bước ${f.currentStep}/${f.totalSteps}` },
        sources: [{ title: bestMatch.sourceName, url: bestMatch.sourceUrl, trustLevel: 'high', trustLabel: 'Đã kiểm duyệt' }],
        quickReplies: f.quickReplies,
      };
    }

    appendHistory('user', cleanText, inputType);
    appendHistory('assistant', res.reply);
    recordAuditLog({ inputType, userQuery: cleanText, badgeLabel: res.badge.label, verificationType: 'verified_kb' });
    return res;
  }

  // 6. Câu hỏi mở -> Gemini + Google Search Grounding (nếu con cháu đã nhập GEMINI_API_KEY)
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
        'Hãy kiểm chứng bằng Google Search từ nguồn uy tín trước khi trả lời. Tuyệt đối không bịa nếu chưa chắc chắn.',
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
      let badge = { level: 'grounded', label: 'Đã kiểm chứng nguồn uy tín (Google Search)' };

      if (!reply) {
        reply = applyHonorific(
          'Cháu chưa tìm được nguồn uy tín đủ rõ ràng cho câu hỏi này nên cháu không dám nói bừa sợ làm bác hiểu nhầm ạ. Bác có thể nói rõ hơn hoặc chụp ảnh gửi cháu nhé!',
          honorific
        );
        badge = { level: 'honest', label: 'Không đoán bừa (Chưa đủ nguồn)' };
      } else if (grounding.onlyLowTrust) {
        reply += applyHonorific(
          '\n\n⚠️ Lưu ý minh bạch: Hiện cháu mới thấy bài trên mạng xã hội, chưa có nguồn cơ quan chính thống xác nhận đầy đủ. Bác nên hỏi thêm con cháu trước khi làm theo nhé!',
          honorific
        );
        badge = { level: 'honest', label: 'Chưa đủ nguồn chính thống' };
      } else if (!grounding.hasHighTrust && grounding.totalCount > 0) {
        badge = { level: 'grounded', label: 'Đã tra cứu Google Search (Tham khảo)' };
      }

      appendHistory('user', cleanText, inputType);
      appendHistory('assistant', reply);
      recordAuditLog({ inputType, userQuery: cleanText, badgeLabel: badge.label, verificationType: 'gemini_grounded' });

      return {
        reply,
        badge,
        sources: grounding.sources,
        quickReplies: ['Cháu giải thích chậm hơn được không?', 'Hỏi chuyện khác'],
      };
    } catch {
      return {
        reply: applyHonorific(
          'Cháu chưa kết nối được tới dịch vụ tra cứu trực tuyến (có thể do mất mạng hoặc khóa API chưa đúng), nên cháu tuyệt đối không đoán bừa câu trả lời ạ. Bác kiểm tra Wi-Fi/4G rồi hỏi lại cháu nhé!',
          honorific
        ),
        badge: { level: 'honest', label: 'Không kết nối được tra cứu (Không đoán bừa)' },
        sources: [],
        quickReplies: ['Cách bật Wi-Fi trên điện thoại', 'Quay lại menu chính'],
      };
    }
  }

  // 7. Chế độ Offline an toàn (chưa điền Gemini API Key) -> TUYỆT ĐỐI KHÔNG BỊA
  const lines = [
    'Câu hỏi này chưa có sẵn trong Kho kiến thức đã kiểm duyệt trên máy, và mục Cài đặt chưa nhập khóa tra cứu trực tuyến (Gemini API) nên cháu TUYỆT ĐỐI KHÔNG dám đoán bừa sợ hướng dẫn sai cho bác ạ.',
    '',
  ];
  if (related.length > 0) {
    lines.push('📌 Một số bài hướng dẫn ĐÃ KIỂM DUYỆT gần với điều bác hỏi:');
    related.forEach((e, i) => lines.push(`${i + 1}. ${e.title}`));
    lines.push('');
  }
  lines.push('👉 Bác có thể chọn chủ đề gợi ý bên dưới, hỏi thời tiết thực tế bất kỳ tỉnh nào, hoặc nhờ con cháu mở mục "⚙️ Cài đặt" nhập khóa Gemini miễn phí để cháu tra cứu nguồn uy tín, xem ảnh và nghe ghi âm giọng địa phương nhé!');

  const honestRes = {
    reply: applyHonorific(lines.join('\n'), honorific),
    badge: { level: 'honest', label: 'Chế độ Offline an toàn — Không đoán bừa' },
    sources: [],
    quickReplies: related.length > 0 ? related.map((e) => e.title) : ['Thời tiết Hà Nội hôm nay', 'Cách tăng cỡ chữ điện thoại', 'Cách dùng điều hòa'],
  };
  appendHistory('user', cleanText, inputType);
  appendHistory('assistant', honestRes.reply);
  recordAuditLog({ inputType, userQuery: cleanText, badgeLabel: honestRes.badge.label, verificationType: 'honest_offline' });
  return honestRes;
}

export async function processImageBase64({ base64, mimeType = 'image/jpeg', caption = '' }) {
  const settings = getSettings();
  const honorific = settings.honorific || 'bác';

  if (caption) {
    const capSafety = checkSafetyGuardrails(caption, honorific);
    if (capSafety && capSafety.type === 'emergency_medical') return capSafety;
  }

  if (!base64 || base64.length < 700) {
    return {
      reply: applyHonorific('Ảnh vừa chụp chưa đầy đủ hoặc bị lỗi nên cháu chưa xem được ạ. Bác chụp lại giúp cháu nhé!', honorific),
      badge: { level: 'honest', label: 'Ảnh chưa hợp lệ (Không đoán mò)' },
      sources: [],
      quickReplies: ['Cách chụp ảnh rõ nét trên điện thoại'],
    };
  }

  if (!settings.geminiApiKey) {
    const noKey = {
      reply: applyHonorific(
        'Cháu đã nhận được ảnh bác chụp rồi ạ! Nhưng mục "⚙️ Cài đặt" trên điện thoại chưa nhập khóa Gemini API (miễn phí) nên cháu chưa nhìn vào ảnh được — cháu tuyệt đối không đoán mò nội dung ảnh sợ làm bác bấm nhầm ạ.\n\n👉 Nhờ con cháu vào tab "⚙️ Cài đặt" dán khóa Gemini API 1 lần duy nhất là từ sau bác cứ chụp điều khiển, điện thoại, nhãn thuốc gửi lên cháu chỉ tận tay luôn nhé!',
        honorific
      ),
      badge: { level: 'honest', label: 'Chưa gắn khóa xem ảnh (Không đoán mò)' },
      sources: [],
      quickReplies: ['Cách dùng điều hòa', 'Cách dùng Tivi', 'Cách nhận biết lừa đảo'],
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

    let badge = { level: 'vision', label: 'Đã xem ảnh (Gemini Vision — Không đoán mò)' };
    let quickReplies = ['Cháu chỉ rõ thêm nút khác', 'Quay lại menu chính'];
    if (parsed.imageClarity === 'unreadable') {
      badge = { level: 'honest', label: 'Ảnh hơi mờ / thiếu sáng (Từ chối đoán mò)' };
      quickReplies = ['Cách chụp ảnh rõ nét trên điện thoại'];
    } else if (parsed.safetyAlert === 'scam_suspected' || parsed.category === 'scam_or_bank_message') {
      badge = { level: 'danger', label: 'Kiểm tra an toàn tin nhắn qua ảnh' };
    } else if (parsed.category === 'medicine_or_prescription' || parsed.safetyAlert === 'medicine_caution') {
      badge = { level: 'honest', label: 'Đọc nhãn thuốc thận trọng (Cần hỏi bác sĩ/dược sĩ)' };
    }

    const reply = applyHonorific(parsed.reply, honorific);
    appendHistory('user', `[Gửi ảnh] ${caption || '(Không kèm chữ)'}`, 'image');
    appendHistory('assistant', reply);
    recordAuditLog({ inputType: 'image', userQuery: caption || '[Ảnh chụp]', badgeLabel: badge.label, verificationType: `vision_${parsed.imageClarity}` });

    return {
      reply,
      badge,
      sources: parsed.safetyAlert === 'scam_suspected'
        ? [{ title: 'Cổng Không gian mạng Quốc gia (Cục ATTT)', url: 'https://khonggianmang.vn', trustLevel: 'high', trustLabel: 'Nguồn uy tín cao' }]
        : [],
      quickReplies,
    };
  } catch {
    return {
      reply: applyHonorific('Cháu đang không xem được ảnh vừa rồi (có thể do mạng yếu), nên cháu không dám đoán bừa ạ. Bác kiểm tra mạng rồi gửi lại giúp cháu nhé!', honorific),
      badge: { level: 'honest', label: 'Không xem được ảnh (Không đoán mò)' },
      sources: [],
      quickReplies: ['Quay lại menu chính'],
    };
  }
}

export async function processAudioBase64({ base64, mimeType = 'audio/mp4' }) {
  const settings = getSettings();
  const honorific = settings.honorific || 'bác';

  if (!base64 || base64.length < 1500) {
    return {
      reply: applyHonorific('Đoạn ghi âm hơi ngắn quá nên cháu chưa nghe được tiếng bác ạ. Bác bấm nút "Nói", nói chậm rãi rồi bấm "Dừng & Gửi" giúp cháu nhé!', honorific),
      transcript: '',
      badge: { level: 'honest', label: 'Âm thanh quá ngắn (Không đoán mò)' },
      sources: [],
      quickReplies: ['Thời tiết hôm nay', 'Cách dùng điện thoại'],
    };
  }

  if (!settings.geminiApiKey) {
    return {
      reply: applyHonorific(
        'Mục Cài đặt chưa nhập khóa Gemini API để nghe tệp ghi âm trực tiếp ạ. Bác có thể chuyển chế độ Micro sang "Nhận diện giọng nói có sẵn trên máy" hoặc nhờ con cháu dán khóa Gemini API vào mục Cài đặt nhé!',
        honorific
      ),
      transcript: '',
      badge: { level: 'honest', label: 'Chưa gắn khóa nghe ghi âm' },
      sources: [],
      quickReplies: ['Quay lại menu chính'],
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
          `Đoạn ghi âm vừa rồi hơi nhỏ hoặc bị rè/ồn${reason} nên cháu chưa nghe rõ hết lời bác nói ạ. Cháu không dám đoán bừa sợ hướng dẫn nhầm.\n\n🎙️ Bác để điện thoại gần miệng hơn một chút, tránh chỗ tiếng quạt/tivi lớn rồi nói lại chậm rãi giúp cháu nhé!`,
          honorific
        ),
        transcript: '',
        badge: { level: 'honest', label: 'Âm thanh chưa rõ (Từ chối đoán mò)' },
        sources: [],
        quickReplies: ['Quay lại menu chính'],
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
      reply: applyHonorific('Cháu chưa nghe được đoạn ghi âm vừa rồi do lỗi kết nối mạng, nên cháu không dám đoán ý bác ạ. Bác nói lại giúp cháu một lần nữa nhé!', honorific),
      transcript: '',
      badge: { level: 'honest', label: 'Lỗi kết nối nghe ghi âm (Không đoán mò)' },
      sources: [],
      quickReplies: ['Quay lại menu chính'],
    };
  }
}
