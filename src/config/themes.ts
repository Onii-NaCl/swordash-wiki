import type { ThemeId } from '../types/wiki';

export interface ThemeOption {
  id: ThemeId;
  name: string;
  description: string;
  preview: [string, string, string];
}

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'swordash-day',
    name: 'Swordash Sáng',
    description: 'Vàng kem & nâu ô-liu gốc từ sảnh game',
    preview: ['#F1EEE7', '#6B634A', '#FDD67B'],
  },
  {
    id: 'swordash-night',
    name: 'Swordash Tối',
    description: 'Nâu than ấm kết hợp nhấn vàng hổ phách',
    preview: ['#1F1D18', '#332E24', '#F0C96D'],
  },
  {
    id: 'sky-night',
    name: 'Sky Night',
    description: 'Kính mờ xanh đêm giống Sky Planner',
    preview: ['#1C273A', '#283043', '#889880'],
  },
  {
    id: 'sky-dusk',
    name: 'Hoàng hôn',
    description: 'Tím mây trầm ấm áp, dễ đọc ban đêm',
    preview: ['#261F34', '#392D4B', '#F4A261'],
  },
  {
    id: 'sky-forest',
    name: 'Rừng xanh',
    description: 'Xanh rêu dịu mắt, độ tương phản cao',
    preview: ['#182622', '#223630', '#7BC49A'],
  },
];
