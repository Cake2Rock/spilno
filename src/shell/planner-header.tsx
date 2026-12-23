import { useEffect, useRef } from "react";
import { ChevronDown, LogOut, Moon, Search, Sun, UserRound } from "lucide-react";
import { isOwner } from "../domain/access";
import { WinterGarland } from "../features/seasonal/winter-theme";
import { api } from "../shared/api/client";
import Brand from "../shared/ui/brand";
import { FinishSwitch, type useFinish } from "./finish-switch";
import type { DashboardModel } from "./model";
import { managementLinks, nav } from "./navigation";

function Account({ model }: { model: DashboardModel }) {
  const { isAdmin, payload, page, setModal, go, run } = model;
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function dismiss(event: Event) {
      if (menu.current && !menu.current.contains(event.target as Node)) menu.current.open = false;
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, []);
  if (!isAdmin)
    return (
      <button
        className="planner-login"
        aria-label={payload.setupRequired ? "Створити профіль" : "Увійти"}
        onClick={() => setModal({ type: payload.setupRequired ? "setup" : "login" })}
      >
        <UserRound size={17} />
        <span>{payload.setupRequired ? "Створити профіль" : "Увійти"}</span>
      </button>
    );
  const owner = isOwner(payload.role);
  return (
    <details
      className="planner-account"
      ref={menu}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.currentTarget.open = false;
          event.currentTarget.querySelector("summary")?.focus();
        }
      }}
    >
      <summary className="planner-login">
        {owner ? "Власник" : "Староста"} <ChevronDown size={15} />
      </summary>
      <div>
        {managementLinks(payload.role).map(([key, label, Icon]) => (
          <button
            key={key}
            aria-current={page === key ? "page" : undefined}
            onClick={() => {
              if (menu.current) menu.current.open = false;
              go(key);
            }}
          >
            <Icon size={18} />
            {label}
          </button>
        ))}
        <button onClick={() => run(() => api("logout", {}), "Ви вийшли з облікового запису")}>
          <LogOut size={18} />
          Вийти
        </button>
      </div>
    </details>
  );
}

export function PlannerHeader({
  model,
  appearance,
}: {
  model: DashboardModel;
  appearance: ReturnType<typeof useFinish>;
}) {
  const { data, page, go, isAdmin, dark, toggleTheme, setModal, setView } = model;
  useEffect(() => {
    if (window.matchMedia("(max-width: 660px)").matches) setView("day");
  }, [setView]);
  return (
    <header className="planner-header">
      <div className="planner-bar">
        <button className="brand" onClick={() => go("overview")} aria-label="Спільно — головна">
          <Brand />
        </button>
        <nav aria-label="Навчальний простір">
          {nav
            .filter(([key]) => key !== "attendance" || isAdmin)
            .map(([key, label, Icon]) => (
              <button
                key={key}
                data-section={key}
                aria-label={label}
                aria-current={page === key ? "page" : undefined}
                onClick={() => go(key)}
              >
                {key === "attendance" ? (
                  <>
                    <span className="nav-attendance">{label}</span>
                    <span className="nav-register">Журнал</span>
                    <Icon className="nav-register-icon" aria-hidden="true" size={18} />
                  </>
                ) : key === "overview" || key === "subjects" ? (
                  <>
                    <span>{label}</span>
                    <Icon className="narrow-nav-icon" aria-hidden="true" size={19} />
                  </>
                ) : (
                  label
                )}
              </button>
            ))}
        </nav>
        <div className="planner-tools">
          <span className="planner-group" title={data.settings.faculty}>
            {data.settings.group} · Демо
          </span>
          <button
            className="icon-btn"
            aria-label="Пошук"
            title="Пошук"
            onClick={() => setModal({ type: "search" })}
          >
            <Search size={20} />
          </button>
          <FinishSwitch {...appearance} />
          <button
            className="icon-btn"
            title={dark ? "Світла тема" : "Темна тема"}
            aria-label={dark ? "Світла тема" : "Темна тема"}
            onClick={toggleTheme}
          >
            {dark ? <Sun size={19} /> : <Moon size={19} />}
          </button>
          <Account model={model} />
        </div>
      </div>
      <WinterGarland />
    </header>
  );
}
