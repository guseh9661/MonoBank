-- =====================================================================
--  모노뱅크 (Monopoly Electronic Banking 대체 웹 서비스) - Supabase 스키마
--  Supabase 대시보드 > SQL Editor 에 전체를 붙여 넣고 Run 하세요.
--  여러 번 실행해도 안전하도록 작성되어 있습니다(함수/정책은 교체됨).
--
--  보안 모델
--   - 모든 테이블은 누구나 "읽기"만 가능 (실시간 구독용)
--   - 쓰기는 오직 아래 RPC 함수로만 가능하며, 함수가 토큰을 검증함
--   - 토큰은 *_secrets 테이블에 저장되고 외부에서 절대 읽을 수 없음
--   - 금액은 모두 "원" 단위 정수(bigint). 1K = 1,000원, 1M = 1,000,000원
-- =====================================================================

-- ---------------------------------------------------------------------
-- 테이블
-- ---------------------------------------------------------------------
create table if not exists public.rooms (
  id                  uuid primary key default gen_random_uuid(),
  code                text not null,
  status              text not null default 'lobby'
                      check (status in ('lobby', 'choosing_banker', 'playing', 'ended')),
  start_money         bigint not null default 15000000,
  salary              bigint not null default 2000000,
  banker_id           uuid,
  auto_approve_salary boolean not null default true,
  created_at          timestamptz not null default now()
);
create unique index if not exists rooms_code_active_idx on public.rooms (code) where status <> 'ended';

create table if not exists public.room_secrets (
  room_id    uuid primary key references public.rooms (id) on delete cascade,
  host_token text not null
);

create table if not exists public.players (
  id        uuid primary key default gen_random_uuid(),
  room_id   uuid not null references public.rooms (id) on delete cascade,
  seat      int  not null check (seat between 1 and 4),
  nickname  text not null,
  color     text not null check (color in ('R', 'G', 'B', 'Y')),
  joined_at timestamptz not null default now(),
  unique (room_id, seat),
  unique (room_id, nickname),
  unique (room_id, color)
);
create index if not exists players_room_idx on public.players (room_id);

create table if not exists public.player_secrets (
  player_id uuid primary key references public.players (id) on delete cascade,
  token     text not null unique
);

-- from_player / to_player 가 null 이면 "은행 금고"
create table if not exists public.transactions (
  id           uuid primary key default gen_random_uuid(),
  room_id      uuid not null references public.rooms (id) on delete cascade,
  from_player  uuid references public.players (id) on delete cascade,
  to_player    uuid references public.players (id) on delete cascade,
  amount       bigint not null check (amount > 0),
  category     text not null default 'etc',
  memo         text,
  status       text not null default 'completed'
               check (status in ('requested', 'completed', 'rejected', 'cancelled')),
  requested_by uuid references public.players (id) on delete set null,
  resolved_by  uuid references public.players (id) on delete set null,
  group_id     uuid,
  created_at   timestamptz not null default now(),
  resolved_at  timestamptz,
  check (from_player is not null or to_player is not null),
  check (from_player is distinct from to_player)
);
create index if not exists transactions_room_idx on public.transactions (room_id, created_at);

create table if not exists public.rejoin_requests (
  id         uuid primary key default gen_random_uuid(),
  room_id    uuid not null references public.rooms (id) on delete cascade,
  player_id  uuid not null references public.players (id) on delete cascade,
  status     text not null default 'pending'
             check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  created_at timestamptz not null default now()
);
create index if not exists rejoin_room_idx on public.rejoin_requests (room_id);

create table if not exists public.rejoin_secrets (
  request_id uuid primary key references public.rejoin_requests (id) on delete cascade,
  token      text not null
);

-- ---------------------------------------------------------------------
-- RLS: 읽기만 공개, 비밀 테이블은 완전 차단
-- ---------------------------------------------------------------------
alter table public.rooms           enable row level security;
alter table public.players         enable row level security;
alter table public.transactions    enable row level security;
alter table public.rejoin_requests enable row level security;
alter table public.room_secrets    enable row level security;
alter table public.player_secrets  enable row level security;
alter table public.rejoin_secrets  enable row level security;

drop policy if exists "public read" on public.rooms;
drop policy if exists "public read" on public.players;
drop policy if exists "public read" on public.transactions;
drop policy if exists "public read" on public.rejoin_requests;
create policy "public read" on public.rooms           for select using (true);
create policy "public read" on public.players         for select using (true);
create policy "public read" on public.transactions    for select using (true);
create policy "public read" on public.rejoin_requests for select using (true);

do $$
begin
  revoke all on public.room_secrets, public.player_secrets, public.rejoin_secrets from anon, authenticated;
  revoke insert, update, delete on public.rooms, public.players, public.transactions, public.rejoin_requests from anon, authenticated;
exception when undefined_object then null;
end $$;

-- ---------------------------------------------------------------------
-- 내부 헬퍼
-- ---------------------------------------------------------------------
create or replace function public._fail(p_code text)
returns void language plpgsql as $$
begin
  raise exception '%', p_code using errcode = 'P0001';
end $$;

create or replace function public._player_by_token(p_token text)
returns public.players
language plpgsql stable security definer set search_path = public as $$
declare v public.players;
begin
  select p.* into v
    from players p join player_secrets s on s.player_id = p.id
   where s.token = p_token;
  if not found then perform _fail('INVALID_TOKEN'); end if;
  return v;
end $$;

create or replace function public._balance(p_player uuid)
returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce(sum(case when to_player = p_player then amount else -amount end), 0)::bigint
    from transactions
   where status = 'completed' and (to_player = p_player or from_player = p_player);
$$;

create or replace function public._room_for_update(p_room_id uuid)
returns public.rooms
language plpgsql security definer set search_path = public as $$
declare r public.rooms;
begin
  select * into r from rooms where id = p_room_id for update;
  if not found then perform _fail('ROOM_NOT_FOUND'); end if;
  return r;
end $$;

create or replace function public._check_amount(p_amount bigint)
returns void language plpgsql as $$
begin
  if p_amount is null or p_amount <= 0 or p_amount > 1000000000000 then
    perform _fail('INVALID_AMOUNT');
  end if;
end $$;

create or replace function public._check_host(p_room_id uuid, p_host_token text)
returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from room_secrets where room_id = p_room_id and host_token = p_host_token) then
    perform _fail('NOT_HOST');
  end if;
end $$;

create or replace function public._check_member(p_room_id uuid, p_player uuid)
returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from players where id = p_player and room_id = p_room_id) then
    perform _fail('PLAYER_NOT_FOUND');
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 방 / 로비
-- ---------------------------------------------------------------------
create or replace function public.create_room(
  p_host_token text,
  p_start_money bigint default 15000000,
  p_salary bigint default 2000000
) returns public.rooms
language plpgsql security definer set search_path = public as $$
declare
  r public.rooms;
  v_code text;
  i int := 0;
begin
  if p_host_token is null or length(p_host_token) < 20 then perform _fail('INVALID_TOKEN'); end if;
  perform _check_amount(p_start_money);
  perform _check_amount(p_salary);
  loop
    i := i + 1;
    v_code := lpad((floor(random() * 10000))::int::text, 4, '0');
    begin
      insert into rooms (code, start_money, salary)
      values (v_code, p_start_money, p_salary)
      returning * into r;
      exit;
    exception when unique_violation then
      if i > 50 then perform _fail('NO_ROOM_CODE'); end if;
    end;
  end loop;
  insert into room_secrets (room_id, host_token) values (r.id, p_host_token);
  return r;
end $$;

create or replace function public.join_room(
  p_code text, p_nickname text, p_color text, p_token text
) returns public.players
language plpgsql security definer set search_path = public as $$
declare
  r public.rooms;
  v public.players;
  v_nick text := btrim(coalesce(p_nickname, ''));
  v_count int;
  v_seat int;
begin
  if p_token is null or length(p_token) < 20 then perform _fail('INVALID_TOKEN'); end if;
  select * into r from rooms
   where code = p_code and status <> 'ended'
   order by created_at desc limit 1
   for update;
  if not found then perform _fail('ROOM_NOT_FOUND'); end if;
  if r.status <> 'lobby' then perform _fail('GAME_ALREADY_STARTED'); end if;
  if char_length(v_nick) < 1 or char_length(v_nick) > 3 then perform _fail('INVALID_NICKNAME'); end if;
  if p_color not in ('R', 'G', 'B', 'Y') then perform _fail('INVALID_COLOR'); end if;
  if exists (select 1 from players where room_id = r.id and nickname = v_nick) then perform _fail('NICKNAME_TAKEN'); end if;
  if exists (select 1 from players where room_id = r.id and color = p_color) then perform _fail('COLOR_TAKEN'); end if;
  select count(*) into v_count from players where room_id = r.id;
  if v_count >= 4 then perform _fail('ROOM_FULL'); end if;
  select min(s) into v_seat from generate_series(1, 4) s
   where s not in (select seat from players where room_id = r.id);

  insert into players (room_id, seat, nickname, color)
  values (r.id, v_seat, v_nick, p_color)
  returning * into v;
  insert into player_secrets (player_id, token) values (v.id, p_token);

  if v_count + 1 = 4 then
    update rooms set status = 'choosing_banker' where id = r.id;
  end if;
  return v;
end $$;

-- 토큰이 이 방의 유효한 플레이어인지 확인 (재접속용). 아니면 null
create or replace function public.whoami(p_room_id uuid, p_token text)
returns uuid
language sql stable security definer set search_path = public as $$
  select p.id from players p join player_secrets s on s.player_id = p.id
   where p.room_id = p_room_id and s.token = p_token;
$$;

create or replace function public.check_host(p_room_id uuid, p_host_token text)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from room_secrets where room_id = p_room_id and host_token = p_host_token);
$$;

create or replace function public.kick_player(p_room_id uuid, p_host_token text, p_player_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare r public.rooms;
begin
  perform _check_host(p_room_id, p_host_token);
  r := _room_for_update(p_room_id);
  if r.status <> 'lobby' then perform _fail('INVALID_STATE'); end if;
  delete from players where id = p_player_id and room_id = p_room_id;
end $$;

create or replace function public.set_banker(p_room_id uuid, p_host_token text, p_player_id uuid)
returns public.rooms
language plpgsql security definer set search_path = public as $$
declare
  r public.rooms;
  g uuid := gen_random_uuid();
begin
  perform _check_host(p_room_id, p_host_token);
  r := _room_for_update(p_room_id);
  perform _check_member(p_room_id, p_player_id);
  if r.status = 'choosing_banker' then
    update rooms set banker_id = p_player_id, status = 'playing' where id = r.id returning * into r;
    insert into transactions (room_id, from_player, to_player, amount, category, status, group_id, resolved_at)
    select r.id, null, p.id, r.start_money, 'start', 'completed', g, now()
      from players p where p.room_id = r.id;
  elsif r.status = 'playing' then
    update rooms set banker_id = p_player_id where id = r.id returning * into r;
  else
    perform _fail('INVALID_STATE');
  end if;
  return r;
end $$;

-- 현재 은행장이 휴대폰에서 다른 사람에게 은행장을 넘김
create or replace function public.transfer_banker(p_token text, p_player_id uuid)
returns public.rooms
language plpgsql security definer set search_path = public as $$
declare
  me public.players := _player_by_token(p_token);
  r public.rooms;
begin
  r := _room_for_update(me.room_id);
  if r.status <> 'playing' then perform _fail('INVALID_STATE'); end if;
  if r.banker_id is distinct from me.id then perform _fail('NOT_BANKER'); end if;
  perform _check_member(r.id, p_player_id);
  update rooms set banker_id = p_player_id where id = r.id returning * into r;
  return r;
end $$;

create or replace function public.end_room(p_room_id uuid, p_host_token text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  perform _check_host(p_room_id, p_host_token);
  update rooms set status = 'ended' where id = p_room_id;
end $$;

-- ---------------------------------------------------------------------
-- 거래
-- ---------------------------------------------------------------------
create or replace function public._assert_playing(p_room_id uuid)
returns public.rooms
language plpgsql stable security definer set search_path = public as $$
declare r public.rooms;
begin
  select * into r from rooms where id = p_room_id;
  if not found then perform _fail('ROOM_NOT_FOUND'); end if;
  if r.status <> 'playing' then perform _fail('INVALID_STATE'); end if;
  return r;
end $$;

-- 플레이어 -> 플레이어(또는 은행, p_to = null) 송금
create or replace function public.transfer(
  p_token text, p_to uuid, p_amount bigint, p_category text default 'etc', p_memo text default null
) returns public.transactions
language plpgsql security definer set search_path = public as $$
declare
  me public.players := _player_by_token(p_token);
  r public.rooms;
  t public.transactions;
begin
  r := _assert_playing(me.room_id);
  perform _check_amount(p_amount);
  if p_to is not null then
    perform _check_member(r.id, p_to);
    if p_to = me.id then perform _fail('INVALID_TARGET'); end if;
  end if;
  perform 1 from players where id = me.id for update;
  if _balance(me.id) < p_amount then perform _fail('INSUFFICIENT_FUNDS'); end if;
  insert into transactions (room_id, from_player, to_player, amount, category, memo, status, requested_by, resolved_by, resolved_at)
  values (r.id, me.id, p_to, p_amount, coalesce(p_category, 'etc'), p_memo, 'completed', me.id, me.id, now())
  returning * into t;
  return t;
end $$;

-- 다른 모든 플레이어에게 같은 금액 송금
create or replace function public.transfer_all(p_token text, p_amount bigint, p_category text default 'etc')
returns setof public.transactions
language plpgsql security definer set search_path = public as $$
declare
  me public.players := _player_by_token(p_token);
  r public.rooms;
  n int;
  g uuid := gen_random_uuid();
begin
  r := _assert_playing(me.room_id);
  perform _check_amount(p_amount);
  perform 1 from players where id = me.id for update;
  select count(*) into n from players where room_id = r.id and id <> me.id;
  if n = 0 then perform _fail('INVALID_TARGET'); end if;
  if _balance(me.id) < p_amount * n then perform _fail('INSUFFICIENT_FUNDS'); end if;
  return query
  insert into transactions (room_id, from_player, to_player, amount, category, status, requested_by, resolved_by, group_id, resolved_at)
  select r.id, me.id, p.id, p_amount, coalesce(p_category, 'etc'), 'completed', me.id, me.id, g, now()
    from players p where p.room_id = r.id and p.id <> me.id
  returning *;
end $$;

-- 돈 요청. p_from = null 이면 은행에 요청 (은행장이 승인)
create or replace function public.request_money(
  p_token text, p_from uuid, p_amount bigint, p_category text default 'etc', p_memo text default null
) returns public.transactions
language plpgsql security definer set search_path = public as $$
declare
  me public.players := _player_by_token(p_token);
  r public.rooms;
  t public.transactions;
  v_auto boolean := false;
begin
  r := _assert_playing(me.room_id);
  perform _check_amount(p_amount);
  if p_from is not null then
    perform _check_member(r.id, p_from);
    if p_from = me.id then perform _fail('INVALID_TARGET'); end if;
  else
    v_auto := (p_category = 'salary' and r.auto_approve_salary and p_amount = r.salary);
  end if;
  insert into transactions (room_id, from_player, to_player, amount, category, memo, status, requested_by, resolved_at)
  values (r.id, p_from, me.id, p_amount, coalesce(p_category, 'etc'), p_memo,
          case when v_auto then 'completed' else 'requested' end, me.id,
          case when v_auto then now() else null end)
  returning * into t;
  return t;
end $$;

-- 다른 모든 플레이어에게 같은 금액 요청
create or replace function public.request_all(p_token text, p_amount bigint, p_category text default 'etc')
returns setof public.transactions
language plpgsql security definer set search_path = public as $$
declare
  me public.players := _player_by_token(p_token);
  r public.rooms;
  g uuid := gen_random_uuid();
begin
  r := _assert_playing(me.room_id);
  perform _check_amount(p_amount);
  return query
  insert into transactions (room_id, from_player, to_player, amount, category, status, requested_by, group_id)
  select r.id, p.id, me.id, p_amount, coalesce(p_category, 'etc'), 'requested', me.id, g
    from players p where p.room_id = r.id and p.id <> me.id
  returning *;
end $$;

-- 요청 승인/거절. 돈을 내는 사람(또는 은행 요청이면 은행장)만 가능
create or replace function public.respond_request(p_token text, p_tx_id uuid, p_accept boolean)
returns public.transactions
language plpgsql security definer set search_path = public as $$
declare
  me public.players := _player_by_token(p_token);
  r public.rooms;
  t public.transactions;
begin
  r := _assert_playing(me.room_id);
  select * into t from transactions where id = p_tx_id and room_id = r.id for update;
  if not found then perform _fail('TX_NOT_FOUND'); end if;
  if t.status <> 'requested' then perform _fail('ALREADY_RESOLVED'); end if;
  if t.from_player is not null then
    if t.from_player <> me.id then perform _fail('NOT_ALLOWED'); end if;
  else
    if r.banker_id is distinct from me.id then perform _fail('NOT_BANKER'); end if;
  end if;

  if p_accept then
    if t.from_player is not null then
      perform 1 from players where id = t.from_player for update;
      if _balance(t.from_player) < t.amount then perform _fail('INSUFFICIENT_FUNDS'); end if;
    end if;
    update transactions set status = 'completed', resolved_by = me.id, resolved_at = now()
     where id = t.id returning * into t;
  else
    update transactions set status = 'rejected', resolved_by = me.id, resolved_at = now()
     where id = t.id returning * into t;
  end if;
  return t;
end $$;

-- 은행장: 금고에서 지급
create or replace function public.bank_pay(
  p_token text, p_to uuid, p_amount bigint, p_category text default 'etc', p_memo text default null
) returns public.transactions
language plpgsql security definer set search_path = public as $$
declare
  me public.players := _player_by_token(p_token);
  r public.rooms;
  t public.transactions;
begin
  r := _assert_playing(me.room_id);
  if r.banker_id is distinct from me.id then perform _fail('NOT_BANKER'); end if;
  perform _check_amount(p_amount);
  perform _check_member(r.id, p_to);
  insert into transactions (room_id, from_player, to_player, amount, category, memo, status, requested_by, resolved_by, resolved_at)
  values (r.id, null, p_to, p_amount, coalesce(p_category, 'etc'), p_memo, 'completed', me.id, me.id, now())
  returning * into t;
  return t;
end $$;

-- 은행장: 플레이어에게 금고로 낼 돈을 청구 (플레이어가 승인해야 출금)
create or replace function public.bank_charge(
  p_token text, p_from uuid, p_amount bigint, p_category text default 'etc', p_memo text default null
) returns public.transactions
language plpgsql security definer set search_path = public as $$
declare
  me public.players := _player_by_token(p_token);
  r public.rooms;
  t public.transactions;
begin
  r := _assert_playing(me.room_id);
  if r.banker_id is distinct from me.id then perform _fail('NOT_BANKER'); end if;
  perform _check_amount(p_amount);
  perform _check_member(r.id, p_from);
  insert into transactions (room_id, from_player, to_player, amount, category, memo, status, requested_by)
  values (r.id, p_from, null, p_amount, coalesce(p_category, 'etc'), p_memo, 'requested', me.id)
  returning * into t;
  return t;
end $$;

-- 취소: 내가 보낸 대기 중 요청은 본인이, 완료된 거래는 은행장만 취소(되돌리기) 가능
create or replace function public.cancel_transaction(p_token text, p_tx_id uuid)
returns public.transactions
language plpgsql security definer set search_path = public as $$
declare
  me public.players := _player_by_token(p_token);
  r public.rooms;
  t public.transactions;
begin
  r := _assert_playing(me.room_id);
  select * into t from transactions where id = p_tx_id and room_id = r.id for update;
  if not found then perform _fail('TX_NOT_FOUND'); end if;
  if t.status = 'requested' and (t.requested_by = me.id or r.banker_id = me.id) then
    null;
  elsif t.status = 'completed' and r.banker_id = me.id then
    null;
  else
    perform _fail('NOT_ALLOWED');
  end if;
  update transactions set status = 'cancelled', resolved_by = me.id, resolved_at = now()
   where id = t.id returning * into t;
  return t;
end $$;

create or replace function public.set_auto_approve(p_token text, p_on boolean)
returns public.rooms
language plpgsql security definer set search_path = public as $$
declare
  me public.players := _player_by_token(p_token);
  r public.rooms;
begin
  r := _room_for_update(me.room_id);
  if r.banker_id is distinct from me.id then perform _fail('NOT_BANKER'); end if;
  update rooms set auto_approve_salary = p_on where id = r.id returning * into r;
  return r;
end $$;

-- ---------------------------------------------------------------------
-- 재입장 (폰을 바꿨거나 브라우저 저장소가 지워진 경우)
-- ---------------------------------------------------------------------
create or replace function public.request_rejoin(p_room_id uuid, p_player_id uuid, p_new_token text)
returns public.rejoin_requests
language plpgsql security definer set search_path = public as $$
declare
  r public.rooms;
  q public.rejoin_requests;
begin
  if p_new_token is null or length(p_new_token) < 20 then perform _fail('INVALID_TOKEN'); end if;
  select * into r from rooms where id = p_room_id;
  if not found or r.status = 'ended' then perform _fail('ROOM_NOT_FOUND'); end if;
  perform _check_member(p_room_id, p_player_id);
  update rejoin_requests set status = 'cancelled'
   where player_id = p_player_id and status = 'pending';
  insert into rejoin_requests (room_id, player_id) values (p_room_id, p_player_id) returning * into q;
  insert into rejoin_secrets (request_id, token) values (q.id, p_new_token);
  return q;
end $$;

-- 태블릿(호스트 토큰) 또는 은행장(플레이어 토큰)이 승인
create or replace function public.respond_rejoin(
  p_request_id uuid, p_accept boolean, p_host_token text default null, p_token text default null
) returns public.rejoin_requests
language plpgsql security definer set search_path = public as $$
declare
  q public.rejoin_requests;
  r public.rooms;
  me public.players;
  v_new text;
begin
  select * into q from rejoin_requests where id = p_request_id for update;
  if not found then perform _fail('REQUEST_NOT_FOUND'); end if;
  if q.status <> 'pending' then perform _fail('ALREADY_RESOLVED'); end if;
  select * into r from rooms where id = q.room_id;
  if p_host_token is not null and exists (select 1 from room_secrets where room_id = r.id and host_token = p_host_token) then
    null;
  elsif p_token is not null then
    me := _player_by_token(p_token);
    if me.room_id <> r.id or r.banker_id is distinct from me.id then perform _fail('NOT_ALLOWED'); end if;
  else
    perform _fail('NOT_ALLOWED');
  end if;

  if p_accept then
    select token into v_new from rejoin_secrets where request_id = q.id;
    update player_secrets set token = v_new where player_id = q.player_id;
    update rejoin_requests set status = 'approved' where id = q.id returning * into q;
  else
    update rejoin_requests set status = 'rejected' where id = q.id returning * into q;
  end if;
  delete from rejoin_secrets where request_id = q.id;
  return q;
end $$;

-- ---------------------------------------------------------------------
-- 훔치기
--  플레이어 대상: 정해진 3가지 금액 중 선택, 성공 3%. 실패하면 그 금액의 1.5배를
--                 나머지 플레이어(대상 포함)에게 나눠 준다.
--  은행 대상:     성공 1% 에 2M. 실패하면 벌금 3M 을 은행에 낸다.
--  실패 시 낼 돈이 모자라면 있는 돈을 전부 내고 파산.
--  성공 여부는 서버의 random() 으로만 정한다 (_steal 은 외부 호출 불가, 테스트용).
-- ---------------------------------------------------------------------
alter table public.players add column if not exists bankrupt boolean not null default false;

create or replace function public._steal(p_me uuid, p_target uuid, p_amount bigint, p_success boolean)
returns json
language plpgsql security definer set search_path = public as $$
declare
  me public.players;
  r public.rooms;
  g uuid := gen_random_uuid();
  v_bal bigint;
  v_fine bigint;
  v_pay bigint;
  v_take bigint;
  v_n int;
  v_share bigint;
  v_rest bigint;
  v_bankrupt boolean := false;
  p record;
  i int := 0;
begin
  select * into me from players where id = p_me for update;
  r := _assert_playing(me.room_id);
  if me.bankrupt then perform _fail('BANKRUPT'); end if;
  v_bal := _balance(me.id);

  if p_target is null then
    -- 은행
    if p_success then
      insert into transactions (room_id, from_player, to_player, amount, category, memo, status, requested_by, resolved_by, resolved_at, group_id)
      values (r.id, null, me.id, 2000000, 'steal', '은행 털기 성공', 'completed', me.id, me.id, now(), g);
      return json_build_object('success', true, 'target', null, 'amount', 2000000, 'paid', 0, 'bankrupt', false);
    end if;
    v_fine := 3000000;
    v_pay := least(v_fine, v_bal);
    v_bankrupt := v_bal < v_fine;
    if v_pay > 0 then
      insert into transactions (room_id, from_player, to_player, amount, category, memo, status, requested_by, resolved_by, resolved_at, group_id)
      values (r.id, me.id, null, v_pay, 'steal_fine', '은행 털기 벌금', 'completed', me.id, me.id, now(), g);
    end if;
  else
    -- 플레이어
    perform _check_member(r.id, p_target);
    if p_target = me.id then perform _fail('INVALID_TARGET'); end if;
    if p_amount is null or p_amount not in (500000, 1000000, 2000000) then perform _fail('INVALID_AMOUNT'); end if;
    perform 1 from players where id = p_target for update;
    if p_success then
      v_take := least(p_amount, _balance(p_target));
      if v_take > 0 then
        insert into transactions (room_id, from_player, to_player, amount, category, memo, status, requested_by, resolved_by, resolved_at, group_id)
        values (r.id, p_target, me.id, v_take, 'steal', '훔치기 성공', 'completed', me.id, me.id, now(), g);
      end if;
      return json_build_object('success', true, 'target', p_target, 'amount', v_take, 'paid', 0, 'bankrupt', false);
    end if;
    v_fine := p_amount * 3 / 2;
    v_pay := least(v_fine, v_bal);
    v_bankrupt := v_bal < v_fine;
    select count(*) into v_n from players where room_id = r.id and id <> me.id;
    if v_n > 0 and v_pay > 0 then
      v_share := v_pay / v_n;
      v_rest := v_pay - v_share * v_n;
      for p in select id from players where room_id = r.id and id <> me.id order by seat loop
        i := i + 1;
        -- 나누어 떨어지지 않는 나머지는 첫 사람에게
        v_take := v_share;
        if i = 1 then v_take := v_take + v_rest; end if;
        if v_take > 0 then
          insert into transactions (room_id, from_player, to_player, amount, category, memo, status, requested_by, resolved_by, resolved_at, group_id)
          values (r.id, me.id, p.id, v_take, 'steal_fine', '훔치기 실패 배상', 'completed', me.id, me.id, now(), g);
        end if;
      end loop;
    end if;
  end if;

  if v_bankrupt then update players set bankrupt = true where id = me.id; end if;
  return json_build_object('success', false, 'target', p_target, 'amount', v_fine, 'paid', v_pay, 'bankrupt', v_bankrupt);
end $$;

-- p_target = null 이면 은행
create or replace function public.steal(p_token text, p_target uuid default null, p_amount bigint default null)
returns json
language plpgsql security definer set search_path = public as $$
declare
  me public.players := _player_by_token(p_token);
begin
  return _steal(me.id, p_target, p_amount, random() < case when p_target is null then 0.01 else 0.03 end);
end $$;

-- ---------------------------------------------------------------------
-- 정리: 3일 지난 방 삭제 (pg_cron 사용 시 아래 주석 참고)
-- ---------------------------------------------------------------------
create or replace function public.cleanup_old_rooms()
returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from rooms where created_at < now() - interval '3 days';
  get diagnostics n = row_count;
  return n;
end $$;
-- select cron.schedule('monobank-cleanup', '0 4 * * *', 'select public.cleanup_old_rooms()');

-- ---------------------------------------------------------------------
-- 권한: 내부 헬퍼와 정리 함수는 외부(API)에서 호출 불가
-- ---------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array[
    'public._fail(text)', 'public._player_by_token(text)', 'public._balance(uuid)',
    'public._room_for_update(uuid)', 'public._check_amount(bigint)', 'public._check_host(uuid,text)',
    'public._check_member(uuid,uuid)', 'public._assert_playing(uuid)', 'public.cleanup_old_rooms()',
    'public._steal(uuid,uuid,bigint,boolean)'
  ] loop
    execute format('revoke execute on function %s from public', f);
    begin
      execute format('revoke execute on function %s from anon, authenticated', f);
    exception when undefined_object then null;
    end;
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- API 권한: 읽기 전용 테이블 + 공개 RPC 함수
-- (새 Supabase 프로젝트에서 테이블 자동 노출이 꺼져 있어도 동작하도록 명시)
-- ---------------------------------------------------------------------
do $$
declare f text;
begin
  grant usage on schema public to anon, authenticated;
  grant select on public.rooms, public.players, public.transactions, public.rejoin_requests to anon, authenticated;
  foreach f in array array[
    'public.create_room(text,bigint,bigint)', 'public.join_room(text,text,text,text)', 'public.whoami(uuid,text)',
    'public.check_host(uuid,text)', 'public.kick_player(uuid,text,uuid)', 'public.set_banker(uuid,text,uuid)',
    'public.transfer_banker(text,uuid)', 'public.end_room(uuid,text)',
    'public.transfer(text,uuid,bigint,text,text)', 'public.transfer_all(text,bigint,text)',
    'public.request_money(text,uuid,bigint,text,text)', 'public.request_all(text,bigint,text)',
    'public.respond_request(text,uuid,boolean)', 'public.bank_pay(text,uuid,bigint,text,text)',
    'public.bank_charge(text,uuid,bigint,text,text)', 'public.cancel_transaction(text,uuid)',
    'public.set_auto_approve(text,boolean)', 'public.request_rejoin(uuid,uuid,text)',
    'public.respond_rejoin(uuid,boolean,text,text)', 'public.steal(text,uuid,bigint)'
  ] loop
    execute format('grant execute on function %s to anon, authenticated', f);
  end loop;
exception when undefined_object then raise notice 'anon/authenticated 역할이 없습니다 (Supabase 외 환경)';
end $$;

-- ---------------------------------------------------------------------
-- 실시간(Realtime) 구독 대상 등록
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['rooms', 'players', 'transactions', 'rejoin_requests'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception
      when duplicate_object then null;
      when undefined_object then raise notice 'supabase_realtime publication 이 없습니다 (Supabase 외 환경)';
    end;
  end loop;
end $$;
