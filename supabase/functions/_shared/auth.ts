import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2';

export const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-wiki-token',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

export function getAdminClient(): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function getSigningSecret(): string {
  const custom = Deno.env.get('TOKEN_SIGNING_SECRET');
  if (custom && custom.length >= 16) return custom;
  const fallback = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!fallback) throw new Error('Missing signing secret');
  return fallback;
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function randomHex(byteLen = 16): string {
  const arr = new Uint8Array(byteLen);
  crypto.getRandomValues(arr);
  return bytesToHex(arr);
}

export async function hashAccessCode(code: string, saltHex: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: hexToBytes(saltHex),
      iterations: 100000,
      hash: 'SHA-256',
    },
    key,
    256,
  );
  return bytesToHex(new Uint8Array(bits));
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return bytesToHex(new Uint8Array(digest));
}

function base64UrlEncode(input: Uint8Array): string {
  let bin = '';
  for (const b of input) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecode(str: string): Uint8Array {
  const norm = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(norm);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function hmacSign(data: string): Promise<string> {
  const secret = getSigningSecret();
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data));
  return base64UrlEncode(new Uint8Array(sig));
}

export interface SessionPayload {
  cid: string;
  label: string;
  role: 'editor' | 'admin';
  exp: number;
}

export async function createSessionToken(payload: Omit<SessionPayload, 'exp'>, ttlDays = 7): Promise<{ token: string; expiresAt: string }> {
  const exp = Math.floor(Date.now() / 1000) + ttlDays * 86400;
  const full: SessionPayload = { ...payload, exp };
  const body = base64UrlEncode(new TextEncoder().encode(JSON.stringify(full)));
  const sig = await hmacSign(body);
  return {
    token: `${body}.${sig}`,
    expiresAt: new Date(exp * 1000).toISOString(),
  };
}

export async function verifySessionToken(token: string | null): Promise<SessionPayload | null> {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = await hmacSign(body);
  if (expected.length !== sig.length) return null;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  if (diff !== 0) return null;
  try {
    const json = new TextDecoder().decode(base64UrlDecode(body));
    const parsed = JSON.parse(json) as SessionPayload;
    if (!parsed.cid || !parsed.role || !parsed.exp) return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function requireActor(
  req: Request,
  admin: SupabaseClient,
  allowedRoles: Array<'editor' | 'admin'>,
): Promise<{ actor: { id: string; label: string; role: 'editor' | 'admin' } } | { error: Response }> {
  const rawToken = req.headers.get('x-wiki-token');
  const payload = await verifySessionToken(rawToken);
  if (!payload) {
    return { error: jsonResponse({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' }, 401) };
  }
  const { data: row, error } = await admin
    .from('wiki_access_codes')
    .select('id, label, role, revoked_at, expires_at')
    .eq('id', payload.cid)
    .maybeSingle();

  if (error || !row) {
    return { error: jsonResponse({ error: 'Mã truy cập không còn tồn tại.' }, 401) };
  }
  if (row.revoked_at) {
    return { error: jsonResponse({ error: 'Mã truy cập này đã bị thu hồi.' }, 401) };
  }
  if (row.expires_at && new Date(row.expires_at).getTime() <= Date.now()) {
    return { error: jsonResponse({ error: 'Mã truy cập này đã hết hạn.' }, 401) };
  }
  const role = row.role as 'editor' | 'admin';
  if (!allowedRoles.includes(role)) {
    return { error: jsonResponse({ error: 'Bạn không có quyền thực hiện thao tác này.' }, 403) };
  }
  return { actor: { id: row.id as string, label: row.label as string, role } };
}

export async function writeAuditLog(
  admin: SupabaseClient,
  actor: { id: string; label: string; role: 'editor' | 'admin' },
  action: string,
  target: string,
): Promise<void> {
  await admin.from('wiki_audit_logs').insert({
    actor_code_id: actor.id,
    actor_label: actor.label,
    actor_role: actor.role,
    action,
    target: target.slice(0, 180),
  });
}
