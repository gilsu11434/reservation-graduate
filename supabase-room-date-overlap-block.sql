-- 기존 reservation-graduate 프로젝트에 같은 호실 날짜 중복 차단을 추가합니다.
-- Supabase SQL Editor에서 이 파일 전체를 한 번 실행하세요.
-- 기존 예약 데이터는 삭제하거나 변경하지 않습니다.

begin;

create index if not exists reservations_room_start_idx
on public.reservations (room_number, start_at);

-- 선택한 호실의 모든 예약과 로그인한 본인의 다른 호실 예약을 반환합니다.
create or replace function public.get_graduate_room_blocked_slots(
  p_room_number integer,
  p_from timestamptz,
  p_to timestamptz
)
returns table (
  id uuid,
  start_at timestamptz,
  end_at timestamptz,
  effective_end_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if p_room_number is null
    or p_room_number not in (602, 603, 702, 703, 704, 705, 708) then
    raise exception '사용할 호실은 602, 603, 702, 703, 704, 705, 708호 중에서 선택할 수 있습니다.'
      using errcode = '22023';
  end if;

  return query
  select
    reservation.id,
    reservation.start_at,
    reservation.end_at,
    reservation.effective_end_at
  from public.reservations as reservation
  join public.teams as team
    on team.id = reservation.team_id
  where (
      reservation.room_number = p_room_number
      or team.leader_id = auth.uid()
    )
    and reservation.status::text <> 'cancelled'
    and reservation.start_at < p_to
    and reservation.effective_end_at > p_from
  order by reservation.start_at;
end;
$$;

revoke all on function public.get_graduate_room_blocked_slots(
  integer,
  timestamptz,
  timestamptz
) from public;

grant execute on function public.get_graduate_room_blocked_slots(
  integer,
  timestamptz,
  timestamptz
) to authenticated;

-- 동시에 신청하더라도 같은 호실에서 날짜가 겹치는 예약은 하나만 저장합니다.
-- 본인의 예약 기간은 기존처럼 호실에 관계없이 겹칠 수 없습니다.
create or replace function public.enforce_graduate_single_active_period()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_leader_id uuid;
  v_start_date date;
  v_end_date date;
begin
  if new.status::text = 'cancelled' then
    return new;
  end if;

  select team.leader_id
  into v_leader_id
  from public.teams as team
  where team.id = new.team_id;

  if v_leader_id is null then
    raise exception '예약자 정보를 확인할 수 없습니다.'
      using errcode = '42501';
  end if;

  v_start_date := (new.start_at at time zone 'Asia/Seoul')::date;
  v_end_date := (new.end_at at time zone 'Asia/Seoul')::date;

  if new.room_number is not null then
    perform pg_advisory_xact_lock(
      hashtextextended(
        'graduate-room-date-range-' || new.room_number::text,
        0
      )
    );
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(
      'graduate-user-date-range-' || v_leader_id::text,
      0
    )
  );

  if new.room_number is not null and exists (
    select 1
    from public.reservations as other_reservation
    where other_reservation.id is distinct from new.id
      and other_reservation.room_number = new.room_number
      and other_reservation.status::text <> 'cancelled'
      and (
        other_reservation.start_at at time zone 'Asia/Seoul'
      )::date <= v_end_date
      and (
        other_reservation.end_at at time zone 'Asia/Seoul'
      )::date >= v_start_date
  ) then
    raise exception '선택한 호실은 해당 기간에 이미 예약되어 있습니다. 겹치지 않는 날짜를 선택해 주세요.'
      using errcode = '23P01';
  end if;

  if exists (
    select 1
    from public.reservations as other_reservation
    join public.teams as other_team
      on other_team.id = other_reservation.team_id
    where other_reservation.id is distinct from new.id
      and other_team.leader_id = v_leader_id
      and other_reservation.status::text <> 'cancelled'
      and (
        other_reservation.start_at at time zone 'Asia/Seoul'
      )::date <= v_end_date
      and (
        other_reservation.end_at at time zone 'Asia/Seoul'
      )::date >= v_start_date
  ) then
    raise exception '본인은 호실에 관계없이 같은 기간에 하나의 예약만 신청할 수 있습니다.'
      using errcode = '23P01';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_graduate_single_active_period()
from public;

drop trigger if exists trigger_enforce_graduate_single_active_period
on public.reservations;

create trigger trigger_enforce_graduate_single_active_period
before insert or update of team_id, room_number, start_at, end_at, status
on public.reservations
for each row
execute function public.enforce_graduate_single_active_period();

commit;

select
  'same-room-date-overlap-block' as check_name,
  to_regprocedure(
    'public.get_graduate_room_blocked_slots(integer,timestamp with time zone,timestamp with time zone)'
  ) is not null as blocked_slots_function_installed,
  exists (
    select 1
    from pg_trigger
    where tgname = 'trigger_enforce_graduate_single_active_period'
      and not tgisinternal
  ) as overlap_trigger_installed;
