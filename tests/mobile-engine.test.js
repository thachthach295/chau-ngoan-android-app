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
  extractVisualTag,
} from '../src/engine/orchestrator.js';
import { VISUAL_GUIDE_IDS, getVisualGuide } from '../src/ui/visualGuides.js';
import { resetSession } from '../src/engine/localStore.js';

test('Mobile Safety Guard: ngắn gọn và gắn hình cảnh báo lừa đảo', () => {
  const med = checkSafetyGuardrails('Bác đau ngực và khó thở quá cháu ơi', 'bác');
  assert.equal(med.type, 'emergency_medical');
  assert.match(med.reply, /115/);

  const scam = checkSafetyGuardrails('Công an gọi bảo ông chuyển tiền xác minh và đọc mã OTP', 'ông');
  assert.equal(scam.type, 'anti_scam');
  assert.equal(scam.visualId, 'scam-warning-poster');
  assert.ok(getVisualGuide(scam.visualId));
});

test('Visual Step-by-step Chat: trả về hình minh họa mũi tên đỏ cho từng bước VssID', async () => {
  resetSession();

  const step1 = await processTextMessage('Cách dùng app bảo hiểm xã hội VssID mở thẻ BHYT');
  assert.match(step1.reply, /Bước 1\/2/);
  assert.equal(step1.visualId, 'vssid-app-login');
  assert.ok(getVisualGuide(step1.visualId).svg.includes('<svg'));

  const step2 = await processTextMessage('Tiếp');
  assert.match(step2.reply, /Bước 2\/2/);
  assert.equal(step2.visualId, 'vssid-bhyt-card');
  assert.match(step2.reply, /1900 9068/);
});

test('Visual Tag Extraction: tách mã [HINH: ...] hợp lệ và bỏ qua mã không tồn tại', () => {
  const ok = extractVisualTag('Bác bấm nút MODE chọn COOL nhé!\n[HINH: aircon-cool-temp]');
  assert.equal(ok.visualId, 'aircon-cool-temp');
  assert.equal(ok.text, 'Bác bấm nút MODE chọn COOL nhé!');

  const bad = extractVisualTag('Trả lời mẫu\n[HINH: khong-ton-tai]');
  assert.equal(bad.visualId, null);
  assert.equal(bad.text, 'Trả lời mẫu');

  assert.ok(VISUAL_GUIDE_IDS.length >= 20);
});

test('Mobile News Service: 3 tiêu đề ngắn mỗi lượt, chọn số đọc kỹ hoặc nhắn Tiếp', () => {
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
  const session = { items: parsed, shownCount: 3, categoryLabel: 'mới nhất' };

  const detail = formatSingleNewsDetail(session, 2, 'bác');
  assert.match(detail.reply, /Tin số 2/);

  const next = formatNextNewsBatch(session, 'bác');
  assert.match(next.reply, /4\. Tin số 4/);
  assert.equal(next.done, true);
});

test('Mobile Zero-Hallucination & Trusted Sources', async () => {
  resetSession();
  const unknown = await processTextMessage('Mã lỗi X999 máy hút ẩm đời cổ 1995 là gì?');
  assert.equal(unknown.badge.level, 'honest');
  assert.match(unknown.reply, /không dám đoán bừa/i);

  const badImg = await processImageBase64({ base64: 'abc', mimeType: 'image/jpeg' });
  assert.equal(badImg.badge.level, 'honest');

  const badAudio = await processAudioBase64({ base64: 'abc', mimeType: 'audio/mp4' });
  assert.equal(badAudio.badge.level, 'honest');

  assert.ok(searchKnowledge('mở thẻ bhyt trên vneid')?.bestMatch);
  assert.equal(evaluateSource('https://baohiemxahoi.gov.vn/tintuc', 'BHXH').trustLevel, 'high');
  assert.equal(sanitizeGroundingSources([{ web: { uri: 'https://tiktok.com/@x', title: 't' } }]).onlyLowTrust, true);
  assert.equal(isWeatherQuery('Thời tiết Sài Gòn hôm nay có mưa không?'), true);
});
