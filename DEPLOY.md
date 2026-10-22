# HƯỚNG DẪN TRIỂN KHAI HỆ THỐNG TRÊN VPS LINUX (UBUNTU / DEBIAN)

Hệ thống **ChauCaoJudge (Manager_Student)** hỗ trợ tự động chuyển đổi file đề Word (`.docx`) sang PDF chuẩn in ấn vector bằng **LibreOffice Headless** trên máy chủ, đảm bảo hiển thị 100% chính xác:
- Công thức toán học (MathType / Equation).
- Hình vẽ vector (WMF / EMF), ảnh chụp và sơ đồ.
- Khung văn bản (Text Box), bảng biểu, phân cột và thụt đầu dòng.

---

## 1. Cài đặt các gói phụ thuộc trên VPS

Trước khi khởi chạy hệ thống, hãy cài đặt **LibreOffice Writer** và các bộ font chuẩn tiếng Việt / toán học:

```bash
# Cập nhật danh sách gói
sudo apt update

# Cài đặt LibreOffice headless và bộ font chuẩn
sudo apt install -y libreoffice-writer fonts-liberation fonts-crosextra-carlito
```

* **libreoffice-writer**: Cung cấp lệnh `soffice` để chuyển đổi tài liệu ngầm (`--headless`).
* **fonts-liberation**: Bộ font mã nguồn mở tương thích 100% với Arial, Times New Roman, Courier New.
* **fonts-crosextra-carlito**: Bộ font tương thích với Calibri, giúp văn bản Word hiển thị không bị lệch dòng.

---

## 2. Kiểm tra công cụ LibreOffice

Chạy lệnh kiểm tra phiên bản trên VPS:

```bash
soffice --version
```

Kết quả mong đợi: `LibreOffice 7.x.x` hoặc `24.x.x`.

---

## 3. Chuyển đổi hàng loạt các đề thi DOCX cũ sang PDF

Nếu hệ thống đã có sẵn các đề thi cũ ở định dạng `.docx`, bạn chỉ cần chạy script chuyển đổi một lần:

```bash
node scripts/convert-docx-to-pdf.cjs
```

Script sẽ:
1. Tự động phát hiện `soffice`.
2. Chuyển đổi toàn bộ các file `.docx` trong thư mục `uploads/pdfs` sang `.pdf`.
3. Bỏ qua các file đã có PDF mới hơn (không tốn tài nguyên).
4. Cập nhật trường `statementPdf` trong cơ sở dữ liệu `schooljudge_data.json`.

---

## 4. Cơ chế hoạt động tự động khi Giáo viên tải đề mới

Mỗi khi Giáo viên:
- Tạo kỳ thi mới và tải file `.docx` lên (`POST /api/contests/:id/pdf`).
- Hoặc thêm bài tập mới đính kèm `.docx` (`POST /api/problems/:id/pdf`).

Hệ thống backend (`server/index.cjs`) sẽ:
1. Tự động xếp hàng chuyển đổi tuần tự (Sequential Queue) để tránh xung đột tiến trình LibreOffice.
2. Dùng thư mục người dùng tạm độc lập (`-env:UserInstallation`) để an toàn tối đa.
3. Tạo file `.pdf` song song và kích hoạt route `/api/contests/:id/statement-pdf` hoặc `/api/problems/:id/statement-pdf`.
4. Nếu trên máy chủ chưa có `soffice` (ví dụ bản desktop Windows dùng offline), hệ thống sẽ tự động dùng bộ render dự phòng (`docx-preview` / `fallbackHtml`), **hoàn toàn không crash và không hiện lỗi đỏ cho học sinh**.
