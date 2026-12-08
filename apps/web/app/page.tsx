
"use client";

import { useState, useEffect, FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "../lib/supabase";

export default function LoginPage() {
  const supabase = createClient();
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showSplash, setShowSplash] = useState(false);
  const [splashExiting, setSplashExiting] = useState(false);

  useEffect(() => {
    if (!showSplash) return;

    const fadeTimer = setTimeout(() => {
      setSplashExiting(true);
    }, 4600);

    const navigationTimer = setTimeout(() => {
      router.replace("/dashboard");
    }, 5200);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(navigationTimer);
    };
  }, [showSplash, router]);

  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    if (!email.trim() || !password) {
      setError("Please enter your email and password.");
      return;
    }

    setLoading(true);

    try {
      const { error: loginError } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

      if (loginError) {
        setError(
          loginError.message === "Invalid login credentials"
            ? "Incorrect email or password. Please try again."
            : loginError.message
        );
        return;
      }

      setShowSplash(true);
      return;
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#0B1220] px-5 py-10 text-[#E8EEF7]">

      {/* Background decoration */}
      <div className="pointer-events-none absolute -left-40 -top-40 h-[450px] w-[450px] rounded-full bg-blue-600/[0.08] blur-[120px]" />
      <div className="pointer-events-none absolute -bottom-40 -right-40 h-[450px] w-[450px] rounded-full bg-indigo-600/[0.07] blur-[120px]" />

      <div className="relative z-10 w-full max-w-[440px]">

        {/* Logo */}
        <Link href="/" className="mb-10 flex items-center justify-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 shadow-lg shadow-blue-600/20">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="h-6 w-6 text-white"
            >
              <path
                d="M5 17V7L12 13L19 7V17"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          <span className="text-2xl font-bold tracking-tight text-white">
            Flow<span className="text-blue-400">.</span>
          </span>
        </Link>

        {/* Login card */}
        <div className="rounded-2xl border border-[#26364D] bg-[#111C2E] p-7 shadow-2xl shadow-black/20 sm:p-9">

          <div className="mb-8">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-blue-500/20 bg-blue-500/[0.08] px-3 py-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-400" />
              <span className="text-[11px] font-medium tracking-wide text-blue-300">
                WELCOME BACK
              </span>
            </div>

            <h1 className="text-3xl font-semibold tracking-tight text-white">
              Sign in to Flow
            </h1>

            <p className="mt-2 text-sm leading-6 text-slate-400">
              Manage your business, track performance, and stay in control.
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-5">

            {/* Email */}
            <div>
              <label
                htmlFor="email"
                className="mb-2 block text-sm font-medium text-slate-300"
              >
                Email address
              </label>

              <div className="relative">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  className="absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-500"
                >
                  <rect
                    x="3"
                    y="5"
                    width="18"
                    height="14"
                    rx="3"
                    stroke="currentColor"
                    strokeWidth="1.6"
                  />
                  <path
                    d="M4 7L12 13L20 7"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>

                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  className="h-12 w-full rounded-xl border border-[#304158] bg-[#0D1728] pl-11 pr-4 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15"
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <label
                  htmlFor="password"
                  className="text-sm font-medium text-slate-300"
                >
                  Password
                </label>

                <Link
                  href="/forgot-password"
                  className="text-xs font-medium text-blue-400 transition hover:text-blue-300"
                >
                  Forgot password?
                </Link>
              </div>

              <div className="relative">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  className="absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-500"
                >
                  <rect
                    x="4"
                    y="10"
                    width="16"
                    height="11"
                    rx="2.5"
                    stroke="currentColor"
                    strokeWidth="1.6"
                  />
                  <path
                    d="M8 10V7A4 4 0 0 1 16 7V10"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                  <circle cx="12" cy="15.5" r="1.2" fill="currentColor" />
                </svg>

                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="h-12 w-full rounded-xl border border-[#304158] bg-[#0D1728] pl-11 pr-12 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15"
                />

                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 transition hover:text-slate-300"
                >
                  {showPassword ? (
                    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5">
                      <path d="M3 3L21 21" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
                      <path d="M10.6 10.6A2 2 0 0 0 13.4 13.4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
                      <path d="M9.9 5.2A11 11 0 0 1 12 5c5.2 0 8.5 5 9 7-.3 1.1-1.2 2.5-2.5 3.7M6.2 6.2C3.8 7.8 2.3 10.2 2 12c.5 2 3.8 7 10 7 1.3 0 2.5-.3 3.5-.7" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5">
                      <path d="M2 12C2.8 9.5 6.5 5 12 5s9.2 4.5 10 7c-.8 2.5-4.5 7-10 7S2.8 14.5 2 12Z" stroke="currentColor" strokeWidth="1.7" />
                      <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.7" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            {/* Remember me */}
            <label className="flex cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="h-4 w-4 rounded border-[#40516A] bg-[#0D1728] accent-blue-500"
              />
              <span className="text-xs text-slate-400">
                Remember me
              </span>
            </label>

            {/* Error */}
            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-500/20 bg-red-500/[0.08] px-4 py-3 text-sm text-red-300"
              >
                {error}
              </div>
            )}

            {/* Submit */}
            <button
              type="submit"
              disabled={loading || showSplash}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 text-sm font-semibold text-white shadow-lg shadow-blue-600/15 transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <>
                  <svg
                    className="h-4 w-4 animate-spin"
                    viewBox="0 0 24 24"
                    fill="none"
                  >
                    <circle
                      cx="12"
                      cy="12"
                      r="9"
                      stroke="currentColor"
                      strokeWidth="3"
                      className="opacity-25"
                    />
                    <path
                      d="M21 12a9 9 0 0 0-9-9"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                  </svg>
                  Signing in...
                </>
              ) : (
                <>
                  Sign in
                  <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4">
                    <path
                      d="M5 12H19M12 5L19 12L12 19"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </>
              )}
            </button>
          </form>

          {/* Signup */}
          <div className="mt-7 border-t border-[#26364D] pt-6 text-center">
            <p className="text-sm text-slate-400">
              Don't have an account?{" "}
              <Link
                href="/signup"
                className="font-semibold text-blue-400 transition hover:text-blue-300"
              >
                Create an account
              </Link>
            </p>
          </div>
        </div>

        {/* Footer */}
        <p className="mt-7 text-center text-xs text-slate-600">
          © {new Date().getFullYear()} Flow. All rights reserved.
        </p>
      </div>

      {/* FLOW INTRO SPLASH SCREEN */}
      {showSplash && (
        <div
          className={`flow-splash fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-[#080D18] ${
            splashExiting ? "flow-splash-exit" : ""
          }`}
        >
          {/* Background atmosphere */}
          <div className="flow-ambient flow-ambient-one" />
          <div className="flow-ambient flow-ambient-two" />

          {/* Subtle background texture */}
          <div className="flow-grid" />

          <div className="relative z-10 flex w-full flex-col items-center px-6">

            {/* Animated logo */}
            <div className="flow-logo mb-5 flex items-center">
              {["F", "l", "o", "w"].map((letter, index) => (
                <span
                  key={letter}
                  className="flow-letter"
                  style={{
                    animationDelay: `${0.75 + index * 0.13}s`,
                  }}
                >
                  {letter}
                </span>
              ))}

              <span
                className="flow-letter flow-dot"
                style={{ animationDelay: "1.35s" }}
              >
                .
              </span>
            </div>

            {/* Subtitle */}
            <div className="flow-subtitle">
              BUSINESS MANAGEMENT SUITE
            </div>

            {/* Loading section */}
            <div className="mt-12 w-[190px]">
              <div className="h-[3px] w-full overflow-hidden rounded-full bg-[#24344C]">
                <div className="flow-progress h-full rounded-full bg-gradient-to-r from-blue-700 via-blue-400 to-blue-300" />
              </div>

              <p className="mt-4 text-center text-[10px] font-medium tracking-[0.2em] text-[#71839D]">
                PREPARING YOUR WORKSPACE
              </p>
            </div>
          </div>

          {/* Bottom branding */}
          <div className="absolute bottom-9 text-[10px] tracking-[0.18em] text-[#52627A]">
            © {new Date().getFullYear()} FLOW
          </div>
        </div>
      )}

      <style jsx global>{`
        .flow-splash {
          animation: flow-background-in 700ms ease-out both;
        }

        .flow-splash-exit {
          animation: flow-background-out 600ms ease-in both;
          pointer-events: none;
        }

        .flow-ambient {
          position: absolute;
          width: 420px;
          height: 420px;
          border-radius: 50%;
          filter: blur(130px);
          opacity: 0;
          pointer-events: none;
          animation: flow-ambient-in 1.8s ease-out 0.2s forwards;
        }

        .flow-ambient-one {
          background: rgba(37, 99, 235, 0.15);
          top: 15%;
          left: 50%;
          transform: translateX(-50%);
        }

        .flow-ambient-two {
          width: 250px;
          height: 250px;
          background: rgba(59, 130, 246, 0.09);
          bottom: 5%;
          right: 10%;
        }

        .flow-grid {
          position: absolute;
          inset: 0;
          opacity: 0;
          background-image: linear-gradient(
              rgba(100, 140, 200, 0.035) 1px,
              transparent 1px
            ),
            linear-gradient(
              90deg,
              rgba(100, 140, 200, 0.035) 1px,
              transparent 1px
            );
          background-size: 48px 48px;
          mask-image: radial-gradient(ellipse at center, black, transparent 75%);
          animation: flow-grid-in 1.5s ease-out 0.3s forwards;
        }

        .flow-logo {
          perspective: 800px;
          font-size: clamp(76px, 12vw, 112px);
          font-weight: 800;
          line-height: 1;
          letter-spacing: -0.085em;
          color: #e8eef7;
          text-shadow: 0 8px 35px rgba(37, 99, 235, 0.12);
        }

        .flow-letter {
          display: inline-block;
          opacity: 0;
          transform: translateY(35px) rotateX(-65deg) scale(0.85);
          transform-origin: center bottom;
          animation: flow-letter-reveal 850ms
            cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }

        .flow-dot {
          color: #3b82f6;
          text-shadow: 0 0 30px rgba(59, 130, 246, 0.55);
        }

        .flow-subtitle {
          opacity: 0;
          color: #91a4c0;
          font-size: 11px;
          font-weight: 600;
          letter-spacing: 0.34em;
          text-align: center;
          transform: translateY(10px);
          animation: flow-subtitle-in 800ms ease-out 1.9s forwards;
        }

        .flow-progress {
          width: 0%;
          animation: flow-loading 3.4s
            cubic-bezier(0.4, 0, 0.2, 1) 1.1s forwards;
        }

        @keyframes flow-background-in {
          from { opacity: 0; }
          to { opacity: 1; }
        }

        @keyframes flow-background-out {
          from { opacity: 1; }
          to { opacity: 0; }
        }

        @keyframes flow-ambient-in {
          from { opacity: 0; }
          to { opacity: 1; }
        }

        @keyframes flow-grid-in {
          from { opacity: 0; }
          to { opacity: 0.65; }
        }

        @keyframes flow-letter-reveal {
          0% {
            opacity: 0;
            transform: translateY(35px) rotateX(-65deg) scale(0.85);
          }
          65% {
            opacity: 1;
          }
          100% {
            opacity: 1;
            transform: translateY(0) rotateX(0) scale(1);
          }
        }

        @keyframes flow-subtitle-in {
          from {
            opacity: 0;
            transform: translateY(10px);
            letter-spacing: 0.48em;
          }
          to {
            opacity: 1;
            transform: translateY(0);
            letter-spacing: 0.34em;
          }
        }

        @keyframes flow-loading {
          from { width: 0%; }
          to { width: 100%; }
        }

        @media (prefers-reduced-motion: reduce) {
          .flow-splash,
          .flow-splash *,
          .flow-splash::before {
            animation-duration: 1ms !important;
            animation-delay: 0ms !important;
          }
        }
      `}</style>
    </main>
  );
}
