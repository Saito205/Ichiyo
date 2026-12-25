# Ichiyo – ghi chú cho Claude

Web bán đồ gói hàng (tiếng Việt). React 19 + Vite, router dùng hash (`#/...`), dữ liệu sản phẩm là file JSON trong repo,
đơn hàng / tài khoản / tồn kho trên Supabase. Trả lời chủ tiệm bằng tiếng Việt, ngắn gọn, không dùng từ kỹ thuật khi không cần.

## Lệnh
- Kiểm tra: `npm run lint --silent` rồi `npm run build --silent` (không có test tự động).
- Chạy thử: dev server cổng 5173 (launch config `ichiyo-dev`), không chạy bằng Bash.
- Đưa lên web: commit lên `main` + push → GitHub Actions (`.github/workflows/deploy.yml`) build và deploy GitHub Pages (~1–2 phút).
  Kiểm tra xong thì nói cho chủ tiệm đã sửa gì, chờ chủ tiệm duyệt rồi mới commit + push. Trước khi push luôn `git pull --rebase`
  (trang quản trị tự commit nội dung lên `main`).
- Web thật: https://saito205.github.io/Ichiyo/ (bản phụ https://ichiyo.pages.dev). Quản trị: `#/admin`.
- Máy Windows, không có Python: sửa hàng loạt bằng script node. File có thể là CRLF.

## Bản đồ thư mục
- `src/store/` – trang cho khách. `routes.js` (danh sách trang), `StoreApp.jsx` (gắn trang), `pages/`, `components/`,
  `styles/` (mỗi khu một file css, `index.css` import tất cả). Giỏ hàng: `cart.js`, `cartLines.js`, `components/CartDrawer.jsx`, `pages/Cart.jsx`.
  Đặt hàng: `components/OrderForm.jsx`, `PaymentModal.jsx`, `QrPayment.jsx`. Chi tiết sản phẩm: `pages/ProductDetail.jsx`.
- `src/admin/` – trang quản trị. `tabs/` (Tổng quan, Sản phẩm, `ProductEditor.jsx`, Danh mục, Đơn hàng, Khách hàng, Voucher, Cài đặt),
  `api/github.js` (ghi file vào repo qua GitHub API), `api/supabase.js`, `salesStats.js`, `styles/admin.css`.
- `src/shared/` – dùng chung: `price.js` (giá, phân loại, cân nặng, phí ship, hết hàng), `content.js` (đọc content + gắn tồn kho),
  `catalog.js` (lọc / sắp xếp / danh mục), `orders.js` (gọi RPC Supabase), `stock.js`, `auth.js`, `theme.js`.
- `content/` – dữ liệu: `site.json` (thông tin tiệm, phí ship, màu), `catalog.json` (danh mục), `products/<slug>.json`.
- `scripts/content-assets.js` – chạy lúc build: ảnh thumb/large, trang chia sẻ `public/p/*.html`, `generated/prices.json`
  (giá + cân nặng + tên + cờ hết hàng, Supabase đọc để kiểm giá). `public/generated/`, `public/p/` không commit.
- `supabase/*.sql` – chạy tay trong SQL Editor theo thứ tự ghi ở README. `supabase/functions/` – Edge Function
  `order-email`, `restock-email` (Verify JWT tắt, gửi Gmail SMTP qua secrets).

## Quy tắc nghiệp vụ
- Sản phẩm có `variants` thì giá, cân nặng, tồn kho nằm ở từng phân loại; ô chung bị khóa trong `ProductEditor`.
  Cân nặng trống tính 1 kg (`DEFAULT_WEIGHT_KG`). Phí ship: phí cơ bản tới N kg, mỗi kg thêm cộng tiền (sửa trong Cài đặt).
- Hết hàng: tồn kho 0 tự hết; tick "Tạm ngừng bán" (`soldOut`) là chặn tay. Tồn kho nằm trên Supabase `product_stock`.
- Phải đăng nhập mới thêm được hàng vào giỏ, đặt hàng, dùng voucher (`needsLogin()` trong `cart.js`, database chặn lại lần nữa).
- Voucher (`supabase/vouchers.sql`, `shared/vouchers.js`, `VouchersTab.jsx`, `VoucherPicker.jsx`): mỗi đơn 1 voucher, chỉ giảm tiền hàng,
  database tự tính tiền giảm; hủy đơn thì trả lại lượt. `place_order`, `orders_price_check`, `get_order` bản mới nhất nằm trong file này.
- Khách chỉ thấy số tiền "Phí ship", không bao giờ thấy cân nặng. Không thêm thanh thông báo hay mục giải thích ship/COD/gói hàng.
- Favicon và kaomoji trong tiêu đề trang chủ là cố ý, giữ nguyên.

## Giới hạn
- Không ghi email/thông tin cá nhân của chủ tiệm vào repo (repo công khai). Email nhận đơn lưu trên Supabase.
- Không đụng secret / service_role key / mật khẩu database; không tự nhập mật khẩu hay token. Secrets do chủ tiệm tự nhập.
- Chạy SQL làm thay đổi database hoặc đổi cài đặt bảo mật: hỏi một câu trước. Khi đưa file SQL cho chủ tiệm thì gửi link file.
- Không vẽ lại hình minh họa có bản quyền; dùng tên mẫu (Mây Hồng, Bé Mint) thay vì tên thật trong thiết kế.

## Cách làm cho tiết kiệm
- Tìm đúng file bằng bản đồ ở trên hoặc `grep` trước, chỉ đọc đoạn cần sửa.
- Đổi giao diện: thử ở 320 / 390 / 1280px (tràn ngang, lỗi console). Việc nhỏ (đổi chữ, màu) chỉ cần lint + build.
