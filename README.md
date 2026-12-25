# Ichiyo – Website trưng bày sản phẩm

React + Vite, deploy bằng GitHub Pages, có trang quản trị riêng (`#/admin`) ghi nội dung thẳng vào repo qua GitHub API.
Nội dung (sản phẩm, ảnh, thông tin) được lưu thành file trong thư mục `content/` và `public/uploads/`
ngay trong repo → không bao giờ mất khi thoát trình duyệt.

## Cách hoạt động
1. Vào `https://saito205.github.io/Ichiyo/admin/` (tự chuyển tới `#/admin`) → đăng nhập GitHub.
2. Thêm / sửa / xoá sản phẩm, danh mục, hướng dẫn, cài đặt → bấm **Lưu** → trang quản trị tạo 1 commit vào nhánh `main`.
3. GitHub Actions tự build và deploy lại (khoảng 1–2 phút) → web cập nhật.

## Cài đặt (làm 1 lần)

### 1. Đẩy code lên GitHub
```bash
git add .
git commit -m "Website trung bay san pham"
git push
```

### 2. Bật GitHub Pages
Repo → **Settings → Pages → Build and deployment → Source: GitHub Actions**.
Sau khi workflow chạy xong, web nằm ở `https://saito205.github.io/Ichiyo/`.
(Repo cần ở chế độ **Public** nếu dùng gói GitHub miễn phí.)

### 3. Tạo cổng đăng nhập GitHub (miễn phí)
GitHub Pages chỉ là hosting tĩnh nên không tự xử lý được đăng nhập GitHub.
Cần 1 Cloudflare Worker nhỏ làm "OAuth proxy":

1. GitHub → **Settings → Developer settings → OAuth Apps → New OAuth App**
   - Homepage URL: `https://saito205.github.io/Ichiyo/`
   - Authorization callback URL: `https://<ten-worker>.<tai-khoan>.workers.dev/callback`
   - Lưu lại **Client ID** và tạo **Client Secret**.
2. Clone & deploy https://github.com/sterlingwes/decap-proxy lên Cloudflare Workers (tài khoản Cloudflare miễn phí):
   ```bash
   git clone https://github.com/sterlingwes/decap-proxy
   cd decap-proxy && npm install
   npx wrangler deploy
   npx wrangler secret put GITHUB_OAUTH_ID
   npx wrangler secret put GITHUB_OAUTH_SECRET
   ```
   Worker chỉ gửi token cho các website trong biến `ALLOWED_ORIGINS` (mặc định `https://saito205.github.io`).
   Muốn đăng nhập khi chạy thử trên máy, thêm `,http://localhost:5173` vào biến này trong `wrangler.toml` rồi deploy lại.
3. Mở `src/admin/api/config.js`, sửa `PROXY_URL` thành địa chỉ Worker của bạn (và `REPO` / `BRANCH` nếu đổi), rồi commit + push.

Xong! Vào `/admin/` để quản lý nội dung.

### 4. Đơn hàng (Supabase, miễn phí)
Sản phẩm vẫn nằm trong repo; chỉ **đơn hàng** (có thông tin cá nhân của khách) được lưu trên Supabase.
1. Tạo project trên https://supabase.com (Region: Singapore). Ghi Project URL + publishable key vào file `.env`
   (hai giá trị này được phép công khai; **không** đặt khóa `sb_secret_…` hay mật khẩu database vào repo).
2. Supabase → **SQL Editor** → dán toàn bộ `supabase/orders.sql` → **Run** (tạo bảng, quy tắc bảo mật, hàm đặt / tra cứu đơn).
3. Supabase → **Authentication → Sign In / Providers**: tắt **Allow new users to sign up** nếu chưa dùng tài khoản khách (mục 5 sẽ bật lại).
4. **Authentication → Users → Add user → Create new user**: tạo tài khoản quản lý đơn (email + mật khẩu, tick Auto Confirm).
5. Cấp quyền cho tài khoản đó (SQL Editor):
   ```sql
   insert into public.admins (user_id) select id from auth.users where email = 'email-cua-ban@gmail.com';
   ```
6. Vào Quản trị → tab **Đơn hàng** → đăng nhập bằng tài khoản vừa tạo.

### 5. Tài khoản khách hàng
Khách đăng ký 3 bước: email + mật khẩu → nhập **mã OTP 6 số** gửi về email (gửi lại được sau mỗi 60 giây) → họ tên + SĐT.
Địa chỉ khách tự thêm ở trang Tài khoản hoặc điền khi đặt hàng. Đăng nhập **chỉ bằng email**.
Trang Tài khoản: sửa họ tên / SĐT, đổi email (`#/change-email`: email mới + mật khẩu hiện tại → OTP gửi tới email mới),
đổi mật khẩu (`#/change-password`, cần mật khẩu hiện tại), sổ **thông tin giao hàng**
(mỗi mục gồm tên + SĐT người nhận + địa chỉ, tối đa 10). Quên mật khẩu: `#/forgot-password` → nhập email
→ nhập mã OTP gửi về email → đặt mật khẩu mới (tài khoản quản lý không đặt lại ở đây).
Mật khẩu do Supabase Auth băm bằng **bcrypt** (web không bao giờ thấy / lưu mật khẩu).
1. SQL Editor → dán toàn bộ `supabase/accounts.sql` → **Run** (chạy sau orders.sql),
   rồi dán `supabase/addresses.sql` → **Run** (sổ địa chỉ: tối đa 10 địa chỉ / khách, 1 địa chỉ mặc định),
   rồi dán `supabase/order-flow.sql` → **Run** (thanh toán COD / QR, trạng thái đơn, khách xin hủy đơn).
   Cuối cùng dán `supabase/admin-github.sql` → **Run**: tab Đơn hàng trong trang quản trị dùng luôn đăng nhập GitHub
   (database tự kiểm tra token GitHub có quyền ghi vào repo), không cần tài khoản Supabase riêng.
   Rồi dán `supabase/shipping-info.sql` → **Run** (tên + SĐT người nhận cho từng mục giao hàng, bỏ đăng nhập bằng SĐT),
   rồi `supabase/admin-customers.sql` → **Run** (tab **Khách hàng**: xem chi tiết, khóa / xóa tài khoản, đổi email / mật khẩu,
   sửa / xóa thông tin giao hàng; xóa tài khoản không xóa đơn hàng),
   rồi `supabase/shipping-tracking.sql` → **Run** (mã vận đơn SPX: bắt buộc nhập mới gửi được đơn, khách xem được mã),
   rồi `supabase/otp-auth.sql` → **Run** (đăng ký / quên mật khẩu bằng OTP, khách tự tạo hồ sơ, bỏ hàm đổi mật khẩu không OTP).
   Sau cùng (khi web đã build xong ít nhất 1 lần) dán `supabase/stock.sql` → **Run** (tồn kho tự trừ / tự cộng) và
   `supabase/price-check.sql` → **Run** (bảng giá lấy từ `generated/prices.json`). Cuối cùng, sau khi đã cài email đơn hàng (mục 5),
   dán `supabase/shop-settings.sql` → **Run** (database tự tính lại giá + phí ship, chặn đơn bị sửa giá; cho phép sửa phí ship
   và email nhận đơn ở trang quản trị → **Cài đặt**).
   Sau tất cả các file trên (kể cả `qr-payment.sql`, `shop-cancel.sql`), dán `supabase/vouchers.sql` → **Run**: voucher giảm giá
   (tab **Voucher** trong trang quản trị) + bắt buộc đăng nhập khi đặt hàng. Deploy lại `order-email` để email hiện tiền giảm.
2. **Authentication → Sign In / Providers → Email**: bật **Allow new users to sign up**, bật **Confirm email**,
   **Email OTP Length** = 6. Tài khoản quản lý đơn vẫn chỉ là người có trong bảng `admins`.
3. **Quên mật khẩu**: Authentication → **URL Configuration** → Site URL `https://ichiyo.pages.dev`, thêm vào
   Redirect URLs: `https://ichiyo.pages.dev/**`, `https://saito205.github.io/**`, `http://localhost:5173/**`.
   Email mặc định của Supabase chỉ gửi tới thành viên project và giới hạn vài thư / giờ → để khách thật nhận được
   thư, vào Authentication → **SMTP Settings** cài SMTP riêng (Gmail app password, Resend, Brevo…).
   Authentication → **Emails → Templates**: mẫu **Confirm signup**, **Reset Password** và **Change Email Address** phải có
   `{{ .Token }}` (mã 6 số). Tắt **Secure email change** (Sign In / Providers → Email) để chỉ cần mã gửi tới email mới.
4. Danh sách tỉnh / huyện / xã nằm ở `public/data/vn-address-new.json` (2 cấp, từ 1/7/2025) và `vn-address-old.json` (3 cấp).
5. **Email thông báo đơn hàng** (có đơn mới / khách xin hủy → email cho tiệm; đã gửi đơn kèm mã vận đơn / đơn bị hủy → email cho khách):
   1. Supabase → **Edge Functions** → Deploy new function → tên `order-email`, dán `supabase/functions/order-email/index.ts`,
      rồi trong cài đặt function **tắt Verify JWT** (function tự kiểm tra đơn trong database nên không cần).
   2. Edge Functions → **Secrets**: thêm `SMTP_USER` (địa chỉ Gmail gửi thư) và `SMTP_PASS` (mật khẩu ứng dụng 16 ký tự).
   3. SQL Editor: dán `supabase/order-emails.sql`, đổi `EMAIL_CUA_TIEM` thành email nhận thông báo của tiệm → **Run**.
   Thư gửi lỗi xem ở Edge Functions → order-email → **Logs**; đơn vẫn lưu bình thường dù thư lỗi.
6. **Thanh toán QR (VietQR, xác nhận tay)**: SQL Editor chạy `supabase/qr-payment.sql`, deploy lại function `order-email`,
   rồi trang quản trị → **Đơn hàng** → **Tài khoản nhận tiền** nhập số tài khoản Vietcombank + tên chủ tài khoản.
   Khách chọn QR → đơn "Chờ thanh toán" + mã QR điền sẵn số tiền, nội dung = mã đơn (trang `#/pay/<mã đơn>`).
   Khách bấm "Tôi đã chuyển khoản" → email báo tiệm; tiệm xem app ngân hàng rồi bấm **Đã nhận tiền** → email báo khách.
7. **Tiệm hủy đơn**: chạy `supabase/shop-cancel.sql` + deploy lại `order-email`. Nút **Hủy đơn** bắt buộc ghi lý do
   (khách thấy trong đơn + email). Xóa vĩnh viễn đơn nằm trong menu **⋯** của từng đơn (phải gõ XOA để xác nhận).
8. **Báo khi có hàng lại**: deploy function `restock-email` (dán `supabase/functions/restock-email/index.ts`, tắt Verify JWT, dùng chung
   secrets với `order-email`), rồi chạy `supabase/restock.sql`. Cứ 10 phút database xem món nào đã có hàng và gửi thư cho khách chờ.

Workflow `.github/workflows/supabase-keepalive.yml` gọi Supabase mỗi 3 ngày để project miễn phí không bị tạm dừng.

## Tính năng cho khách
- Tìm kiếm không dấu, lọc theo danh mục, sắp xếp (mới nhất, giá, tên).
- Mỗi sản phẩm có link riêng: `…/#/products/<mã-sản-phẩm>` (nút “Sao chép link” trong cửa sổ chi tiết).
- Bấm ảnh lớn để xem toàn màn hình: vuốt đổi ảnh, chạm để phóng to.
- Phí ship tính theo cân nặng (admin nhập kg cho từng sản phẩm / phân loại, chưa nhập thì tính 1kg; khách chỉ thấy phí ship):
  mức phí sửa ở trang quản trị → Cài đặt → **Phí ship**; phần kg lẻ được làm tròn lên.
- Đặt hàng ngay trong giỏ (tên, SĐT, địa chỉ) → nhận mã đơn; trang **Tra cứu đơn hàng** (`#/order`, link ở chân trang).
- Tài khoản: nút bên phải giỏ hàng → Đăng nhập / Đăng ký; đã đăng nhập thì hiện avatar chữ cái đầu tên + menu.
  Đặt hàng khi đã đăng nhập: tự điền tên, SĐT, địa chỉ và gắn đơn vào tài khoản.
- Vẫn giữ nút “Sao chép đơn hàng” và “Chép & nhắn Facebook/Zalo/…” cho khách thích nhắn tin.
- Sản phẩm / phân loại “Hết hàng” (tick trong trang quản trị): vẫn xem được nhưng không thêm vào giỏ.

## Chạy thử trên máy
```bash
npm install
npm run dev            # web: http://localhost:5173/  — quản trị: http://localhost:5173/#/admin
npm run lint           # kiểm tra lỗi code
npm run build          # build ra thư mục dist/
```

## Cấu trúc
```
content/                     NỘI DUNG (trang quản trị sửa các file này)
  site.json                  thông tin chung, liên hệ, màu sắc
  catalog.json               danh mục
  products/*.json            mỗi sản phẩm 1 file
public/uploads/              ảnh tải lên từ trang quản trị
public/admin/index.html      chuyển /admin/ sang #/admin
public/generated/            ảnh thu nhỏ, biểu tượng, ảnh chia sẻ — TỰ TẠO lúc dev/build, không commit
scripts/content-assets.js    tạo public/generated/, public/p/ (trang chia sẻ từng sản phẩm) + thẻ Open Graph
supabase/orders.sql          bảng đơn hàng + quy tắc bảo mật trên Supabase (chạy 1 lần)
supabase/accounts.sql        hồ sơ khách, gắn đơn với tài khoản (chạy 1 lần, sau orders.sql)
supabase/addresses.sql       sổ địa chỉ của khách (chạy sau accounts.sql)
supabase/order-flow.sql      thanh toán COD / QR, trạng thái đơn, xin hủy (chạy sau addresses.sql)
supabase/admin-github.sql    tab Đơn hàng dùng đăng nhập GitHub của trang quản trị (chạy sau order-flow.sql)
supabase/shipping-info.sql   tên + SĐT người nhận trong sổ giao hàng, chỉ đăng nhập bằng email (chạy sau admin-github.sql)
supabase/admin-customers.sql tab Khách hàng trong trang quản trị (chạy sau shipping-info.sql)
supabase/shipping-tracking.sql đơn vị vận chuyển + mã vận đơn, bắt buộc khi gửi đơn (sau admin-customers.sql)
supabase/otp-auth.sql        đăng ký / quên mật khẩu bằng OTP qua email, khách tự tạo hồ sơ (sau shipping-tracking.sql)
supabase/order-emails.sql    trigger gửi email thông báo đơn hàng qua Edge Function (sau otp-auth.sql)
supabase/qr-payment.sql      thanh toán VietQR: trạng thái Chờ thanh toán, tài khoản nhận tiền (sau order-emails.sql)
supabase/shop-cancel.sql     tiệm hủy đơn kèm lý do bắt buộc (sau qr-payment.sql)
supabase/shop-settings.sql   kiểm tra giá + phí ship, email nhận đơn sửa trong trang quản trị (sau price-check.sql, order-emails.sql)
supabase/social-links.sql    link Zalo / Facebook của khách ở trang Tài khoản (sau admin-customers.sql)
supabase/restock.sql         khách để lại email chờ hàng, tự báo khi có hàng lại (sau stock.sql, price-check.sql, order-emails.sql)
supabase/vouchers.sql        voucher giảm giá, bắt buộc đăng nhập khi đặt hàng (chạy sau cùng)
supabase/functions/restock-email/index.ts  Edge Function gửi email báo có hàng lại
supabase/functions/order-email/index.ts  Edge Function gửi email đơn hàng qua Gmail SMTP
public/data/vn-address-*.json  đơn vị hành chính Việt Nam (địa chỉ mới 2 cấp / cũ 3 cấp)
.env                         địa chỉ + khóa công khai của Supabase

src/
  main.jsx, Root.jsx         điểm khởi động; Root chọn Cửa hàng hay Quản trị theo URL
  shared/                    DÙNG CHUNG cho cả cửa hàng và quản trị
    content.js               nạp dữ liệu từ content/
    catalog.js               danh mục, tìm / lọc, sắp xếp, phân trang
    price.js                 giá tiền & phân loại sản phẩm
    guide.js, theme.js       hướng dẫn mặc định; bảng màu website
    text.js                  bỏ dấu, tạo slug, tách đoạn văn
    useHash.js               theo dõi đường dẫn #/...
    useModalDialog.js        mở <dialog> + khóa cuộn trang
    orders.js                đặt / tra cứu đơn trên Supabase, trạng thái đơn
    auth.js                  tài khoản khách: đăng ký, đăng nhập (email / SĐT), trạng thái đăng nhập
    address.js               tải danh sách tỉnh / huyện / xã
  store/                     CỬA HÀNG (khách xem)
    StoreApp.jsx             khung trang: header, trang hiện tại, footer
    routes.js                danh sách các trang (thêm trang mới ở đây)
    cart.js                  giỏ hàng (lưu trong localStorage)
    useStorefrontTheme.js    áp bảng màu (kể cả bản xem thử từ trang quản trị)
    pages/                   Home, Products, Cart, Guide, OrderLookup (tra cứu đơn), Login, Register
    components/              Header, Footer, ProductCard, CartDrawer (giỏ mở nhanh), SocialLinks,
                             CatalogFilters, Pagination, QtyStepper, ProductImage, Icon, GuideContent,
                             SendOrder, OrderForm, Lightbox, AccountMenu, AddressPicker, PasswordInput
    styles/                  CSS chia theo khu vực; index.css quy định thứ tự nạp
  admin/                     TRANG QUẢN TRỊ (#/admin, chỉ tải khi cần)
    Admin.jsx                khung trang, đăng nhập, chuyển tab
    useAdminData.js          tải dữ liệu + các thao tác lưu (mỗi lần lưu = 1 commit)
    AdminTopBar.jsx, LoginScreen.jsx
    api/                     config (repo, nhánh, Worker), đăng nhập, GitHub API, xử lý ảnh
    tabs/                    Tổng quan, Đơn hàng, Sản phẩm (+ ProductEditor), Danh mục, Hướng dẫn,
                             Cài đặt (+ ThemeEditor)
    components/              AdminIcon, ImageField, ProductRow
    hooks/useDraft.js        bản nháp form: thay đổi chưa lưu, đang lưu, lỗi
    styles/                  CSS trang quản trị
.github/workflows/deploy.yml tự động build & deploy
```
