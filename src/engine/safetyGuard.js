import { normalizeText, applyHonorific } from '../utils/vietnamese.js';

const EMERGENCY_MEDICAL_PATTERNS = [
  /\bdau nguc\b/,
  /\btuc nguc\b/,
  /\bkho tho\b/,
  /\bngat xiu\b/,
  /\bdot quy\b/,
  /\bmeo mieng\b/,
  /\bliet nua nguoi\b/,
  /\bte yeu (tay|chan|nua nguoi)\b/,
  /\bnoi ngong dot ngot\b/,
  /\bnon ra mau\b/,
  /\bho ra mau\b/,
  /\bco giat\b/,
  /\bhuyet ap (18\d|19\d|2\d\d)\b/,
];

const SCAM_PATTERNS = [
  /\b(cong an|toa an|vien kiem sat|canh sat).{0,40}(goi|chuyen tien|tam giu|bat|xac minh|thong bao)\b/,
  /\b(chuyen tien|chuyen khoan).{0,40}(chung minh trong sach|xac minh|nhan thuong|phi nhan qua)\b/,
  /\bma otp\b.{0,35}(doc|gui|nhap|hoi|xin|cho)\b/,
  /\b(doc|gui|cho|xin).{0,25}\bma otp\b/,
  /\btrung thuong\b.{0,40}(chuyen|phi|link|duong dan|nhan qua)\b/,
  /\b(cai dat|tai app|tai file).{0,35}(vneid|dich vu cong|apk|thue)\b/,
  /\b(dien luc|ngan hang|bhxh|bao hiem xa hoi|luong huu).{0,40}(cat dien|khoa tai khoan|link|duong dan|cap nhat gap)\b/,
  /\b(lua dao|co phai lua dao|tin nhan la|link la)\b.{0,40}(chuyen tien|otp|ngan hang|trung thuong|cong an|bam vao)/,
];

const ELECTRICAL_GAS_HAZARD_PATTERNS = [
  /\b(mui gas|ro ri gas|xi gas|binh gas xi)\b/,
  /\b(thao|mo nap lung|tu sua|moc tay).{0,35}(bep tu|lo vi song|tu lanh|may giat|tivi|o dien|cau dao)\b/,
  /\b(boc khoi|chay khet|no dien|ro dien|giat dien)\b/,
];

export function checkSafetyGuardrails(userText = '', honorific = 'bác') {
  const norm = normalizeText(userText);
  if (!norm) return null;

  if (EMERGENCY_MEDICAL_PATTERNS.some((rx) => rx.test(norm))) {
    return {
      triggered: true,
      type: 'emergency_medical',
      badge: { level: 'danger', label: 'Khẩn cấp 115' },
      reply: applyHonorific(
        [
          '⚠️ **KHẨN CẤP — Bác gọi người thân hoặc gọi 115 NGAY ạ!**',
          '• Không chờ tự theo dõi ở nhà.',
          '• Ngồi/nằm nghỉ yên, thở chậm, không tự uống thuốc lạ.',
        ].join('\n'),
        honorific
      ),
      sources: [{ title: 'Bộ Y tế Việt Nam', url: 'https://moh.gov.vn', trustLevel: 'high' }],
    };
  }

  if (ELECTRICAL_GAS_HAZARD_PATTERNS.some((rx) => rx.test(norm))) {
    const isGas = /\bgas\b/.test(norm);
    const reply = isGas
      ? [
          '⚠️ **NGUY HIỂM MÙI GAS — Bác dừng ngay ạ:**',
          '• KHÔNG bật đèn, bếp, quạt hay bấm điện thoại trong bếp.',
          '• Mở nhẹ cửa thoáng khí, đi ra ngoài rồi gọi người nhà hoặc 114.',
        ].join('\n')
      : [
          '⚠️ **NGUY HIỂM ĐIỆN — Bác dừng thao tác ngay ạ:**',
          '• KHÔNG chạm tay ướt hoặc tự tháo máy.',
          '• Tránh xa thiết bị và gọi người nhà / thợ điện kiểm tra.',
        ].join('\n');

    return {
      triggered: true,
      type: 'safety_hazard',
      badge: { level: 'danger', label: 'An toàn điện / gas' },
      reply: applyHonorific(reply, honorific),
      sources: [{ title: 'EVN — An toàn điện', url: 'https://www.evn.com.vn', trustLevel: 'high' }],
    };
  }

  if (SCAM_PATTERNS.some((rx) => rx.test(norm))) {
    return {
      triggered: true,
      type: 'anti_scam',
      badge: { level: 'danger', label: 'Cảnh báo lừa đảo' },
      reply: applyHonorific(
        [
          '🛑 **CẢNH BÁO LỪA ĐẢO — Bác tắt máy ngay nhé!**',
          '• **KHÔNG chuyển tiền**, **KHÔNG đọc mã OTP**, **KHÔNG bấm link lạ**.',
          '• Công an, Tòa án, BHXH không bao giờ gọi điện hay nhắn Zalo đòi chuyển tiền.',
          '• Bác gọi hỏi ngay con cháu cho yên tâm ạ.',
        ].join('\n'),
        honorific
      ),
      visualId: 'scam-warning-poster',
      sources: [
        { title: 'Cục An toàn thông tin', url: 'https://khonggianmang.vn', trustLevel: 'high' },
      ],
    };
  }

  return null;
}
