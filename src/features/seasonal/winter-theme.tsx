"use client";

import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";

const storageKey = "spilno-winter";
const WinterContext = createContext({ enabled: false, enable: () => {} });

export default function WinterTheme({ children }: { children: ReactNode }) {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    const restore = () => {
      try {
        setEnabled(localStorage.getItem(storageKey) === "yes");
      } catch {
        /* Session-only mode if storage is unavailable. */
      }
    };
    restore();
    window.addEventListener("storage", restore);
    return () => window.removeEventListener("storage", restore);
  }, []);
  useEffect(() => {
    if (enabled) document.documentElement.dataset.season = "winter";
    else delete document.documentElement.dataset.season;
  }, [enabled]);
  function change(value: boolean) {
    setEnabled(value);
    try {
      if (value) localStorage.setItem(storageKey, "yes");
      else localStorage.removeItem(storageKey);
    } catch {
      /* The theme still works for this visit. */
    }
  }
  return (
    <WinterContext.Provider value={{ enabled, enable: () => change(true) }}>
      {children}
      {enabled && (
        <>
          <ScrollSnow />
          <button
            className="winter-toggle"
            onClick={() => change(false)}
            aria-label="Вимкнути новорічну тему"
            title="Повернути звичайне оформлення"
          >
            ❄ <span>Зимова тема</span> ×
          </button>
        </>
      )}
    </WinterContext.Provider>
  );
}

function ScrollSnow() {
  const drift = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const positions = new WeakMap<EventTarget, number>([
      [document, window.scrollY],
      [window, window.scrollY],
    ]);
    let offset = 0,
      frame = 0,
      previousTime = 0;
    const settle = (time: number) => {
      const elapsed = Math.max(0, Math.min(64, time - previousTime));
      previousTime = time;
      offset *= Math.pow(0.9, elapsed / 16.67);
      if (Math.abs(offset) < 0.1) offset = 0;
      drift.current?.style.setProperty("--snow-scroll-y", `${offset.toFixed(2)}px`);
      for (const garland of document.querySelectorAll<SVGElement>(".winter-garland")) {
        garland.style.transform = `translateY(${(offset * 0.025).toFixed(2)}px) rotate(${(offset * 0.002).toFixed(3)}deg)`;
      }
      frame = offset ? requestAnimationFrame(settle) : 0;
    };
    const reactToScroll = (event: Event) => {
      const target = event.target;
      if (!target) return;
      const current = target instanceof HTMLElement ? target.scrollTop : window.scrollY;
      const delta = current - (positions.get(target) ?? 0);
      positions.set(target, current);
      offset = Math.max(-160, Math.min(160, offset - delta * 0.45));
      if (!frame && offset) {
        previousTime = performance.now();
        frame = requestAnimationFrame(settle);
      }
    };
    window.addEventListener("scroll", reactToScroll, { passive: true, capture: true });
    return () => {
      window.removeEventListener("scroll", reactToScroll, true);
      cancelAnimationFrame(frame);
      for (const garland of document.querySelectorAll<SVGElement>(".winter-garland"))
        garland.style.removeProperty("transform");
    };
  }, []);
  return (
    <div className="winter-snow" aria-hidden="true">
      <div className="winter-snow-drift" ref={drift}>
        {Array.from({ length: 12 }, (_, i) => (
          <span
            key={i}
            style={{
              left: `${(i * 37 + 5) % 100}%`,
              animationDelay: `${-i * 1.7}s`,
              animationDuration: `${13 + (i % 5) * 2}s`,
            }}
          >
            ❄
          </span>
        ))}
      </div>
    </div>
  );
}

export function WinterGarland() {
  const { enabled } = useContext(WinterContext);
  const pattern = useId().replace(/:/g, "");
  if (!enabled) return null;
  const colors = ["#dcbf7f", "#ce8880", "#9ebba3", "#b2bdd1"];
  return (
    <svg className="winter-garland" width="100%" height="34" aria-hidden="true">
      <defs>
        <pattern id={pattern} width="280" height="34" patternUnits="userSpaceOnUse">
          <path
            d="M0 3 Q140 30 280 3"
            fill="none"
            stroke="#789184"
            strokeOpacity=".6"
            strokeWidth="1"
          />
          {colors.map((color, i) => {
            const x = 35 + i * 70,
              t = x / 280,
              y = 3 + 54 * t * (1 - t);
            return (
              <g key={x} transform={`translate(${x} ${y})`}>
                <path d="M0 0v4" stroke="#789184" strokeWidth="1" />
                <ellipse cx="0" cy="7" rx="2.3" ry="3.7" fill={color} />
              </g>
            );
          })}
        </pattern>
      </defs>
      <rect width="100%" height="34" fill={`url(#${pattern})`} />
    </svg>
  );
}

export function PrivacyGnome() {
  const { enabled, enable } = useContext(WinterContext);
  const [found, setFound] = useState(false);
  return (
    <div className="privacy-secret">
      <button
        className="privacy-gnome"
        aria-label="Маленький гном"
        title="Хто це тут?"
        onClick={() => {
          enable();
          setFound(true);
        }}
      >
        <svg viewBox="0 0 48 64" width="27" height="36" aria-hidden="true">
          <ellipse cx="24" cy="58" rx="19" ry="4" fill="#173e32" opacity=".15" />
          <path d="M9 51Q7 35 24 32Q41 35 39 51L34 57H14Z" fill="#245a47" />
          <path d="M12 33Q9 51 24 57Q39 51 36 33Z" fill="#f7f4e9" />
          <path d="M7 32Q16 19 28 3Q26 19 40 33Q24 38 7 32Z" fill="#c14844" />
          <path
            d="M10 32Q24 36 38 33"
            fill="none"
            stroke="#eee4cb"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <ellipse cx="24" cy="36" rx="6" ry="5" fill="#e5bba0" />
          <ellipse cx="15" cy="57" rx="7" ry="3" fill="#344b40" />
          <ellipse cx="33" cy="57" rx="7" ry="3" fill="#344b40" />
        </svg>
      </button>
      {found && enabled && (
        <p className="gnome-greeting" role="status">
          Ви знайшли гнома! З новорічним настроєм ✨
        </p>
      )}
    </div>
  );
}
