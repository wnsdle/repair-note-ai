import { NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  createSessionValue,
  safeEqual,
} from "@/lib/auth-session";

export const runtime = "nodejs";

const WINDOW_MS = 10 * 60 * 1000; // 10분
const MAX_ATTEMPTS = 10;
const attempts = new Map<string, { count: number; firstAt: number }>();

function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for") ?? "";
  const first = forwarded.split(",")[0]?.trim();
  return first || request.headers.get("x-real-ip") || "unknown";
}

function isLockedOut(key: string): boolean {
  const record = attempts.get(key);
  if (!record) return false;
  if (Date.now() - record.firstAt > WINDOW_MS) {
    attempts.delete(key);
    return false;
  }
  return record.count >= MAX_ATTEMPTS;
}

function noteFailure(key: string): void {
  const record = attempts.get(key);
  if (!record || Date.now() - record.firstAt > WINDOW_MS) {
    attempts.set(key, { count: 1, firstAt: Date.now() });
    return;
  }
  record.count += 1;
}

/**
 * 비밀번호로 로그인하고 서명된 세션 쿠키를 발급합니다.
 * 비밀번호는 서버 환경변수(APP_ACCESS_PASSWORD)와 비교하며 브라우저로 내려보내지 않습니다.
 */
export async function POST(request: Request) {
  const expected = process.env.APP_ACCESS_PASSWORD;
  if (!expected || !process.env.AUTH_SECRET) {
    return NextResponse.json(
      { error: "서버 로그인 설정(APP_ACCESS_PASSWORD, AUTH_SECRET)이 완료되지 않았습니다." },
      { status: 503 }
    );
  }

  const key = clientKey(request);
  if (isLockedOut(key)) {
    return NextResponse.json(
      { error: "로그인 시도가 너무 많습니다. 10분 후에 다시 시도해주세요." },
      { status: 429 }
    );
  }

  let password = "";
  try {
    const body = await request.json();
    password = typeof body?.password === "string" ? body.password : "";
  } catch {
    password = "";
  }

  if (!password || !safeEqual(password, expected)) {
    noteFailure(key);
    await new Promise((resolve) => setTimeout(resolve, 400));
    return NextResponse.json({ error: "비밀번호가 올바르지 않습니다." }, { status: 401 });
  }

  attempts.delete(key);
  const response = NextResponse.json({ authenticated: true });
  response.cookies.set({
    name: SESSION_COOKIE,
    value: createSessionValue(),
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
  return response;
}
