import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";

/**
 * 서버에서 검증하는 로그인 세션 쿠키입니다.
 *
 * - 로그인에 성공하면 `AUTH_SECRET`으로 서명한 값을 httpOnly 쿠키에 담아 보냅니다.
 * - 모든 API 라우트는 이 쿠키의 서명과 만료 시간을 서버에서 확인하고,
 *   통과하지 못하면 401을 돌려줍니다. (브라우저에 저장되는 값만으로는 위조할 수 없습니다.)
 */

export const SESSION_COOKIE = "repair_note_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30일
const VERSION = "v1";

function getSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("AUTH_SECRET 환경변수(16자 이상)가 설정되지 않았습니다.");
  }
  return secret;
}

function sign(payload: string): string {
  return createHmac("sha256", getSecret()).update(payload).digest("base64url");
}

/** 길이가 달라도 안전하게 비교합니다. (타이밍 공격 방지) */
export function safeEqual(a: string, b: string): boolean {
  const left = createHash("sha256").update(a).digest();
  const right = createHash("sha256").update(b).digest();
  return timingSafeEqual(left, right);
}

/** 새 세션 쿠키 값을 만듭니다. (로그인 성공 시에만 호출) */
export function createSessionValue(): string {
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const nonce = randomBytes(9).toString("base64url");
  const payload = `${VERSION}.${expiresAt}.${nonce}`;
  return `${payload}.${sign(payload)}`;
}

/** 쿠키 값이 서버에서 발급한 것이 맞고 아직 유효한지 확인합니다. */
export function verifySessionValue(value: string | null | undefined): boolean {
  if (!value) return false;
  const parts = value.split(".");
  if (parts.length !== 4 || parts[0] !== VERSION) return false;

  let expected: string;
  try {
    expected = sign(`${parts[0]}.${parts[1]}.${parts[2]}`);
  } catch {
    // AUTH_SECRET이 없으면 어떤 세션도 유효하지 않습니다.
    return false;
  }

  if (!safeEqual(expected, parts[3])) return false;

  const expiresAt = Number(parts[1]);
  return Number.isFinite(expiresAt) && expiresAt > Math.floor(Date.now() / 1000);
}
