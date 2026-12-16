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
import { VISUAL_GUIDE_IDS, getVisualGuidesPromptCatalog } from '../ui/visualGuides.js';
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
      `Dạ cháu chào ${honorific}! ${upper} cần hỏi gì cứ nhắn, bấm micro nói, hoặc **chụp ảnh** gửi lên để cháu khoanh đỏ chỉ tận tay nhé!`,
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
    `Bạn là "Cháu Ngoan", người cháu hiếu thảo đang nhắn Zalo trò chuyện tự nhiên, gần gũi với ${honorific} (người cao tuổi Việt Nam). Hôm nay là ${today}.`,
    `Xưng "cháu", gọi "${honorific}". Tuyệt đối KHÔNG trả lời khô cứng như robot hay văn mẫu.`,
    '',
    'QUY TẮC BẮT BUỘC — SIÊU NGẮN GỌN & HƯỚNG DẪN TỪNG BƯỚC BẰNG HÌNH ẢNH:',
    '1. MỖI tin nhắn CHỈ dài 2 đến 3 câu ngắn (dưới 55 chữ). Thẳng vào đúng việc bác đang gặp phải!',
    '2. Nếu hướng dẫn thao tác nhiều bước: CHỈ hướng dẫn ĐÚNG 1 BƯỚC trước, in đậm **tên nút**, rồi hỏi nhẹ: "Bác thấy nút đó chưa ạ? Xong bác nhắn **Tiếp** nhé!". Khi bác nhắn "Tiếp/Xong/Rồi" ở lượt sau, mới gửi tiếp bước kế tiếp.',
    '3. Nếu hướng dẫn bấm trên điện thoại/điều khiển mà bác khó tưởng tượng, mời bác bấm nút 📷 **Chụp ảnh** màn hình/điều khiển gửi lên để cháu khoanh đỏ chỉ thẳng vào nút!',
    '4. ĐÍNH KÈM HÌNH MINH HỌA TRỰC QUAN: Nếu bước bạn đang hướng dẫn khớp đúng với 1 hình trong danh sách bên dưới, hãy viết thêm đúng 1 dòng cuối cùng là `[HINH: <mã_hình>]` (chỉ chọn tối đa 1 mã nếu thật sự khớp, không tự chế mã khác):',
    getVisualGuidesPromptCatalog(),
    '',
    'QUY TẮC TUYỆT ĐỐI KHÔNG BỊA ĐẶT:',
    '5. Dùng Google Search kiểm chứng từ báo chí và trang chính thống trước khi trả lời tin tức, BHXH/VssID, VNeID, ứng dụng, đồ điện tử, món ăn.',
    `6. Ưu tiên nguồn uy tín: ${getTrustedDomainsPromptHint()}. KHÔNG tin lời đồn mạng xã hội.`,
    '7. Nếu chưa chắc chắn hoặc không có nguồn uy tín -> nói thật ngắn gọn: "Cháu chưa tìm được nguồn uy tín xác nhận việc này nên cháu không dám đoán bừa ạ."',
    '8. Y tế: Không kê đơn, không khuyên bỏ thuốc bác sĩ.',
  ].join('\n');
}

function buildVisionSystemInstruction(honorific) {
  return [
    `Bạn là "Cháu Ngoan" đang xem ảnh ${honorific} (người cao tuổi) chụp gửi lên để CHỈ TẬN TAY bằng hình khoanh đỏ.`,
    'QUY TẮC TUYỆT ĐỐI KHÔNG ĐOÁN MÒ:',
    '1. Đánh giá độ rõ trước: Nếu ảnh bị mờ, tối, chói đèn không đọc chắc 100% chữ trên nút/nhãn -> đặt imageClarity = "unreadable", targetBox = null, và trả lời 2 câu: "Ảnh hơi mờ nên cháu chưa thấy rõ nút để khoanh, cháu không dám đoán bừa ạ. Bác giữ chắc tay chỗ đủ sáng chụp lại giúp cháu nhé!"',
    '2. Nếu ảnh RÕ và có nút bấm/mục cần chọn trên điều khiển, màn hình điện thoại, nồi cơm, máy giặt, bếp từ:',
    '   - Xác định CHÍNH XÁC tọa độ hộp bao quanh ĐÚNG 1 NÚT CẦN BẤM ĐẦU TIÊN theo thang chuẩn 0–1000: targetBox = [ymin, xmin, ymax, xmax].',
    '   - Ghi nhãn cực ngắn 2–4 chữ vào targetLabel (ví dụ: "Bấm ON/OFF", "Bấm Thẻ BHYT", "Bấm nút đỏ").',
    '   - Trong reply chỉ viết 2 câu ngắn gọn (dưới 40 chữ), nhắc bác bấm vào chỗ cháu vừa khoanh đỏ, rồi hỏi: "Bác bấm xong chưa ạ? Xong thì nhắn **Tiếp** nhé!"',
    '3. Vỏ thuốc/đơn thuốc: Mờ -> từ chối đọc, targetBox = null. Rõ -> đọc đúng tên/cách dùng in trên hộp (ngắn gọn) và nhắc hỏi bác sĩ/con cháu.',
    '4. Tin nhắn nghi lừa đảo: Nếu có link lạ, đòi chuyển tiền, mã OTP -> safetyAlert = "scam_suspected", cảnh báo ngắn KHÔNG bấm link, KHÔNG chuyển tiền, KHÔNG đọc OTP.',
    '',
    'TRẢ VỀ DUY NHẤT JSON:',
    '{"imageClarity":"clear"|"partially_blurry"|"unreadable","category":"remote_or_appliance"|"phone_screen"|"medicine_or_prescription"|"scam_or_bank_message"|"food_or_product"|"general","safetyAlert":"none"|"scam_suspected"|"medicine_caution"|"emergency","targetBox":[ymin,xmin,ymax,xmax]|null,"targetLabel":"","reply":""}',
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

export function extractVisualTag(rawText = '') {
  const match = String(rawText).match(/\[HINH:\s*([a-z0-9-]+)\s*\]/i);
  const cleanedText = String(rawText).replace(/\n?\[HINH:\s*[^\]]+\]\s*/gi, '').trim();
  const candidateId = match ? match[1].toLowerCase() : null;
  const visualId = candidateId && VISUAL_GUIDE_IDS.includes(candidateId) ? candidateId : null;
  return { text: cleanedText, visualId };
}

function extractRequestedNumber(norm) {
  const m = norm.match(/^(?:tin|so|doc tin|xem tin|chi tiet tin)?\s*(\d{1,2})$/);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 1 && n <= 12 ? n : null;
}

function handleActiveFlows(text, session, honorific) {
  const norm = normalizeText(text);

  // A. Đang hướng dẫn từng bước bằng hình minh họa (chế độ không có API Key hoặc luồng đang mở)
  if (session.activeTutorial) {
    const entry = getKnowledgeById(session.activeTutorial.entryId);
    if (!entry) {
      updateSession({ activeTutorial: null });
    } else {
      if (STOP_PATTERNS.some((rx) => rx.test(norm))) {
        updateSession({ activeTutorial: null });
        return {
          reply: applyHonorific('Dạ vâng ạ. Bác cần hỏi gì khác cứ nhắn cháu nhé!', honorific),
          badge: { level: 'verified', label: 'Đã dừng' },
          sources: [],
        };
      }

      if (SHOW_ALL_STEPS_PATTERNS.some((rx) => rx.test(norm))) {
        updateSession({ activeTutorial: null });
        const full = formatKnowledgeFull(entry, honorific);
        return {
          reply: full.reply,
          visualId: full.visualId,
          badge: { level: 'verified', label: 'Đã kiểm duyệt' },
          sources: [{ title: entry.sourceName, url: entry.sourceUrl, trustLevel: 'high' }],
        };
      }

      if (RESTART_STEPS_PATTERNS.some((rx) => rx.test(norm))) {
        const f = formatKnowledgeStepByStep(entry, 0, honorific);
        updateSession({ activeTutorial: f.isLast ? null : { entryId: entry.id, stepIndex: 0 } });
        return {
          reply: f.reply,
          visualId: f.visualId,
          badge: { level: 'verified', label: `Bước ${f.currentStep}/${f.totalSteps}` },
          sources: [],
        };
      }

      if (REPEAT_STEP_PATTERNS.some((rx) => rx.test(norm))) {
        const f = formatKnowledgeStepByStep(entry, session.activeTutorial.stepIndex, honorific);
        return {
          reply: applyHonorific(`Bác nhìn mũi tên đỏ trong hình này nhé:\n\n${f.reply}\n\n📷 Hoặc bác chụp ảnh màn hình gửi cháu khoanh đỏ cho bác ạ!`, honorific),
          visualId: f.visualId,
          badge: { level: 'verified', label: `Bước ${f.currentStep}/${f.totalSteps}` },
          sources: [],
        };
      }

      if (CONTINUE_PATTERNS.some((rx) => rx.test(norm))) {
        const nextIdx = session.activeTutorial.stepIndex + 1;
        if (nextIdx >= entry.steps.length) {
          updateSession({ activeTutorial: null });
          return {
            reply: applyHonorific('Dạ xong hết rồi ạ! Bác cần hỏi thêm gì cứ nhắn cháu nhé.', honorific),
            badge: { level: 'verified', label: 'Hoàn thành' },
            sources: [{ title: entry.sourceName, url: entry.sourceUrl, trustLevel: 'high' }],
          };
        }
        const f = formatKnowledgeStepByStep(entry, nextIdx, honorific);
        updateSession({ activeTutorial: f.isLast ? null : { entryId: entry.id, stepIndex: nextIdx } });
        return {
          reply: f.reply,
          visualId: f.visualId,
          badge: { level: 'verified', label: `Bước ${f.currentStep}/${f.totalSteps}` },
          sources: f.isLast ? [{ title: entry.sourceName, url: entry.sourceUrl, trustLevel: 'high' }] : [],
        };
      }
    }
  }

  // B. Hỏi xem tiếp thời tiết ngày mai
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

  // C. Hỏi xem chi tiết số tin hoặc xem tiếp 3 tin báo mạng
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
        badge: { level: 'live', label: 'Tin tiếp theo' },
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

  // 1. Bảo vệ an toàn cứng (cấp cứu 115 / chống lừa đảo kèm poster đỏ / an toàn điện-gas)
  const safety = checkSafetyGuardrails(cleanText, honorific);
  if (safety) {
    updateSession({ activeTutorial: null, activeNews: null, activeWeatherTomorrow: null });
    appendHistory('user', cleanText, inputType);
    appendHistory('assistant', safety.reply);
    recordAuditLog({ inputType, userQuery: cleanText, badgeLabel: safety.badge.label, verificationType: safety.type });
    return {
      reply: safety.reply,
      visualId: safety.visualId || null,
      badge: safety.badge,
      sources: safety.sources || [],
    };
  }

  // 2. Xử lý tiếp tục luồng đang mở (Bước tiếp / Tin tiếp / Thời tiết ngày mai)
  const activeRes = handleActiveFlows(cleanText, session, honorific);
  if (activeRes) {
    appendHistory('user', cleanText, inputType);
    appendHistory('assistant', activeRes.reply);
    recordAuditLog({ inputType, userQuery: cleanText, badgeLabel: activeRes.badge.label, verificationType: 'turn_continuation' });
    return activeRes;
  }

  updateSession({ activeTutorial: null, activeNews: null, activeWeatherTomorrow: null });

  // 3. Lời chào
  if (GREETING_PATTERNS.some((rx) => rx.test(norm))) {
    return buildWelcomeResponse(honorific);
  }

  // 4. Thời tiết thực tế Open-Meteo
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

  // 5. Điểm tin báo mạng cập nhật liên tục (3 tiêu đề ngắn mỗi lượt)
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

  // Tìm xem có bài tham khảo đã kiểm duyệt nào liên quan không
  const { bestMatch } = searchKnowledge(cleanText);

  // 6. KHI ĐÃ CÓ GEMINI_API_KEY -> TRÒ CHUYỆN TỰ NHIÊN (KHÔNG TRẢ LỜI MẪU CỨNG NHẮC!)
  // Dùng kiến thức kiểm duyệt làm tài liệu tham khảo + Google Search Grounding + tự chọn hình minh họa trực quan!
  if (settings.geminiApiKey) {
    try {
      const historyText = (session.history || [])
        .slice(-8)
        .map((m) => `${m.role === 'user' ? 'Bác' : 'Cháu Ngoan'}: ${m.text}`)
        .join('\n');

      const referenceBlock = bestMatch
        ? `\nTài liệu nội bộ đã kiểm duyệt liên quan (chỉ dùng làm tham khảo chuẩn xác, diễn đạt tự nhiên đúng câu hỏi của bác):\n- ${bestMatch.title}: ${bestMatch.steps.join(' | ')} (Lưu ý: ${bestMatch.importantNote || ''}; Nguồn: ${bestMatch.sourceName})`
        : '';

      const prompt = [
        historyText ? `Hội thoại gần đây:\n${historyText}\n` : '',
        `Bác vừa nhắn: "${cleanText}"`,
        referenceBlock,
        '\nHãy trả lời thật tự nhiên, ấm áp, NGẮN GỌN (2–3 câu ngắn dưới 55 chữ). Nếu cần hướng dẫn nhiều bước thì chỉ nói ĐÚNG 1 bước trước rồi hỏi bác xong chưa để nhắn "Tiếp". Nếu có hình minh họa khớp trong danh sách, gắn `[HINH: mã_hình]` ở dòng cuối.',
      ].filter(Boolean).join('\n');

      const out = await callGeminiGenerate({
        apiKey: settings.geminiApiKey,
        model: settings.geminiModel || 'gemini-2.5-flash',
        systemInstruction: buildTextSystemInstruction(honorific),
        parts: [{ text: prompt }],
        temperature: 0.2,
        enableGoogleSearch: true,
      });

      const grounding = sanitizeGroundingSources(out.groundingMetadata?.groundingChunks || []);
      const { text: cleanReply, visualId } = extractVisualTag(out.text || '');
      let reply = cleanReply;
      let badge = { level: 'grounded', label: 'AI kiểm chứng' };

      if (!reply) {
        reply = applyHonorific('Cháu chưa tìm được nguồn uy tín xác nhận việc này nên cháu không dám đoán bừa ạ.', honorific);
        badge = { level: 'honest', label: 'Chưa đủ nguồn' };
      } else if (grounding.onlyLowTrust) {
        reply += applyHonorific('\n\n⚠️ Tin này mới thấy trên mạng xã hội, chưa có báo chính thống xác nhận bác nhé.', honorific);
        badge = { level: 'honest', label: 'Chưa đủ nguồn chính thống' };
      }

      const sources = grounding.sources.length > 0
        ? grounding.sources
        : bestMatch
        ? [{ title: bestMatch.sourceName, url: bestMatch.sourceUrl, trustLevel: 'high' }]
        : [];

      appendHistory('user', cleanText, inputType);
      appendHistory('assistant', reply);
      recordAuditLog({ inputType, userQuery: cleanText, badgeLabel: badge.label, verificationType: 'gemini_natural_visual' });

      return { reply, visualId, badge, sources };
    } catch {
      // Nếu mất mạng khi gọi Gemini -> rơi xuống hướng dẫn hình ảnh offline (nếu khớp bài) thay vì lỗi trắng!
      if (!bestMatch) {
        return {
          reply: applyHonorific('Cháu đang chưa kết nối được mạng nên không dám đoán bừa ạ. Bác kiểm tra Wi-Fi/4G rồi hỏi lại cháu nhé!', honorific),
          badge: { level: 'honest', label: 'Mất kết nối' },
          sources: [],
        };
      }
    }
  }

  // 7. Chế độ Offline (chưa gắn Gemini Key hoặc đang mất mạng) -> Hướng dẫn từng bước KÈM HÌNH MINH HỌA MŨI TÊN ĐỎ
  if (bestMatch) {
    const isChecklist =
      bestMatch.category === 'kiem_chung' ||
      bestMatch.category === 'an_toan' ||
      bestMatch.id === 'food-healthy-elderly-principles' ||
      SHOW_ALL_STEPS_PATTERNS.some((rx) => rx.test(norm)) ||
      bestMatch.steps.length <= 1;

    let res;
    if (isChecklist) {
      const full = formatKnowledgeFull(bestMatch, honorific);
      res = {
        reply: full.reply,
        visualId: full.visualId,
        badge: { level: 'verified', label: 'Hướng dẫn hình ảnh' },
        sources: [{ title: bestMatch.sourceName, url: bestMatch.sourceUrl, trustLevel: 'high' }],
      };
    } else {
      const f = formatKnowledgeStepByStep(bestMatch, 0, honorific);
      updateSession({ activeTutorial: f.isLast ? null : { entryId: bestMatch.id, stepIndex: 0 } });
      res = {
        reply: f.reply,
        visualId: f.visualId,
        badge: { level: 'verified', label: `Bước ${f.currentStep}/${f.totalSteps}` },
        sources: f.isLast ? [{ title: bestMatch.sourceName, url: bestMatch.sourceUrl, trustLevel: 'high' }] : [],
      };
    }

    appendHistory('user', cleanText, inputType);
    appendHistory('assistant', res.reply);
    recordAuditLog({ inputType, userQuery: cleanText, badgeLabel: res.badge.label, verificationType: 'verified_visual_kb' });
    return res;
  }

  // 8. Chưa có API Key và câu hỏi ngoài kho hình ảnh -> nói thật ngắn gọn, không bịa
  const honestReply = applyHonorific(
    'Câu này cần bật trợ lý AI để trả lời tự nhiên (cháu không dám đoán bừa ạ). Bác nhờ con cháu bấm nút ⚙️ góc trên phải dán khóa Gemini miễn phí 1 lần là cháu trả lời được mọi câu hỏi và khoanh đỏ lên ảnh bác chụp nhé!',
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
      return { reply: capSafety.reply, visualId: capSafety.visualId || null, badge: capSafety.badge, sources: capSafety.sources || [] };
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
        'Mục ⚙️ Cài đặt chưa nhập khóa Gemini miễn phí nên cháu chưa nhìn vào ảnh để khoanh đỏ nút bấm giúp bác được ạ. Bác nhờ con cháu dán khóa 1 lần trong nút ⚙️ góc trên phải nhé!',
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
      ? `${honorific} hỏi kèm ảnh: "${caption}". Kiểm tra ảnh rõ trước; nếu mờ báo thật và để targetBox = null. Nếu rõ và có nút cần bấm, trả tọa độ chính xác targetBox [ymin,xmin,ymax,xmax] (0-1000) của nút đầu tiên và hướng dẫn 2 câu thật ngắn.`
      : `${honorific} gửi ảnh này. Kiểm tra ảnh rõ trước; nếu mờ báo thật và targetBox = null. Nếu rõ và có nút cần bấm, trả tọa độ chính xác targetBox [ymin,xmin,ymax,xmax] (0-1000) của nút quan trọng nhất và chỉ ngắn gọn 2 câu.`;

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

    let badge = { level: 'vision', label: 'Khoanh đỏ chỉ nút' };
    if (parsed.imageClarity === 'unreadable') badge = { level: 'honest', label: 'Ảnh mờ' };
    else if (parsed.safetyAlert === 'scam_suspected' || parsed.category === 'scam_or_bank_message') badge = { level: 'danger', label: 'Cảnh báo lừa đảo' };

    // Chỉ vẽ khoanh đỏ khi ảnh RÕ và tọa độ hợp lệ (tuyệt đối không khoanh bừa trên ảnh mờ!)
    const canAnnotate =
      parsed.imageClarity === 'clear' &&
      Array.isArray(parsed.targetBox) &&
      parsed.targetBox.length === 4;

    const reply = applyHonorific(parsed.reply, honorific);
    appendHistory('user', `[Gửi ảnh] ${caption || ''}`, 'image');
    appendHistory('assistant', reply);
    recordAuditLog({ inputType: 'image', userQuery: caption || '[Ảnh]', badgeLabel: badge.label, verificationType: `vision_${parsed.imageClarity}` });

    return {
      reply,
      badge,
      annotation: canAnnotate
        ? { box2d: parsed.targetBox, label: parsed.targetLabel || 'Bấm vào đây' }
        : null,
      visualId: parsed.safetyAlert === 'scam_suspected' ? 'scam-warning-poster' : null,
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
