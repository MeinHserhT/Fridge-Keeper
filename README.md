# FridgeKeeper

Ứng dụng web quản lý tủ lạnh, ngăn đá và tủ đồ khô cho gia đình. Chụp hoặc tải ảnh hóa đơn siêu thị (ưu tiên hóa đơn Malaysia), ứng dụng quét bằng Gemini ở phía máy chủ và cập nhật sản phẩm vào đúng ngăn lưu trữ.

## Các lệnh phát triển

Yêu cầu Bun `1.2+` (hoặc Node.js `22+`).

```bash
bun install
bun run dev        # Chạy máy chủ phát triển
bun run lint       # Kiểm tra ESLint
bun run typecheck  # Kiểm tra kiểu TypeScript
bun test           # Chạy unit test
bun run build      # Build bản production
```

## Hướng dẫn tự cài đặt và triển khai (Vercel + Firebase Auth)

Các bước dưới đây dành cho chủ sở hữu dự án khi triển khai trên Vercel:

### Bước 1. Tạo khóa Gemini

1. Truy cập `aistudio.google.com`, mở mục **Get API key**, tạo khóa mới và lưu giữ riêng.
2. Không chia sẻ khóa này công khai và không commit vào repo.

### Bước 2. Tạo dự án trên Vercel

1. Đăng nhập `vercel.com` bằng tài khoản GitHub, chọn gói **Hobby** (miễn phí, dùng cho mục đích cá nhân, phi thương mại).
2. Chọn **Add New -> Project**, chọn repo `MeinHserhT/Fridge-Keeper` và bấm **Deploy**.
3. Ghi lại địa chỉ trang dạng `https://<ten-ban-chon>.vercel.app` (gọi tắt là `DIA_CHI`, tên miền là `<ten-ban-chon>.vercel.app`).
4. Trong **Settings -> Environment Variables**, bật **Automatically expose System Environment Variables**.
5. Trong **Team Settings**, tắt tùy chọn cho phép Vercel dùng nội dung gói miễn phí để huấn luyện AI.
6. (Tùy chọn) Trong **Settings -> Functions**, chọn vùng gần Malaysia (Singapore) nếu gói miễn phí cho phép.

### Bước 3. Thêm kho Upstash Redis (đồng bộ đám mây riêng cho từng tài khoản Google)

1. Trong dự án Vercel, mở tab **Storage -> Create Database -> Upstash for Redis**, chọn gói miễn phí và vùng gần Malaysia.
2. Gắn cơ sở dữ liệu với dự án ở môi trường **Production** (Vercel sẽ tự tạo biến kết nối `KV_REST_API_URL` và `KV_REST_API_TOKEN`; nếu dùng Upstash ngoài Vercel cũng có thể điền `UPSTASH_REDIS_REST_URL` và `UPSTASH_REDIS_REST_TOKEN`).
3. Vào **Deployments** và bấm **Redeploy**.

### Bước 4. Bật đăng nhập Google trên Firebase Console

1. Mở `console.firebase.google.com` và chọn dự án Firebase của bạn.
2. Vào **Authentication -> Sign-in method -> Google**, bật công tắc **Enable**, chọn email hỗ trợ rồi bấm **Save**.
3. Vào **Authentication -> Settings -> Authorized domains**, bấm **Add domain** và thêm tên miền Vercel của bạn (ví dụ `<ten-ban-chon>.vercel.app`, không có `https://`).
4. Vào **Project Settings -> Your apps (Web)** để lấy `apiKey`, `authDomain`, `projectId`, `appId`.

### Bước 5. Điền biến môi trường trên Vercel (Production)

Vào **Settings -> Environment Variables** (môi trường **Production**), thêm các biến sau:

| Tên biến | Giá trị | Nguồn |
|---|---|---|
| `GEMINI_API_KEY` | Khóa Gemini | Bước 1 |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | `apiKey` trong `firebaseConfig` | Bước 4.4 |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | `authDomain` trong `firebaseConfig` | Bước 4.4 |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | `projectId` trong `firebaseConfig` | Bước 4.4 |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | `appId` trong `firebaseConfig` (tùy chọn) | Bước 4.4 |
| `AUTH_SESSION_SECRET` | Chuỗi ngẫu nhiên từ 32 ký tự | `openssl rand -base64 32` |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | URL và token REST của Upstash Redis (cũng hỗ trợ `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`; không có sẽ dùng bộ nhớ tạm khi dev) | Bước 3 |
| `DAILY_RECEIPT_SCAN_LIMIT` | Số hóa đơn khác nhau tối đa mỗi ngày / người (mặc định `5`, quét lại cùng hóa đơn chỉ tính `1` lần; đặt `0` để không giới hạn) | Tùy chọn |
| `ALLOWED_EMAILS` | Để trống (hoặc `*`) để **mọi tài khoản Google** đều đăng nhập và quét bill được; hoặc điền danh sách Gmail ngăn cách bởi dấu phẩy nếu muốn giới hạn riêng gia đình | Tùy chọn |

Sau khi lưu, vào **Deployments -> Redeploy**.

> **Lưu ý về trình duyệt trong ứng dụng chat:** Google có thể chặn đăng nhập nếu mở đường dẫn trực tiếp trong trình duyệt nhúng của Zalo hoặc Messenger. Hãy chia sẻ đường dẫn kèm lời nhắc mở bằng Safari hoặc Chrome.

### Giới hạn truy cập nếu cần sau này

Mặc định mọi tài khoản Google đã xác minh email đều có thể đăng nhập và quét tối đa `5` hóa đơn khác nhau mỗi ngày (quét nhiều lần cùng một hóa đơn chỉ tính 1 lượt; có thể tự chỉnh qua `DAILY_RECEIPT_SCAN_LIMIT`). Nếu sau này muốn khóa riêng cho vài người, chỉ cần điền danh sách Gmail vào `ALLOWED_EMAILS` trên Vercel rồi bấm **Redeploy**.

## Sao lưu dữ liệu

Gói miễn phí của dịch vụ lưu trữ có thể thay đổi chính sách hoặc tạm dừng khi không dùng. Hãy định kỳ mở **Cài đặt** trong ứng dụng và bấm **Export JSON** để giữ một bản sao lưu cục bộ.
