/**
 * Thư viện hình minh họa trực quan (SVG siêu nét, tải tức thì không cần mạng)
 * cho người cao tuổi: mô phỏng màn hình điện thoại / bảng nút bấm với VÒNG ĐỎ & MŨI TÊN ĐỎ
 * chỉ thẳng vào đúng nút cần bấm ở từng bước.
 */

function wrapSvg(content, title = '') {
  return `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 220" role="img" aria-label="${title}" class="visual-guide-svg">
      <defs>
        <marker id="red-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#dc2626"/>
        </marker>
      </defs>
      <rect x="0" y="0" width="360" height="220" rx="16" fill="#f8fafc" stroke="#cbd5e1" stroke-width="2"/>
      ${content}
    </svg>
  `.trim();
}

function redBadge(x, y, text) {
  const w = Math.max(96, text.length * 9 + 20);
  return `
    <rect x="${x}" y="${y}" width="${w}" height="28" rx="14" fill="#dc2626"/>
    <text x="${x + w / 2}" y="${y + 19}" text-anchor="middle" fill="#ffffff" font-size="13" font-weight="800" font-family="sans-serif">${text}</text>
  `;
}

export const VISUAL_GUIDES = {
  'settings-icon': {
    caption: 'Bấm biểu tượng Cài đặt (bánh răng màu xám)',
    svg: wrapSvg(`
      <rect x="28" y="18" width="304" height="184" rx="18" fill="#e2e8f0" stroke="#94a3b8" stroke-width="2"/>
      <rect x="52" y="42" width="60" height="60" rx="14" fill="#0068ff"/>
      <text x="82" y="79" text-anchor="middle" fill="#fff" font-size="18" font-weight="800" font-family="sans-serif">Zalo</text>
      <text x="82" y="118" text-anchor="middle" fill="#334155" font-size="12" font-family="sans-serif">Zalo</text>

      <rect x="150" y="42" width="60" height="60" rx="14" fill="#64748b"/>
      <circle cx="180" cy="72" r="14" fill="none" stroke="#fff" stroke-width="6" stroke-dasharray="6 4"/>
      <circle cx="180" cy="72" r="7" fill="#64748b" stroke="#fff" stroke-width="3"/>
      <text x="180" y="118" text-anchor="middle" fill="#0f172a" font-size="13" font-weight="800" font-family="sans-serif">Cài đặt</text>

      <rect x="248" y="42" width="60" height="60" rx="14" fill="#ef4444"/>
      <polygon points="272,60 272,84 292,72" fill="#fff"/>
      <text x="278" y="118" text-anchor="middle" fill="#334155" font-size="12" font-family="sans-serif">YouTube</text>

      <rect x="142" y="34" width="76" height="92" rx="16" fill="none" stroke="#dc2626" stroke-width="4.5"/>
      <line x1="180" y1="166" x2="180" y2="132" stroke="#dc2626" stroke-width="4.5" marker-end="url(#red-arrow)"/>
      ${redBadge(115, 168, 'BẤM VÀO ĐÂY')}
    `, 'Biểu tượng Cài đặt'),
  },

  'settings-display-font': {
    caption: 'Chọn mục Màn hình → Cỡ chữ',
    svg: wrapSvg(`
      <rect x="26" y="16" width="308" height="188" rx="14" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
      <rect x="26" y="16" width="308" height="36" rx="14" fill="#f1f5f9"/>
      <text x="44" y="40" fill="#0f172a" font-size="16" font-weight="800" font-family="sans-serif">⚙ Cài đặt</text>

      <rect x="40" y="62" width="280" height="34" rx="8" fill="#f8fafc"/>
      <text x="54" y="84" fill="#64748b" font-size="15" font-family="sans-serif">📶 Wi-Fi / Kết nối</text>

      <rect x="40" y="104" width="280" height="44" rx="10" fill="#fef2f2" stroke="#dc2626" stroke-width="3.5"/>
      <text x="54" y="132" fill="#991b1b" font-size="16" font-weight="800" font-family="sans-serif">☀ Màn hình → Cỡ chữ</text>

      <line x1="278" y1="176" x2="278" y2="152" stroke="#dc2626" stroke-width="4" marker-end="url(#red-arrow)"/>
      ${redBadge(195, 172, 'BẤM MỤC NÀY')}
    `, 'Mục Màn hình và Cỡ chữ'),
  },

  'font-slider': {
    caption: 'Kéo chấm tròn sang PHẢI để chữ to lên',
    svg: wrapSvg(`
      <rect x="24" y="20" width="312" height="76" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
      <text x="180" y="66" text-anchor="middle" fill="#0f172a" font-size="24" font-weight="800" font-family="sans-serif">Chữ mẫu TO RÕ</text>

      <text x="36" y="144" fill="#475569" font-size="16" font-weight="700" font-family="sans-serif">A</text>
      <line x1="60" y1="138" x2="292" y2="138" stroke="#cbd5e1" stroke-width="8" stroke-linecap="round"/>
      <line x1="60" y1="138" x2="245" y2="138" stroke="#0068ff" stroke-width="8" stroke-linecap="round"/>
      <circle cx="245" cy="138" r="15" fill="#ffffff" stroke="#dc2626" stroke-width="4.5"/>
      <text x="312" y="147" fill="#0f172a" font-size="28" font-weight="800" font-family="sans-serif">A</text>

      <line x1="140" y1="174" x2="260" y2="174" stroke="#dc2626" stroke-width="4.5" marker-end="url(#red-arrow)"/>
      ${redBadge(105, 182, 'KÉO SANG PHẢI ➡')}
    `, 'Thanh kéo tăng cỡ chữ'),
  },

  'settings-wifi': {
    caption: 'Gạt nút Wi-Fi chuyển sang màu XANH',
    svg: wrapSvg(`
      <rect x="24" y="20" width="312" height="180" rx="14" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
      <text x="44" y="54" fill="#0f172a" font-size="18" font-weight="800" font-family="sans-serif">📶 Cài đặt Wi-Fi</text>
      <rect x="42" y="76" width="276" height="62" rx="12" fill="#f0fdf4" stroke="#16a34a" stroke-width="2"/>
      <text x="60" y="114" fill="#0f172a" font-size="18" font-weight="800" font-family="sans-serif">Wi-Fi</text>

      <rect x="220" y="90" width="76" height="36" rx="18" fill="#16a34a" stroke="#dc2626" stroke-width="4"/>
      <circle cx="278" cy="108" r="13" fill="#ffffff"/>

      <line x1="258" y1="168" x2="258" y2="132" stroke="#dc2626" stroke-width="4" marker-end="url(#red-arrow)"/>
      ${redBadge(145, 166, 'GẠT SANG XANH')}
    `, 'Bật công tắc Wi-Fi'),
  },

  'zalo-video-btn': {
    caption: 'Bấm hình máy quay phim góc trên bên phải Zalo',
    svg: wrapSvg(`
      <rect x="20" y="18" width="320" height="184" rx="16" fill="#e2e9f2" stroke="#94a3b8" stroke-width="2"/>
      <rect x="20" y="18" width="320" height="58" rx="14" fill="#0068ff"/>
      <text x="40" y="53" fill="#ffffff" font-size="18" font-weight="800" font-family="sans-serif">← Con Gái / Cháu</text>

      <!-- Biểu tượng gọi thường -->
      <text x="236" y="55" fill="#ffffff" font-size="22" font-family="sans-serif">📞</text>
      <!-- Biểu tượng máy quay phim -->
      <rect x="278" y="34" width="30" height="22" rx="4" fill="#ffffff"/>
      <polygon points="308,41 320,35 320,55 308,49" fill="#ffffff"/>
      <circle cx="298" cy="45" r="26" fill="none" stroke="#dc2626" stroke-width="4.5"/>

      <line x1="245" y1="138" x2="288" y2="76" stroke="#dc2626" stroke-width="4.5" marker-end="url(#red-arrow)"/>
      ${redBadge(118, 142, 'BẤM HÌNH MÁY QUAY')}
    `, 'Nút gọi video trên Zalo'),
  },

  'zalo-hangup-btn': {
    caption: 'Nói chuyện xong bấm nút tròn màu ĐỎ để tắt máy',
    svg: wrapSvg(`
      <rect x="26" y="16" width="308" height="188" rx="16" fill="#1e293b"/>
      <text x="180" y="64" text-anchor="middle" fill="#e2e8f0" font-size="16" font-weight="700" font-family="sans-serif">Đang gọi thấy hình...</text>
      <circle cx="180" cy="136" r="30" fill="#dc2626" stroke="#ffffff" stroke-width="4"/>
      <text x="180" y="144" text-anchor="middle" fill="#ffffff" font-size="15" font-weight="800" font-family="sans-serif">TẮT</text>
      <line x1="100" y1="136" x2="144" y2="136" stroke="#facc15" stroke-width="4.5" marker-end="url(#red-arrow)"/>
      ${redBadge(28, 174, 'BẤM NÚT ĐỎ KHI NÓI XONG')}
    `, 'Nút đỏ tắt cuộc gọi Zalo'),
  },

  'zalo-mic-photo-bar': {
    caption: 'Góc dưới phải Zalo: hình Micro để nói, hình Khung tranh để gửi ảnh',
    svg: wrapSvg(`
      <rect x="18" y="26" width="324" height="168" rx="16" fill="#e2e9f2" stroke="#94a3b8" stroke-width="2"/>
      <rect x="18" y="122" width="324" height="72" rx="14" fill="#ffffff"/>
      <rect x="30" y="138" width="164" height="40" rx="20" fill="#f1f5f9" stroke="#cbd5e1"/>
      <text x="48" y="164" fill="#64748b" font-size="15" font-family="sans-serif">Tin nhắn...</text>

      <circle cx="232" cy="158" r="24" fill="#dcfce7" stroke="#dc2626" stroke-width="4"/>
      <text x="232" y="166" text-anchor="middle" font-size="22">🎙️</text>

      <circle cx="298" cy="158" r="24" fill="#e0f2fe" stroke="#dc2626" stroke-width="4"/>
      <text x="298" y="166" text-anchor="middle" font-size="22">🖼️</text>

      <line x1="210" y1="84" x2="228" y2="128" stroke="#dc2626" stroke-width="4" marker-end="url(#red-arrow)"/>
      <line x1="308" y1="84" x2="300" y2="128" stroke="#dc2626" stroke-width="4" marker-end="url(#red-arrow)"/>
      ${redBadge(105, 50, 'NÓI (GIỮ TAY)')}
      ${redBadge(248, 50, 'GỬI ẢNH')}
    `, 'Nút Micro và Gửi ảnh trên Zalo'),
  },

  'youtube-search-mic': {
    caption: 'Mở YouTube → Kính lúp → Micro để đọc tên bài hát',
    svg: wrapSvg(`
      <rect x="20" y="18" width="320" height="184" rx="16" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
      <rect x="34" y="34" width="110" height="36" rx="8" fill="#ef4444"/>
      <text x="89" y="58" text-anchor="middle" fill="#fff" font-size="15" font-weight="800" font-family="sans-serif">▶ YouTube</text>

      <circle cx="242" cy="52" r="22" fill="#f1f5f9" stroke="#dc2626" stroke-width="4"/>
      <text x="242" y="59" text-anchor="middle" font-size="20">🔍</text>

      <circle cx="304" cy="52" r="22" fill="#fee2e2" stroke="#dc2626" stroke-width="4"/>
      <text x="304" y="59" text-anchor="middle" font-size="20">🎙️</text>

      <line x1="242" y1="126" x2="242" y2="78" stroke="#dc2626" stroke-width="4" marker-end="url(#red-arrow)"/>
      <line x1="304" y1="126" x2="304" y2="78" stroke="#dc2626" stroke-width="4" marker-end="url(#red-arrow)"/>
      ${redBadge(68, 134, '1. KÍNH LÚP  →  2. NÓI TÊN BÀI')}
    `, 'Tìm kiếm giọng nói trên YouTube'),
  },

  'vssid-app-login': {
    caption: 'Mở app VssID màu xanh dương → Đăng nhập (hoặc qua VNeID)',
    svg: wrapSvg(`
      <rect x="24" y="18" width="312" height="184" rx="16" fill="#eff6ff" stroke="#93c5fd" stroke-width="2"/>
      <rect x="44" y="42" width="76" height="76" rx="16" fill="#0284c7" stroke="#dc2626" stroke-width="4"/>
      <text x="82" y="87" text-anchor="middle" fill="#ffffff" font-size="20" font-weight="900" font-family="sans-serif">VssID</text>

      <rect x="142" y="46" width="176" height="34" rx="8" fill="#ffffff" stroke="#94a3b8"/>
      <text x="154" y="68" fill="#475569" font-size="13" font-family="sans-serif">Mã số BHXH (10 số)</text>

      <rect x="142" y="92" width="176" height="40" rx="10" fill="#dc2626"/>
      <text x="230" y="117" text-anchor="middle" fill="#fff" font-size="13" font-weight="800" font-family="sans-serif">Đăng nhập bằng VNeID</text>

      ${redBadge(48, 152, 'MỞ APP VssID MÀU XANH')}
    `, 'Mở và đăng nhập ứng dụng VssID'),
  },

  'vssid-bhyt-card': {
    caption: 'Trong VssID: bấm Thẻ BHYT → Sử dụng thẻ (hiện mã QR)',
    svg: wrapSvg(`
      <rect x="22" y="16" width="316" height="188" rx="16" fill="#ffffff" stroke="#93c5fd" stroke-width="2"/>
      <rect x="22" y="16" width="316" height="40" rx="14" fill="#0284c7"/>
      <text x="180" y="42" text-anchor="middle" fill="#ffffff" font-size="16" font-weight="800" font-family="sans-serif">VssID • Quản lý cá nhân</text>

      <rect x="38" y="72" width="144" height="58" rx="12" fill="#fef2f2" stroke="#dc2626" stroke-width="4"/>
      <text x="110" y="98" text-anchor="middle" fill="#991b1b" font-size="16" font-weight="800" font-family="sans-serif">🪪 Thẻ BHYT</text>
      <text x="110" y="118" text-anchor="middle" fill="#b91c1c" font-size="12" font-weight="700" font-family="sans-serif">1. Bấm vào đây</text>

      <line x1="184" y1="101" x2="212" y2="101" stroke="#dc2626" stroke-width="4" marker-end="url(#red-arrow)"/>

      <rect x="218" y="72" width="106" height="58" rx="12" fill="#eff6ff" stroke="#0284c7" stroke-width="2.5"/>
      <text x="271" y="98" text-anchor="middle" fill="#0369a1" font-size="14" font-weight="800" font-family="sans-serif">Sử dụng thẻ</text>
      <text x="271" y="118" text-anchor="middle" fill="#0f172a" font-size="12" font-family="sans-serif">(Hiện mã QR)</text>

      ${redBadge(68, 154, 'ĐƯA MÃ QR CHO BỆNH VIỆN')}
    `, 'Mở thẻ BHYT điện tử trên VssID'),
  },

  'vssid-luong-huu': {
    caption: 'Xem quá trình đóng BHXH, lương hưu & sổ khám bệnh trong VssID',
    svg: wrapSvg(`
      <rect x="22" y="16" width="316" height="188" rx="16" fill="#ffffff" stroke="#93c5fd" stroke-width="2"/>
      <rect x="36" y="34" width="288" height="40" rx="10" fill="#fef2f2" stroke="#dc2626" stroke-width="3.5"/>
      <text x="54" y="60" fill="#991b1b" font-size="15" font-weight="800" font-family="sans-serif">📊 Quá trình tham gia / Thông tin hưởng</text>

      <rect x="36" y="88" width="288" height="40" rx="10" fill="#eff6ff" stroke="#0284c7" stroke-width="2.5"/>
      <text x="54" y="114" fill="#0369a1" font-size="15" font-weight="800" font-family="sans-serif">📋 Sổ khám chữa bệnh</text>

      <rect x="36" y="142" width="288" height="44" rx="10" fill="#f0fdf4" stroke="#16a34a" stroke-width="2"/>
      <text x="180" y="170" text-anchor="middle" fill="#166534" font-size="15" font-weight="800" font-family="sans-serif">☎ Tổng đài BHXH: 1900 9068</text>
    `, 'Tra cứu lương hưu và BHXH trên VssID'),
  },

  'vneid-vi-giay-to': {
    caption: 'Mở VNeID (đỏ) → bấm Ví giấy tờ ở dưới → chọn Thẻ BHYT',
    svg: wrapSvg(`
      <rect x="22" y="16" width="316" height="188" rx="16" fill="#fff5f5" stroke="#fca5a5" stroke-width="2"/>
      <rect x="22" y="16" width="316" height="42" rx="14" fill="#b91c1c"/>
      <text x="180" y="43" text-anchor="middle" fill="#facc15" font-size="18" font-weight="900" font-family="sans-serif">★ VNeID</text>

      <rect x="44" y="72" width="272" height="44" rx="10" fill="#ffffff" stroke="#dc2626" stroke-width="3.5"/>
      <text x="180" y="100" text-anchor="middle" fill="#991b1b" font-size="16" font-weight="800" font-family="sans-serif">2. Chọn Thẻ BHYT / Căn cước</text>

      <rect x="22" y="146" width="316" height="58" rx="12" fill="#ffffff" stroke="#e2e8f0"/>
      <rect x="116" y="152" width="128" height="44" rx="10" fill="#fef2f2" stroke="#dc2626" stroke-width="4"/>
      <text x="180" y="180" text-anchor="middle" fill="#b91c1c" font-size="15" font-weight="900" font-family="sans-serif">1. Ví giấy tờ</text>
    `, 'Mở Ví giấy tờ trên VNeID'),
  },

  'aircon-power': {
    caption: 'Bấm nút ON/OFF (nút nguồn màu đỏ/vàng) trên điều khiển điều hòa',
    svg: wrapSvg(`
      <rect x="108" y="12" width="144" height="196" rx="22" fill="#f1f5f9" stroke="#64748b" stroke-width="3"/>
      <rect x="124" y="26" width="112" height="46" rx="8" fill="#cbd5e1"/>
      <text x="180" y="56" text-anchor="middle" fill="#0f172a" font-size="22" font-weight="800" font-family="sans-serif">27°C ❄</text>

      <circle cx="180" cy="108" r="22" fill="#ef4444" stroke="#991b1b" stroke-width="3"/>
      <text x="180" y="114" text-anchor="middle" fill="#ffffff" font-size="12" font-weight="900" font-family="sans-serif">ON/OFF</text>
      <circle cx="180" cy="108" r="30" fill="none" stroke="#dc2626" stroke-width="4" stroke-dasharray="7 4"/>

      <line x1="88" y1="108" x2="146" y2="108" stroke="#dc2626" stroke-width="4.5" marker-end="url(#red-arrow)"/>
      ${redBadge(14, 152, 'BẤM NÚT NGUỒN')}
    `, 'Nút bật tắt điều hòa'),
  },

  'aircon-cool-temp': {
    caption: 'Bấm MODE chọn COOL (bông tuyết) rồi chỉnh ▲ ▼ về 26–28°C',
    svg: wrapSvg(`
      <rect x="96" y="12" width="168" height="196" rx="22" fill="#f1f5f9" stroke="#64748b" stroke-width="3"/>
      <rect x="114" y="24" width="132" height="44" rx="8" fill="#dbeafe" stroke="#2563eb" stroke-width="2"/>
      <text x="180" y="53" text-anchor="middle" fill="#1e3a8a" font-size="18" font-weight="900" font-family="sans-serif">COOL ❄ 27°C</text>

      <rect x="114" y="84" width="60" height="36" rx="10" fill="#ffffff" stroke="#dc2626" stroke-width="3.5"/>
      <text x="144" y="107" text-anchor="middle" fill="#b91c1c" font-size="13" font-weight="900" font-family="sans-serif">MODE</text>

      <rect x="192" y="84" width="54" height="36" rx="10" fill="#ffffff" stroke="#dc2626" stroke-width="3.5"/>
      <text x="219" y="108" text-anchor="middle" fill="#0f172a" font-size="18" font-weight="900" font-family="sans-serif">▲</text>
      <rect x="192" y="130" width="54" height="36" rx="10" fill="#ffffff" stroke="#dc2626" stroke-width="3.5"/>
      <text x="219" y="154" text-anchor="middle" fill="#0f172a" font-size="18" font-weight="900" font-family="sans-serif">▼</text>

      ${redBadge(12, 166, 'CHỈNH 26–28°C')}
    `, 'Chỉnh chế độ COOL và nhiệt độ điều hòa'),
  },

  'tv-remote-home': {
    caption: 'Điều khiển Tivi: nút ĐỎ để bật, nút NGÔI NHÀ để chọn YouTube/TV',
    svg: wrapSvg(`
      <rect x="110" y="10" width="140" height="200" rx="22" fill="#1e293b"/>
      <circle cx="144" cy="40" r="14" fill="#ef4444" stroke="#facc15" stroke-width="3"/>
      <text x="144" y="45" text-anchor="middle" fill="#fff" font-size="12" font-weight="800">⏻</text>

      <circle cx="180" cy="108" r="24" fill="#334155" stroke="#94a3b8" stroke-width="2"/>
      <text x="180" y="114" text-anchor="middle" fill="#fff" font-size="14" font-weight="800" font-family="sans-serif">OK</text>

      <rect x="150" y="150" width="60" height="36" rx="10" fill="#dc2626"/>
      <text x="180" y="174" text-anchor="middle" fill="#fff" font-size="16" font-weight="800" font-family="sans-serif">🏠</text>

      <line x1="76" y1="40" x2="124" y2="40" stroke="#dc2626" stroke-width="4" marker-end="url(#red-arrow)"/>
      <line x1="278" y1="168" x2="216" y2="168" stroke="#dc2626" stroke-width="4" marker-end="url(#red-arrow)"/>
      ${redBadge(10, 56, 'BẬT TIVI')}
      ${redBadge(256, 126, 'NÚT HOME')}
    `, 'Điều khiển Tivi nút nguồn và Home'),
  },

  'tv-remote-source': {
    caption: 'Mất tín hiệu: bấm nút SOURCE / INPUT rồi chọn lại TV hoặc HDMI',
    svg: wrapSvg(`
      <rect x="112" y="12" width="136" height="196" rx="22" fill="#1e293b"/>
      <rect x="134" y="44" width="92" height="40" rx="10" fill="#ffffff" stroke="#dc2626" stroke-width="4"/>
      <text x="180" y="69" text-anchor="middle" fill="#b91c1c" font-size="13" font-weight="900" font-family="sans-serif">SOURCE</text>
      <text x="180" y="114" text-anchor="middle" fill="#94a3b8" font-size="13" font-family="sans-serif">(hoặc INPUT)</text>

      <rect x="136" y="138" width="88" height="40" rx="10" fill="#0068ff"/>
      <text x="180" y="163" text-anchor="middle" fill="#ffffff" font-size="14" font-weight="800" font-family="sans-serif">TV / HDMI</text>

      <line x1="74" y1="64" x2="128" y2="64" stroke="#dc2626" stroke-width="4.5" marker-end="url(#red-arrow)"/>
      ${redBadge(10, 82, 'BẤM NÚT NÀY')}
    `, 'Nút SOURCE INPUT chuyển cổng Tivi'),
  },

  'rice-cooker-panel': {
    caption: 'Nồi cơm điện tử: chọn Menu (Nấu thường/Cháo) rồi bấm nút to Nấu (Start)',
    svg: wrapSvg(`
      <rect x="26" y="28" width="308" height="164" rx="22" fill="#f8fafc" stroke="#64748b" stroke-width="3"/>
      <rect x="112" y="44" width="136" height="36" rx="8" fill="#1e293b"/>
      <text x="180" y="68" text-anchor="middle" fill="#4ade80" font-size="15" font-weight="800" font-family="sans-serif">NẤU THƯỜNG</text>

      <rect x="48" y="106" width="96" height="46" rx="12" fill="#ffffff" stroke="#dc2626" stroke-width="3.5"/>
      <text x="96" y="134" text-anchor="middle" fill="#b91c1c" font-size="14" font-weight="900" font-family="sans-serif">1. MENU</text>

      <rect x="174" y="102" width="136" height="54" rx="16" fill="#dc2626"/>
      <text x="242" y="135" text-anchor="middle" fill="#ffffff" font-size="16" font-weight="900" font-family="sans-serif">2. NẤU (START)</text>
    `, 'Bảng nút nồi cơm điện tử'),
  },

  'washing-machine-panel': {
    caption: 'Máy giặt: 1. Bấm Nguồn (Power) → 2. Bấm Khởi động (Start)',
    svg: wrapSvg(`
      <rect x="20" y="34" width="320" height="152" rx="18" fill="#e2e8f0" stroke="#64748b" stroke-width="3"/>
      <circle cx="84" cy="110" r="32" fill="#ffffff" stroke="#dc2626" stroke-width="4"/>
      <text x="84" y="108" text-anchor="middle" fill="#b91c1c" font-size="13" font-weight="900" font-family="sans-serif">1. NGUỒN</text>
      <text x="84" y="124" text-anchor="middle" fill="#475569" font-size="11" font-family="sans-serif">(Power)</text>

      <line x1="122" y1="110" x2="188" y2="110" stroke="#dc2626" stroke-width="4.5" marker-end="url(#red-arrow)"/>

      <rect x="196" y="78" width="122" height="64" rx="16" fill="#0068ff" stroke="#dc2626" stroke-width="4"/>
      <text x="257" y="107" text-anchor="middle" fill="#ffffff" font-size="14" font-weight="900" font-family="sans-serif">2. KHỞI ĐỘNG</text>
      <text x="257" y="126" text-anchor="middle" fill="#dbeafe" font-size="12" font-family="sans-serif">(Start / ▶⏸)</text>
    `, 'Bảng nút máy giặt cơ bản'),
  },

  'induction-cooktop': {
    caption: 'Bếp từ: đặt nồi giữa vòng tròn → bấm ON/OFF → chỉnh (+) / (-)',
    svg: wrapSvg(`
      <rect x="22" y="18" width="316" height="184" rx="16" fill="#0f172a"/>
      <circle cx="110" cy="108" r="56" fill="none" stroke="#94a3b8" stroke-width="3" stroke-dasharray="8 6"/>
      <text x="110" y="114" text-anchor="middle" fill="#e2e8f0" font-size="14" font-weight="700" font-family="sans-serif">Đặt nồi ở đây</text>

      <circle cx="234" cy="70" r="24" fill="#dc2626" stroke="#fff" stroke-width="3"/>
      <text x="234" y="75" text-anchor="middle" fill="#fff" font-size="11" font-weight="900" font-family="sans-serif">ON/OFF</text>

      <rect x="200" y="114" width="44" height="38" rx="8" fill="#334155" stroke="#facc15" stroke-width="2.5"/>
      <text x="222" y="140" text-anchor="middle" fill="#fff" font-size="22" font-weight="900">−</text>
      <rect x="256" y="114" width="44" height="38" rx="8" fill="#334155" stroke="#facc15" stroke-width="2.5"/>
      <text x="278" y="140" text-anchor="middle" fill="#fff" font-size="22" font-weight="900">+</text>

      <text x="250" y="180" text-anchor="middle" fill="#cbd5e1" font-size="12" font-family="sans-serif">🔒 Giữ 3 giây nếu bị khóa</text>
    `, 'Mặt bếp từ và các nút bấm'),
  },

  'blood-pressure-posture': {
    caption: 'Ngồi thẳng lưng, hai chân phẳng sàn, đặt tay ngang tầm tim',
    svg: wrapSvg(`
      <rect x="22" y="18" width="316" height="184" rx="16" fill="#f0fdf4" stroke="#86efac" stroke-width="2"/>
      <text x="180" y="48" text-anchor="middle" fill="#166534" font-size="16" font-weight="900" font-family="sans-serif">🩺 TƯ THẾ ĐO HUYẾT ÁP ĐÚNG</text>
      <text x="42" y="84" fill="#0f172a" font-size="15" font-weight="700" font-family="sans-serif">1. Ngồi nghỉ yên 5 phút trước khi đo</text>
      <text x="42" y="116" fill="#0f172a" font-size="15" font-weight="700" font-family="sans-serif">2. Lưng thẳng, 2 chân phẳng sàn</text>
      <text x="42" y="148" fill="#dc2626" font-size="15" font-weight="800" font-family="sans-serif">3. Vòng bít đặt NGANG TẦM TIM</text>
      <text x="42" y="180" fill="#0f172a" font-size="15" font-weight="700" font-family="sans-serif">4. Bấm START, giữ yên không nói chuyện</text>
    `, 'Tư thế đo huyết áp đúng chuẩn'),
  },

  'scam-warning-poster': {
    caption: '3 KHÔNG phòng chống lừa đảo: Không chuyển tiền • Không đọc OTP • Không bấm link lạ',
    svg: wrapSvg(`
      <rect x="18" y="16" width="324" height="188" rx="16" fill="#fef2f2" stroke="#dc2626" stroke-width="4"/>
      <text x="180" y="52" text-anchor="middle" fill="#b91c1c" font-size="20" font-weight="900" font-family="sans-serif">🛑 CẢNH BÁO LỪA ĐẢO</text>
      <text x="42" y="92" fill="#7f1d1d" font-size="16" font-weight="800" font-family="sans-serif">✖ KHÔNG chuyển tiền</text>
      <text x="42" y="124" fill="#7f1d1d" font-size="16" font-weight="800" font-family="sans-serif">✖ KHÔNG đọc mã OTP / mật khẩu</text>
      <text x="42" y="156" fill="#7f1d1d" font-size="16" font-weight="800" font-family="sans-serif">✖ KHÔNG bấm link lạ</text>
      <text x="180" y="188" text-anchor="middle" fill="#15803d" font-size="14" font-weight="800" font-family="sans-serif">✔ TẮT MÁY NGAY & GỌI CON CHÁU</text>
    `, 'Cảnh báo phòng chống lừa đảo'),
  },
};

export const VISUAL_GUIDE_IDS = Object.keys(VISUAL_GUIDES);

export function getVisualGuide(visualId) {
  if (!visualId || !VISUAL_GUIDES[visualId]) return null;
  return { id: visualId, ...VISUAL_GUIDES[visualId] };
}

export function getVisualGuidesPromptCatalog() {
  return Object.entries(VISUAL_GUIDES)
    .map(([id, item]) => `- ${id}: ${item.caption}`)
    .join('\n');
}
