import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import {
  corsHeaders,
  getAdminClient,
  hashAccessCode,
  jsonResponse,
  randomHex,
  requireActor,
  writeAuditLog,
} from '../_shared/auth.ts';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateReadableCode(length = 12): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    if (i === 3 || i === 7) out += '-';
  }
  return out;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);

  try {
    const admin = getAdminClient();
    const body = await req.json().catch(() => ({}));
    const action = String(body?.action ?? '');

    // Both editor and admin can view audit logs
    if (action === 'audit.list') {
      const check = await requireActor(req, admin, ['editor', 'admin']);
      if ('error' in check) return check.error;
      const limit = Math.min(200, Math.max(10, Number(body.limit ?? 80)));
      const { data, error } = await admin
        .from('wiki_audit_logs')
        .select('id, actor_label, actor_role, action, target, created_at')
        .order('created_at', { ascending: false })
        .limit(limit);
      if (error) return jsonResponse({ error: error.message }, 500);
      return jsonResponse({ logs: data ?? [] });
    }

    // All access-code management actions are ADMIN ONLY
    const check = await requireActor(req, admin, ['admin']);
    if ('error' in check) return check.error;
    const { actor } = check;

    if (action === 'list') {
      const { data, error } = await admin
        .from('wiki_access_codes')
        .select('id, label, role, code_hint, note, created_at, created_by, expires_at, last_used_at, revoked_at')
        .order('created_at', { ascending: false });
      if (error) return jsonResponse({ error: error.message }, 500);
      return jsonResponse({ codes: data ?? [] });
    }

    if (action === 'create') {
      const label = String(body.label ?? '').trim().slice(0, 80);
      const role = body.role === 'admin' ? 'admin' : 'editor';
      const note = String(body.note ?? '').trim().slice(0, 200);
      const customCode = typeof body.customCode === 'string' ? body.customCode.trim() : '';
      const expireDays = body.expireDays ? Number(body.expireDays) : null;

      if (!label) {
        return jsonResponse({ error: 'Vui lòng nhập tên người dùng cho mã.' }, 400);
      }
      const plainCode = customCode || generateReadableCode(12);
      if (plainCode.length < 8 || plainCode.length > 64) {
        return jsonResponse({ error: 'Mã phải dài từ 8 đến 64 ký tự.' }, 400);
      }

      const salt = randomHex(16);
      const hash = await hashAccessCode(plainCode, salt);
      const expiresAt =
        expireDays && Number.isFinite(expireDays) && expireDays > 0
          ? new Date(Date.now() + expireDays * 86400 * 1000).toISOString()
          : null;

      const { data, error } = await admin
        .from('wiki_access_codes')
        .insert({
          label,
          role,
          code_salt: salt,
          code_hash: hash,
          code_hint: plainCode.slice(-4),
          note,
          created_by: actor.label,
          expires_at: expiresAt,
        })
        .select('id, label, role, code_hint, note, created_at, created_by, expires_at, last_used_at, revoked_at')
        .single();

      if (error) return jsonResponse({ error: error.message }, 400);
      await writeAuditLog(admin, actor, 'code.create', `${label} (${role})`);
      return jsonResponse({ ok: true, code: data, plainCode });
    }

    if (action === 'revoke') {
      const id = String(body.id ?? '').trim();
      if (!id) return jsonResponse({ error: 'Thiếu id mã.' }, 400);
      if (id === actor.id) {
        return jsonResponse({ error: 'Không thể tự thu hồi mã Admin đang đăng nhập.' }, 400);
      }
      const { data: existing } = await admin.from('wiki_access_codes').select('label').eq('id', id).maybeSingle();
      const { error } = await admin
        .from('wiki_access_codes')
        .update({ revoked_at: new Date().toISOString() })
        .eq('id', id);
      if (error) return jsonResponse({ error: error.message }, 400);
      await writeAuditLog(admin, actor, 'code.revoke', existing?.label ?? id);
      return jsonResponse({ ok: true });
    }

    if (action === 'delete') {
      const id = String(body.id ?? '').trim();
      if (!id) return jsonResponse({ error: 'Thiếu id mã.' }, 400);
      if (id === actor.id) {
        return jsonResponse({ error: 'Không thể tự xóa mã Admin đang đăng nhập.' }, 400);
      }
      const { data: existing } = await admin.from('wiki_access_codes').select('label').eq('id', id).maybeSingle();
      const { error } = await admin.from('wiki_access_codes').delete().eq('id', id);
      if (error) return jsonResponse({ error: error.message }, 400);
      await writeAuditLog(admin, actor, 'code.delete', existing?.label ?? id);
      return jsonResponse({ ok: true });
    }

    return jsonResponse({ error: `Action không hỗ trợ: ${action}` }, 400);
  } catch (err) {
    console.error('manage-codes error:', err);
    return jsonResponse({ error: 'Lỗi máy chủ nội bộ.' }, 500);
  }
});
