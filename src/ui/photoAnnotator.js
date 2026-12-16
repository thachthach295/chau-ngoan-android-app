/**
 * Vẽ vòng tròn ĐỎ + mũi tên ĐỎ + nhãn "👆 Bấm vào đây" trực tiếp lên CHÍNH BỨC ẢNH bác vừa chụp
 * dựa theo tọa độ chuẩn [ymin, xmin, ymax, xmax] (thang 0–1000) từ Gemini Vision.
 */

export function annotatePhotoWithBox(dataUrl, box2d, label = 'Bấm vào đây') {
  return new Promise((resolve) => {
    if (!dataUrl || !Array.isArray(box2d) || box2d.length !== 4) {
      resolve(null);
      return;
    }

    const [ymin, xmin, ymax, xmax] = box2d.map((n) => Number(n));
    const isValid =
      [ymin, xmin, ymax, xmax].every((n) => Number.isFinite(n) && n >= 0 && n <= 1000) &&
      ymax > ymin + 5 &&
      xmax > xmin + 5;

    if (!isValid || typeof document === 'undefined') {
      resolve(null);
      return;
    }

    const img = new Image();
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);

        const x1 = (xmin / 1000) * w;
        const y1 = (ymin / 1000) * h;
        const x2 = (xmax / 1000) * w;
        const y2 = (ymax / 1000) * h;
        const bw = x2 - x1;
        const bh = y2 - y1;
        const cx = x1 + bw / 2;
        const cy = y1 + bh / 2;

        const strokeW = Math.max(5, Math.round(Math.min(w, h) * 0.012));

        // 1. Vẽ viền sáng trắng bên dưới để khung đỏ nổi bật trên mọi nền ảnh (kể cả điều khiển đen)
        ctx.save();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = strokeW + 6;
        drawRoundedRect(ctx, x1 - 4, y1 - 4, bw + 8, bh + 8, Math.max(10, strokeW * 2));
        ctx.stroke();

        // 2. Vẽ khung khoanh ĐỎ nổi bật quanh đúng nút cần bấm
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = strokeW;
        drawRoundedRect(ctx, x1 - 4, y1 - 4, bw + 8, bh + 8, Math.max(10, strokeW * 2));
        ctx.stroke();

        // 3. Vẽ mũi tên ĐỎ + nhãn chữ to chỉ thẳng vào nút (tự chọn phía trên hoặc phía dưới sao cho không bị cắt)
        const fontSize = Math.max(22, Math.round(Math.min(w, h) * 0.045));
        ctx.font = `800 ${fontSize}px sans-serif`;
        const cleanLabel = `👆 ${String(label || 'Bấm vào đây').slice(0, 26)}`;
        const textW = ctx.measureText(cleanLabel).width;
        const pillW = textW + fontSize * 1.1;
        const pillH = fontSize * 1.65;

        const placeAbove = y1 > pillH + fontSize * 1.6;
        const arrowLen = Math.max(32, Math.round(h * 0.07));
        const pillY = placeAbove
          ? Math.max(12, y1 - arrowLen - pillH)
          : Math.min(h - pillH - 12, y2 + arrowLen);
        const pillX = Math.max(12, Math.min(w - pillW - 12, cx - pillW / 2));

        const arrowStartX = pillX + pillW / 2;
        const arrowStartY = placeAbove ? pillY + pillH : pillY;
        const arrowEndX = cx;
        const arrowEndY = placeAbove ? y1 - 8 : y2 + 8;

        drawArrow(ctx, arrowStartX, arrowStartY, arrowEndX, arrowEndY, strokeW);

        // Vẽ hộp nhãn đỏ chữ trắng
        ctx.fillStyle = '#dc2626';
        drawRoundedRect(ctx, pillX, pillY, pillW, pillH, pillH / 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(3, Math.round(strokeW * 0.5));
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(cleanLabel, pillX + pillW / 2, pillY + pillH / 2 + 1);
        ctx.restore();

        resolve(canvas.toDataURL('image/jpeg', 0.88));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawArrow(ctx, fromX, fromY, toX, toY, lineWidth) {
  const headLen = Math.max(18, lineWidth * 3.2);
  const angle = Math.atan2(toY - fromY, toX - fromX);

  // Viền trắng
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = lineWidth + 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(fromX, fromY);
  ctx.lineTo(toX, toY);
  ctx.stroke();

  // Thân mũi tên đỏ
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.moveTo(fromX, fromY);
  ctx.lineTo(toX, toY);
  ctx.stroke();

  // Đầu mũi tên đỏ
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.moveTo(toX, toY);
  ctx.lineTo(toX - headLen * Math.cos(angle - Math.PI / 6), toY - headLen * Math.sin(angle - Math.PI / 6));
  ctx.lineTo(toX - headLen * Math.cos(angle + Math.PI / 6), toY - headLen * Math.sin(angle + Math.PI / 6));
  ctx.closePath();
  ctx.fill();
}
