import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  AccessCodeMeta,
  AuditLogEntry,
  BlockType,
  SessionInfo,
  ThemeId,
  WikiBlock,
  WikiPage,
  WikiSettings,
  WikiSnapshot,
} from '../types/wiki';
import { DEFAULT_PAGES, DEFAULT_SETTINGS } from '../config/defaultSeed';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_KEY && SUPABASE_URL.startsWith('https://'));

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(SUPABASE_URL!, SUPABASE_KEY!)
  : null;

function mapPage(row: Record<string, unknown>): WikiPage {
  return {
    id: String(row.id),
    slug: String(row.slug ?? row.id),
    title: String(row.title ?? ''),
    subtitle: String(row.subtitle ?? ''),
    icon: String(row.icon ?? 'file-text'),
    navGroup: String(row.nav_group ?? row.navGroup ?? 'Chung'),
    sortOrder: Number(row.sort_order ?? row.sortOrder ?? 0),
    showCategoryRail: Boolean(row.show_category_rail ?? row.showCategoryRail ?? false),
    updatedAt: String(row.updated_at ?? ''),
    updatedBy: String(row.updated_by ?? ''),
  };
}

function mapBlock(row: Record<string, unknown>): WikiBlock {
  return {
    id: String(row.id),
    pageId: String(row.page_id ?? row.pageId),
    parentBlockId: (row.parent_block_id ?? row.parentBlockId ?? null) as string | null,
    tabKey: (row.tab_key ?? row.tabKey ?? null) as string | null,
    type: String(row.type) as BlockType,
    title: String(row.title ?? ''),
    sortOrder: Number(row.sort_order ?? row.sortOrder ?? 0),
    colSpan: Number(row.col_span ?? row.colSpan ?? 2) === 1 ? 1 : 2,
    data: (row.data && typeof row.data === 'object' ? row.data : {}) as Record<string, unknown>,
    updatedAt: String(row.updated_at ?? ''),
    updatedBy: String(row.updated_by ?? ''),
  };
}

function mapSettings(row: Record<string, unknown> | null): WikiSettings {
  if (!row) return DEFAULT_SETTINGS;
  return {
    siteTitle: String(row.site_title ?? 'Swordash Wiki'),
    siteSubtitle: String(row.site_subtitle ?? 'Cẩm nang tự thiết kế'),
    siteIconUrl: String(row.site_icon_url ?? './favicon.jpg') || './favicon.jpg',
    defaultTheme: (String(row.default_theme ?? 'swordash-day') as ThemeId),
    updatedAt: String(row.updated_at ?? ''),
    updatedBy: String(row.updated_by ?? ''),
  };
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function callEdge<T>(fnName: string, body: unknown, token?: string): Promise<T> {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    throw new ApiError('Chưa cấu hình kết nối Supabase.', 503);
  }
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    apikey: SUPABASE_KEY,
  };
  if (token) headers['x-wiki-token'] = token;

  const res = await fetch(`${SUPABASE_URL}/functions/v1/${fnName}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(String(data?.error ?? `Lỗi HTTP ${res.status}`), res.status);
  }
  return data as T;
}

export async function fetchAllWiki(): Promise<{
  pages: WikiPage[];
  blocks: WikiBlock[];
  settings: WikiSettings;
}> {
  if (!supabase) {
    return { pages: DEFAULT_PAGES, blocks: [], settings: DEFAULT_SETTINGS };
  }
  const [pRes, bRes, sRes] = await Promise.all([
    supabase.from('wiki_pages').select('*').order('sort_order', { ascending: true }),
    supabase.from('wiki_blocks').select('*').order('sort_order', { ascending: true }),
    supabase.from('wiki_settings').select('*').eq('id', 1).maybeSingle(),
  ]);
  if (pRes.error) throw new Error(pRes.error.message);
  if (bRes.error) throw new Error(bRes.error.message);
  return {
    pages: (pRes.data ?? []).map((r) => mapPage(r as Record<string, unknown>)),
    blocks: (bRes.data ?? []).map((r) => mapBlock(r as Record<string, unknown>)),
    settings: mapSettings(sRes.data as Record<string, unknown> | null),
  };
}

export function subscribeWikiRealtime(onChange: () => void): () => void {
  if (!supabase) return () => {};
  const ch = supabase
    .channel('sw-wiki-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'wiki_pages' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'wiki_blocks' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'wiki_settings' }, onChange)
    .subscribe();
  return () => {
    void supabase.removeChannel(ch);
  };
}

export async function loginWithCode(code: string): Promise<SessionInfo> {
  return callEdge<SessionInfo>('auth-code', { code });
}

export async function verifySession(token: string): Promise<{ ok: boolean; actor: SessionInfo['actor'] }> {
  return callEdge('auth-code', { action: 'verify' }, token);
}

export async function upsertPage(token: string, page: Partial<WikiPage> & { id: string; title: string }) {
  return callEdge<{ ok: true; page: Record<string, unknown> }>('mutate-wiki', { action: 'page.upsert', page }, token);
}

export async function deletePage(token: string, id: string) {
  return callEdge<{ ok: true }>('mutate-wiki', { action: 'page.delete', id }, token);
}

export async function reorderPages(token: string, items: Array<{ id: string; sortOrder: number }>) {
  return callEdge<{ ok: true }>('mutate-wiki', { action: 'page.reorder', items }, token);
}

export async function upsertBlock(token: string, block: Partial<WikiBlock> & { id: string; pageId: string; type: BlockType }) {
  return callEdge<{ ok: true; block: Record<string, unknown> }>('mutate-wiki', { action: 'block.upsert', block }, token);
}

export async function deleteBlock(token: string, id: string) {
  return callEdge<{ ok: true }>('mutate-wiki', { action: 'block.delete', id }, token);
}

export async function reorderBlocks(token: string, items: Array<{ id: string; sortOrder: number }>) {
  return callEdge<{ ok: true }>('mutate-wiki', { action: 'block.reorder', items }, token);
}

export async function updateWikiSettings(token: string, settings: Partial<WikiSettings>) {
  return callEdge<{ ok: true }>('mutate-wiki', { action: 'settings.update', settings }, token);
}

export async function listAccessCodes(token: string): Promise<AccessCodeMeta[]> {
  const res = await callEdge<{ codes: AccessCodeMeta[] }>('manage-codes', { action: 'list' }, token);
  return res.codes;
}

export async function createAccessCode(
  token: string,
  payload: { label: string; role: 'editor' | 'admin'; note?: string; customCode?: string; expireDays?: number | null },
): Promise<{ code: AccessCodeMeta; plainCode: string }> {
  return callEdge('manage-codes', { action: 'create', ...payload }, token);
}

export async function revokeAccessCode(token: string, id: string) {
  return callEdge<{ ok: true }>('manage-codes', { action: 'revoke', id }, token);
}

export async function deleteAccessCode(token: string, id: string) {
  return callEdge<{ ok: true }>('manage-codes', { action: 'delete', id }, token);
}

export async function listAuditLogs(token: string, limit = 100): Promise<AuditLogEntry[]> {
  const res = await callEdge<{ logs: AuditLogEntry[] }>('manage-codes', { action: 'audit.list', limit }, token);
  return res.logs;
}

export async function uploadWikiImage(token: string, file: File): Promise<{ url: string; path: string }> {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    throw new ApiError('Chưa cấu hình kết nối Supabase.', 503);
  }
  const fd = new FormData();
  fd.append('file', file);
  const res = await fetch(`${SUPABASE_URL}/functions/v1/upload-image`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, 'x-wiki-token': token },
    body: fd,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(String(data?.error ?? `Lỗi tải ảnh (${res.status})`), res.status);
  return data as { url: string; path: string };
}

export async function resetWikiRemote(token: string, confirm: string) {
  return callEdge<{ ok: true }>('reset-wiki', { action: 'reset', confirm }, token);
}

export async function importWikiSnapshot(token: string, snapshot: WikiSnapshot) {
  return callEdge<{ ok: true }>('reset-wiki', { action: 'import', snapshot }, token);
}
