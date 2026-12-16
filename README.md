# 📱 Cháu Ngoan — App Android Độc Lập Hỗ Trợ Người Cao Tuổi

Ứng dụng Android (`.apk`) chạy **độc lập hoàn toàn trên điện thoại** (không cần bật máy tính), tích hợp sẵn:
- **Kho 16+ bài hướng dẫn đã kiểm duyệt chạy Offline 100%** (Điện thoại, Zalo, YouTube, Điều hòa, Tivi, Máy giặt, Nồi cơm điện tử, Bếp từ, Máy đo huyết áp, Món ăn dễ tiêu, Phòng chống lừa đảo).
- **Lớp cảnh báo khẩn cấp 115, chống lừa đảo OTP & an toàn điện/gas** chạy tức thì.
- **Thời tiết thực tế (Open-Meteo)** tự cập nhật khi có Wi-Fi/4G, không cần API key.
- **Giọng nói 2 chiều Native Android:** Nút **🎙️ Bấm để Nói** (hỗ trợ cả nhận diện tiếng Việt trên máy lẫn ghi âm `.m4a` gửi Gemini Audio hiểu giọng địa phương) + nút **🔊 Nghe cháu đọc** dùng Android TextToSpeech đọc chậm rãi, rõ chữ.
- **Chụp ảnh Camera sau Native Android:** Chụp điều khiển, màn hình điện thoại, vỏ thuốc, tin nhắn nghi lừa đảo — **từ chối đoán mò nếu ảnh mờ hoặc âm thanh rè**.
- **Google Search Grounding kiểm chứng nguồn uy tín:** Con cháu chỉ cần dán `GEMINI_API_KEY` (miễn phí từ https://aistudio.google.com/apikey) vào tab **⚙️ Cài Đặt** 1 lần duy nhất.

---

## 🚀 Cách build ra file `.apk` miễn phí bằng GitHub Actions (KHÔNG cần cài Android Studio)

### Bước 1: Đưa thư mục dự án này lên GitHub
1. Tạo 1 kho mã nguồn (Repository) mới trên https://github.com (để **Private** hay **Public** đều được, GitHub Actions đều miễn phí cho tài khoản cá nhân).
2. Mở Terminal (PowerShell) ngay trong thư mục `chau-ngoan-android-app` và đẩy code lên:
   ```powershell
   git init
   git add .
   git commit -m "Khoi tao App Android Chau Ngoan"
   git branch -M main
   git remote add origin https://github.com/<TEN_GITHUB_CUA_BAN>/<TEN_REPO>.git
   git push -u origin main
   ```
   *(Mẹo: Nếu muốn đóng gói sẵn `GEMINI_API_KEY` vào trong file APK để không phải gõ tay trên điện thoại, vào GitHub Repo → **Settings → Secrets and variables → Actions → New repository secret**, đặt tên là `GEMINI_API_KEY` rồi dán khóa vào trước khi chạy workflow).*

### Bước 2: Tải file `ChauNgoan-TroLyNguoiCaoTuoi.apk`
1. Trên trang GitHub Repo của bạn, bấm vào tab **Actions**.
2. Bấm vào lượt chạy **Build Android APK (Cháu Ngoan)** (đợi khoảng **2–3 phút** cho đến khi hiện dấu tích xanh ✅).
3. Kéo xuống cuối trang mục **Artifacts** → bấm vào **`ChauNgoan-Android-APK`** để tải file nén `.zip` về máy tính, giải nén ra bạn sẽ có file:
   **`ChauNgoan-TroLyNguoiCaoTuoi.apk`**

---

## 🔌 Cách chép file `.apk` qua cáp USB và cài lên điện thoại Android

1. **Cắm dây cáp USB** nối điện thoại Android với máy tính Windows.
2. Trên màn hình điện thoại, vuốt thông báo xuống chọn chế độ USB là **"Truyền tệp / File Transfer (MTP)"**.
3. Trên máy tính mở `This PC` → mở bộ nhớ điện thoại → chép file **`ChauNgoan-TroLyNguoiCaoTuoi.apk`** vào thư mục **`Download`**.
4. Rút cáp USB. Trên điện thoại Android, mở ứng dụng **Quản lý tệp (Files / Tệp của bạn)** → vào mục **Download (Tải về)** → bấm vào **`ChauNgoan-TroLyNguoiCaoTuoi.apk`**.
5. Nếu điện thoại hiện bảng *"Vì lý do bảo mật, điện thoại không cho phép cài ứng dụng không rõ nguồn gốc từ ứng dụng này"* → bấm **Cài đặt (Settings)** → gạt bật **Cho phép từ nguồn này** → quay lại bấm **Cài đặt (Install)**.
6. Mở ứng dụng **Cháu Ngoan** ngoài màn hình chính! Khi bấm **Nói** hoặc **Chụp ảnh** lần đầu, bấm **Cho phép (Allow)** quyền Micro & Camera là dùng trọn đời ạ.

---

## 💡 Lưu ý để giọng đọc tiếng Việt trên Android thật hay
Nếu điện thoại ông/bà chưa tải sẵn gói giọng nói tiếng Việt cho Android:
- Mở **Cài đặt điện thoại → Quản lý chung / Hỗ trợ tiếp cận → Chuyển văn bản thành giọng nói (Text-to-Speech)** → chọn **Dịch vụ giọng nói của Google** → chọn ngôn ngữ **Tiếng Việt (Việt Nam)** (miễn phí).
