import {
  Activity,
  AlertTriangle,
  Award,
  BookOpen,
  Box,
  Calendar,
  CheckSquare,
  Compass,
  Crosshair,
  Crown,
  Database,
  Flame,
  Folder,
  Gem,
  Heart,
  Home,
  Image as ImageIcon,
  Info,
  Layers,
  LayoutGrid,
  Lightbulb,
  Link as LinkIcon,
  List,
  Map,
  Package,
  PawPrint,
  ScrollText,
  Settings,
  Shield,
  Sliders,
  Sparkles,
  Star,
  Sword,
  Swords,
  Table,
  Tag,
  Target,
  TrendingUp,
  Trophy,
  Users,
  Wand2,
  Zap,
  type LucideIcon,
} from 'lucide-react';

export const ICON_MAP: Record<string, LucideIcon> = {
  home: Home,
  sword: Sword,
  swords: Swords,
  shield: Shield,
  layers: Layers,
  'paw-print': PawPrint,
  crosshair: Crosshair,
  'trending-up': TrendingUp,
  package: Package,
  sliders: Sliders,
  book: BookOpen,
  'layout-grid': LayoutGrid,
  table: Table,
  list: List,
  'check-square': CheckSquare,
  image: ImageIcon,
  flame: Flame,
  zap: Zap,
  sparkles: Sparkles,
  star: Star,
  gem: Gem,
  crown: Crown,
  trophy: Trophy,
  award: Award,
  target: Target,
  compass: Compass,
  map: Map,
  heart: Heart,
  users: Users,
  tag: Tag,
  folder: Folder,
  box: Box,
  database: Database,
  scroll: ScrollText,
  calendar: Calendar,
  activity: Activity,
  wand: Wand2,
  link: LinkIcon,
  info: Info,
  tip: Lightbulb,
  warning: AlertTriangle,
  settings: Settings,
};

export const ICON_KEYS = Object.keys(ICON_MAP);

export function WikiIcon({ name, size = 16, className }: { name?: string; size?: number; className?: string }) {
  const Icon = (name && ICON_MAP[name]) || LayoutGrid;
  return <Icon size={size} className={className} />;
}

export function IconPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (icon: string) => void;
}) {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(36px, 1fr))',
        gap: 6,
        maxHeight: 156,
        overflowY: 'auto',
        padding: 4,
        border: '1px solid var(--border)',
        borderRadius: 8,
        background: 'var(--surface-input)',
      }}
    >
      {ICON_KEYS.map((key) => {
        const active = value === key;
        return (
          <button
            key={key}
            type="button"
            title={key}
            onClick={() => onChange(key)}
            style={{
              width: 34,
              height: 34,
              borderRadius: 7,
              border: active ? '2px solid var(--accent)' : '1px solid transparent',
              background: active ? 'var(--accent-soft)' : 'transparent',
              display: 'grid',
              placeItems: 'center',
              color: 'var(--text-primary)',
            }}
          >
            <WikiIcon name={key} size={16} />
          </button>
        );
      })}
    </div>
  );
}
