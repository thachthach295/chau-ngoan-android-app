import { normalizeText, applyHonorific } from '../utils/vietnamese.js';

const VIETNAM_LOCATIONS = [
  { name: 'Hà Nội', aliases: ['ha noi', 'hanoi', 'thu do', 'hn'], lat: 21.0285, lon: 105.8542 },
  { name: 'TP. Hồ Chí Minh', aliases: ['ho chi minh', 'tp hcm', 'tphcm', 'hcm', 'sai gon', 'saigon', 'sg'], lat: 10.8231, lon: 106.6297 },
  { name: 'Đà Nẵng', aliases: ['da nang', 'danang'], lat: 16.0544, lon: 108.2022 },
  { name: 'Hải Phòng', aliases: ['hai phong', 'haiphong'], lat: 20.8449, lon: 106.6881 },
  { name: 'Cần Thơ', aliases: ['can tho', 'cantho'], lat: 10.0452, lon: 105.7469 },
  { name: 'Huế', aliases: ['hue', 'thua thien hue'], lat: 16.4637, lon: 107.5909 },
  { name: 'Nha Trang (Khánh Hòa)', aliases: ['nha trang', 'khanh hoa'], lat: 12.2388, lon: 109.1967 },
  { name: 'Đà Lạt (Lâm Đồng)', aliases: ['da lat', 'dalat', 'lam dong'], lat: 11.9404, lon: 108.4583 },
  { name: 'Vũng Tàu', aliases: ['vung tau', 'ba ria'], lat: 10.346, lon: 107.0843 },
  { name: 'Vinh (Nghệ An)', aliases: ['nghe an', 'tp vinh', 'vinh'], lat: 18.6796, lon: 105.6813 },
  { name: 'Thanh Hóa', aliases: ['thanh hoa'], lat: 19.8067, lon: 105.7852 },
  { name: 'Hạ Long (Quảng Ninh)', aliases: ['ha long', 'quang ninh'], lat: 20.9599, lon: 107.0425 },
  { name: 'Bắc Ninh', aliases: ['bac ninh'], lat: 21.1861, lon: 106.0763 },
  { name: 'Bắc Giang', aliases: ['bac giang'], lat: 21.2731, lon: 106.1946 },
  { name: 'Hải Dương', aliases: ['hai duong'], lat: 20.9373, lon: 106.3146 },
  { name: 'Hưng Yên', aliases: ['hung yen'], lat: 20.6464, lon: 106.0511 },
  { name: 'Nam Định', aliases: ['nam dinh'], lat: 20.4388, lon: 106.1621 },
  { name: 'Thái Bình', aliases: ['thai binh'], lat: 20.4463, lon: 106.3366 },
  { name: 'Ninh Bình', aliases: ['ninh binh'], lat: 20.2506, lon: 105.9745 },
  { name: 'Phú Thọ', aliases: ['phu tho', 'viet tri'], lat: 21.3227, lon: 105.4019 },
  { name: 'Thái Nguyên', aliases: ['thai nguyen'], lat: 21.5942, lon: 105.8482 },
  { name: 'Lào Cai', aliases: ['lao cai', 'sa pa', 'sapa'], lat: 22.4856, lon: 103.9707 },
  { name: 'Lạng Sơn', aliases: ['lang son'], lat: 21.8537, lon: 106.7615 },
  { name: 'Hà Tĩnh', aliases: ['ha tinh'], lat: 18.3428, lon: 105.9057 },
  { name: 'Quảng Bình', aliases: ['quang binh', 'dong hoi'], lat: 17.4689, lon: 106.6223 },
  { name: 'Quảng Nam', aliases: ['quang nam', 'tam ky', 'hoi an'], lat: 15.5736, lon: 108.474 },
  { name: 'Quy Nhơn (Bình Định)', aliases: ['quy nhon', 'binh dinh'], lat: 13.783, lon: 109.2197 },
  { name: 'Buôn Ma Thuột (Đắk Lắk)', aliases: ['buon ma thuot', 'dak lak', 'dac lac'], lat: 12.6667, lon: 108.05 },
  { name: 'Bình Dương', aliases: ['binh duong', 'thu dau mot'], lat: 10.9804, lon: 106.6519 },
  { name: 'Biên Hòa (Đồng Nai)', aliases: ['dong nai', 'bien hoa'], lat: 10.9453, lon: 106.8243 },
  { name: 'Long An', aliases: ['long an', 'tan an'], lat: 10.5359, lon: 106.4137 },
  { name: 'An Giang', aliases: ['an giang', 'long xuyen', 'chau doc'], lat: 10.3864, lon: 105.4352 },
  { name: 'Kiên Giang', aliases: ['kien giang', 'rach gia', 'phu quoc'], lat: 10.0125, lon: 105.0809 },
  { name: 'Cà Mau', aliases: ['ca mau'], lat: 9.1768, lon: 105.1524 },
];

const WMO_WEATHER_VI = {
  0: 'Trời quang đãng, nắng đẹp',
  1: 'Trời ít mây, khá đẹp',
  2: 'Trời có mây rải rác',
  3: 'Trời nhiều mây, âm u',
  45: 'Có sương mù',
  48: 'Có sương mù dày',
  51: 'Có mưa phùn nhẹ',
  53: 'Có mưa phùn vừa',
  55: 'Có mưa phùn dày',
  61: 'Có mưa nhỏ',
  63: 'Có mưa vừa',
  65: 'Có mưa to',
  80: 'Có mưa rào nhẹ',
  81: 'Có mưa rào vừa',
  82: 'Có mưa rào to',
  95: 'Có mưa dông (có sấm sét)',
  96: 'Có mưa dông mạnh',
  99: 'Có mưa dông rất mạnh',
};

const WEATHER_INTENT_PATTERNS = [
  /\bthoi tiet\b/,
  /\btroi (co )?(mua|nang|lanh|ret|nong|am)\b/,
  /\bnhiet do\b.{0,25}\b(hom nay|ngay mai|bay gio|hien tai|ngoai troi)\b/,
  /\b(hom nay|ngay mai|tuan nay)\b.{0,25}\b(co mua|co nang|co lanh|co ret|thoi tiet|bao nhieu do)\b/,
  /\bdu bao thoi tiet\b/,
  /\bbao nhieu do\b/,
];

export function isWeatherQuery(text = '') {
  return WEATHER_INTENT_PATTERNS.some((rx) => rx.test(normalizeText(text)));
}

function findLocationInText(text = '') {
  const norm = normalizeText(text);
  for (const loc of VIETNAM_LOCATIONS) {
    for (const alias of loc.aliases) {
      if (new RegExp(`\\b${alias.replace(/\s+/g, '\\s+')}\\b`, 'i').test(norm)) {
        return loc;
      }
    }
  }
  return null;
}

function extractFreeformPlace(text = '') {
  const match = String(text).match(/(?:ở|tại|khu vực|tỉnh|thành phố|huyện|quận)\s+([^?.!,\n]{2,35})/i);
  if (!match) return null;
  const candidate = match[1]
    .replace(/\b(hôm nay|ngày mai|bây giờ|hiện tại|không|nhé|nha|ạ|vậy|thế nào|ra sao|có mưa|có nắng|có lạnh)\b/gi, '')
    .trim();
  return candidate.length >= 2 ? candidate : null;
}

async function geocodePlace(placeName) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(placeName)}&count=3&language=vi&format=json`;
  const resp = await fetch(url);
  if (!resp.ok) return null;
  const data = await resp.json();
  if (!data?.results?.length) return null;
  const vnResult = data.results.find((r) => r.country_code === 'VN') || data.results[0];
  return {
    name: vnResult.admin1 && vnResult.admin1 !== vnResult.name ? `${vnResult.name} (${vnResult.admin1})` : vnResult.name,
    lat: vnResult.latitude,
    lon: vnResult.longitude,
  };
}

function buildElderlyHealthAdvice(temp, rainProb, weatherCode) {
  const tips = [];
  if (temp <= 18) {
    tips.push('Trời khá lạnh, bác nhớ mặc áo ấm, giữ ấm cổ, ngực và bàn chân, sáng sớm chưa nên ra khỏi chăn đột ngột ạ.');
  } else if (temp <= 22) {
    tips.push('Trời hơi se lạnh, bác nên khoác thêm áo mỏng khi ra ngoài sớm hoặc tối nhé.');
  } else if (temp >= 34) {
    tips.push('Trời nắng nóng, bác nhớ uống đủ nước từng ngụm nhỏ, hạn chế ra đường từ 11 giờ đến 15 giờ ạ.');
  }
  if (rainProb >= 50 || (weatherCode >= 51 && weatherCode <= 99)) {
    tips.push('Có khả năng mưa nên đường dễ trơn; nếu ra ngoài bác nhớ mang ô/áo mưa và đi dép chống trơn nhé.');
  }
  if (weatherCode >= 95) {
    tips.push('Dự báo có dông sét, bác nên ở trong nhà và tránh đứng gần cửa sổ khi trời nổi sấm ạ.');
  }
  if (tips.length === 0) {
    tips.push('Thời tiết khá dễ chịu, phù hợp để bác đi bộ nhẹ nhàng và hít thở không khí trong lành ạ.');
  }
  return tips;
}

function formatDateVi(isoDate) {
  const parts = String(isoDate).split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}` : isoDate;
}

export async function handleWeatherQuery(userText = '', session = {}, honorific = 'bác') {
  let location = findLocationInText(userText);
  let remembered = false;

  if (!location) {
    const freeform = extractFreeformPlace(userText);
    if (freeform) {
      try {
        location = await geocodePlace(freeform);
      } catch {
        location = null;
      }
      if (!location) {
        return {
          reply: applyHonorific(
            `Cháu chưa tìm thấy dữ liệu thời tiết chính xác cho "${freeform}" nên cháu không dám đoán bừa ạ. Bác nhắn giúp cháu tên tỉnh hoặc thành phố gần bác nhất (ví dụ: Hà Nội, Sài Gòn, Đà Nẵng...) nhé!`,
            honorific
          ),
          badge: { level: 'honest', label: 'Chưa xác định địa điểm (Không đoán bừa)' },
          sources: [],
          quickReplies: ['Thời tiết Hà Nội hôm nay', 'Thời tiết TP. Hồ Chí Minh hôm nay', 'Thời tiết Đà Nẵng hôm nay'],
        };
      }
    }
  }

  if (!location && session?.defaultLocation) {
    location = session.defaultLocation;
    remembered = true;
  }

  if (!location) {
    return {
      reply: applyHonorific(
        'Bác đang muốn xem thời tiết ở tỉnh hay thành phố nào ạ? Bác bấm hoặc nói tên nơi bác đang ở để cháu tra số liệu thực tế nhé!',
        honorific
      ),
      badge: { level: 'honest', label: 'Hỏi rõ địa điểm (Không đoán bừa)' },
      sources: [],
      quickReplies: ['Thời tiết Hà Nội hôm nay', 'Thời tiết TP. Hồ Chí Minh hôm nay', 'Thời tiết Đà Nẵng hôm nay', 'Thời tiết Cần Thơ hôm nay'],
    };
  }

  try {
    const apiUrl =
      `https://api.open-meteo.com/v1/forecast?latitude=${location.lat}&longitude=${location.lon}` +
      `&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max` +
      `&timezone=Asia%2FBangkok&forecast_days=3`;

    const resp = await fetch(apiUrl);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    const cur = data.current;
    const daily = data.daily;

    const currentTemp = Math.round(cur.temperature_2m);
    const feelsLike = Math.round(cur.apparent_temperature);
    const humidity = Math.round(cur.relative_humidity_2m);
    const wind = Math.round(cur.wind_speed_10m);
    const currentDesc = WMO_WEATHER_VI[cur.weather_code] || 'Thời tiết thay đổi theo mây';

    const todayMin = Math.round(daily.temperature_2m_min[0]);
    const todayMax = Math.round(daily.temperature_2m_max[0]);
    const todayRain = daily.precipitation_probability_max[0] ?? 0;

    const tomorrowMin = Math.round(daily.temperature_2m_min[1]);
    const tomorrowMax = Math.round(daily.temperature_2m_max[1]);
    const tomorrowRain = daily.precipitation_probability_max[1] ?? 0;
    const tomorrowDesc = WMO_WEATHER_VI[daily.weather_code[1]] || 'Có mây thay đổi';

    const tips = buildElderlyHealthAdvice(currentTemp, todayRain, cur.weather_code);
    const nowTime = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

    const lines = [
      `🌤️ Thời tiết thực tế tại ${location.name} (lúc ${nowTime}):`,
      '',
      `• Hiện tại: ${currentTemp}°C (cảm giác ${feelsLike}°C) — ${currentDesc}.`,
      `• Độ ẩm: ${humidity}% | Gió: ${wind} km/h.`,
      `• Hôm nay (${formatDateVi(daily.time[0])}): ${todayMin}°C - ${todayMax}°C, khả năng mưa ${todayRain}%.`,
      `• Ngày mai (${formatDateVi(daily.time[1])}): ${tomorrowMin}°C - ${tomorrowMax}°C, ${tomorrowDesc.toLowerCase()}, khả năng mưa ${tomorrowRain}%.`,
      '',
      '💚 Lưu ý giữ sức khỏe cho bác:',
      ...tips.map((t) => `- ${t}`),
    ];

    if (remembered) {
      lines.push('', '(Cháu đang tra theo nơi bác từng hỏi. Muốn xem tỉnh khác bác cứ nói tên tỉnh nhé!)');
    }

    return {
      reply: applyHonorific(lines.join('\n'), honorific),
      resolvedLocation: location,
      badge: { level: 'live', label: 'Thời tiết thực tế (Open-Meteo)' },
      sources: [
        { title: `Dữ liệu khí tượng Open-Meteo (ECMWF/WMO) — ${location.name}`, url: 'https://open-meteo.com', trustLevel: 'high', trustLabel: 'Dữ liệu thực tế' },
      ],
      quickReplies: ['Cách nấu cháo mềm dễ tiêu', 'Cách dùng điều hòa tốt cho sức khỏe'],
    };
  } catch {
    return {
      reply: applyHonorific(
        `Điện thoại đang chưa kết nối được mạng để lấy dữ liệu thời tiết tại ${location.name}, nên cháu tuyệt đối không đoán bừa nhiệt độ sợ sai cho bác ạ. Bác kiểm tra lại Wi-Fi/4G rồi hỏi lại cháu nhé!`,
        honorific
      ),
      badge: { level: 'honest', label: 'Chưa có mạng lấy thời tiết (Không đoán bừa)' },
      sources: [],
      quickReplies: ['Cách bật Wi-Fi trên điện thoại', `Xem lại thời tiết ${location.name}`],
    };
  }
}
