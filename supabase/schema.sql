-- =====================================================================
--  「문인 줄 알았는데」 전시 동기화 — Supabase 설정 SQL
--  Supabase 대시보드 → SQL Editor 에 통째로 붙여 넣고 실행하세요. (여러 번 실행해도 안전)
--
--  권한 모델
--    · 방 이름(room)은 '식별자'일 뿐 비밀번호가 아닙니다. 누구나 방 이름을 알면 '읽을' 수 있습니다.
--    · '쓰기'(실시간 전송·상태 저장)는 public.room_admins 에 등록된 로그인 사용자만 가능합니다.
--    · 공개 사이트 방문자는 anon 키로 읽기만 되고, 쓰기 시도는 RLS 가 거부합니다.
--
--  ⚠ 이 SQL 은 Supabase 문서의 Realtime Authorization 방식을 따라 작성했지만,
--    작성 환경에서 실제 프로젝트로 실행해 보지는 못했습니다. README 의 '확인 체크리스트'로 꼭 검증하세요.
-- =====================================================================

-- 1) 테이블 ------------------------------------------------------------
create table if not exists public.room_admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create table if not exists public.room_state (
  room       text primary key check (room ~ '^[A-Za-z0-9_-]{1,40}$'),
  state      jsonb       not null check (pg_column_size(state) < 1000000),   -- 1MB 미만
  rev        bigint      not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.room_admins enable row level security;
alter table public.room_state  enable row level security;

-- 2) room_admins: 로그인한 사용자는 '자기 행'만 읽을 수 있음 (조작 화면이 권한 여부를 확인하는 용도)
--    insert/update/delete 정책이 없으므로 SQL Editor(서비스 권한)에서만 관리자를 추가·삭제할 수 있습니다.
drop policy if exists "admins read own row" on public.room_admins;
create policy "admins read own row" on public.room_admins
  for select to authenticated
  using (user_id = (select auth.uid()));

-- 3) room_state: 읽기는 누구나, 쓰기는 관리자만 ---------------------------
drop policy if exists "anyone reads room_state" on public.room_state;
create policy "anyone reads room_state" on public.room_state
  for select to anon, authenticated
  using (true);

drop policy if exists "admins insert room_state" on public.room_state;
create policy "admins insert room_state" on public.room_state
  for insert to authenticated
  with check (exists (select 1 from public.room_admins a where a.user_id = (select auth.uid())));

drop policy if exists "admins update room_state" on public.room_state;
create policy "admins update room_state" on public.room_state
  for update to authenticated
  using      (exists (select 1 from public.room_admins a where a.user_id = (select auth.uid())))
  with check (exists (select 1 from public.room_admins a where a.user_id = (select auth.uid())));
-- delete 정책 없음 → 아무도 행을 지울 수 없음 (필요하면 SQL Editor 에서)

-- 4) Realtime Authorization (private Broadcast 채널 'room:<방이름>') -----------
--    클라이언트는 channel('room:exhibition', { config: { private: true } }) 로 접속합니다.
drop policy if exists "everyone receives room broadcasts" on realtime.messages;
create policy "everyone receives room broadcasts" on realtime.messages
  for select to anon, authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and (select realtime.topic()) like 'room:%'
  );

drop policy if exists "admins send room broadcasts" on realtime.messages;
create policy "admins send room broadcasts" on realtime.messages
  for insert to authenticated
  with check (
    realtime.messages.extension = 'broadcast'
    and (select realtime.topic()) like 'room:%'
    and exists (select 1 from public.room_admins a where a.user_id = (select auth.uid()))
  );

-- 5) 관리자 등록 ---------------------------------------------------------
--    (a) Authentication → Users → Add user 로 이메일/비밀번호 계정을 만든 뒤
--    (b) 아래의 이메일을 바꿔서 실행하세요.
--
-- insert into public.room_admins (user_id)
-- select id from auth.users where email = 'operator@example.com'
-- on conflict do nothing;

-- 6) 대시보드에서 직접 해야 하는 설정 (SQL 로는 안 됨) ------------------------
--    · Authentication → Sign In / Providers → "Allow new users to sign up" 끄기  (낯선 사람이 계정을 못 만들게)
--    · Realtime → Settings → "Allow public access" 끄기  (private 채널에 RLS 가 적용되도록)
--    · Project Settings → API → anon public 키와 Project URL 만 js/config.js 에 넣기 (service_role 키는 절대 넣지 않음)
