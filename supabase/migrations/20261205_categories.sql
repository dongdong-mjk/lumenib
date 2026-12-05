-- 노트 분류 (12/5, 정책 13 '노트 분류')
-- Supabase 대시보드 → SQL Editor → New query 에 이 파일 전체를 붙여 넣고 Run 을 한 번 눌러요. 여러 번 실행해도 괜찮아요.
-- 실행 전에도 앱은 그대로 돼요(분류는 기기와 손글씨 파일 안에만 저장). 실행하면 다음 로그인·동기화 때 기본 분류 3개가 계정에 생겨요.

-- 1) 계정마다 분류 목록. 지운 분류는 deleted = true 로 남겨 다른 기기에도 사라졌다고 알려요
create table if not exists public.categories (
  id          text        not null,
  user_id     uuid        not null references auth.users (id) on delete cascade default auth.uid(),
  name        text        not null check (char_length(name) between 1 and 40),
  sort_order  bigint      not null default 0,      -- 기본 3개 = 0·1·2, 그 뒤 = 만든 순서
  created_at  timestamptz not null default now(),
  updated_ms  bigint      not null default 0,      -- 앱에서 마지막으로 고친 시각 (밀리초, 나중에 고친 쪽이 이겨요)
  deleted     boolean     not null default false,
  primary key (user_id, id)
);

revoke all on public.categories from anon;
grant select, insert, update, delete on public.categories to authenticated;
alter table public.categories enable row level security;
drop policy if exists "categories: own rows" on public.categories;
create policy "categories: own rows" on public.categories
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- 2) 노트의 분류. 분류 줄이 지워지면 노트는 그대로, 분류만 비워요 (on delete set null)
alter table public.notes add column if not exists category_id text;
alter table public.notes drop constraint if exists notes_category_fk;
alter table public.notes add constraint notes_category_fk
  foreign key (user_id, category_id) references public.categories (user_id, id)
  on delete set null (category_id);
create index if not exists notes_category_idx on public.notes (user_id, category_id);
