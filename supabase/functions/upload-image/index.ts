import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import {
  corsHeaders,
  getAdminClient,
  jsonResponse,
  requireActor,
  writeAuditLog,
} from '../_shared/auth.ts';

const MAX_BYTES = 5 * 1024 * 1024;

function detectImageType(bytes: Uint8Array): { mime: string; ext: string } | null {
  if (bytes.length < 12) return null;
  // PNG
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return { mime: 'image/png', ext: 'png' };
  }
  // JPEG
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }
  // GIF
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
    return { mime: 'image/gif', ext: 'gif' };
  }
  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return { mime: 'image/webp', ext: 'webp' };
  }
  return null;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);

  try {
    const admin = getAdminClient();
    const check = await requireActor(req, admin, ['editor', 'admin']);
    if ('error' in check) return check.error;
    const { actor } = check;

    const contentType = req.headers.get('content-type') ?? '';
    if (contentType.includes('application/json')) {
      const body = await req.json().catch(() => ({}));
      if (body?.action === 'delete' && typeof body.path === 'string') {
        const cleanPath = body.path.replace(/^\/+/, '');
        if (!cleanPath || cleanPath.includes('..')) {
          return jsonResponse({ error: 'Đường dẫn ảnh không hợp lệ.' }, 400);
        }
        const { error } = await admin.storage.from('wiki-images').remove([cleanPath]);
        if (error) return jsonResponse({ error: error.message }, 400);
        await writeAuditLog(admin, actor, 'image.delete', cleanPath);
        return jsonResponse({ ok: true });
      }
      return jsonResponse({ error: 'Yêu cầu không hợp lệ.' }, 400);
    }

    const form = await req.formData();
    const file = form.get('file');
    if (!(file instanceof File)) {
      return jsonResponse({ error: 'Không tìm thấy file ảnh tải lên.' }, 400);
    }
    if (file.size === 0 || file.size > MAX_BYTES) {
      return jsonResponse({ error: 'Kích thước ảnh phải nhỏ hơn 5 MB.' }, 400);
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const detected = detectImageType(bytes);
    if (!detected) {
      return jsonResponse({ error: 'Định dạng ảnh không hợp lệ (chỉ hỗ trợ PNG, JPEG, WebP, GIF).' }, 400);
    }

    const storagePath = `uploads/${crypto.randomUUID()}.${detected.ext}`;
    const { error } = await admin.storage.from('wiki-images').upload(storagePath, bytes, {
      contentType: detected.mime,
      upsert: false,
    });
    if (error) return jsonResponse({ error: error.message }, 400);

    const { data: pub } = admin.storage.from('wiki-images').getPublicUrl(storagePath);
    await writeAuditLog(admin, actor, 'image.upload', storagePath);
    return jsonResponse({ ok: true, path: storagePath, url: pub.publicUrl });
  } catch (err) {
    console.error('upload-image error:', err);
    return jsonResponse({ error: 'Lỗi tải ảnh.' }, 500);
  }
});
