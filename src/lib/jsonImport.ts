import type { CardGridItem, GalleryItem } from '../types/wiki';
import { genId } from './storage';

/**
 * Parse an uploaded JSON file into CardGridItem[] cleanly.
 * Accepts:
 *   - CardGridItem[]
 *   - { items: CardGridItem[] } (export format from wiki_json_export/*.json and BulkEditor)
 *   - single CardGridItem object (from "Tải Item JSON")
 */
export function parseCardItemsJson(rawText: string): CardGridItem[] {
  const parsed = JSON.parse(rawText) as unknown;
  let arr: unknown[] = [];
  if (Array.isArray(parsed)) {
    arr = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.items)) {
      arr = obj.items;
    } else if (typeof obj.title === 'string' || typeof obj.imageUrl === 'string' || typeof obj.url === 'string') {
      arr = [obj];
    }
  }
  const out: CardGridItem[] = [];
  for (const raw of arr) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const img = String(r.imageUrl ?? r.url ?? '').trim();
    const title = String(r.title ?? r.caption ?? '').trim() || 'Mục mới';
    out.push({
      id: String(r.id ?? '').trim() || genId('itm'),
      title,
      subtitle: String(r.subtitle ?? ''),
      icon: String(r.icon ?? 'sword'),
      imageUrl: img || undefined,
      badge: r.badge ? String(r.badge) : undefined,
      badgeTone: r.badgeTone as CardGridItem['badgeTone'],
      tags: Array.isArray(r.tags) ? r.tags.map((t) => String(t)).filter(Boolean) : [],
      category: r.category ? String(r.category) : undefined,
      setName: r.setName ? String(r.setName) : undefined,
      rarity: r.rarity ? String(r.rarity) : undefined,
      source: r.source ? String(r.source) : undefined,
      description: String(r.description ?? ''),
      notes: r.notes ? String(r.notes) : undefined,
      stats: Array.isArray(r.stats) ? (r.stats as CardGridItem['stats']) : [],
      variants: Array.isArray(r.variants) ? (r.variants as CardGridItem['variants']) : undefined,
      customFields: r.customFields && typeof r.customFields === 'object' ? (r.customFields as Record<string, string>) : undefined,
      extraBlocks: Array.isArray(r.extraBlocks) ? (r.extraBlocks as CardGridItem['extraBlocks']) : undefined,
      linkUrl: r.linkUrl ? String(r.linkUrl) : undefined,
      trackable: r.trackable !== false,
    });
  }
  return out;
}

export function mergeCardItems(
  existing: CardGridItem[],
  incoming: CardGridItem[],
): { merged: CardGridItem[]; added: number; skipped: number } {
  const seenIds = new Set(existing.map((x) => x.id));
  const seenUrlTitle = new Set(
    existing
      .map((x) => {
        const u = (x.imageUrl ?? '').trim();
        return u ? `${u}\0${x.title.trim().toLowerCase()}` : '';
      })
      .filter(Boolean),
  );
  const merged = [...existing];
  let added = 0;
  let skipped = 0;
  for (const it of incoming) {
    const url = (it.imageUrl ?? '').trim();
    const key = url ? `${url}\0${it.title.trim().toLowerCase()}` : '';
    if (seenIds.has(it.id) || (key && seenUrlTitle.has(key))) {
      skipped++;
      continue;
    }
    seenIds.add(it.id);
    if (key) seenUrlTitle.add(key);
    merged.push(it);
    added++;
  }
  return { merged, added, skipped };
}

/**
 * Parse an uploaded JSON file into GalleryItem[] (accepts GalleryItem[], { items }, or CardGridItem[]).
 */
export function parseGalleryItemsJson(rawText: string): GalleryItem[] {
  const parsed = JSON.parse(rawText) as unknown;
  let arr: unknown[] = [];
  if (Array.isArray(parsed)) {
    arr = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.items)) arr = obj.items;
    else if (typeof obj.url === 'string' || typeof obj.imageUrl === 'string') arr = [obj];
  }
  const out: GalleryItem[] = [];
  for (const raw of arr) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const url = String(r.url ?? r.imageUrl ?? '').trim();
    if (!url) continue;
    out.push({
      id: String(r.id ?? '').trim() || genId('img'),
      url,
      storagePath: r.storagePath ? String(r.storagePath) : undefined,
      caption: String(r.caption ?? r.title ?? ''),
    });
  }
  return out;
}

export function mergeGalleryItems(
  existing: GalleryItem[],
  incoming: GalleryItem[],
): { merged: GalleryItem[]; added: number; skipped: number } {
  const seenUrls = new Set(existing.map((x) => x.url.trim()).filter(Boolean));
  const merged = [...existing];
  let added = 0;
  let skipped = 0;
  for (const it of incoming) {
    if (seenUrls.has(it.url.trim())) {
      skipped++;
      continue;
    }
    seenUrls.add(it.url.trim());
    merged.push(it);
    added++;
  }
  return { merged, added, skipped };
}
