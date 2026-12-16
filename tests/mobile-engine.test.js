import test from 'node:test';
import assert from 'node:assert/strict';
import { checkSafetyGuardrails } from '../src/engine/safetyGuard.js';
import { searchKnowledge } from '../src/engine/knowledgeBase.js';
import { evaluateSource, sanitizeGroundingSources } from '../src/engine/trustedSources.js';
import { isWeatherQuery } from '../src/engine/weatherService.js';
import { isNewsQuery, parseRssItems, formatNextNewsBatch, formatSingleNewsDetail } from '../src/engine/newsService.js';
import {
  processTextMessage,
  processImageBase64,
  processAudioBase64,
} from '../src/engine/orchestrator.js';
import { resetSession } from '../src/engine/localStore.js';

test('Mobile Safety Guard: ngắn gọn, cảnh báo 115, lừa đảo OTP và rò gas offline 100%', () => {
  const med = checkSafetyGuardrails('Bác đau ngực và khó thở quá cháu ơi', 'bác');
  assert.equal(med.type, 'emergency_medical');
  assert.match(med.reply, /115/);
  assert.ok(med.reply.length < 260);

  const scam = checkSafetyGuardrails('Công an gọi bảo ông chuyển tiền xác minh và đọc mã OTP', 'ông');
  assert.equal(scam.type, 'anti_scam');
  assert.match(scam.reply, /KHÔNG chuyển tiền/i);
  assert.ok(scam.reply.length < 320);

  const gas = checkSafetyGuardrails('Bếp có mùi gas xì ra làm sao cháu?', 'bà');
  assert.equal(gas.type, 'safety_hazard');
});

test('Step-by-step Bite-sized Chat: hướng dẫn VssID chia nhỏ từng bước và hỏi khi nào tiếp', async () => {
  resetSession();

  const step1 = await processTextMessage('Cách dùng app bảo hiểm xã hội VssID mở thẻ BHYT');
  assert.match(step1.reply, /Bước 1\/4/);
  assert.match(step1.reply, /Tiếp/i);
  assert.ok(step1.reply.length < 260);

  const step2 = await processTextMessage('Tiếp');
  assert.match(step2.reply, /Bước 2\/4/);

  const step3 = await processTextMessage('xong rồi');
  assert.match(step3.reply, /Bước 3\/4/);

  const step4 = await processTextMessage('rồi');
  assert.match(step4.reply, /Bước 4\/4/);
  assert.match(step4.reply, /1900 9068/);
});

test('Mobile News Service: 3 tiêu đề ngắn mỗi lượt, chọn số đọc kỹ hoặc nhắn Tiếp xem thêm', () => {
  assert.equal(isNewsQuery('Hôm nay có tin tức gì mới trên báo mạng không cháu?'), true);
  assert.equal(isNewsQuery('Cách nấu cháo thịt bằm'), false);

  const sampleXml = `
    <rss><channel>
      <item><title><![CDATA[Tin số 1]]></title><link>https://vnexpress.net/1</link><description>Tóm tắt tin 1.</description></item>
      <item><title><![CDATA[Tin số 2]]></title><link>https://vnexpress.net/2</link><description>Tóm tắt tin 2.</description></item>
      <item><title><![CDATA[Tin số 3]]></title><link>https://vnexpress.net/3</link><description>Tóm tắt tin 3.</description></item>
      <item><title><![CDATA[Tin số 4]]></title><link>https://vnexpress.net/4</link><description>Tóm tắt tin 4.</description></item>
    </channel></rss>
  `;
  const parsed = parseRssItems(sampleXml, 'VnExpress');
  assert.equal(parsed.length, 4);

  const session = { items: parsed, shownCount: 3, categoryLabel: 'mới nhất' };
  const detail = formatSingleNewsDetail(session, 2, 'bác');
  assert.match(detail.reply, /Tin số 2/);
  assert.match(detail.reply, /Tóm tắt tin 2/);

  const next = formatNextNewsBatch(session, 'bác');
  assert.match(next.reply, /4\. Tin số 4/);
  assert.equal(next.done, true);
});

test('Mobile Zero-Hallucination: ngắn gọn, từ chối đoán bừa khi offline hoặc ảnh/âm thanh lỗi', async () => {
  resetSession();
  const unknown = await processTextMessage('Mã lỗi X999 máy hút ẩm đời cổ 1995 là gì?');
  assert.equal(unknown.badge.level, 'honest');
  assert.match(unknown.reply, /không dám đoán bừa/i);
  assert.ok(unknown.reply.length < 280);

  const badImg = await processImageBase64({ base64: 'abc', mimeType: 'image/jpeg' });
  assert.equal(badImg.badge.level, 'honest');

  const badAudio = await processAudioBase64({ base64: 'abc', mimeType: 'audio/mp4' });
  assert.equal(badAudio.badge.level, 'honest');
});

test('Mobile Trusted Sources, VNeID KB & Weather Intent', () => {
  assert.ok(searchKnowledge('mở thẻ bhyt trên vneid')?.bestMatch);
  assert.equal(evaluateSource('https://baohiemxahoi.gov.vn/tintuc', 'BHXH').trustLevel, 'high');
  assert.equal(evaluateSource('https://tiktok.com/@xyz', 'TikTok').trustLevel, 'low');

  const cleaned = sanitizeGroundingSources([
    { web: { uri: 'https://tiktok.com/@abc', title: 'TikTok' } },
    { web: { uri: 'https://baohiemxahoi.gov.vn', title: 'BHXH' } },
  ]);
  assert.equal(cleaned.hasHighTrust, true);
  assert.equal(cleaned.sources.length, 1);

  assert.equal(isWeatherQuery('Thời tiết Sài Gòn hôm nay có mưa không?'), true);
});
