export type Role = 'guest' | 'editor' | 'admin';

export type ThemeId =
  | 'swordash-day'
  | 'swordash-night'
  | 'sky-night'
  | 'sky-dusk'
  | 'sky-forest';

export type BlockType =
  | 'nav-tiles'
  | 'filter-bar'
  | 'card-grid'
  | 'data-table'
  | 'markdown'
  | 'checklist'
  | 'tabs-accordion'
  | 'gallery'
  | 'compare'
  | 'callout'
  | 'character-model'
  | 'pet-model'
  | 'monster-model';

export interface WikiPage {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  icon: string;
  navGroup: string;
  sortOrder: number;
  showCategoryRail: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface WikiBlock<T = Record<string, unknown>> {
  id: string;
  pageId: string;
  parentBlockId: string | null;
  tabKey: string | null;
  type: BlockType;
  title: string;
  sortOrder: number;
  colSpan: 1 | 2;
  data: T;
  updatedAt: string;
  updatedBy: string;
}

export interface WikiSettings {
  siteTitle: string;
  siteSubtitle: string;
  siteIconUrl?: string;
  defaultTheme: ThemeId;
  updatedAt: string;
  updatedBy: string;
}

export interface AccessCodeMeta {
  id: string;
  label: string;
  role: 'editor' | 'admin';
  code_hint: string;
  note: string;
  created_at: string;
  created_by: string;
  expires_at: string | null;
  last_used_at: string | null;
  revoked_at: string | null;
}

export interface AuditLogEntry {
  id: string;
  actor_label: string;
  actor_role: 'editor' | 'admin';
  action: string;
  target: string;
  created_at: string;
}

export interface SessionInfo {
  token: string;
  expiresAt: string;
  actor: {
    id: string;
    label: string;
    role: 'editor' | 'admin';
  };
}

// Block data payloads
export interface NavTileItem {
  id: string;
  title: string;
  subtitle: string;
  icon: string;
  targetType: 'page' | 'url';
  target: string;
  badge?: string;
}
export interface NavTilesData {
  columns: 2 | 3 | 4;
  items: NavTileItem[];
}

export interface FilterBarData {
  placeholder: string;
  tags: string[];
}

export type BadgeTone = 'gold' | 'brown' | 'red' | 'teal' | 'sage' | 'neutral';

export type CustomFieldType = 'text' | 'number' | 'select' | 'badge' | 'url' | 'textarea';

export interface CustomFieldDef {
  id: string;
  label: string;
  type: CustomFieldType;
  options?: string[];
  showInHero?: boolean;
  placeholder?: string;
}

export interface CardVariant {
  id: string;
  label: string;
  tone?: BadgeTone;
  summary: string;
  detail?: string;
}

export interface CardStatRow {
  label: string;
  value: string;
}

export interface CardGridItem {
  id: string;
  title: string;
  subtitle: string;
  icon: string;
  imageUrl?: string;
  badge?: string;
  badgeTone?: BadgeTone;
  tags: string[];
  category?: string;
  setName?: string;
  rarity?: string;
  source?: string;
  description: string; // markdown
  notes?: string;      // markdown
  stats: CardStatRow[];
  variants?: CardVariant[];
  customFields?: Record<string, string>;
  extraBlocks?: EmbeddedItemBlock[];
  linkUrl?: string;
  trackable?: boolean;
}

export interface EmbeddedItemBlock {
  id: string;
  type: 'gallery' | 'character-model' | 'pet-model' | 'monster-model';
  title: string;
  data: Record<string, unknown>;
}

export interface CardGridData {
  tileSize: 'icon' | 'compact' | 'normal' | 'wide';
  showLabels?: boolean;
  dimUnchecked?: boolean;
  fieldSchema?: CustomFieldDef[];
  items: CardGridItem[];
}

export interface TableColumn {
  id: string;
  label: string;
  type: 'text' | 'number' | 'badge' | 'image';
}
export interface DataTableData {
  columns: TableColumn[];
  rows: Array<{ id: string; cells: Record<string, string> }>;
  searchable?: boolean;
}

export interface MarkdownData {
  content: string;
}

export interface ChecklistItem {
  id: string;
  label: string;
  note?: string;
  targetCount?: number;
}
export interface ChecklistData {
  items: ChecklistItem[];
}

export interface TabsAccordionItem {
  key: string;
  label: string;
  icon?: string;
}
export interface TabsAccordionData {
  mode: 'tabs' | 'accordion';
  items: TabsAccordionItem[];
}

export interface GalleryItem {
  id: string;
  url: string;
  storagePath?: string;
  caption: string;
}
export interface GalleryData {
  columns: 1 | 2 | 3 | 4;
  items: GalleryItem[];
}

export interface CompareRow {
  id: string;
  label: string;
  left: string;
  right: string;
}
export interface CompareData {
  leftTitle: string;
  rightTitle: string;
  rows: CompareRow[];
}

export interface CalloutData {
  variant: 'info' | 'tip' | 'warning' | 'important';
  body: string;
}

export interface SkinOverrideMeta {
  displayName?: string;
  note?: string;
  source?: string;
  hidden?: boolean;
}

export interface CharacterModelData {
  layoutMode: 'wardrobe' | 'compact';
  defaultSkin: string;
  defaultWeapon: string;
  defaultAnim: string;
  showDouyin?: boolean;
  showModItems?: boolean;
  showControlsByDefault?: boolean;
  showPickerByDefault?: boolean;
  onlyModel?: boolean;
  autoPlay?: boolean;
  stageHeight?: number;
  skinOverrides?: Record<string, SkinOverrideMeta>;
  weaponOverrides?: Record<string, SkinOverrideMeta>;
  animOverrides?: Record<string, SkinOverrideMeta>;
}

export interface PetModelData {
  layoutMode: 'wardrobe' | 'compact';
  defaultPet: string;
  defaultAnim: string;
  showControlsByDefault?: boolean;
  showPickerByDefault?: boolean;
  onlyModel?: boolean;
  autoPlay?: boolean;
  stageHeight?: number;
  petOverrides?: Record<string, SkinOverrideMeta>;
  animOverrides?: Record<string, SkinOverrideMeta>;
}

export interface MonsterModelData {
  monsterId: string;
  defaultForm: string;
  defaultAnim: string;
  showControlsByDefault?: boolean;
  onlyModel?: boolean;
  autoPlay?: boolean;
  stageHeight?: number;
  monsterOverride?: SkinOverrideMeta;
  formOverrides?: Record<string, SkinOverrideMeta>;
  animOverrides?: Record<string, SkinOverrideMeta>;
}

export interface WikiSnapshot {
  version: number;
  exportedAt: string;
  settings: WikiSettings;
  pages: WikiPage[];
  blocks: WikiBlock[];
}
