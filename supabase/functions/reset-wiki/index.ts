import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import {
  corsHeaders,
  getAdminClient,
  jsonResponse,
  requireActor,
  writeAuditLog,
} from '../_shared/auth.ts';

const DEFAULT_PAGES = [
  { id: 'home', slug: 'home', title: 'Trang chủ', subtitle: 'Khung tổng quan — tự thêm ô điều hướng, ghi chú hoặc tiến độ', icon: 'home', nav_group: 'Chung', sort_order: 0, show_category_rail: false },
  { id: 'trang-bi', slug: 'trang-bi', title: 'Trang bị', subtitle: 'Tự thiết kế lưới thẻ, bảng thông số hoặc nhóm bộ đồ', icon: 'sword', nav_group: 'Dữ liệu', sort_order: 1, show_category_rail: true },
  { id: 'the-tco', slug: 'the-tco', title: 'Thẻ T.C.O', subtitle: 'Tự thiết kế danh mục thẻ kỹ năng & chỉ số', icon: 'layers', nav_group: 'Dữ liệu', sort_order: 2, show_category_rail: true },
  { id: 'pet', slug: 'pet', title: 'Pet', subtitle: 'Tự thiết kế hồ sơ Pet & kỹ năng hỗ trợ', icon: 'paw-print', nav_group: 'Dữ liệu', sort_order: 3, show_category_rail: false },
  { id: 'tho-san', slug: 'tho-san', title: 'Thợ săn', subtitle: 'Tự thiết kế quy tắc, vòng quay & danh sách boss', icon: 'crosshair', nav_group: 'Chế độ', sort_order: 4, show_category_rail: false },
  { id: 'tien-trinh', slug: 'tien-trinh', title: 'Tiến trình', subtitle: 'Tự thiết kế mốc cấp độ, tiềm năng & công nghệ', icon: 'trending-up', nav_group: 'Hướng dẫn', sort_order: 5, show_category_rail: false },
  { id: 'roi-do', slug: 'roi-do', title: 'Rơi đồ', subtitle: 'Tự thiết kế bản đồ, tỉ lệ rương & bảo hiểm', icon: 'package', nav_group: 'Dữ liệu', sort_order: 6, show_category_rail: false },
  { id: 'build', slug: 'build', title: 'Build', subtitle: 'Tự thiết kế lối chơi, so sánh & lộ trình người mới', icon: 'sliders', nav_group: 'Hướng dẫn', sort_order: 7, show_category_rail: false },
];

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);

  try {
    const admin = getAdminClient();
    const check = await requireActor(req, admin, ['admin']);
    if ('error' in check) return check.error;
    const { actor } = check;

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action ?? '');
    const nowIso = new Date().toISOString();

    if (action === 'reset') {
      if (body.confirm !== 'RESET') {
        return jsonResponse({ error: 'Cần nhập chính xác RESET để xác nhận.' }, 400);
      }
      await admin.from('wiki_blocks').delete().neq('id', '');
      await admin.from('wiki_pages').delete().neq('id', '');
      await admin.from('wiki_pages').insert(
        DEFAULT_PAGES.map((p) => ({ ...p, updated_at: nowIso, updated_by: actor.label })),
      );
      await admin.from('wiki_settings').upsert({
        id: 1,
        site_title: 'Swordash Wiki',
        site_subtitle: 'Cẩm nang tự thiết kế',
        default_theme: 'swordash-day',
        updated_at: nowIso,
        updated_by: actor.label,
      });
      await writeAuditLog(admin, actor, 'wiki.reset', '8 mục khung mặc định');
      return jsonResponse({ ok: true });
    }

    if (action === 'import') {
      const snapshot = body.snapshot;
      if (!snapshot || !Array.isArray(snapshot.pages) || !Array.isArray(snapshot.blocks)) {
        return jsonResponse({ error: 'File JSON không đúng định dạng wiki.' }, 400);
      }
      await admin.from('wiki_blocks').delete().neq('id', '');
      await admin.from('wiki_pages').delete().neq('id', '');

      if (snapshot.pages.length > 0) {
        const pageRows = snapshot.pages.map((p: Record<string, unknown>, idx: number) => ({
          id: String(p.id),
          slug: String(p.slug ?? p.id),
          title: String(p.title ?? 'Mục mới').slice(0, 80),
          subtitle: String(p.subtitle ?? '').slice(0, 220),
          icon: String(p.icon ?? 'file-text').slice(0, 48),
          nav_group: String(p.navGroup ?? p.nav_group ?? 'Chung').slice(0, 40),
          sort_order: Number.isFinite(Number(p.sortOrder ?? p.sort_order)) ? Math.round(Number(p.sortOrder ?? p.sort_order)) : idx,
          show_category_rail: Boolean(p.showCategoryRail ?? p.show_category_rail ?? false),
          updated_at: nowIso,
          updated_by: actor.label,
        }));
        const { error: pe } = await admin.from('wiki_pages').insert(pageRows);
        if (pe) return jsonResponse({ error: pe.message }, 400);
      }

      if (snapshot.blocks.length > 0) {
        // Insert root blocks first, then nested child blocks to satisfy FK
        const roots = snapshot.blocks.filter((b: Record<string, unknown>) => !(b.parentBlockId ?? b.parent_block_id));
        const children = snapshot.blocks.filter((b: Record<string, unknown>) => Boolean(b.parentBlockId ?? b.parent_block_id));
        const toRow = (b: Record<string, unknown>, idx: number) => ({
          id: String(b.id),
          page_id: String(b.pageId ?? b.page_id),
          parent_block_id: (b.parentBlockId ?? b.parent_block_id ?? null) as string | null,
          tab_key: (b.tabKey ?? b.tab_key ?? null) as string | null,
          type: String(b.type),
          title: String(b.title ?? '').slice(0, 140),
          sort_order: Number.isFinite(Number(b.sortOrder ?? b.sort_order)) ? Math.round(Number(b.sortOrder ?? b.sort_order)) : idx,
          col_span: Number(b.colSpan ?? b.col_span ?? 2) === 1 ? 1 : 2,
          data: b.data && typeof b.data === 'object' ? b.data : {},
          updated_at: nowIso,
          updated_by: actor.label,
        });
        if (roots.length > 0) {
          const { error: re } = await admin.from('wiki_blocks').insert(roots.map(toRow));
          if (re) return jsonResponse({ error: re.message }, 400);
        }
        if (children.length > 0) {
          const { error: ce } = await admin.from('wiki_blocks').insert(children.map(toRow));
          if (ce) return jsonResponse({ error: ce.message }, 400);
        }
      }

      if (snapshot.settings) {
        await admin.from('wiki_settings').upsert({
          id: 1,
          site_title: String(snapshot.settings.siteTitle ?? snapshot.settings.site_title ?? 'Swordash Wiki').slice(0, 80),
          site_subtitle: String(snapshot.settings.siteSubtitle ?? snapshot.settings.site_subtitle ?? '').slice(0, 120),
          default_theme: String(snapshot.settings.defaultTheme ?? snapshot.settings.default_theme ?? 'swordash-day').slice(0, 40),
          updated_at: nowIso,
          updated_by: actor.label,
        });
      }

      await writeAuditLog(admin, actor, 'wiki.import', `${snapshot.pages.length} trang, ${snapshot.blocks.length} khối`);
      return jsonResponse({ ok: true });
    }

    return jsonResponse({ error: `Action không hỗ trợ: ${action}` }, 400);
  } catch (err) {
    console.error('reset-wiki error:', err);
    return jsonResponse({ error: 'Lỗi máy chủ nội bộ.' }, 500);
  }
});
