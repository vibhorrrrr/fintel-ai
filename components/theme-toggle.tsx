"use client";

import { useEffect, useState } from "react";

type Theme = "dark" | "light";

function currentPeriod(): "day" | "night" {
  const hour = new Date().getHours();
  return hour >= 6 && hour < 17 ? "day" : "night";
}

function applyTheme(next: Theme, persist = true) {
  const root = document.documentElement;
  root.setAttribute("data-theme", next);
  root.style.colorScheme = next;
  const color = next === "light" ? "#EEF2F1" : "#0D1A1F";
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    m.setAttribute("content", color);
  });
  if (persist) {
    try {
      localStorage.setItem(
        "fintel-theme-v2",
        JSON.stringify({ theme: next, period: currentPeriod() }),
      );
    } catch {
      // ignore storage errors
    }
  }
  window.dispatchEvent(new CustomEvent("fintel-theme-change", { detail: next }));
}

export function ThemeToggle({ className = "" }: { className?: string }) {
  const [theme, setTheme] = useState<Theme>("light");

  useEffect(() => {
    const current = document.documentElement.getAttribute("data-theme");
    if (current === "light" || current === "dark") {
      setTheme(current);
    }

    const onThemeChange = (e: Event) => {
      const next = (e as CustomEvent<Theme>).detail;
      if (next === "light" || next === "dark") setTheme(next);
    };
    window.addEventListener("fintel-theme-change", onThemeChange);

    // Auto-switch when local time crosses 06:00 or 17:00
    let lastPeriod = currentPeriod();
    const timer = window.setInterval(() => {
      const nextPeriod = currentPeriod();
      if (nextPeriod !== lastPeriod) {
        lastPeriod = nextPeriod;
        const nextTheme: Theme = nextPeriod === "day" ? "light" : "dark";
        applyTheme(nextTheme, false);
        setTheme(nextTheme);
      }
    }, 60_000);

    return () => {
      window.removeEventListener("fintel-theme-change", onThemeChange);
      window.clearInterval(timer);
    };
  }, []);

  const toggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { ready: Promise<void> };
    };

    if (!doc.startViewTransition || reduced) {
      applyTheme(next);
      setTheme(next);
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const maxR = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y),
    );

    const transition = doc.startViewTransition(() => {
      applyTheme(next);
      setTheme(next);
    });

    transition.ready
      .then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${maxR}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 500,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            pseudoElement: "::view-transition-new(root)",
          },
        );
      })
      .catch(() => {
        // ignore aborted transition
      });
  };

  const label = theme === "dark" ? "Switch to light theme" : "Switch to dark theme";

  return (
    <button
      type="button"
      className={`theme-btn ${className}`.trim()}
      onClick={toggle}
      aria-label={label}
      aria-pressed={theme === "light"}
      title={label}
    >
      {theme === "dark" ? (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
        </svg>
      ) : (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
        </svg>
      )}
    </button>
  );
}
