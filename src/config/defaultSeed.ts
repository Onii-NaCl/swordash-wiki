import type { WikiPage, WikiSettings } from '../types/wiki';

export const DEFAULT_SETTINGS: WikiSettings = {
  siteTitle: 'Swordash Wiki',
  siteSubtitle: 'Cẩm nang tự thiết kế',
  siteIconUrl: './favicon.jpg',
  defaultTheme: 'swordash-day',
  updatedAt: new Date().toISOString(),
  updatedBy: 'system',
};

export const DEFAULT_PAGES: WikiPage[] = [
  { id: 'home', slug: 'home', title: 'Trang chủ', subtitle: 'Khung tổng quan — tự thêm ô điều hướng, ghi chú hoặc tiến độ', icon: 'home', navGroup: 'Chung', sortOrder: 0, showCategoryRail: false, updatedAt: '', updatedBy: 'system' },
  { id: 'trang-bi', slug: 'trang-bi', title: 'Trang bị', subtitle: 'Tự thiết kế lưới thẻ, bảng thông số hoặc nhóm bộ đồ', icon: 'sword', navGroup: 'Dữ liệu', sortOrder: 1, showCategoryRail: true, updatedAt: '', updatedBy: 'system' },
  { id: 'the-tco', slug: 'the-tco', title: 'Thẻ T.C.O', subtitle: 'Tự thiết kế danh mục thẻ kỹ năng & chỉ số', icon: 'layers', navGroup: 'Dữ liệu', sortOrder: 2, showCategoryRail: true, updatedAt: '', updatedBy: 'system' },
  { id: 'pet', slug: 'pet', title: 'Pet', subtitle: 'Tự thiết kế hồ sơ Pet & kỹ năng hỗ trợ', icon: 'paw-print', navGroup: 'Dữ liệu', sortOrder: 3, showCategoryRail: false, updatedAt: '', updatedBy: 'system' },
  { id: 'tho-san', slug: 'tho-san', title: 'Thợ săn', subtitle: 'Tự thiết kế quy tắc, vòng quay & danh sách boss', icon: 'crosshair', navGroup: 'Chế độ', sortOrder: 4, showCategoryRail: false, updatedAt: '', updatedBy: 'system' },
  { id: 'tien-trinh', slug: 'tien-trinh', title: 'Tiến trình', subtitle: 'Tự thiết kế mốc cấp độ, tiềm năng & công nghệ', icon: 'trending-up', navGroup: 'Hướng dẫn', sortOrder: 5, showCategoryRail: false, updatedAt: '', updatedBy: 'system' },
  { id: 'roi-do', slug: 'roi-do', title: 'Rơi đồ', subtitle: 'Tự thiết kế bản đồ, tỉ lệ rương & bảo hiểm', icon: 'package', navGroup: 'Dữ liệu', sortOrder: 6, showCategoryRail: false, updatedAt: '', updatedBy: 'system' },
  { id: 'build', slug: 'build', title: 'Build', subtitle: 'Tự thiết kế lối chơi, so sánh & lộ trình người mới', icon: 'sliders', navGroup: 'Hướng dẫn', sortOrder: 7, showCategoryRail: false, updatedAt: '', updatedBy: 'system' },
];
