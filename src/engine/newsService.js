import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { normalizeText, tokenize, applyHonorific } from '../utils/vietnamese.js';

/**
 * Dịch vụ cập nhật tin tức báo chí trực tuyến liên tục từ các tờ báo mạng uy tín tại Việt Nam:
 * VnExpress, Tuổi Trẻ, Thanh Niên, Báo Sức khỏe & Đời sống (Bộ Y tế).
 * Trên Android Native sử dụng CapacitorHttp để lấy RSS trực tiếp không bị chặn CORS.
 */

const NEWS_FEEDS = {
  general: [
    { name: 'VnExpress', url: 'https://vnexpress.net/rss/tin-moi-nhat.rss', site: 'https://vnexpress.net' },
    { name: 'Tuổi Trẻ', url: 'https://tuoitre.vn/rss/tin-moi-nhat.rss', site: 'https://tuoitre.vn' },
    { name: 'Thanh Niên', url: 'https://thanhnien.vn/rss/home.rss', site: 'https://thanhnien.vn' },
  ],
  thoi_su: [
    { name: 'VnExpress Thời sự', url: 'https://vnexpress.net/rss/thoi-su.rss', site: 'https://vnexpress.net/thoi-su' },
    { name: 'Tuổi Trẻ Thời sự', url: 'https://tuoitre.vn/rss/thoi-su.rss', site: 'https://tuoitre.vn/thoi-su.htm' },
  ],
  suc_khoe: [
    { name: 'Báo Sức khỏe & Đời sống (Bộ Y tế)', url: 'https://suckhoedoisong.vn/rss/home.rss', site: 'https://suckhoedoisong.vn' },
    { name: 'VnExpress Sức khỏe', url: 'https://vnexpress.net/rss/suc-khoe.rss', site: 'https://vnexpress.net/suc-khoe' },
    { name: 'Tuổi Trẻ Sức khỏe', url: 'https://tuoitre.vn/rss/suc-khoe.rss', site: 'https://tuoitre.vn/suc-khoe.htm' },
  ],
  doi_song: [
    { name: 'VnExpress Đời sống', url: 'https://vnexpress.net/rss/doi-song.rss', site: 'https://vnexpress.net/doi-song' },
    { name: 'Thanh Niên', url: 'https://thanhnien.vn/rss/home.rss', site: 'https://thanhnien.vn' },
  ],
  kinh_doanh: [
    { name: 'VnExpress Kinh doanh', url: 'https://vnexpress.net/rss/kinh-doanh.rss', site: 'https://vnexpress.net/kinh-doanh' },
    { name: 'Tuổi Trẻ', url: 'https://tuoitre.vn/rss/tin-moi-nhat.rss', site: 'https://tuoitre.vn' },
  ],
  the_thao: [
    { name: 'VnExpress Thể thao', url: 'https://vnexpress.net/rss/the-thao.rss', site: 'https://vnexpress.net/the-thao' },
  ],
};

const NEWS_INTENT_PATTERNS = [
  /\btin tuc\b/,
  /\btin moi\b/,
  /\btin gi moi\b/,
  /\bdoc bao\b/,
  /\bbao mang\b/,
  /\bbao chi\b/,
  /\bbao hom nay\b/,
  /\bthoi su\b/,
  /\btin nong\b/,
  /\bvnexpress\b/,
  /\btuoi tre\b/,
  /\bthanh nien\b/,
  /\bhom nay co tin gi\b/,
  /\bdiem tin\b/,
  /\bcap nhat tin\b/,
  /\btin suc khoe\b/,
  /\btin the thao\b/,
  /\btin kinh te\b/,
  /\btin doi song\b/,
];

const NEWS_STOP_TOKENS = new Set([
  'tin', 'tuc', 'moi', 'nhat', 'doc', 'bao', 'mang', 'chi', 'hom', 'nay', 'ngay',
  'diem', 'cap', 'nhat', 'nong', 'noi', 'bat', 'vnexpress', 'tuoi', 'tre', 'thanh', 'nien',
  'online', 'tren', 'to', 'cac', 'xem', 'nghe', 'ke',
]);

export function isNewsQuery(text = '') {
  const norm = normalizeText(text);
  return NEWS_INTENT_PATTERNS.some((rx) => rx.test(norm));
}

function detectNewsCategory(norm) {
  if (/\b(suc khoe|y te|benh vien|dich benh)\b/.test(norm)) return { key: 'suc_khoe', label: 'Sức khỏe' };
  if (/\b(thoi su|chinh tri|trong nuoc|giao thong|phap luat)\b/.test(norm)) return { key: 'thoi_su', label: 'Thời sự' };
  if (/\b(the thao|bong da|doi tuyen|v league)\b/.test(norm)) return { key: 'the_thao', label: 'Thể thao' };
  if (/\b(kinh te|kinh doanh|gia vang|gia xang|thi truong|ngan hang)\b/.test(norm)) return { key: 'kinh_doanh', label: 'Kinh tế - Đời sống' };
  if (/\b(doi song|gia dinh|am thuc)\b/.test(norm)) return { key: 'doi_song', label: 'Đời sống' };
  return { key: 'general', label: 'mới nhất' };
}

async function fetchXmlText(url) {
  if (Capacitor.isNativePlatform()) {
    const resp = await CapacitorHttp.get({
      url,
      headers: { Accept: 'application/rss+xml, application/xml, text/xml, */*' },
      connectTimeout: 7000,
      readTimeout: 7000,
    });
    if (resp.status >= 200 && resp.status < 300) {
      return typeof resp.data === 'string' ? resp.data : String(resp.data || '');
    }
    throw new Error(`HTTP ${resp.status}`);
  }

  const resp = await fetch(url, { signal: AbortSignal.timeout(7000) });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return resp.text();
}

function decodeHtmlEntities(str = '') {
  return String(str)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseRssItems(xml = '', sourceName = '') {
  const items = [];
  const itemMatches = String(xml).match(/<item\b[\s\S]*?<\/item>/gi) || [];

  for (const rawItem of itemMatches.slice(0, 12)) {
    const titleMatch = rawItem.match(/<title>([\s\S]*?)<\/title>/i);
    const linkMatch = rawItem.match(/<link>([\s\S]*?)<\/link>/i);
    const descMatch = rawItem.match(/<description>([\s\S]*?)<\/description>/i);
    const pubMatch = rawItem.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);

    const title = decodeHtmlEntities(titleMatch?.[1] || '');
    const link = decodeHtmlEntities(linkMatch?.[1] || '').trim();
    const summary = decodeHtmlEntities(descMatch?.[1] || '');
    const pubDateRaw = decodeHtmlEntities(pubMatch?.[1] || '');

    if (!title || !link) continue;

    let timeLabel = '';
    if (pubDateRaw) {
      const parsed = new Date(pubDateRaw);
      if (!Number.isNaN(parsed.getTime())) {
        timeLabel = parsed.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) +
          ' ngày ' +
          parsed.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
      }
    }

    items.push({
      title,
      link,
      summary: summary.length > 160 ? `${summary.slice(0, 157)}...` : summary,
      sourceName,
      timeLabel,
      timestamp: pubDateRaw ? new Date(pubDateRaw).getTime() || 0 : 0,
    });
  }

  return items;
}

/**
 * Tra cứu tin tức trực tuyến mới nhất từ báo mạng Việt Nam.
 * Nếu người dùng hỏi một từ khóa cụ thể (VD: "tin bão", "tin giá vàng"), lọc đúng bài báo liên quan;
 * nếu không có bài khớp mà có Gemini API Key -> trả về { needsDeepSearch: true } để chuyển sang Google Search Grounding.
 */
export async function handleNewsQuery(userText = '', honorific = 'bác', { hasGeminiKey = false } = {}) {
  const norm = normalizeText(userText);
  const category = detectNewsCategory(norm);
  const feeds = NEWS_FEEDS[category.key] || NEWS_FEEDS.general;

  // Tách từ khóa chủ đề cụ thể ngoài các từ chung như "tin tức", "đọc báo"
  const topicKeywords = tokenize(userText).filter((t) => !NEWS_STOP_TOKENS.has(t) && !['thoi', 'su', 'suc', 'khoe', 'doi', 'song', 'kinh', 'te', 'the', 'thao'].includes(t));

  // Nếu hỏi 1 sự kiện cụ thể rất chi tiết VÀ đã có Gemini Key -> ưu tiên Google Search Grounding để tóm tắt sâu từ báo chính thống
  if (topicKeywords.length >= 2 && hasGeminiKey) {
    return { needsDeepSearch: true };
  }

  const settled = await Promise.allSettled(
    feeds.map(async (feed) => {
      const xml = await fetchXmlText(feed.url);
      return parseRssItems(xml, feed.name);
    })
  );

  const allItems = [];
  for (const r of settled) {
    if (r.status === 'fulfilled' && Array.isArray(r.value)) {
      allItems.push(...r.value);
    }
  }

  if (allItems.length === 0) {
    return {
      needsDeepSearch: hasGeminiKey,
      reply: applyHonorific(
        'Cháu đang chưa tải được bản tin mới từ các tờ báo mạng (có thể do điện thoại chưa có Wi-Fi/4G), nên cháu không dám nói bừa tin tức ạ. Bác kiểm tra lại mạng rồi hỏi cháu sau một lát nhé!',
        honorific
      ),
      badge: { level: 'honest', label: 'Chưa tải được báo mới' },
      sources: [],
    };
  }

  // Loại bỏ tiêu đề trùng nhau và sắp xếp mới nhất lên đầu
  const seenTitles = new Set();
  const uniqueItems = [];
  for (const item of allItems.sort((a, b) => b.timestamp - a.timestamp)) {
    const key = normalizeText(item.title);
    if (!seenTitles.has(key)) {
      seenTitles.add(key);
      uniqueItems.push(item);
    }
  }

  let selected = uniqueItems;
  if (topicKeywords.length > 0) {
    const filtered = uniqueItems.filter((item) => {
      const haystack = normalizeText(`${item.title} ${item.summary}`);
      return topicKeywords.some((kw) => haystack.includes(kw));
    });
    if (filtered.length > 0) {
      selected = filtered;
    } else if (hasGeminiKey) {
      return { needsDeepSearch: true };
    } else {
      return {
        reply: applyHonorific(
          `Cháu vừa kiểm tra các bản tin mới nhất trên báo VnExpress, Tuổi Trẻ, Thanh Niên nhưng chưa thấy bài mới nào viết trực tiếp về "${userText}" ạ. Cháu không dám đoán bừa tin tức. Bác muốn cháu đọc 5 tin nổi bật nhất hôm nay thay vào đó không ạ?`,
          honorific
        ),
        badge: { level: 'honest', label: 'Chưa thấy tin khớp trên báo mới' },
        sources: [],
      };
    }
  }

  const topItems = selected.slice(0, 5);
  const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

  const lines = [
    `📰 Điểm tin ${category.label} cập nhật lúc ${nowStr}:`,
    '',
  ];

  topItems.forEach((item, idx) => {
    lines.push(`${idx + 1}. ${item.title}`);
    if (item.summary) {
      lines.push(`   ${item.summary}`);
    }
    const meta = item.timeLabel ? `${item.sourceName} • ${item.timeLabel}` : item.sourceName;
    lines.push(`   (${meta})`);
    lines.push('');
  });

  lines.push('Bác bấm vào đường link báo gốc bên dưới để xem đầy đủ bài viết, hoặc hỏi cháu chi tiết hơn về tin nào bác quan tâm nhé!');

  return {
    reply: applyHonorific(lines.join('\n').trim(), honorific),
    badge: { level: 'live', label: 'Tin báo mạng cập nhật trực tiếp' },
    sources: topItems.map((item) => ({
      title: `${item.sourceName}: ${item.title}`,
      url: item.link,
      trustLevel: 'high',
      trustLabel: 'Báo chính thống',
    })),
  };
}
