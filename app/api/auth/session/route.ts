import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/require-auth";

export const runtime = "nodejs";

/** 화면이 로그인 상태인지 확인할 때 사용합니다. */
export async function GET(request: Request) {
  return NextResponse.json({ authenticated: isAuthenticated(request) });
}
