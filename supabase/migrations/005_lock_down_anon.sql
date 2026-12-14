-- 정비노트 AI 데이터베이스를 공개 키(anon)에서 잠급니다.
--
-- 왜 필요한가: 지금은 anon 키(원래 브라우저에 공개되는 키)로 repair_notes 47건이
-- 실제로 조회됩니다. 키가 공개 저장소에 커밋되어 있어 누구나 고객·차량·정비 내용을
-- 읽을 수 있는 상태입니다.
--
-- 앱은 화면이 아니라 Vercel 서버에서 service_role 키로 DB에 접근하므로
-- 이 SQL을 실행해도 정비노트 AI 화면은 그대로 동작합니다.
-- (정비웹의 "정비노트 있음" 배지는 004_integration_functions.sql 의 함수를 씁니다.)
--
-- 적용 순서: 004_integration_functions.sql 실행 후에 이 파일을 실행합니다.
-- 여러 번 실행해도 안전합니다.

begin;

alter table public.repair_notes enable row level security;
alter table public.repair_note_photos enable row level security;

-- 기존의 anon 허용 정책(있다면)을 모두 제거합니다. 정책이 없으면 기본이 "거부"입니다.
do $$
declare
  target_table text;
  policy_name text;
  policy_rows text[];
begin
  for target_table in
    select distinct tablename from pg_policies
    where schemaname = 'public'
      and tablename in ('repair_notes', 'repair_note_photos')
  loop
    select coalesce(array_agg(policyname), '{}'::text[]) into policy_rows
    from pg_policies
    where schemaname = 'public' and tablename = target_table;

    foreach policy_name in array policy_rows loop
      execute format('drop policy %I on public.%I', policy_name, target_table);
    end loop;
  end loop;
end $$;

-- 테이블 권한도 anon/authenticated 에서 회수합니다 (정책과 별개의 2차 방어).
revoke all on table public.repair_notes from anon, authenticated;
revoke all on table public.repair_note_photos from anon, authenticated;
grant all on table public.repair_notes to service_role;
grant all on table public.repair_note_photos to service_role;

-- 의미 검색 함수도 anon 에서는 호출할 수 없게 합니다.
do $$
declare
  fn record;
begin
  for fn in
    select p.oid::regprocedure as signature
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'match_repair_notes'
  loop
    execute format('revoke all on function %s from anon, authenticated', fn.signature);
    execute format('grant execute on function %s to service_role', fn.signature);
  end loop;
end $$;

commit;
