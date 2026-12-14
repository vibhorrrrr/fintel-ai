"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Mark } from "@/components/chrome";
import {
  chanceAbove,
  densityAt,
  estimateSigmaFromSeries,
  formatPctFromLog,
  getRidgelineModel,
  INDEX_DEFAULTS,
  interval90,
  median,
  type RidgelineModel,
  type RidgelineParams,
} from "@/lib/ridgeline/model";

export interface StockMorphTarget {
  symbol: string;
  company: string;
  spark: number[];
  isDaily?: boolean;
}

interface RidgelineProps {
  asOfLabel: string;
  asOfRaw: string;
  activeStock: StockMorphTarget | null;
}

const X_MIN = -0.60;
const X_MAX = 0.50;
const SAMPLES = 200;
const V_EXAG = 1.15;
const DESKTOP_MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const MOBILE_MONTHS = [1, 2, 3, 4, 6, 8, 10, 12];
const DESKTOP_LABELLED = new Set([1, 3, 6, 9, 12]);
const MOBILE_LABELLED = new Set([1, 6, 12]);
const MOBILE_PCT_ROWS = new Set([1, 3, 6, 12]);
const TICKS = [
  { log: Math.log(0.70), label: "\u221230%" },
  { log: Math.log(0.85), label: "\u221215%" },
  { log: 0, label: "Today" },
  { log: Math.log(1.15), label: "+15%" },
  { log: Math.log(1.30), label: "+30%" },
];

interface GeometryConfig {
  w: number;
  h: number;
  isMobile: boolean;
  months: number[];
  plotLeft: number;
  plotRight: number;
  topY: number;
  bottomY: number;
  dy: number;
}

function getGeometry(w: number, h: number): GeometryConfig {
  const isMobile = w < 640;
  const months = isMobile ? MOBILE_MONTHS : DESKTOP_MONTHS;
  const plotLeft = isMobile ? Math.min(76, Math.max(60, Math.round(w * 0.2))) : 84;
  const plotRight = w - (isMobile ? Math.min(54, Math.max(42, Math.round(w * 0.14))) : 84);
  const topY = isMobile ? h * 0.23 : h * 0.14;
  const bottomY = isMobile ? h * 0.77 : h * 0.80;
  const dy = (bottomY - topY) / Math.max(1, months.length - 1);
  return { w, h, isMobile, months, plotLeft, plotRight, topY, bottomY, dy };
}

function xToPx(x: number, g: GeometryConfig): number {
  return g.plotLeft + ((x - X_MIN) / (X_MAX - X_MIN)) * (g.plotRight - g.plotLeft);
}

function pxToX(px: number, g: GeometryConfig): number {
  return X_MIN + ((px - g.plotLeft) / (g.plotRight - g.plotLeft)) * (X_MAX - X_MIN);
}

function ridgeBaselineY(indexFromFront: number, g: GeometryConfig): number {
  return g.bottomY - indexFromFront * g.dy;
}

function buildRidgePaths(
  model: RidgelineModel,
  month: number,
  baseY: number,
  g: GeometryConfig,
  params: RidgelineParams,
  amp = 1,
): { strokeD: string; areaD: string } {
  const maxH = 4 * g.dy;
  let strokeD = "";
  for (let i = 0; i < SAMPLES; i++) {
    const x = X_MIN + (i / (SAMPLES - 1)) * (X_MAX - X_MIN);
    const px = xToPx(x, g);
    const dens = densityAt(model, month, x, params);
    const rawH = Math.min(maxH, V_EXAG * g.dy * (dens / model.pRef)) * amp;
    const py = baseY - rawH;
    strokeD += `${i === 0 ? "M" : "L"}${px.toFixed(1)},${py.toFixed(1)}`;
  }
  const areaD = `${strokeD}L${g.plotRight.toFixed(1)},${baseY.toFixed(1)}L${g.plotLeft.toFixed(1)},${baseY.toFixed(1)}Z`;
  return { strokeD, areaD };
}

function buildMedianPoints(
  model: RidgelineModel,
  g: GeometryConfig,
  params: RidgelineParams,
  ampForMonth?: (month: number) => number,
): Array<{ x: number; y: number; month: number }> {
  const maxH = 4 * g.dy;
  return g.months.map((m, idx) => {
    const baseY = ridgeBaselineY(idx, g);
    const mx = median(model, m, params);
    const dens = densityAt(model, m, mx, params);
    const amp = ampForMonth ? ampForMonth(m) : 1;
    const rawH = Math.min(maxH, V_EXAG * g.dy * (dens / model.pRef)) * amp;
    return { x: xToPx(mx, g), y: baseY - rawH, month: m };
  });
}

function monthLabel(m: number): string {
  return m === 1 ? "1 month" : `${m} months`;
}

export function Ridgeline({ asOfLabel, asOfRaw, activeStock }: RidgelineProps) {
  const uid = useId().replace(/:/g, "");
  const stageRef = useRef<HTMLDivElement>(null);
  const hudRef = useRef<HTMLDivElement>(null);
  const counterRef = useRef<HTMLDivElement>(null);

  // Real pixel dimensions after mount (SSR uses nominal 720x560)
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 720, h: 560 });

  const model = useMemo(() => getRidgelineModel(asOfRaw), [asOfRaw]);
  const g = useMemo(() => getGeometry(size.w, size.h), [size.w, size.h]);

  // DOM refs for 60fps zero-re-render interactions & GSAP animations
  const ridgeGroupRefs = useRef<Record<number, SVGGElement | null>>({});
  const baselineRefs = useRef<Record<number, SVGLineElement | null>>({});
  const fillPathRefs = useRef<Record<number, SVGPathElement | null>>({});
  const clipPathRefs = useRef<Record<number, SVGPathElement | null>>({});
  const tailRectRefs = useRef<Record<number, SVGRectElement | null>>({});
  const strokePathRefs = useRef<Record<number, SVGPathElement | null>>({});
  const pctTextRefs = useRef<Record<number, SVGTextElement | null>>({});
  const pctHeaderRef = useRef<SVGTextElement>(null);
  const medianLineRef = useRef<SVGPolylineElement>(null);
  const medianDotRefs = useRef<Record<number, SVGCircleElement | null>>({});
  const todayLineRef = useRef<SVGLineElement>(null);
  const scrubLineRef = useRef<SVGLineElement>(null);
  const scrubLabelRef = useRef<SVGTextElement>(null);
  const readoutTitleRef = useRef<SVGTextElement>(null);
  const readoutRangeRef = useRef<SVGTextElement>(null);
  const readoutStockRef = useRef<SVGTextElement>(null);
  const sliderRef = useRef<HTMLInputElement>(null);

  // Mutable interaction state (no React re-renders per pointer move)
  const stateRef = useRef({
    targetLog: 0,
    activeMonth: 12,
    sigma: INDEX_DEFAULTS.sigma,
    mu: INDEX_DEFAULTS.mu,
    stockNote: "",
    amps: Object.fromEntries(DESKTOP_MONTHS.map((m) => [m, 1])) as Record<number, number>,
    scrubVisible: false,
    rafPending: false,
    firstSvgRendered: false,
  });

  // ResizeObserver for crisp pixel dimensions
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 40 && rect.height > 40) {
        setSize({ w: Math.round(rect.width), h: Math.round(rect.height) });
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Imperative SVG sync function
  const syncSVG = useMemo(() => {
    return () => {
      const st = stateRef.current;
      const params: RidgelineParams = { sigma: st.sigma, mu: st.mu };
      const targetPx = xToPx(Math.max(X_MIN, Math.min(X_MAX, st.targetLog)), g);

      // Update each ridge
      g.months.forEach((m, idx) => {
        const baseY = ridgeBaselineY(idx, g);
        const amp = st.amps[m] ?? 1;
        const { strokeD, areaD } = buildRidgePaths(model, m, baseY, g, params, amp);

        fillPathRefs.current[m]?.setAttribute("d", areaD);
        clipPathRefs.current[m]?.setAttribute("d", areaD);
        strokePathRefs.current[m]?.setAttribute("d", strokeD);

        const tailRect = tailRectRefs.current[m];
        if (tailRect) {
          const rx = Math.max(g.plotLeft, Math.min(g.plotRight, targetPx));
          tailRect.setAttribute("x", rx.toFixed(1));
          tailRect.setAttribute("width", Math.max(0, g.plotRight - rx).toFixed(1));
        }

        const pctEl = pctTextRefs.current[m];
        if (pctEl) {
          const pctVal = Math.round(chanceAbove(model, m, st.targetLog, params) * 100);
          pctEl.textContent = `${pctVal}%`;
        }

        // Horizon focus styling
        const grp = ridgeGroupRefs.current[m];
        const strokeEl = strokePathRefs.current[m];
        const isActive = m === st.activeMonth;
        if (grp) {
          grp.setAttribute("transform", isActive ? "translate(0, -4)" : "translate(0, 0)");
        }
        if (strokeEl) {
          const backToFront = idx / Math.max(1, g.months.length - 1);
          const baseOpacity = 0.45 + 0.55 * backToFront;
          strokeEl.style.opacity = isActive ? "1" : String((baseOpacity * 0.6).toFixed(2));
          strokeEl.style.stroke = isActive ? "var(--ink)" : "";
        }
      });

      // Median spine & dots
      const pts = buildMedianPoints(model, g, params, (m) => st.amps[m] ?? 1);
      medianLineRef.current?.setAttribute(
        "points",
        pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" "),
      );
      pts.forEach((p) => {
        const dot = medianDotRefs.current[p.month];
        if (dot) {
          dot.setAttribute("cx", p.x.toFixed(1));
          dot.setAttribute("cy", p.y.toFixed(1));
        }
      });

      // Percentage gutter header
      if (pctHeaderRef.current) {
        pctHeaderRef.current.textContent =
          Math.abs(st.targetLog) < 0.005
            ? "Chance above today"
            : `Chance above ${formatPctFromLog(st.targetLog)}`;
      }

      // Scrub line & label
      if (scrubLineRef.current && scrubLabelRef.current) {
        const vis = st.scrubVisible ? "1" : "0";
        scrubLineRef.current.style.opacity = vis;
        scrubLabelRef.current.style.opacity = vis;
        scrubLineRef.current.setAttribute("x1", targetPx.toFixed(1));
        scrubLineRef.current.setAttribute("x2", targetPx.toFixed(1));
        scrubLabelRef.current.setAttribute("x", (targetPx + 6).toFixed(1));
        scrubLabelRef.current.textContent =
          Math.abs(st.targetLog) < 0.005 ? "Today" : formatPctFromLog(st.targetLog);
      }

      // Top readout
      const am = st.activeMonth;
      const iv = interval90(model, am, params);
      const med = median(model, am, params);
      if (readoutTitleRef.current) {
        readoutTitleRef.current.textContent = `${monthLabel(am)} ahead`;
      }
      if (readoutRangeRef.current) {
        readoutRangeRef.current.textContent = `Middle 90% of outcomes: ${formatPctFromLog(iv.low)} to ${formatPctFromLog(iv.high)} · Median ${formatPctFromLog(med)}`;
      }
      if (readoutStockRef.current) {
        readoutStockRef.current.textContent = st.stockNote;
      }

      if (!st.firstSvgRendered) {
        st.firstSvgRendered = true;
      }
    };
  }, [g, model]);

  const scheduleSync = () => {
    const st = stateRef.current;
    if (st.rafPending) return;
    st.rafPending = true;
    requestAnimationFrame(() => {
      st.rafPending = false;
      syncSVG();
    });
  };

  // Sync whenever geometry resizes
  useEffect(() => {
    syncSVG();
  }, [syncSVG]);

  // Stock morph interaction
  useEffect(() => {
    const est = activeStock
      ? estimateSigmaFromSeries(activeStock.spark, activeStock.isDaily)
      : null;

    const targetSigma = est ? est.sigma : INDEX_DEFAULTS.sigma;
    const targetNote = est
      ? `${activeStock!.company}, volatility estimated from the last ${est.sessions} sessions`
      : "";

    const st = stateRef.current;
    st.stockNote = targetNote;

    if (Math.abs(st.sigma - targetSigma) < 0.0005) {
      scheduleSync();
      return;
    }

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      st.sigma = targetSigma;
      scheduleSync();
      return;
    }

    let cancelled = false;
    import("gsap").then(({ gsap }) => {
      if (cancelled) return;
      gsap.to(st, {
        sigma: targetSigma,
        duration: 0.6,
        ease: "power2.inOut",
        onUpdate: scheduleSync,
      });
    });

    return () => {
      cancelled = true;
    };
  }, [activeStock]);

  // Preloader & GSAP setup
  useEffect(() => {
    const isPreloading = document.documentElement.classList.contains("js-preload");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const finishPreloadDOM = () => {
      document.documentElement.classList.remove("js-preload");
      document.getElementById("main")?.removeAttribute("inert");
      try {
        sessionStorage.setItem("fintel-preloaded", "1");
      } catch {
        // ignore
      }
      if (hudRef.current) hudRef.current.style.opacity = "0";
    };

    if (reduced) {
      finishPreloadDOM();
      return;
    }

    if (isPreloading) {
      document.getElementById("main")?.setAttribute("inert", "");
    }

    let disposed = false;
    let cleanup: (() => void) | undefined;

    import("gsap").then(({ gsap }) => {
      if (disposed) return;

      const st = stateRef.current;

      if (!isPreloading) {
        // Repeat load: 0.7s ridge rise only
        g.months.forEach((m) => (st.amps[m] = 0));
        syncSVG();
        const proxy = { p: 0 };
        const tween = gsap.to(proxy, {
          p: 1,
          duration: 0.7,
          ease: "power3.out",
          onUpdate: () => {
            g.months.forEach((m) => (st.amps[m] = proxy.p));
            scheduleSync();
          },
        });
        cleanup = () => tween.kill();
        return;
      }

      // Full preloader sequence (~2.8s)
      g.months.forEach((m) => (st.amps[m] = 0));
      syncSVG();

      // Prepare baseline stroke-dasharray & median spine stroke-dasharray
      const lineLen = Math.max(100, g.plotRight - g.plotLeft);
      const backToFront = [...g.months].reverse();
      const baselines = backToFront
        .map((m) => baselineRefs.current[m])
        .filter((el): el is SVGLineElement => el !== null);
      baselines.forEach((el) => {
        el.style.strokeDasharray = `${lineLen}`;
        el.style.strokeDashoffset = `${lineLen}`;
      });

      const medLine = medianLineRef.current;
      const medLen = medLine ? medLine.getTotalLength() || 600 : 600;
      if (medLine) {
        medLine.style.strokeDasharray = `${medLen}`;
        medLine.style.strokeDashoffset = `${medLen}`;
      }
      g.months.forEach((m) => {
        const dot = medianDotRefs.current[m];
        if (dot) dot.style.opacity = "0";
      });

      let readyResolved = false;
      const readyPromise = document.fonts.ready.then(() => {
        readyResolved = true;
      });

      const hardCap = window.setTimeout(() => {
        if (!disposed) {
          tl.progress(1);
          finishPreloadDOM();
        }
      }, 3000);

      const proxy = { rise: 0, count: 0, tail: 0 };
      const todayEl = todayLineRef.current;
      if (todayEl) {
        const tLen = Math.max(100, g.bottomY - g.topY + 18);
        todayEl.style.strokeDasharray = `${tLen}`;
        todayEl.style.strokeDashoffset = `${tLen}`;
      }

      // Hide tail shading initially so it sweeps in as ridges bloom
      g.months.forEach((m) => {
        const tr = tailRectRefs.current[m];
        if (tr) tr.style.opacity = "0";
      });

      const tl = gsap.timeline({
        onComplete: () => {
          clearTimeout(hardCap);
          if (todayEl) {
            todayEl.style.strokeDasharray = "";
            todayEl.style.strokeDashoffset = "";
          }
          baselines.forEach((el) => {
            el.style.strokeDasharray = "";
            el.style.strokeDashoffset = "";
          });
          if (medLine) {
            medLine.style.strokeDasharray = "";
            medLine.style.strokeDashoffset = "";
          }
          g.months.forEach((m) => {
            const tr = tailRectRefs.current[m];
            if (tr) tr.style.opacity = "1";
            const dot = medianDotRefs.current[m];
            if (dot) {
              dot.style.opacity = "1";
              dot.style.transform = "";
            }
          });
          finishPreloadDOM();
        },
      });

      const brandEl = hudRef.current?.querySelector(".preload-brand") ?? null;
      const ruleEl = hudRef.current?.querySelector(".preload-rule") ?? null;
      const statusEl = hudRef.current?.querySelector(".preload-status") ?? null;
      if (brandEl) tl.fromTo(brandEl, { opacity: 0 }, { opacity: 1, duration: 0.25 }, 0);
      if (ruleEl) tl.to(ruleEl, { scaleX: 1, duration: 0.75, ease: "expo.out" }, 0.05);

      // 0.15 - 0.95: Today vertical hairline drops, then baselines draft back to front
      if (todayEl) {
        tl.to(todayEl, { strokeDashoffset: 0, duration: 0.55, ease: "power3.out" }, 0.15);
      }
      tl.to(
        baselines,
        { strokeDashoffset: 0, duration: 0.5, stagger: 0.045, ease: "expo.out" },
        0.22,
      );

      // 1.0: hold point until fonts + model + SVG ready
      tl.add(() => {
        if (!readyResolved) {
          tl.pause();
          readyPromise.then(() => {
            if (!disposed) tl.resume();
          });
        }
      }, 1.0);

      // 1.05 - 2.35: ridges bloom FRONT (1m) to BACK (12m)
      const maxDelay = (g.months.length - 1) * 0.065;
      const totalRiseDur = 0.65 + maxDelay;
      tl.to(
        proxy,
        {
          rise: 1,
          duration: totalRiseDur,
          ease: "none",
          onUpdate: () => {
            const elapsed = proxy.rise * totalRiseDur;
            g.months.forEach((m, idx) => {
              const start = idx * 0.065;
              const local = Math.max(0, Math.min(1, (elapsed - start) / 0.65));
              st.amps[m] = 1 - Math.pow(1 - local, 3);
            });
            scheduleSync();
          },
        },
        1.05,
      );

      // Tail shading sweeps in softly right behind the ridge wave
      g.months.forEach((m, idx) => {
        const tr = tailRectRefs.current[m];
        if (tr) {
          tl.to(tr, { opacity: 1, duration: 0.45, ease: "power2.out" }, 1.25 + idx * 0.055);
        }
      });

      // Large tabular counter counts 0 -> 2,000 in sync
      tl.to(
        proxy,
        {
          count: 2000,
          duration: 1.35,
          ease: "power2.out",
          onUpdate: () => {
            if (counterRef.current) {
              counterRef.current.textContent = Math.round(proxy.count).toLocaleString("en-US");
            }
            if (statusEl && proxy.count > 1200) {
              statusEl.textContent = "12 monthly horizons ready";
            }
          },
        },
        1.05,
      );

      // 1.65 - 2.25: headline line mask & nav fade in
      tl.to(".hero-h1-line > span", { y: 0, duration: 0.65, stagger: 0.09, ease: "expo.out" }, 1.65);
      tl.to(".nav-links, .nav-right, .nav .brand", { opacity: 1, duration: 0.45, ease: "power2.out" }, 1.75);

      // 2.0 - 2.55: search, quick links, ranked board, axis chrome
      tl.fromTo(
        ".hero-lede, .hero-search-wrap, .hero-quick, .board-wrap",
        { opacity: 0, y: 12 },
        { opacity: 1, y: 0, duration: 0.5, stagger: 0.05, ease: "power2.out" },
        2.0,
      );
      tl.to(".ridge-chrome", { opacity: 1, duration: 0.45, ease: "power2.out" }, 2.15);

      // 2.15 - 2.65: amber median dots ignite & spine draws front to back
      g.months.forEach((m, idx) => {
        const dot = medianDotRefs.current[m];
        if (dot) {
          tl.fromTo(
            dot,
            { opacity: 0, scale: 0, transformOrigin: "center center" },
            { opacity: 1, scale: 1, duration: 0.3, ease: "back.out(2.2)" },
            2.1 + idx * 0.03,
          );
        }
      });
      if (medLine) {
        tl.to(medLine, { strokeDashoffset: 0, duration: 0.45, ease: "power2.out" }, 2.25);
      }

      if (hudRef.current) {
        tl.to(hudRef.current, { opacity: 0, y: -6, duration: 0.3, ease: "power2.in" }, 2.55);
      }

      cleanup = () => {
        clearTimeout(hardCap);
        tl.kill();
      };
    });

    return () => {
      disposed = true;
      cleanup?.();
    };
  }, [g, syncSVG]);

  // Pointer & touch handlers on stage
  const updatePointer = (clientX: number, clientY: number) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = ((clientX - rect.left) / rect.width) * g.w;
    const py = ((clientY - rect.top) / rect.height) * g.h;

    const st = stateRef.current;
    const logVal = Math.max(Math.log(0.7), Math.min(Math.log(1.3), pxToX(px, g)));
    st.targetLog = logVal;
    st.scrubVisible = true;

    // Nearest ridge by y
    let bestMonth = g.months[g.months.length - 1];
    let bestDist = Infinity;
    g.months.forEach((m, idx) => {
      const dist = Math.abs(py - ridgeBaselineY(idx, g));
      if (dist < bestDist) {
        bestDist = dist;
        bestMonth = m;
      }
    });
    st.activeMonth = bestMonth;

    if (sliderRef.current) {
      sliderRef.current.value = String(Math.round((Math.exp(logVal) - 1) * 100));
    }
    scheduleSync();
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (e.pointerType === "touch") return;
    updatePointer(e.clientX, e.clientY);
  };

  const onPointerLeave = (e: React.PointerEvent) => {
    if (e.pointerType === "touch") return;
    const st = stateRef.current;
    st.activeMonth = 12;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      st.targetLog = 0;
      st.scrubVisible = false;
      scheduleSync();
      return;
    }
    import("gsap").then(({ gsap }) => {
      gsap.to(st, {
        targetLog: 0,
        duration: 0.4,
        ease: "power2.out",
        onUpdate: scheduleSync,
        onComplete: () => {
          st.scrubVisible = false;
          scheduleSync();
        },
      });
    });
  };

  const onStageClick = (e: React.MouseEvent) => {
    updatePointer(e.clientX, e.clientY);
  };

  const onSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const pctVal = Number(e.target.value);
    const st = stateRef.current;
    st.targetLog = Math.log(1 + pctVal / 100);
    st.scrubVisible = true;
    scheduleSync();
  };

  const onSliderKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Home") {
      e.preventDefault();
      const st = stateRef.current;
      st.targetLog = 0;
      st.scrubVisible = true;
      if (sliderRef.current) sliderRef.current.value = "0";
      scheduleSync();
    }
  };

  const todayPx = xToPx(0, g);
  const backToFrontMonths = [...g.months].reverse();
  const initialMedianPts = buildMedianPoints(model, g, INDEX_DEFAULTS);

  return (
    <>
      <div
        ref={stageRef}
        className="ridge-stage"
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
        onClick={onStageClick}
      >
        <input
          ref={sliderRef}
          type="range"
          className="ridge-slider sr-only"
          aria-label="Target level"
          min={-30}
          max={30}
          step={1}
          defaultValue={0}
          onChange={onSliderChange}
          onKeyDown={onSliderKeyDown}
          onFocus={() => {
            stateRef.current.scrubVisible = true;
            scheduleSync();
          }}
          onBlur={() => {
            stateRef.current.scrubVisible = false;
            scheduleSync();
          }}
        />

        <svg
          className="ridge-svg"
          viewBox={`0 0 ${g.w} ${g.h}`}
          role="img"
          aria-labelledby={`${uid}-title ${uid}-desc`}
        >
          <title id={`${uid}-title`}>Ridgeline of simulated one-year outcomes</title>
          <desc id={`${uid}-desc`}>
            Twelve distribution curves showing the spread of simulated outcomes for each month ahead, widening over time
          </desc>

          <defs>
            {g.months.map((m, idx) => {
              const baseY = ridgeBaselineY(idx, g);
              const { areaD } = buildRidgePaths(model, m, baseY, g, INDEX_DEFAULTS, 1);
              return (
                <clipPath key={m} id={`${uid}-clip-${m}`}>
                  <path
                    ref={(el) => {
                      clipPathRefs.current[m] = el;
                    }}
                    d={areaD}
                  />
                </clipPath>
              );
            })}
          </defs>

          {/* Reserved top readout */}
          <g className="ridge-chrome">
            <text
              ref={readoutTitleRef}
              x={g.isMobile ? 16 : g.plotLeft}
              y={18}
              fill="var(--ink)"
              fontSize={g.isMobile ? "13" : "14"}
              fontWeight="500"
            >
              12 months ahead
            </text>
            <text
              ref={readoutRangeRef}
              x={g.isMobile ? 16 : g.plotLeft}
              y={35}
              fill="var(--ink-2)"
              fontSize={g.isMobile ? "11.5" : "13"}
            >
              {(() => {
                const iv = interval90(model, 12, INDEX_DEFAULTS);
                const med = median(model, 12, INDEX_DEFAULTS);
                return g.isMobile
                  ? `90% range: ${formatPctFromLog(iv.low)} to ${formatPctFromLog(iv.high)}`
                  : `Middle 90% of outcomes: ${formatPctFromLog(iv.low)} to ${formatPctFromLog(iv.high)} \u00B7 Median ${formatPctFromLog(med)}`;
              })()}
            </text>
            <text
              ref={readoutStockRef}
              x={g.isMobile ? 16 : g.plotLeft}
              y={52}
              fill="var(--ink-3)"
              fontSize={g.isMobile ? "12" : "13"}
            />
          </g>

          {/* Today vertical hairline behind ridges */}
          <line
            ref={todayLineRef}
            x1={todayPx}
            x2={todayPx}
            y1={g.topY - 8}
            y2={g.bottomY + 10}
            stroke="var(--ink-3)"
            strokeWidth={1}
            strokeOpacity={0.55}
            vectorEffect="non-scaling-stroke"
          />

          {/* Percentage gutter header */}
          <text
            ref={pctHeaderRef}
            className="ridge-chrome"
            x={g.w - 16}
            y={g.isMobile ? 18 : g.topY - 16}
            textAnchor="end"
            fill="var(--ink-3)"
            fontSize="12"
          >
            Chance above today
          </text>

          {/* Painter's order: back (12m) to front (1m) */}
          {backToFrontMonths.map((m) => {
            const idx = g.months.indexOf(m);
            const baseY = ridgeBaselineY(idx, g);
            const { strokeD, areaD } = buildRidgePaths(model, m, baseY, g, INDEX_DEFAULTS, 1);
            const backToFront = idx / Math.max(1, g.months.length - 1);
            const mixPct = Math.round(10 + 75 * backToFront);
            const baseOpacity = 0.45 + 0.55 * backToFront;
            const showRowLabel = g.isMobile ? MOBILE_LABELLED.has(m) : DESKTOP_LABELLED.has(m);
            const showPct = g.isMobile ? MOBILE_PCT_ROWS.has(m) : DESKTOP_LABELLED.has(m);
            const pctVal = Math.round(chanceAbove(model, m, 0, INDEX_DEFAULTS) * 100);

            return (
              <g
                key={m}
                ref={(el) => {
                  ridgeGroupRefs.current[m] = el;
                }}
                transform={m === 12 ? "translate(0, -4)" : undefined}
              >
                <line
                  ref={(el) => {
                    baselineRefs.current[m] = el;
                  }}
                  x1={g.plotLeft}
                  x2={g.plotRight}
                  y1={baseY}
                  y2={baseY}
                  stroke="var(--rule)"
                  strokeWidth={1}
                  vectorEffect="non-scaling-stroke"
                />
                <path
                  ref={(el) => {
                    fillPathRefs.current[m] = el;
                  }}
                  d={areaD}
                  fill="var(--ridge-fill)"
                />
                <rect
                  ref={(el) => {
                    tailRectRefs.current[m] = el;
                  }}
                  x={todayPx}
                  y={g.topY - 40}
                  width={Math.max(0, g.plotRight - todayPx)}
                  height={g.bottomY - g.topY + 60}
                  fill="var(--ridge-tail)"
                  clipPath={`url(#${uid}-clip-${m})`}
                />
                <path
                  ref={(el) => {
                    strokePathRefs.current[m] = el;
                  }}
                  d={strokeD}
                  fill="none"
                  stroke={`color-mix(in srgb, var(--ink) ${mixPct}%, var(--ink-3))`}
                  strokeWidth={1.25}
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                  style={{ opacity: m === 12 ? 1 : Number((baseOpacity * 0.6).toFixed(2)) }}
                />

                {showRowLabel && (
                  <text
                    className="ridge-chrome"
                    x={g.plotLeft - 10}
                    y={baseY + 4}
                    textAnchor="end"
                    fill="var(--ink-3)"
                    fontSize="12.5"
                  >
                    {monthLabel(m)}
                  </text>
                )}

                {showPct && (
                  <text
                    ref={(el) => {
                      pctTextRefs.current[m] = el;
                    }}
                    className="ridge-chrome"
                    x={g.w - 16}
                    y={baseY + 4}
                    textAnchor="end"
                    fill="var(--ink-2)"
                    fontSize="13"
                    fontWeight="500"
                  >
                    {pctVal}%
                  </text>
                )}
              </g>
            );
          })}

          {/* Median spine + dots (only amber on stage) */}
          <polyline
            ref={medianLineRef}
            points={initialMedianPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")}
            fill="none"
            stroke="var(--signal)"
            strokeWidth={1.5}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
          {initialMedianPts.map((p) => (
            <circle
              key={p.month}
              ref={(el) => {
                medianDotRefs.current[p.month] = el;
              }}
              cx={p.x}
              cy={p.y}
              r={3}
              fill="var(--signal)"
            />
          ))}

          {/* Interactive target scrub hairline */}
          <line
            ref={scrubLineRef}
            x1={todayPx}
            x2={todayPx}
            y1={g.topY - 8}
            y2={g.bottomY + 12}
            stroke="var(--ink)"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
            style={{ opacity: 0, pointerEvents: "none" }}
          />
          <text
            ref={scrubLabelRef}
            x={todayPx + 6}
            y={g.topY - 12}
            fill="var(--ink)"
            fontSize="12.5"
            fontWeight="500"
            style={{ opacity: 0, pointerEvents: "none" }}
          >
            Today
          </text>

          {/* Bottom axis ticks & caption */}
          <g className="ridge-chrome">
            {TICKS.filter((tk) => !(g.isMobile && g.w < 380 && (tk.label === "\u221215%" || tk.label === "+15%"))).map((tk) => {
              const px = xToPx(tk.log, g);
              return (
                <g key={tk.label}>
                  <line
                    x1={px}
                    x2={px}
                    y1={g.bottomY + 6}
                    y2={g.bottomY + 12}
                    stroke="var(--rule)"
                    strokeWidth={1}
                    vectorEffect="non-scaling-stroke"
                  />
                  <text
                    x={px}
                    y={g.bottomY + 26}
                    textAnchor="middle"
                    fill="var(--ink-3)"
                    fontSize={g.isMobile ? "11.5" : "12.5"}
                  >
                    {tk.label}
                  </text>
                </g>
              );
            })}

            <text
              x={g.isMobile ? g.w / 2 : g.plotRight}
              y={g.h - 6}
              textAnchor={g.isMobile ? "middle" : "end"}
              fill="var(--ink-3)"
              fontSize={g.isMobile ? "11" : "12.5"}
            >
              {g.isMobile
                ? `2,000 paths, illustrative. Data as of ${asOfLabel}.`
                : `Each curve is the spread of outcomes from 2,000 simulated paths. Illustrative, not a forecast. Data as of ${asOfLabel}.`}
            </text>
          </g>
        </svg>
      </div>

      {/* Preloader HUD (only visible when html.js-preload is active) */}
      <div ref={hudRef} className="preload-hud" aria-hidden="true">
        <div className="preload-brand">
          <div className="preload-brand-left">
            <Mark />
            <span>Fintel</span>
          </div>
          <span className="preload-status">Simulating NIFTY 50 horizons</span>
        </div>
        <div className="preload-rule" />
        <div className="preload-counter-wrap">
          <div ref={counterRef} className="preload-counter-num num">
            0
          </div>
          <div className="preload-counter-label">of 2,000 paths simulated</div>
        </div>
      </div>
    </>
  );
}
