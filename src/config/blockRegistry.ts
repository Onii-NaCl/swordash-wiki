import type { BlockType } from '../types/wiki';

export interface BlockMeta {
  type: BlockType;
  label: string;
  description: string;
  icon: string;
  defaultTitle: string;
  defaultColSpan: 1 | 2;
  createData: () => Record<string, unknown>;
}

export const BLOCK_REGISTRY: BlockMeta[] = [
  {
    type: 'card-grid',
    label: 'Lưới thẻ',
    description: 'Ô icon kính mờ gọn, tooltip tên khi rê chuột, click mở trang chi tiết riêng.',
    icon: 'layout-grid',
    defaultTitle: 'Danh sách mục',
    defaultColSpan: 2,
    createData: () => ({
      tileSize: 'icon',
      showLabels: false,
      dimUnchecked: false,
      fieldSchema: [],
      items: [],
    }),
  },
  {
    type: 'data-table',
    label: 'Bảng dữ liệu',
    description: 'Tự tạo cột, lọc/sắp xếp, hỗ trợ dán nhanh TSV/CSV từ Google Sheet.',
    icon: 'table',
    defaultTitle: 'Bảng thông số',
    defaultColSpan: 2,
    createData: () => ({
      columns: [
        { id: 'c1', label: 'Tên', type: 'text' },
        { id: 'c2', label: 'Phân loại', type: 'badge' },
        { id: 'c3', label: 'Mô tả', type: 'text' },
      ],
      rows: [],
      searchable: true,
    }),
  },
  {
    type: 'nav-tiles',
    label: 'Ô điều hướng',
    description: 'Lưới nút lớn có icon + tiêu đề + mô tả dẫn sang mục khác hoặc link ngoài.',
    icon: 'compass',
    defaultTitle: 'Điều hướng nhanh',
    defaultColSpan: 2,
    createData: () => ({
      columns: 3,
      items: [],
    }),
  },
  {
    type: 'filter-bar',
    label: 'Thanh tìm kiếm & Lọc',
    description: 'Áp dụng tìm kiếm + chip lọc tag/độ hiếm cho mọi Lưới thẻ & Bảng trên cùng trang.',
    icon: 'sliders',
    defaultTitle: '',
    defaultColSpan: 2,
    createData: () => ({
      placeholder: 'Tìm nhanh trong trang...',
      tags: [],
    }),
  },
  {
    type: 'markdown',
    label: 'Văn bản / Ghi chú',
    description: 'Hỗ trợ tiêu đề, in đậm, danh sách, bảng, link và ảnh.',
    icon: 'book',
    defaultTitle: 'Ghi chú',
    defaultColSpan: 2,
    createData: () => ({
      content: 'Nhập nội dung ghi chú tại đây...',
    }),
  },
  {
    type: 'checklist',
    label: 'Thanh tiến độ & Checklist',
    description: 'Người xem tự tick lưu riêng trên máy họ (không ảnh hưởng người khác).',
    icon: 'check-square',
    defaultTitle: 'Tiến độ hoàn thành',
    defaultColSpan: 1,
    createData: () => ({
      items: [],
    }),
  },
  {
    type: 'tabs-accordion',
    label: 'Tabs / Accordion',
    description: 'Gom gọn nội dung thành nhiều tab hoặc mục đóng/mở, bên trong thêm khối con thoải mái.',
    icon: 'layers',
    defaultTitle: 'Nhóm mục',
    defaultColSpan: 2,
    createData: () => ({
      mode: 'tabs',
      items: [
        { key: 'tab-1', label: 'Tab 1', icon: 'folder' },
        { key: 'tab-2', label: 'Tab 2', icon: 'folder' },
      ],
    }),
  },
  {
    type: 'gallery',
    label: 'Thư viện hình ảnh',
    description: 'Tải ảnh trực tiếp lên Supabase Storage hoặc dán URL, bấm để phóng to.',
    icon: 'image',
    defaultTitle: 'Hình ảnh',
    defaultColSpan: 2,
    createData: () => ({
      columns: 3,
      items: [],
    }),
  },
  {
    type: 'compare',
    label: 'Bảng so sánh 2 cột',
    description: 'Đặt 2 lựa chọn cạnh nhau theo từng tiêu chí rõ ràng.',
    icon: 'swords',
    defaultTitle: 'So sánh',
    defaultColSpan: 2,
    createData: () => ({
      leftTitle: 'Lựa chọn A',
      rightTitle: 'Lựa chọn B',
      rows: [],
    }),
  },
  {
    type: 'callout',
    label: 'Hộp ghi chú nổi bật',
    description: 'Khối Thông tin / Mẹo / Cảnh báo / Quan trọng.',
    icon: 'info',
    defaultTitle: 'Lưu ý',
    defaultColSpan: 2,
    createData: () => ({
      variant: 'tip',
      body: 'Nội dung mẹo hoặc cảnh báo...',
    }),
  },
  {
    type: 'character-model',
    label: 'Model nhân vật (Skin & Vũ khí)',
    description: 'Tủ đồ Spine 4.1 cử động thật: 35 skin (gồm Asuna), 24 vũ khí (gồm Tia chớp), 42 animation.',
    icon: 'shirt',
    defaultTitle: 'Tủ đồ Skin & Vũ khí',
    defaultColSpan: 2,
    createData: () => ({
      layoutMode: 'wardrobe',
      defaultSkin: 'a1',
      defaultWeapon: 'weapon/weapon1',
      defaultAnim: 'idle_outdoor',
      showDouyin: false,
      showModItems: true,
      showControlsByDefault: true,
      showPickerByDefault: true,
      onlyModel: false,
      autoPlay: true,
      stageHeight: 460,
      skinOverrides: {},
      weaponOverrides: {},
      animOverrides: {},
    }),
  },
  {
    type: 'pet-model',
    label: 'Model Pet',
    description: 'Hiển thị toàn bộ 11 Pet: model Spine 4.1 cử động cho Hệ A (1–5) & icon Drone/UI Hệ B (6–11).',
    icon: 'paw-print',
    defaultTitle: 'Thư viện Pet & Model',
    defaultColSpan: 2,
    createData: () => ({
      layoutMode: 'wardrobe',
      defaultPet: 'assist_1',
      defaultAnim: 'idle',
      showControlsByDefault: true,
      showPickerByDefault: true,
      onlyModel: false,
      autoPlay: true,
      stageHeight: 440,
      petOverrides: {},
      animOverrides: {},
    }),
  },
  {
    type: 'monster-model',
    label: 'Model Quái',
    description: 'Hiển thị 1 loại quái / tinh anh / boss với các nút đổi dạng, thông tin quái và animation bên dưới.',
    icon: 'skull',
    defaultTitle: 'Model Quái',
    defaultColSpan: 2,
    createData: () => ({
      monsterId: 'base_tank',
      defaultForm: 'a1',
      defaultAnim: 'idle',
      showControlsByDefault: true,
      onlyModel: false,
      autoPlay: true,
      stageHeight: 420,
      monsterOverride: {},
      formOverrides: {},
      animOverrides: {},
    }),
  },
];

export function getBlockMeta(type: BlockType): BlockMeta {
  return BLOCK_REGISTRY.find((m) => m.type === type) ?? BLOCK_REGISTRY[0];
}
