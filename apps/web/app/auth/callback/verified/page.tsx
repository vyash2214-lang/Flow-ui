
"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function VerifiedPage() {
  const router = useRouter();

  useEffect(() => {
    // Keep the splash visible while navigating to the dashboard.
    const navigationTimer = setTimeout(() => {
      router.replace("/dashboard");
    }, 4600);

    return () => clearTimeout(navigationTimer);
  }, [router]);

  return (
    <main className="min-h-screen bg-[#080D18]">
      <div className="flow-splash fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-[#080D18]">

        <div className="flow-ambient flow-ambient-one" />
        <div className="flow-ambient flow-ambient-two" />
        <div className="flow-grid" />

        <div className="relative z-10 flex w-full flex-col items-center px-6">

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

          <div className="flow-subtitle">
            BUSINESS MANAGEMENT SUITE
          </div>

          <div className="mt-12 w-[190px]">
            <div className="h-[3px] w-full overflow-hidden rounded-full bg-[#24344C]">
              <div className="flow-progress h-full rounded-full bg-gradient-to-r from-blue-700 via-blue-400 to-blue-300" />
            </div>

            <p className="mt-4 text-center text-[10px] font-medium tracking-[0.2em] text-[#71839D]">
              PREPARING YOUR WORKSPACE
            </p>
          </div>
        </div>

        <div className="absolute bottom-9 text-[10px] tracking-[0.18em] text-[#52627A]">
          © {new Date().getFullYear()} FLOW
        </div>
      </div>

      <style jsx global>{`
        .flow-splash {
          animation: flow-background-in 700ms ease-out both;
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
          mask-image: radial-gradient(
            ellipse at center,
            black,
            transparent 75%
          );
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
          65% { opacity: 1; }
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
