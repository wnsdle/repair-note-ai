"use client";

import { FormEvent, ReactNode, useEffect, useState } from "react";

/**
 * 앱 화면을 로그인 뒤에 둡니다.
 * 세션은 서버가 발급한 서명 쿠키로 확인하므로, 쿠키가 없으면 폼과 API 모두 열리지 않습니다.
 */
export default function AuthGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<"checking" | "authenticated" | "signedOut">("checking");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/session", { cache: "no-store" })
      .then((response) => response.json())
      .then((json) => {
        if (!cancelled) setState(json?.authenticated ? "authenticated" : "signedOut");
      })
      .catch(() => {
        if (!cancelled) setState("signedOut");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!password) {
      setError("비밀번호를 입력해주세요.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(json?.error || "로그인하지 못했습니다.");
        setPassword("");
        return;
      }
      setPassword("");
      setState("authenticated");
    } catch {
      setError("로그인 중 오류가 발생했습니다. 네트워크 연결을 확인해주세요.");
    } finally {
      setSubmitting(false);
    }
  }

  if (state === "checking") {
    return <div className="shell p-6 text-center">확인 중입니다...</div>;
  }

  if (state === "authenticated") {
    return <>{children}</>;
  }

  return (
    <main className="shell">
      <div className="content" style={{ maxWidth: 420, margin: "0 auto", paddingTop: 48 }}>
        <section className="card">
          <h2 className="section-title">정비노트 AI 로그인</h2>
          <p className="muted" style={{ marginTop: 0 }}>
            이 기기에서 정비 기록과 사진에 접근하려면 비밀번호를 입력해주세요.
          </p>
          <form onSubmit={handleSubmit}>
            <div className="field full">
              <label htmlFor="accessPassword">비밀번호</label>
              <input
                id="accessPassword"
                type="password"
                inputMode="text"
                autoComplete="current-password"
                autoFocus
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setError("");
                }}
                disabled={submitting}
                placeholder="비밀번호 입력"
              />
            </div>
            {error && <div className="status error">{error}</div>}
            <div className="actions">
              <button className="primary" type="submit" disabled={submitting}>
                {submitting ? "확인 중..." : "로그인"}
              </button>
            </div>
          </form>
          <p className="hint">
            로그인은 이 브라우저에서 30일 동안 유지됩니다. 공용 기기에서는 사용 후
            로그아웃해주세요.
          </p>
        </section>
      </div>
    </main>
  );
}
