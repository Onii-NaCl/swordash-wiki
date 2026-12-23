-- Swordash Wiki Web — Initial Schema (Postgres 17 / Supabase)
-- Strictly follows Supabase RLS & least-privilege rules.

create extension if not exists pgcrypto;

-- 1. Public Wiki Pages (sidebar navigation items)
create table if not exists public.wiki_pages (
  id text primary key,
  slug text not null unique,
  title text not null,
  subtitle text not null default '',
  icon text not null default 'file-text',
  nav_group text not null default 'Chung',
  sort_order integer not null default 0,
  show_category_rail boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by text not null default 'system'
);

create index if not exists idx_wiki_pages_sort on public.wiki_pages (sort_order, title);

-- 2. Public Wiki Blocks (drag-and-drop content blocks + nested tabs/accordion children)
create table if not exists public.wiki_blocks (
  id text primary key,
  page_id text not null references public.wiki_pages(id) on delete cascade,
  parent_block_id text references public.wiki_blocks(id) on delete cascade,
  tab_key text,
  type text not null check (type in (
    'nav-tiles', 'filter-bar', 'card-grid', 'data-table',
    'markdown', 'checklist', 'tabs-accordion', 'gallery',
    'compare', 'callout'
  )),
  title text not null default '',
  sort_order integer not null default 0,
  col_span smallint not null default 2 check (col_span in (1, 2)),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by text not null default 'system'
);

create index if not exists idx_wiki_blocks_page_sort on public.wiki_blocks (page_id, sort_order);
create index if not exists idx_wiki_blocks_parent on public.wiki_blocks (parent_block_id) where parent_block_id is not null;

-- 3. Public Wiki Settings (singleton row id = 1)
create table if not exists public.wiki_settings (
  id smallint primary key check (id = 1),
  site_title text not null default 'Swordash Wiki',
  site_subtitle text not null default 'Cẩm nang tự thiết kế',
  default_theme text not null default 'swordash-day',
  updated_at timestamptz not null default now(),
  updated_by text not null default 'system'
);

-- 4. Private Access Codes (NO direct client access; Edge Functions with service_role only)
create table if not exists public.wiki_access_codes (
  id uuid primary key default gen_random_uuid(),
  label text not null check (char_length(label) between 1 and 80),
  role text not null check (role in ('editor', 'admin')),
  code_salt text not null,
  code_hash text not null,
  code_hint text not null,
  note text not null default '',
  created_at timestamptz not null default now(),
  created_by text not null default 'system',
  expires_at timestamptz,
  last_used_at timestamptz,
  revoked_at timestamptz
);

create index if not exists idx_wiki_access_codes_active on public.wiki_access_codes (revoked_at, role);

-- 5. Private Audit Logs (Edge Functions only)
create table if not exists public.wiki_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_code_id uuid references public.wiki_access_codes(id) on delete set null,
  actor_label text not null,
  actor_role text not null check (actor_role in ('editor', 'admin')),
  action text not null,
  target text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_wiki_audit_logs_created on public.wiki_audit_logs (created_at desc);

-- 6. Private Rate-Limit Table for auth-code (Edge Functions only)
create table if not exists public.wiki_auth_attempts (
  ip_hash text primary key,
  fail_count integer not null default 0,
  window_start timestamptz not null default now(),
  locked_until timestamptz
);

-- Row Level Security on ALL public-schema tables
alter table public.wiki_pages enable row level security;
alter table public.wiki_blocks enable row level security;
alter table public.wiki_settings enable row level security;
alter table public.wiki_access_codes enable row level security;
alter table public.wiki_audit_logs enable row level security;
alter table public.wiki_auth_attempts enable row level security;

-- Revoke broad defaults, then grant explicit least-privilege access
revoke all on table public.wiki_pages from public, anon, authenticated;
revoke all on table public.wiki_blocks from public, anon, authenticated;
revoke all on table public.wiki_settings from public, anon, authenticated;
revoke all on table public.wiki_access_codes from public, anon, authenticated;
revoke all on table public.wiki_audit_logs from public, anon, authenticated;
revoke all on table public.wiki_auth_attempts from public, anon, authenticated;

grant select on table public.wiki_pages to anon, authenticated;
grant select on table public.wiki_blocks to anon, authenticated;
grant select on table public.wiki_settings to anon, authenticated;

-- Explicit SELECT policies using TO clause (no auth.role())
drop policy if exists "wiki_pages_public_read" on public.wiki_pages;
create policy "wiki_pages_public_read"
  on public.wiki_pages for select
  to anon, authenticated
  using (true);

drop policy if exists "wiki_blocks_public_read" on public.wiki_blocks;
create policy "wiki_blocks_public_read"
  on public.wiki_blocks for select
  to anon, authenticated
  using (true);

drop policy if exists "wiki_settings_public_read" on public.wiki_settings;
create policy "wiki_settings_public_read"
  on public.wiki_settings for select
  to anon, authenticated
  using (true);

-- Storage bucket for wiki images (public read, server-only upload/delete via Edge Function)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'wiki-images',
  'wiki-images',
  true,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "wiki_images_public_select" on storage.objects;
create policy "wiki_images_public_select"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'wiki-images');

-- Enable Realtime on public wiki content tables
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'wiki_pages'
  ) then
    alter publication supabase_realtime add table public.wiki_pages;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'wiki_blocks'
  ) then
    alter publication supabase_realtime add table public.wiki_blocks;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'wiki_settings'
  ) then
    alter publication supabase_realtime add table public.wiki_settings;
  end if;
end $$;

-- Seed singleton settings
insert into public.wiki_settings (id, site_title, site_subtitle, default_theme, updated_by)
values (1, 'Swordash Wiki', 'Cẩm nang tự thiết kế', 'swordash-day', 'system')
on conflict (id) do nothing;

-- Seed 8 customizable starter pages (empty content ready for drag-and-drop authoring)
insert into public.wiki_pages (id, slug, title, subtitle, icon, nav_group, sort_order, show_category_rail, updated_by)
values
  ('home',        'home',        'Trang chủ',    'Khung tổng quan — tự thêm ô điều hướng, ghi chú hoặc tiến độ', 'home',        'Chung',    0, false, 'system'),
  ('trang-bi',    'trang-bi',    'Trang bị',     'Tự thiết kế lưới thẻ, bảng thông số hoặc nhóm bộ đồ',          'sword',       'Dữ liệu',  1, true,  'system'),
  ('the-tco',     'the-tco',     'Thẻ T.C.O',    'Tự thiết kế danh mục thẻ kỹ năng & chỉ số',                     'layers',      'Dữ liệu',  2, true,  'system'),
  ('pet',         'pet',         'Pet',          'Tự thiết kế hồ sơ Pet & kỹ năng hỗ trợ',                        'paw-print',   'Dữ liệu',  3, false, 'system'),
  ('tho-san',     'tho-san',     'Thợ săn',      'Tự thiết kế quy tắc, vòng quay & danh sách boss',               'crosshair',   'Chế độ',   4, false, 'system'),
  ('tien-trinh',  'tien-trinh',  'Tiến trình',   'Tự thiết kế mốc cấp độ, tiềm năng & công nghệ',                 'trending-up', 'Hướng dẫn',5, false, 'system'),
  ('roi-do',      'roi-do',      'Rơi đồ',       'Tự thiết kế bản đồ, tỉ lệ rương & bảo hiểm',                    'package',     'Dữ liệu',  6, false, 'system'),
  ('build',       'build',       'Build',        'Tự thiết kế lối chơi, so sánh & lộ trình người mới',            'sliders',     'Hướng dẫn',7, false, 'system')
on conflict (id) do nothing;
