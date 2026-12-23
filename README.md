# Swordash Wiki Web

Ứng dụng web tĩnh **Swordash Wiki** xây dựng theo bố cục 2 tầng kính mờ của **Sky Planner** (`sky-planner.com`), phối bảng màu gốc **Swordash** (đo từ ảnh sảnh game), tích hợp **trình thiết kế kéo-thả 10 loại khối** và backend đồng bộ thời gian thực trên **Supabase**.

## Chạy cục bộ (Local Dev)

```powershell
npm --prefix Swordash\wiki_web install
npm --prefix Swordash\wiki_web run dev
```

Mở trình duyệt tại `http://localhost:5173`.

## Build bản tĩnh

```powershell
npm --prefix Swordash\wiki_web run build
```

Thư mục xuất ra: `Swordash\wiki_web\dist\` (dùng `base: './'` + HashRouter nên deploy thẳng lên **GitHub Pages**, **Cloudflare Pages** hoặc **Vercel** không cần cấu hình rewrite server).

## Biến môi trường (`.env`)

Xem mẫu tại `.env.example` (chỉ chứa URL và publishable key công khai, tuyệt đối **không** đặt `service_role` key hoặc mã Admin plaintext vào `.env`):

```env
VITE_SUPABASE_URL=https://khxkbjkpuqqrvauzezay.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

## Cơ chế phân quyền & mã truy cập

- Vào **Cài đặt → Quyền chỉnh sửa** để nhập mã Quản trị viên hoặc mã Editor.
- **Quản trị viên (Admin)** và **Người chỉnh sửa (Editor)** cùng có quyền sửa/kéo-thả trang, sidebar, 10 loại khối và tải ảnh lên Supabase Storage (`wiki-images`, giới hạn 5 MB/ảnh).
- Chỉ **Admin** mới thấy khu vực **Quản lý mã cấp quyền** (tạo mã gắn tên người dùng, tự sinh/tự đặt mã, đặt thời hạn, thu hồi ngay lập tức, xóa mã), nhập JSON ghi đè và **Đặt lại toàn bộ Wiki** (có gõ xác nhận `RESET` + tự tải backup JSON).
- Mọi thao tác ghi đều xác thực qua **5 Supabase Edge Functions** (`auth-code`, `mutate-wiki`, `manage-codes`, `upload-image`, `reset-wiki`). Mã truy cập chỉ được lưu dưới dạng **băm một chiều có salt** trên server (RLS khóa hoàn toàn quyền đọc/ghi trực tiếp từ trình duyệt).
- Tùy chọn tăng cường bảo mật: vào **Supabase Dashboard → Edge Functions → Secrets** thêm `TOKEN_SIGNING_SECRET` (chuỗi ngẫu nhiên ≥ 32 ký tự) để tách khóa ký token khỏi `SUPABASE_SERVICE_ROLE_KEY`.

## Bộ 10 khối dựng sẵn (Drag & Drop)

1. `Lưới thẻ (Card Grid)` — ô vuông bo góc, tick đánh dấu (lưu `localStorage` riêng từng người xem), click mở **panel chi tiết bên phải** (`≥ 1280px`).
2. `Bảng dữ liệu (Data Table)` — sắp xếp/tìm kiếm, hỗ trợ **dán nhanh TSV từ Google Sheet**.
3. `Ô điều hướng (Nav Tiles)` — nút lớn điều hướng trang nội bộ hoặc URL ngoài.
4. `Thanh tìm kiếm & Lọc (Filter Bar)` — lọc chung cho cả trang.
5. `Văn bản / Ghi chú (Markdown)` — hỗ trợ GFM (`react-markdown` + `remark-gfm`).
6. `Thanh tiến độ & Checklist` — tiến độ cá nhân từng người xem.
7. `Tabs / Accordion` — lồng khối con kéo-thả bên trong.
8. `Thư viện hình ảnh (Gallery)` — tải ảnh lên Supabase Storage hoặc dán URL, lightbox phóng to.
9. `Bảng so sánh 2 cột (Compare)` — so sánh 2 lựa chọn theo từng tiêu chí.
10. `Hộp ghi chú nổi bật (Callout)` — `Info` / `Tip` / `Warning` / `Important`.

## Cấu trúc thư mục

- `src/styles/tokens.css`: 5 bảng màu (`Swordash Sáng`, `Swordash Tối`, `Sky Night`, `Hoàng hôn`, `Rừng xanh`).
- `src/styles/layout.css`: bố cục kính mờ Sky Planner + responsive drawer/mobile.
- `src/components/shell/`: `PrimarySidebar`, `DetailDrawer`, `GlobalSearchModal`, `PageMetaModal`.
- `src/components/blocks/`: `BlockRenderer` (đủ 10 loại khối).
- `src/components/builder/`: `PageCanvas` (`@dnd-kit`), `BlockPickerModal`, `BlockEditorPanel`.
- `src/pages/SettingsPage.tsx`: theme, nhập mã, quản lý mã Editor, nhật ký chỉnh sửa, export/import/reset.
- `supabase/migrations/001_init_wiki.sql`: schema + RLS + Storage + Realtime + seed 8 mục khung.
- `supabase/functions/`: 5 Edge Functions backend.
