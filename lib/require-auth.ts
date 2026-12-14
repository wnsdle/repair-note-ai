import { NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionValue } from "@/lib/auth-session";

/**
 * 요청에 담긴 로그인 세션 쿠키를 읽습니다.
 */
export function readSessionCookie(request: Request): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;

  for (const part of header.split(";")) {
    const trimmed = part.trim();
    const separator = trimmed.indexOf("=");
    if (separator === -1) continue;
    const name = trimmed.slice(0, separator);
    if (name !== SESSION_COOKIE) continue;
    const rawValue = trimmed.slice(separator + 1);
    try {
      return decodeURIComponent(rawValue);
    } catch {
      return rawValue;
    }
  }
  return null;
}

/** 이 요청이 로그인된 사용자의 것인지 확인합니다. */
export function isAuthenticated(request: Request): boolean {
  return verifySessionValue(readSessionCookie(request));
}

/**
 * 인증되지 않은 요청이면 401 응답을, 인증된 요청이면 null을 돌려줍니다.
 *
 * 사용 예:
 *   const unauthorized = requireAuth(request);
 *   if (unauthorized) return unauthorized;
 */
export function requireAuth(request: Request): NextResponse | null {
  if (isAuthenticated(request)) return null;
  return NextResponse.json(
    { error: "로그인이 필요합니다. 정비노트 AI에 다시 로그인해주세요." },
    { status: 401 }
  );
}
