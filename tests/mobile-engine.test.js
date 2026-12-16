import test from 'node:test';
import assert from 'node:assert/strict';
import { checkSafetyGuardrails } from '../src/engine/safetyGuard.js';
import { searchKnowledge } from '../src/engine/knowledgeBase.js';
import { evaluateSource, sanitizeGroundingSources } from '../src/engine/trustedSources.js';
import { isWeatherQuery } from '../src/engine/weatherService.js';
import {
  processTextMessage,
  processImageBase64,
  processAudioBase64,
} from '../src/engine/orchestrator.js';
import { resetSession } from '../src/engine/localStore.js';

test('Mobile Safety Guard: cảnh báo cấp cứu 115, lừa đảo OTP và rò gas offline 100%', () => {
  const med = checkSafetyGuardrails('Bác đau ngực và khó thở quá cháu ơi', 'bác');
  assert.equal(med.type, 'emergency_medical');
  assert.match(med.reply, /115/);

  const scam = checkSafetyGuardrails('Công an gọi bảo ông chuyển tiền xác minh và đọc mã OTP', 'ông');
  assert.equal(scam.type, 'anti_scam');
  assert.match(scam.reply, /KHÔNG chuyển tiền/i);

  const gas = checkSafetyGuardrails('Bếp có mùi gas xì ra làm sao cháu?', 'bà');
  assert.equal(gas.type, 'safety_hazard');
});

test('Mobile Verified KB & Step-by-step Pacing hoạt động offline', async () => {
  resetSession();
  const found = searchKnowledge('cach dung noi com dien tu');
  assert.ok(found.bestMatch);
  assert.equal(found.bestMatch.id, 'appliance-rice-cooker');

  const s1 = await processTextMessage('Cách dùng nồi cơm điện tử');
  assert.match(s1.reply, /Bước 1\//);

  const s2 = await processTextMessage('Xong rồi, bước tiếp theo');
  assert.match(s2.reply, /Bước 2\//);
});

test('Mobile Zero-Hallucination: từ chối đoán bừa khi offline hoặc ảnh/âm thanh lỗi', async () => {
  resetSession();
  const unknown = await processTextMessage('Mã lỗi X999 máy hút ẩm đời cổ 1995 là gì?');
  assert.equal(unknown.badge.level, 'honest');
  assert.match(unknown.reply, /KHÔNG dám đoán bừa/i);

  const badImg = await processImageBase64({ base64: 'abc', mimeType: 'image/jpeg' });
  assert.equal(badImg.badge.level, 'honest');

  const badAudio = await processAudioBase64({ base64: 'abc', mimeType: 'audio/mp4' });
  assert.equal(badAudio.badge.level, 'honest');
});

test('Mobile Trusted Sources & Weather Intent', () => {
  assert.equal(evaluateSource('https://moh.gov.vn/tin-tuc', 'Bộ Y tế').trustLevel, 'high');
  assert.equal(evaluateSource('https://tiktok.com/@xyz', 'TikTok').trustLevel, 'low');

  const cleaned = sanitizeGroundingSources([
    { web: { uri: 'https://tiktok.com/@abc', title: 'TikTok' } },
    { web: { uri: 'https://viendinhduong.vn/bai-viet', title: 'Viện Dinh dưỡng' } },
  ]);
  assert.equal(cleaned.hasHighTrust, true);
  assert.equal(cleaned.sources.length, 1);

  assert.equal(isWeatherQuery('Thời tiết Sài Gòn hôm nay có mưa không?'), true);
});
