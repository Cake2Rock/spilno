import { LayoutGrid, LogIn, LogOut, Menu, Moon, Search, Sun } from "lucide-react";
import { isOwner } from "../domain/access";
import { WinterGarland } from "../features/seasonal/winter-theme";
import { isSettingsPage } from "../features/settings/settings-navigation";
import { api } from "../shared/api/client";
import Brand from "../shared/ui/brand";
import { FinishSwitch, type useFinish } from "./finish-switch";
import { managementLinks, nav, pageTitle } from "./navigation";
import type { DashboardModel } from "./model";

type Props = { model: DashboardModel };
export function ClassicSidebar({ model }: Props) {
  const { menu, setMenu, go, data, page, isAdmin, upcoming, payload, run, setModal } = model;
  return (
    <>
      {menu && <div className="mobile-shade" onClick={() => setMenu(false)} />}
      <aside className={"sidebar " + (menu ? "open" : "")}>
        <button className="brand" onClick={() => go("overview")} aria-label="Спільно — головна">
          <Brand />
        </button>
        <div className="group-switch">
          <span className="group-avatar">{data.settings.group.slice(0, 2)}</span>
          <div>
            <strong title={data.settings.group}>{data.settings.group}</strong>
            <small>{data.settings.faculty}</small>
          </div>
        </div>
        <div className="nav-caption">НАВЧАЛЬНИЙ ПРОСТІР</div>
        <nav aria-label="Навчальний простір">
          {nav
            .filter(([key]) => key !== "attendance" || isAdmin)
            .map(([key, label, Icon]) => (
              <button
                key={key}
                className={page === key ? "active" : ""}
                aria-current={page === key ? "page" : undefined}
                onClick={() => go(key)}
              >
                <Icon size={18} />
                <span>{label}</span>
                {key === "deadlines" && upcoming.length > 0 && <b>{upcoming.length}</b>}
              </button>
            ))}
        </nav>
        {isAdmin && (
          <>
            <div className="nav-caption admin-caption">КЕРУВАННЯ</div>
            <nav className="admin-nav" aria-label="Керування">
              {managementLinks(payload.role).map(([key, label, Icon]) => (
                <button
                  key={key}
                  className={
                    page === key || (key === "settings" && isSettingsPage(page)) ? "active" : ""
                  }
                  onClick={() => go(key)}
                >
                  <Icon size={17} />
                  <span>{label}</span>
                </button>
              ))}
            </nav>
          </>
        )}
        <div className="sidebar-bottom">
          <div className="sidebar-user">
            <span className="user-avatar">{isAdmin ? "С" : "Г"}</span>
            <div>
              <strong>
                {isOwner(payload?.role)
                  ? "Власник сайту"
                  : isAdmin
                    ? "Староста групи"
                    : "Простір групи"}
              </strong>
              <small>{isAdmin ? "Режим керування" : "Гостьовий перегляд"}</small>
            </div>
            <button
              className="icon-btn"
              title={isAdmin ? "Вийти" : "Увійти"}
              onClick={() =>
                isAdmin
                  ? run(() => api("logout", {}), "Ви вийшли з облікового запису")
                  : setModal({
                      type: payload.setupRequired ? "setup" : "login",
                    })
              }
            >
              {isAdmin ? <LogOut size={17} /> : <LogIn size={17} />}
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}

export function ClassicToolbar({
  model,
  appearance,
}: Props & { appearance: ReturnType<typeof useFinish> }) {
  const { menu, setMenu, page, setModal, dark, toggleTheme, now } = model;
  return (
    <header className="topbar">
      <div className="breadcrumb">
        <button className="mobile-menu icon-btn" aria-label="Меню" onClick={() => setMenu(!menu)}>
          <Menu size={20} />
        </button>
        <span className="crumb-home">
          <LayoutGrid size={16} /> Простір групи
        </span>
        <span className="crumb-slash">/</span>
        <strong>{pageTitle(page)}</strong>
      </div>
      <div className="top-actions">
        <button
          aria-label="Пошук"
          className="search-button"
          onClick={() => setModal({ type: "search" })}
        >
          <Search size={16} />
          <span>Пошук у просторі</span>
        </button>
        <span className="top-divider" />
        <FinishSwitch {...appearance} />
        <button
          className="icon-btn"
          aria-label={dark ? "Світла тема" : "Темна тема"}
          onClick={toggleTheme}
        >
          {dark ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        <span className="timezone">
          Київ <span>{now.time}</span>
        </span>
      </div>
      <WinterGarland />
    </header>
  );
}

export function DemoBanner({ model }: Props) {
  const { isAdmin, go, setModal, payload } = model;
  return (
    <div className="demo-banner">
      <span>Тестовий простір</span>
      <button
        onClick={() =>
          isAdmin
            ? go("settings")
            : setModal({
                type: payload.setupRequired ? "setup" : "login",
              })
        }
      >
        {isAdmin ? "Налаштування" : payload.setupRequired ? "Створити профіль" : "Увійти"}{" "}
      </button>
    </div>
  );
}
