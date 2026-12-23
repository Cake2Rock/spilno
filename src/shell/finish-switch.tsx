"use client";
import { useEffect, useState } from "react";
import { Layers2 } from "lucide-react";

const finishes = { planner: "Щоденник", compact: "Компактно", classic: "Класика" };
type Finish = keyof typeof finishes;
const preference = "spilno-test-layout";

export function useFinish() {
  const [finish, setFinish] = useState<Finish>("planner");
  useEffect(() => {
    try {
      const saved = localStorage.getItem(preference);
      if (saved === "glass") setFinish("compact");
      if (saved === "compact" || saved === "classic") setFinish(saved);
    } catch {}
  }, []);
  useEffect(() => {
    document.documentElement.toggleAttribute("data-compact", finish === "compact");
    document.documentElement.toggleAttribute("data-planner", finish !== "classic");
    return () => {
      document.documentElement.removeAttribute("data-compact");
      document.documentElement.removeAttribute("data-planner");
    };
  }, [finish]);

  function choose(next: Finish) {
    setFinish(next);
    try {
      localStorage.setItem(preference, next);
    } catch {}
  }
  return { finish, choose };
}

export function FinishSwitch({ finish, choose }: ReturnType<typeof useFinish>) {
  return (
    <label className="finish-switch" title={"Оформлення · " + finishes[finish]}>
      <Layers2 size={19} aria-hidden="true" />
      <span>{finishes[finish]}</span>
      <select
        aria-label="Оформлення"
        value={finish}
        onChange={(event) => choose(event.target.value as Finish)}
      >
        {Object.entries(finishes).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}
