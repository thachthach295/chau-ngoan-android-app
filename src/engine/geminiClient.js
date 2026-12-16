/**
 * Client gọi trực tiếp Google Gemini REST API từ điện thoại Android (không cần server trung gian).
 * Hỗ trợ đầy đủ: Google Search Grounding, Gemini Vision (ảnh) và Gemini Audio (ghi âm).
 */

const GEMINI_ENDPOINT_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

export async function callGeminiGenerate({
  apiKey,
  model = 'gemini-2.5-flash',
  systemInstruction = '',
  parts = [],
  temperature = 0.15,
  enableGoogleSearch = false,
  responseMimeType = null,
}) {
  const cleanKey = String(apiKey || '').trim();
  if (!cleanKey) {
    throw new Error('NO_GEMINI_API_KEY');
  }

  const body = {
    contents: [{ role: 'user', parts }],
    generationConfig: {
      temperature,
    },
  };

  if (systemInstruction) {
    body.system_instruction = {
      parts: [{ text: systemInstruction }],
    };
  }

  if (responseMimeType) {
    body.generationConfig.responseMimeType = responseMimeType;
  }

  if (enableGoogleSearch) {
    body.tools = [{ google_search: {} }];
  }

  const url = `${GEMINI_ENDPOINT_BASE}/${encodeURIComponent(model)}:generateContent`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-goog-api-key': cleanKey,
    },
    body: JSON.stringify(body),
  });

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const errMsg = data?.error?.message || `HTTP ${resp.status}`;
    throw new Error(`Gemini API error: ${errMsg}`);
  }

  const candidate = data?.candidates?.[0];
  const text = (candidate?.content?.parts || [])
    .map((p) => p.text || '')
    .join('')
    .trim();

  return {
    text,
    groundingMetadata: candidate?.groundingMetadata || null,
  };
}
