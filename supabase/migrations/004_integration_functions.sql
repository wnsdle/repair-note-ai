-- 정비웹(Management_System_Web)의 "정비노트 있음" 배지가 쓰는 조회 함수입니다.
--
-- 정비노트 AI의 repair_notes 테이블은 외부에 열지 않습니다.
-- 대신 이 함수가 전달받은 오더번호 목록에 해당하는 order_id만 돌려줍니다.
-- (오더번호를 모르면 아무것도 얻을 수 없으므로 목록을 훑을 수 없습니다.)
--
-- 적용: Supabase 대시보드 → SQL Editor 에서 실행 (여러 번 실행해도 안전)

create or replace function public.repair_note_order_ids(p_order_ids text[])
returns setof text
language sql
stable
security definer
set search_path = public
as $$
  select n.order_id
  from public.repair_notes n
  where n.order_id = any(coalesce(p_order_ids, '{}'::text[]))
    and coalesce(n.order_id, '') <> '';
$$;

revoke all on function public.repair_note_order_ids(text[]) from public;
grant execute on function public.repair_note_order_ids(text[]) to anon, authenticated;

-- 새 키(sb_secret_...) 체계에서 service_role도 실행할 수 있게 남겨 둡니다.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.repair_note_order_ids(text[]) to service_role';
  end if;
end $$;

-- 새 함수를 PostgREST(자동 API)가 바로 인식하도록 스키마 캐시를 새로 고칩니다.
notify pgrst, 'reload schema';
