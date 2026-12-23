import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import {
  corsHeaders,
  constantTimeEqualHex,
  createSessionToken,
  getAdminClient,
  hashAccessCode,
  jsonResponse,
  requireActor,
  sha256Hex,
  writeAuditLog,
} from '../_shared/auth.ts';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);

  try {
    const admin = getAdminClient();
    const body = await req.json().catch(() => ({}));

    // Optional session check action
    if (body?.action === 'verify') {
      const check = await requireActor(req, admin, ['editor', 'admin']);
      if ('error' in check) return check.error;
      return jsonResponse({ ok: true, actor: check.actor });
    }

    const code = typeof body?.code === 'string' ? body.code.trim() : '';
    if (code.length < 4 || code.length > 128) {
      return jsonResponse({ error: 'Mã truy cập không hợp lệ.' }, 400);
    }

    // Simple IP rate-limit: max 10 failed tries per 10 minutes -> lock 10 minutes
    const ip =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('cf-connecting-ip') ||
      'unknown';
    const ipHash = await sha256Hex(`sw-wiki:${ip}`);
    const now = Date.now();

    const { data: attempt } = await admin
      .from('wiki_auth_attempts')
      .select('fail_count, window_start, locked_until')
      .eq('ip_hash', ipHash)
      .maybeSingle();

    if (attempt?.locked_until && new Date(attempt.locked_until).getTime() > now) {
      return jsonResponse({ error: 'Bạn nhập sai quá nhiều lần. Vui lòng thử lại sau ít phút.' }, 429);
    }

    const { data: codes, error } = await admin
      .from('wiki_access_codes')
      .select('id, label, role, code_salt, code_hash, expires_at, revoked_at')
      .is('revoked_at', null);

    if (error) return jsonResponse({ error: 'Lỗi kiểm tra mã.' }, 500);

    let matched: { id: string; label: string; role: 'editor' | 'admin' } | null = null;
    for (const row of codes ?? []) {
      if (row.expires_at && new Date(row.expires_at).getTime() <= now) continue;
      const computed = await hashAccessCode(code, row.code_salt);
      if (constantTimeEqualHex(computed, row.code_hash)) {
        matched = { id: row.id, label: row.label, role: row.role as 'editor' | 'admin' };
        break;
      }
    }

    if (!matched) {
      const windowFresh =
        attempt?.window_start && now - new Date(attempt.window_start).getTime() < 10 * 60 * 1000;
      const nextCount = windowFresh ? (attempt?.fail_count ?? 0) + 1 : 1;
      await admin.from('wiki_auth_attempts').upsert({
        ip_hash: ipHash,
        fail_count: nextCount,
        window_start: windowFresh ? attempt.window_start : new Date(now).toISOString(),
        locked_until: nextCount >= 10 ? new Date(now + 10 * 60 * 1000).toISOString() : null,
      });
      return jsonResponse({ error: 'Mã truy cập không đúng hoặc đã bị thu hồi.' }, 401);
    }

    // Reset rate limit & record last_used_at
    await admin.from('wiki_auth_attempts').delete().eq('ip_hash', ipHash);
    await admin
      .from('wiki_access_codes')
      .update({ last_used_at: new Date(now).toISOString() })
      .eq('id', matched.id);

    const { token, expiresAt } = await createSessionToken({
      cid: matched.id,
      label: matched.label,
      role: matched.role,
    });

    await writeAuditLog(admin, matched, 'auth.login', matched.label);

    return jsonResponse({
      token,
      expiresAt,
      actor: matched,
    });
  } catch (err) {
    console.error('auth-code error:', err);
    return jsonResponse({ error: 'Lỗi máy chủ nội bộ.' }, 500);
  }
});
