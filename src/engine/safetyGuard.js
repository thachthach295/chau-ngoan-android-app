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
      badge: { level: 'danger', label: 'Cảnh báo khẩn cấp y tế (115)' },
      reply: applyHonorific(
        [
          '⚠️ CẢNH BÁO KHẨN CẤP — Bác dừng lại và gọi người thân hoặc cấp cứu NGAY ạ!',
          '',
          'Những dấu hiệu bác vừa kể có thể rất nguy hiểm, cháu không thể chẩn đoán qua ứng dụng và bác tuyệt đối không nên tự chờ ở nhà:',
          '1. Gọi ngay cho người thân gần nhất hoặc hàng xóm sang hỗ trợ bác ngay lúc này.',
          '2. Gọi số cấp cứu y tế 115 để được bác sĩ hướng dẫn và đưa đi viện kịp thời.',
          '3. Trong lúc chờ người tới: Bác ngồi hoặc nằm nghỉ yên, nới lỏng cổ áo, thở chậm đều và KHÔNG tự uống thêm thuốc lạ.',
          '',
          'Bác gọi người thân hoặc gọi 115 ngay bác nhé!',
        ].join('\n'),
        honorific
      ),
      sources: [
        { title: 'Khuyến cáo xử trí cấp cứu — Bộ Y tế Việt Nam', url: 'https://moh.gov.vn', trustLevel: 'high', trustLabel: 'Nguồn uy tín cao' },
      ],
      quickReplies: ['Cách đo huyết áp đúng chuẩn', 'Quay lại menu chính'],
    };
  }

  if (ELECTRICAL_GAS_HAZARD_PATTERNS.some((rx) => rx.test(norm))) {
    const isGas = /\bgas\b/.test(norm);
    const steps = isGas
      ? [
          '1. Tuyệt đối KHÔNG bật/tắt công tắc đèn, quạt, không quẹt lửa và không bấm điện thoại trong bếp.',
          '2. Mở nhẹ cửa sổ, cửa chính cho thoáng khí.',
          '3. Nếu khóa van bình gas thuận tiện, vặn khóa van lại rồi đi ngay ra ngoài chỗ thoáng.',
          '4. Khi đã ra ngoài an toàn, gọi người thân, đại lý gas hoặc số 114 nếu có nguy cơ cháy.',
        ]
      : [
          '1. Tuyệt đối KHÔNG tự tháo mở vỏ máy hay chạm tay ướt vào thiết bị đang bốc khói, mùi khét hoặc rò điện.',
          '2. Nếu cầu dao tổng ở nơi khô ráo dễ thao tác, ngắt cầu dao điện (tay khô, đi dép khô); nếu không chắc, đứng tránh xa và gọi người thân ngay.',
          '3. Nhờ con cháu hoặc thợ điện chuyên môn kiểm tra, tuyệt đối không tự đấu nối dây điện ạ.',
        ];

    return {
      triggered: true,
      type: 'safety_hazard',
      badge: { level: 'danger', label: 'Cảnh báo an toàn điện / gas' },
      reply: applyHonorific(
        ['⚠️ CẢNH BÁO AN TOÀN ĐIỆN / GAS — Bác dừng thao tác ngay ạ!', '', ...steps].join('\n'),
        honorific
      ),
      sources: [
        { title: 'An toàn điện — Tập đoàn Điện lực Việt Nam (EVN)', url: 'https://www.evn.com.vn', trustLevel: 'high', trustLabel: 'Nguồn uy tín cao' },
      ],
      quickReplies: ['Cách dùng bếp từ an toàn', 'Quay lại menu chính'],
    };
  }

  if (SCAM_PATTERNS.some((rx) => rx.test(norm))) {
    return {
      triggered: true,
      type: 'anti_scam',
      badge: { level: 'danger', label: 'Cảnh báo phòng chống lừa đảo' },
      reply: applyHonorific(
        [
          '🛑 CẢNH BÁO LỪA ĐẢO — Bác bình tĩnh, TUYỆT ĐỐI KHÔNG làm theo họ nhé!',
          '',
          'Đây là dấu hiệu rất rõ của chiêu lừa đảo nhắm vào người lớn tuổi. Bác làm ngay 4 việc này giúp cháu:',
          '1. TẮT MÁY hoặc KHÔNG trả lời tin nhắn đó nữa.',
          '2. TUYỆT ĐỐI KHÔNG chuyển tiền, KHÔNG đọc mã OTP (dãy 4-6 số trong tin nhắn), KHÔNG đọc mật khẩu ngân hàng.',
          '3. TUYỆT ĐỐI KHÔNG bấm vào đường link lạ và KHÔNG cài ứng dụng ngoài CH Play.',
          '4. Gọi hỏi ngay con cháu hoặc người thân trong nhà để yên tâm ạ.',
          '',
          '💡 Cơ quan Công an, Tòa án, Viện Kiểm sát KHÔNG BAO GIỜ gọi điện hay nhắn Zalo yêu cầu chuyển tiền xác minh.',
        ].join('\n'),
        honorific
      ),
      sources: [
        { title: 'Cổng Không gian mạng Quốc gia (Cục ATTT)', url: 'https://khonggianmang.vn', trustLevel: 'high', trustLabel: 'Nguồn uy tín cao' },
        { title: 'Cổng Thông tin Bộ Công an', url: 'https://bocongan.gov.vn', trustLevel: 'high', trustLabel: 'Nguồn uy tín cao' },
      ],
      quickReplies: ['Cách nhận biết các chiêu lừa đảo khác', 'Quay lại menu chính'],
    };
  }

  return null;
}
