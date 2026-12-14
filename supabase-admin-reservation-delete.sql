-- 관리자 전용 예약 완전 삭제 기능
-- 예약 삭제 시 외래키의 ON DELETE CASCADE에 따라 참여자, 연장 신청,
-- 날짜별 퇴실 기록과 이용확인서 데이터도 함께 삭제됩니다.
-- Storage의 이용확인서 파일은 관리자 화면에서 RPC 호출 전에 삭제합니다.

begin;

create or replace function public.admin_delete_reservation(
  p_reservation_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception '로그인이 필요합니다.'
      using errcode = '42501';
  end if;

  if not public.is_admin() then
    raise exception '관리자만 예약을 완전히 삭제할 수 있습니다.'
      using errcode = '42501';
  end if;

  if p_reservation_id is null then
    raise exception '삭제할 예약을 선택해 주세요.'
      using errcode = '22023';
  end if;

  delete from public.reservations
  where id = p_reservation_id;

  if not found then
    raise exception '삭제할 예약을 찾을 수 없습니다.'
      using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.admin_delete_reservation(uuid)
from public;

grant execute on function public.admin_delete_reservation(uuid)
to authenticated;

commit;

notify pgrst, 'reload schema';

select
  'function:admin_delete_reservation' as check_name,
  to_regprocedure(
    'public.admin_delete_reservation(uuid)'
  ) is not null as installed;
