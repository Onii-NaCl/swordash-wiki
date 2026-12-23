import type { CardVariant, CustomFieldDef } from '../types/wiki';

export interface SchemaPreset {
  id: string;
  name: string;
  description: string;
  fields: CustomFieldDef[];
}

export const SCHEMA_PRESETS: SchemaPreset[] = [
  {
    id: 'gear',
    name: 'Trang bị (Swordash)',
    description: 'Ô đồ, Bộ đồ, Phẩm chất, Nguồn rơi, Chỉ số nền',
    fields: [
      { id: 'slot', label: 'Ô trang bị', type: 'select', options: ['Vũ khí', 'Mũ', 'Áo giáp', 'Giày', 'Trang sức', 'Đĩa ULT'], showInHero: true },
      { id: 'set_group', label: 'Nhóm / Bộ', type: 'text', placeholder: 'VD: Sailor, Zealot, S-tier...', showInHero: true },
      { id: 'tier', label: 'Phẩm chất gốc', type: 'badge', options: ['Lam', 'Tím', 'Vàng', 'Đỏ', 'S-tier'], showInHero: true },
      { id: 'base_stat', label: 'Chỉ số nền', type: 'text', placeholder: 'VD: ATK 100 / Lực chiến 355', showInHero: true },
      { id: 'obtain', label: 'Cách nhận', type: 'text', placeholder: 'VD: Màn 3 / Rương kỳ diệu / Mã quà', showInHero: true },
    ],
  },
  {
    id: 'tco',
    name: 'Thẻ T.C.O',
    description: 'Nhóm hệ, Loại thẻ, Độ hiếm, Cấp tối đa, Mở khóa',
    fields: [
      { id: 'element', label: 'Nhóm hệ', type: 'select', options: ['Cơ bản', 'Hệ Hỏa', 'Hệ Lôi', 'Hệ Huyết', 'Phân thân', 'Lướt', 'Chí mạng', 'ULT', 'Pet'], showInHero: true },
      { id: 'card_kind', label: 'Loại thẻ', type: 'badge', options: ['Chỉ số', 'Chủ động', 'Bị động', 'Kỹ năng lướt', 'Kết hợp'], showInHero: true },
      { id: 'max_level', label: 'Cấp tối đa', type: 'number', placeholder: '1..10', showInHero: true },
      { id: 'unlock_from', label: 'Mở khóa từ', type: 'text', placeholder: 'VD: Từ đầu / Màn 5 / Công nghệ', showInHero: true },
    ],
  },
  {
    id: 'pet',
    name: 'Pet / Trợ thủ',
    description: 'Loại vũ khí, Băng đạn, Thời gian nạp đạn, Hiệu ứng lv1',
    fields: [
      { id: 'gun_type', label: 'Loại Pet', type: 'select', options: ['Súng trường', 'Bắn tỉa', 'Súng hoa cải', 'Khác'], showInHero: true },
      { id: 'mag_size', label: 'Băng đạn', type: 'number', placeholder: 'VD: 40 / 5 / 1', showInHero: true },
      { id: 'reload_sec', label: 'Nạp đạn (giây)', type: 'text', placeholder: 'VD: 0,5s / 2,5s', showInHero: true },
      { id: 'lv1_effect', label: 'Hiệu ứng lv1', type: 'textarea', placeholder: 'Mô tả hiệu ứng chính ở cấp 1' },
    ],
  },
  {
    id: 'boss',
    name: 'Boss / Truy nã',
    description: 'Khu vực, Độ khó, Đặc tính/Buff, Phần thưởng',
    fields: [
      { id: 'zone', label: 'Khu vực / Chế độ', type: 'select', options: ['Chính tuyến', 'Anh hùng', 'Truy nã', 'Chiến trường', 'Sự kiện'], showInHero: true },
      { id: 'difficulty', label: 'Độ khó', type: 'badge', options: ['Dễ', 'Trung bình', 'Khó', 'Cực khó'], showInHero: true },
      { id: 'buffs', label: 'Đặc tính / Buff', type: 'text', placeholder: 'VD: Siêu giáp, Hút máu...', showInHero: true },
      { id: 'drops', label: 'Phần thưởng', type: 'text', placeholder: 'VD: Tiền thưởng thợ săn, Đá quý', showInHero: true },
    ],
  },
];

export function createFourRarityVariants(): CardVariant[] {
  const ts = Date.now().toString(36);
  return [
    { id: `var_blue_${ts}`, label: 'Lam', tone: 'teal', summary: 'Hiệu ứng bậc Lam...' },
    { id: `var_purple_${ts}`, label: 'Tím', tone: 'brown', summary: 'Hiệu ứng bậc Tím...' },
    { id: `var_gold_${ts}`, label: 'Vàng', tone: 'gold', summary: 'Hiệu ứng bậc Vàng...' },
    { id: `var_red_${ts}`, label: 'Đỏ', tone: 'red', summary: 'Hiệu ứng bậc Đỏ...' },
  ];
}
