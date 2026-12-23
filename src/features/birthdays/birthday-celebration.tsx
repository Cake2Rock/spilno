"use client";
import { PartyPopper, X } from "lucide-react";
import { useEffect, useState, type CSSProperties } from "react";
import { birthdayWishes, nextBirthdayWish } from "../../domain/birthday-wishes.ts";
import type { Entity } from "../../domain/index.ts";
import { BrandSymbol } from "../../shared/ui/brand.tsx";
import LegalLinks from "../../shared/ui/legal-links.tsx";

const months = [
  "Січень",
  "Лютий",
  "Березень",
  "Квітень",
  "Травень",
  "Червень",
  "Липень",
  "Серпень",
  "Вересень",
  "Жовтень",
  "Листопад",
  "Грудень",
];
const names = (people: Entity[]) =>
  people.map((s) => [s.firstName, s.lastName].filter(Boolean).join(" ")).join(" · ");
const visitWishes = new Map<string, number>();
function useWish(date: string, people: Entity[]) {
  const key =
    "spilno-birthday:" +
    date +
    ":" +
    people
      .map((s) => s.id)
      .sort()
      .join(",");
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (!people.length) return;
    let chosen = visitWishes.get(key);
    if (chosen === undefined) {
      let previous: number | undefined;
      try {
        const saved = sessionStorage.getItem(key);
        if (saved !== null) previous = Number(saved);
      } catch {
        /* Storage is optional. */
      }
      chosen = nextBirthdayWish(previous);
      visitWishes.set(key, chosen);
      try {
        sessionStorage.setItem(key, String(chosen));
      } catch {
        /* Wishes also work when storage is unavailable. */
      }
    }
    setIndex(chosen);
  }, [key, people.length]);
  return birthdayWishes[index];
}
function BirthdayBurst() {
  const colors = ["#dfaa52", "#bd86ba", "#739d8a", "#e6a397", "#b5a0d6"];
  return (
    <div className="birthday-burst" aria-hidden="true">
      <PartyPopper className="birthday-popper left" size={46} />
      <PartyPopper className="birthday-popper right" size={46} />
      {Array.from({ length: 36 }, (_, i) => (
        <i
          key={i}
          style={
            {
              "--piece-color": colors[i % colors.length],
              "--launch-x": `${(i % 2 ? 1 : -1) * (70 + ((i * 31) % 320))}px`,
              "--launch-y": `${-90 - ((i * 37) % 250)}px`,
              "--spin": `${(i % 2 ? 1 : -1) * (90 + i * 23)}deg`,
              animationDelay: `${(i % 6) * 0.035}s`,
              left: i % 2 ? "64%" : "36%",
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
export function BirthdayLoading({
  people,
  date,
  error,
  onRetry,
  onContinue,
}: {
  people: Entity[];
  date: string;
  error: string;
  onRetry: () => void;
  onContinue: () => void;
}) {
  const wish = useWish(date, people),
    celebrating = people.length > 0;
  return (
    <div className={"loading-screen" + (celebrating ? " birthday-loading" : "")}>
      <div className="loading-brand-stage">
        <BrandSymbol />
        {celebrating && <BirthdayBurst />}
      </div>
      <h2>{celebrating ? "З днем народження!" : "Спільно"}</h2>
      {celebrating ? (
        <>
          <p className="birthday-loading-names">{names(people)}</p>
          <p className="birthday-loading-wish">{wish}</p>
        </>
      ) : (
        <p className="loading-description">Розклад, дедлайни та журнал університетської групи.</p>
      )}
      <p role="status">
        {error ||
          (celebrating
            ? "Святковий настрій готовий. Відкриваємо простір…"
            : "Збираємо твій навчальний простір…")}
      </p>
      {error && (
        <button className="birthday-action" onClick={onRetry}>
          Спробувати ще раз
        </button>
      )}
      {celebrating && !error && (
        <button className="birthday-action" onClick={onContinue}>
          Відкрити простір
        </button>
      )}
      <LegalLinks />
    </div>
  );
}
export default function BirthdayBanner({ people, date }: { people: Entity[]; date: string }) {
  const wish = useWish(date, people);
  return (
    <section className="panel birthday-banner" aria-label="Привітання з днем народження">
      <div className="birthday-message">
        <span className="eyebrow birthday-eyebrow">Сьогодні святкуємо</span>
        <h2>{names(people)}</h2>
        <p className="birthday-wish">{wish}</p>
      </div>
      <BirthdayIllustration />
    </section>
  );
}
function BirthdayIllustration() {
  return (
    <svg
      className="birthday-art"
      width="132"
      height="108"
      viewBox="0 0 132 108"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M31 88H101" opacity=".65" />
      <rect x="37" y="68" width="58" height="20" rx="4" />
      <path d="M45 68V52a4 4 0 0 1 4-4h34a4 4 0 0 1 4 4v16" />
      <path d="M45 56H51v4a3 3 0 0 0 6 0v-4H63v6a3 3 0 0 0 6 0v-6H75v4a3 3 0 0 0 6 0v-4H87" />
      <path d="M37 77H95" opacity=".5" />
      <path d="M55 48V36M66 48V32M77 48V36" />
      <g className="birthday-flames">
        <path d="M55 33c-5-3-2-6 0-9 2 3 5 6 0 9ZM66 29c-5-3-2-6 0-9 2 3 5 6 0 9ZM77 33c-5-3-2-6 0-9 2 3 5 6 0 9Z" />
      </g>
      <g className="birthday-sparkles">
        <path d="m102 27 2 5 5 2-5 2-2 5-2-5-5-2 5-2 2-5Zm-80 30 1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5 1.5-4Z" />
        <path d="m31 29 3 4m76 25-3 3m-9 16 3 2M40 15l-1 4" />
        <circle cx="21" cy="43" r="1" />
        <circle cx="94" cy="15" r="1" />
      </g>
    </svg>
  );
}
export function BirthdayField({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const [month = "", day = ""] = (value || "").split("-");
  const limit = month ? new Date(Date.UTC(2000, Number(month), 0)).getUTCDate() : 31;
  const change = (m: string, d: string) => onChange(!m && !d ? "" : `${m}-${d}`);
  return (
    <fieldset className="birthday-field span-two">
      <legend>День народження</legend>
      <div>
        <label>
          День
          <select
            aria-label="День народження — день"
            value={day}
            required={!!month}
            onChange={(e) => change(month, e.target.value)}
          >
            <option value="">День</option>
            {Array.from({ length: limit }, (_, i) => {
              const v = String(i + 1).padStart(2, "0");
              return (
                <option key={v} value={v}>
                  {i + 1}
                </option>
              );
            })}
          </select>
        </label>
        <label>
          Місяць
          <select
            aria-label="День народження — місяць"
            value={month}
            required={!!day}
            onChange={(e) => {
              const m = e.target.value;
              const max = m ? new Date(Date.UTC(2000, Number(m), 0)).getUTCDate() : 31;
              change(m, Number(day) > max ? "" : day);
            }}
          >
            <option value="">Місяць</option>
            {months.map((name, i) => (
              <option key={name} value={String(i + 1).padStart(2, "0")}>
                {name}
              </option>
            ))}
          </select>
        </label>
        {value && (
          <button
            type="button"
            className="icon-btn"
            aria-label="Прибрати дату народження"
            title="Прибрати дату"
            onClick={() => onChange("")}
          >
            <X size={18} />
          </button>
        )}
      </div>
      <small>Лише день і місяць.</small>
    </fieldset>
  );
}
