-- 테스터 무료 (12/9 민정님)
-- Supabase 대시보드 → SQL Editor → New query 에 이 파일 전체를 붙여 넣고 Run 을 한 번 눌러요. 여러 번 실행해도 괜찮아요.
--
-- 누가 테스터인가: 출시 기준일 전에 만든 계정이고, 출시 기준일 전에 서버에 올라온(지우지 않은) 노트가 4개 이상인 사람.
-- 출시 뒤 앱이 claim_tester() 를 부르면 서버가 판단해서 testers 표에 적어요. 앱(사용자)은 이 표를 읽기만 하고 직접 쓸 수 없어요.
-- 출시일이 정해지면 맨 아래 '출시일 넣기'의 날짜를 바꿔서 그 한 줄만 다시 실행해요.

-- 1) 노트가 서버에 처음 올라온 시각은 서버가 정해요 (앱이 옛날 시각을 적어 보내도 무시)
create or replace function public.notes_keep_created_at() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then new.created_at := now();
  else new.created_at := old.created_at;
  end if;
  return new;
end $$;
drop trigger if exists notes_keep_created_at on public.notes;
create trigger notes_keep_created_at before insert or update on public.notes
  for each row execute function public.notes_keep_created_at();

-- 2) 출시 기준일 (한 줄만 있는 표). 비어 있으면 아무도 테스터로 정하지 않아요
create table if not exists public.tester_settings (
  id           int  primary key default 1 check (id = 1),
  launch_date  date,               -- 출시 기준일 (한국 시간 0시)
  min_notes    int  not null default 4
);
insert into public.tester_settings (id) values (1) on conflict (id) do nothing;
alter table public.tester_settings enable row level security;
revoke all on public.tester_settings from anon, authenticated;

-- 3) 테스터 명단: 본인 줄 읽기만 돼요 (쓰기·고치기·지우기 정책 없음 = 앱에서는 못 바꿔요)
create table if not exists public.testers (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  free_until  date not null,        -- 이 날 0시(한국 시간)에 무료가 끝나요 = 출시 기준일 + 1년
  decided_at  timestamptz not null default now()
);
alter table public.testers enable row level security;
drop policy if exists "testers: own read" on public.testers;
create policy "testers: own read" on public.testers for select using (user_id = auth.uid());
revoke insert, update, delete on public.testers from anon, authenticated;

-- 4) 앱이 출시 뒤 부르는 판단 함수. 테스터면 그 줄을, 아니면 null 을 돌려줘요
create or replace function public.claim_tester() returns public.testers
language plpgsql security definer set search_path = public, auth as $$
declare
  uid uuid := auth.uid();
  s   public.tester_settings;
  t0  timestamptz;
  n   int;
  r   public.testers;
begin
  if uid is null then return null; end if;
  select * into r from public.testers where user_id = uid;
  if found then return r; end if;                                  -- 한 번 정해지면 그대로 (노트를 지워도)
  select * into s from public.tester_settings where id = 1;
  if s.launch_date is null then return null; end if;
  t0 := s.launch_date::timestamp at time zone 'Asia/Seoul';
  if now() < t0 then return null; end if;                          -- 출시 전에는 판단하지 않아요
  if (select created_at from auth.users where id = uid) >= t0 then return null; end if;
  select count(*) into n from public.notes where user_id = uid and not deleted and created_at < t0;
  if n < s.min_notes then return null; end if;
  insert into public.testers (user_id, free_until) values (uid, (s.launch_date + interval '1 year')::date)
    on conflict (user_id) do nothing;
  select * into r from public.testers where user_id = uid;
  return r;
end $$;
revoke all on function public.claim_tester() from public, anon;
grant execute on function public.claim_tester() to authenticated;

-- 5) 민정님이 보는 용도: 출시 전 노트 수 (Table Editor → views). 4개 이상이 출시 뒤 테스터가 될 사람이에요
--    (출시일을 넣기 전에는 지금까지의 노트 수예요)
create or replace view public.tester_candidates with (security_invoker = true) as
  select u.id as user_id, u.email, u.created_at as joined,
         count(n.*) filter (where not n.deleted and n.created_at < coalesce((select launch_date::timestamp at time zone 'Asia/Seoul' from public.tester_settings where id = 1), now())) as notes_before_launch,
         t.free_until
  from auth.users u
  left join public.notes n on n.user_id = u.id
  left join public.testers t on t.user_id = u.id
  group by u.id, u.email, u.created_at, t.free_until;
revoke all on public.tester_candidates from anon, authenticated;

-- 출시일 넣기 (출시일이 정해지면 날짜만 바꿔서 이 한 줄을 실행해요. 앱 config.js 의 LAUNCH_DATE 와 같게)
-- update public.tester_settings set launch_date = '2027-01-01' where id = 1;
