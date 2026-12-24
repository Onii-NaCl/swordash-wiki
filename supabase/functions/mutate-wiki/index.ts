import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import {
  corsHeaders,
  getAdminClient,
  jsonResponse,
  requireActor,
  writeAuditLog,
} from '../_shared/auth.ts';

const VALID_BLOCK_TYPES = new Set([
  'nav-tiles', 'filter-bar', 'card-grid', 'data-table',
  'markdown', 'checklist', 'tabs-accordion', 'gallery',
  'compare', 'callout', 'character-model', 'pet-model', 'monster-model',
]);

function sanitizeIconUrl(raw: unknown): string {
  const val = String(raw ?? '').trim().slice(0, 600);
  if (!val) return './favicon.jpg';
  if (/^(https?:\/\/|\.\/|\/)/i.test(val)) return val;
  return './favicon.jpg';
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);

  try {
    const admin = getAdminClient();
    const check = await requireActor(req, admin, ['editor', 'admin']);
    if ('error' in check) return check.error;
    const { actor } = check;

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action ?? '');
    const nowIso = new Date().toISOString();

    if (action === 'page.upsert') {
      const p = body.page ?? {};
      const id = String(p.id ?? '').trim();
      const slug = String(p.slug ?? id).trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-');
      const title = String(p.title ?? '').trim().slice(0, 80);
      if (!id || !slug || !title) {
        return jsonResponse({ error: 'Thiếu ID, đường dẫn hoặc tên mục.' }, 400);
      }
      const row = {
        id,
        slug,
        title,
        subtitle: String(p.subtitle ?? '').slice(0, 220),
        icon: String(p.icon ?? 'file-text').slice(0, 48),
        nav_group: String(p.navGroup ?? p.nav_group ?? 'Chung').slice(0, 40),
        sort_order: Number.isFinite(Number(p.sortOrder ?? p.sort_order)) ? Math.round(Number(p.sortOrder ?? p.sort_order)) : 0,
        show_category_rail: Boolean(p.showCategoryRail ?? p.show_category_rail ?? false),
        updated_at: nowIso,
        updated_by: actor.label,
      };
      const { error } = await admin.from('wiki_pages').upsert(row);
      if (error) return jsonResponse({ error: error.message }, 400);
      await writeAuditLog(admin, actor, 'page.upsert', title);
      return jsonResponse({ ok: true, page: row });
    }

    if (action === 'page.delete') {
      const id = String(body.id ?? '').trim();
      if (!id) return jsonResponse({ error: 'Thiếu id trang.' }, 400);
      const { data: existing } = await admin.from('wiki_pages').select('title').eq('id', id).maybeSingle();
      const { error } = await admin.from('wiki_pages').delete().eq('id', id);
      if (error) return jsonResponse({ error: error.message }, 400);
      await writeAuditLog(admin, actor, 'page.delete', existing?.title ?? id);
      return jsonResponse({ ok: true });
    }

    if (action === 'page.reorder') {
      const items = Array.isArray(body.items) ? body.items : [];
      for (const it of items) {
        if (!it?.id) continue;
        await admin
          .from('wiki_pages')
          .update({ sort_order: Math.round(Number(it.sortOrder ?? 0)), updated_at: nowIso, updated_by: actor.label })
          .eq('id', String(it.id));
      }
      await writeAuditLog(admin, actor, 'page.reorder', `${items.length} mục`);
      return jsonResponse({ ok: true });
    }

    if (action === 'block.upsert') {
      const b = body.block ?? {};
      const id = String(b.id ?? '').trim();
      const pageId = String(b.pageId ?? b.page_id ?? '').trim();
      const type = String(b.type ?? '').trim();
      if (!id || !pageId || !VALID_BLOCK_TYPES.has(type)) {
        return jsonResponse({ error: 'Dữ liệu khối không hợp lệ.' }, 400);
      }
      const colSpan = Number(b.colSpan ?? b.col_span ?? 2) === 1 ? 1 : 2;
      const row = {
        id,
        page_id: pageId,
        parent_block_id: b.parentBlockId ?? b.parent_block_id ?? null,
        tab_key: b.tabKey ?? b.tab_key ?? null,
        type,
        title: String(b.title ?? '').slice(0, 140),
        sort_order: Number.isFinite(Number(b.sortOrder ?? b.sort_order)) ? Math.round(Number(b.sortOrder ?? b.sort_order)) : 0,
        col_span: colSpan,
        data: b.data && typeof b.data === 'object' ? b.data : {},
        updated_at: nowIso,
        updated_by: actor.label,
      };
      const { error } = await admin.from('wiki_blocks').upsert(row);
      if (error) return jsonResponse({ error: error.message }, 400);
      await writeAuditLog(admin, actor, 'block.upsert', `${type}: ${row.title || id}`);
      return jsonResponse({ ok: true, block: row });
    }

    if (action === 'block.delete') {
      const id = String(body.id ?? '').trim();
      if (!id) return jsonResponse({ error: 'Thiếu id khối.' }, 400);
      const { data: existing } = await admin.from('wiki_blocks').select('title, type').eq('id', id).maybeSingle();
      const { error } = await admin.from('wiki_blocks').delete().eq('id', id);
      if (error) return jsonResponse({ error: error.message }, 400);
      await writeAuditLog(admin, actor, 'block.delete', `${existing?.type ?? ''}: ${existing?.title ?? id}`);
      return jsonResponse({ ok: true });
    }

    if (action === 'block.reorder') {
      const items = Array.isArray(body.items) ? body.items : [];
      for (const it of items) {
        if (!it?.id) continue;
        await admin
          .from('wiki_blocks')
          .update({ sort_order: Math.round(Number(it.sortOrder ?? 0)), updated_at: nowIso, updated_by: actor.label })
          .eq('id', String(it.id));
      }
      await writeAuditLog(admin, actor, 'block.reorder', `${items.length} khối`);
      return jsonResponse({ ok: true });
    }

    if (action === 'settings.update') {
      const s = body.settings ?? {};
      const row: Record<string, unknown> = {
        id: 1,
        site_title: String(s.siteTitle ?? s.site_title ?? 'Swordash Wiki').slice(0, 80),
        site_subtitle: String(s.siteSubtitle ?? s.site_subtitle ?? '').slice(0, 120),
        default_theme: String(s.defaultTheme ?? s.default_theme ?? 'swordash-day').slice(0, 40),
        updated_at: nowIso,
        updated_by: actor.label,
      };
      if ('siteIconUrl' in s || 'site_icon_url' in s) {
        row.site_icon_url = sanitizeIconUrl(s.siteIconUrl ?? s.site_icon_url);
      }
      const { error } = await admin.from('wiki_settings').upsert(row);
      if (error) return jsonResponse({ error: error.message }, 400);
      await writeAuditLog(admin, actor, 'settings.update', String(row.site_title));
      return jsonResponse({ ok: true, settings: row });
    }

    return jsonResponse({ error: `Action không hỗ trợ: ${action}` }, 400);
  } catch (err) {
    console.error('mutate-wiki error:', err);
    return jsonResponse({ error: 'Lỗi máy chủ nội bộ.' }, 500);
  }
});
