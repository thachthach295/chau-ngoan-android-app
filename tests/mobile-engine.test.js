import test from 'node:test';
import assert from 'node:assert/strict';
import { checkSafetyGuardrails } from '../src/engine/safetyGuard.js';
import { searchKnowledge } from '../src/engine/knowledgeBase.js';
import { evaluateSource, sanitizeGroundingSources } from '../src/engine/trustedSources.js';
import { isWeatherQuery } from '../src/engine/weatherService.js';
import { isNewsQuery, parseRssItems } from '../src/engine/newsService.js';
import {
  processTextMessage,
  processImageBase64,
  processAudioBase64,
} from '../src/engine/orchestrator.js';
import { resetSession, updateSettings } from '../src/engine/localStore.js';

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

test('Mobile Verified KB: hỗ trợ VssID Bảo hiểm xã hội, VNeID và thiết bị gia dụng', async () => {
  resetSession();
  updateSettings({ pacingMode: 'full' });

  const bhxh = await processTextMessage('Cách dùng app bảo hiểm xã hội VssID mở thẻ BHYT');
  assert.match(bhxh.reply, /VssID/i);
  assert.match(bhxh.reply, /1900 9068/);

  const vneid = searchKnowledge('mở thẻ bhyt trên vneid như nào cháu');
  assert.ok(vneid.bestMatch);
  assert.equal(vneid.bestMatch.id, 'app-vneid-bhyt');

  const rice = searchKnowledge('cach dung noi com dien tu');
  assert.ok(rice.bestMatch);
  assert.equal(rice.bestMatch.id, 'appliance-rice-cooker');
});

test('Mobile News Service: nhận diện câu hỏi báo chí và phân tích XML RSS chính xác', () => {
  assert.equal(isNewsQuery('Hôm nay có tin tức gì mới trên báo mạng không cháu?'), true);
  assert.equal(isNewsQuery('Đọc báo sức khỏe hôm nay'), true);
  assert.equal(isNewsQuery('Cách nấu cháo thịt bằm'), false);

  const sampleXml = `
    <rss><channel>
      <item>
        <title><![CDATA[Tin thử nghiệm sức khỏe người cao tuổi]]></title>
        <link>https://vnexpress.net/tin-thu-nghiem-123.html</link>
        <description><![CDATA[<a href="https://vnexpress.net"><img src="a.jpg"/></a>Nội dung tóm tắt ngắn gọn.]]></description>
        <pubDate>Wed, 16 Dec 2026 10:00:00 +0700</pubDate>
      </item>
    </channel></rss>
  `;
  const parsed = parseRssItems(sampleXml, 'VnExpress');
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].title, 'Tin thử nghiệm sức khỏe người cao tuổi');
  assert.equal(parsed[0].summary, 'Nội dung tóm tắt ngắn gọn.');
  assert.equal(parsed[0].sourceName, 'VnExpress');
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
  assert.equal(evaluateSource('https://baohiemxahoi.gov.vn/tintuc', 'BHXH').trustLevel, 'high');
  assert.equal(evaluateSource('https://vnexpress.net/thoi-su', 'VnExpress').trustLevel, 'high');
  assert.equal(evaluateSource('https://tiktok.com/@xyz', 'TikTok').trustLevel, 'low');

  const cleaned = sanitizeGroundingSources([
    { web: { uri: 'https://tiktok.com/@abc', title: 'TikTok' } },
    { web: { uri: 'https://baohiemxahoi.gov.vn', title: 'BHXH Việt Nam' } },
  ]);
  assert.equal(cleaned.hasHighTrust, true);
  assert.equal(cleaned.sources.length, 1);

  assert.equal(isWeatherQuery('Thời tiết Sài Gòn hôm nay có mưa không?'), true);
});
