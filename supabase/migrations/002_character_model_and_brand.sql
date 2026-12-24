-- Swordash Wiki Web — Migration 002: character-model block type & editable site icon

do $$
declare
  c record;
begin
  for c in
    select con.conname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public'
      and rel.relname = 'wiki_blocks'
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%type%'
  loop
    execute format('alter table public.wiki_blocks drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.wiki_blocks
  add constraint wiki_blocks_type_check check (type in (
    'nav-tiles', 'filter-bar', 'card-grid', 'data-table',
    'markdown', 'checklist', 'tabs-accordion', 'gallery',
    'compare', 'callout', 'character-model'
  ));

alter table public.wiki_settings
  add column if not exists site_icon_url text not null default './favicon.jpg';
