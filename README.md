# 정비노트 AI

정비 경험과 정비 사진을 Supabase에 저장하고 검색하는 정비 기록 서비스입니다.

## 주요 기능

- 비밀번호 로그인 후 정비노트 입력·수정·삭제
- Supabase 데이터베이스 저장
- 정비 사진 여러 장 업로드
- Supabase Storage의 비공개 버킷에 사진 저장
- 정비 기록 목록 및 검색
- AI 기반 정비 기록 보조
- 정비웹(정비소 관리 웹) 오더번호로 접수 정보 조회

## 사진 저장

정비 사진은 Supabase Storage의 `repair-note-photos` 버킷에 저장됩니다.
버킷은 비공개(private)이며 기록을 조회할 때 서버에서 제한시간이 있는 Signed URL을 생성합니다.
Google Drive는 사용하지 않습니다.

## 환경변수

Vercel 프로젝트의 Settings → Environment Variables에 아래 값을 설정합니다.
전체 목록과 설명은 `.env.example`에 있습니다.

```env
NEXT_PUBLIC_APP_NAME=정비노트 AI
NEXT_PUBLIC_SUPABASE_URL=https://<repair-note-project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=Supabase의 anon key
SUPABASE_SERVICE_ROLE_KEY=Supabase의 service_role key
GEMINI_API_KEY=Gemini API 키
MANAGEMENT_SUPABASE_URL=https://<management-project-ref>.supabase.co
MANAGEMENT_SUPABASE_ANON_KEY=정비웹 Supabase의 anon key
MANAGEMENT_LOOKUP_TOKEN=정비웹 DB integration_tokens 테이블의 조회 토큰
APP_ACCESS_PASSWORD=이 앱 로그인 비밀번호
AUTH_SECRET=세션 쿠키 서명 키 (16자 이상)
```

`SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `APP_ACCESS_PASSWORD`, `AUTH_SECRET`은
브라우저 공개용 변수가 아닙니다. 변수명에 `NEXT_PUBLIC_`를 붙이지 않습니다.

## 로그인

- 화면과 모든 API 라우트는 로그인 세션을 요구합니다.
- 비밀번호는 서버에서만 비교하고, 통과하면 `AUTH_SECRET`으로 서명한 httpOnly 쿠키를 30일 동안 발급합니다.
- 로그인 실패가 10분에 10회를 넘으면 잠시 막습니다.
- 헤더의 **로그아웃** 버튼으로 세션 쿠키를 지울 수 있습니다.
- 비밀번호를 바꾸려면 Vercel의 `APP_ACCESS_PASSWORD`를 바꾸고 다시 배포합니다.
  (이미 로그인된 기기는 최대 30일 동안 그대로 유지되므로, 필요하면 `AUTH_SECRET`도 함께 바꿔 모든 세션을 끊습니다.)

## 로컬 실행

```bash
cp .env.example .env.local
npm install
npm run dev
```

## 보안 주의

- `.env.local`을 GitHub에 커밋하지 않습니다.
- Supabase service role key를 채팅이나 클라이언트 코드에 노출하지 않습니다.
- 사진 버킷은 private으로 유지합니다.
- `repair_notes`, `repair_note_photos`는 anon 키로 읽을 수 없어야 합니다.
  `supabase/migrations/005_lock_down_anon.sql`을 적용해 확인합니다.
- 정비웹과의 연동은 공유 토큰(`MANAGEMENT_LOOKUP_TOKEN`)이 있어야 동작합니다.
- 정비웹의 오더 조회는 `integration_lookup_order` 함수만 사용합니다.
  (테이블을 직접 읽지 않으므로 정비웹 DB의 RLS를 잠가도 동작합니다.)
