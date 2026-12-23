import { useCallback, useEffect, useRef, useState } from "react";
import type { Period } from "../features/deadlines/deadline-query";
import { mayDismissEditor, routeForHash } from "../shared/dialogs/dialog-navigation";
import type { Modal } from "../shared/forms/types";
import { adminNav, nav } from "./navigation";

const pages = new Set<string>([...nav, ...adminNav].map(([key]) => key));

function useColorScheme() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const theme = localStorage.getItem("spilno-theme") === "dark";
    setDark(theme);
    document.documentElement.dataset.theme = theme ? "dark" : "light";
  }, []);
  function toggleTheme() {
    const theme = dark ? "light" : "dark";
    setDark(!dark);
    localStorage.setItem("spilno-theme", theme);
    document.documentElement.dataset.theme = theme;
  }
  return { dark, toggleTheme };
}

function editorState() {
  return document.querySelector<HTMLFormElement>("form[data-editor-state]")?.dataset.editorState;
}

function useDialogs() {
  const [modal, updateModal] = useState<Modal | null>(null);
  const [menu, setMenu] = useState(false);
  const setModal = useCallback((next: Modal | null, options?: { saved: true }) => {
    if (!options?.saved && !mayDismissEditor(editorState(), (message) => window.confirm(message)))
      return false;
    updateModal(next);
    return true;
  }, []);
  useEffect(() => {
    if (modal?.type !== "form" && modal?.type !== "deadline-link") return;
    const warn = (event: BeforeUnloadEvent) => {
      if (!editorState()) return;
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [modal]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setModal(null);
        setMenu(false);
      }
      if (
        (e.key === "/" &&
          !["INPUT", "TEXTAREA", "SELECT"].includes((e.target as HTMLElement).tagName)) ||
        (e.key === "k" && (e.ctrlKey || e.metaKey))
      ) {
        e.preventDefault();
        setModal({ type: "search" });
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [setModal]);
  useEffect(() => {
    if (modal) {
      const old = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = old;
      };
    }
  }, [modal]);

  return { modal, setModal, menu, setMenu };
}

export function useNavigation(today: string, setJournalLesson: (id: string) => void) {
  const dialogs = useDialogs();
  const { setModal, setMenu } = dialogs;
  const theme = useColorScheme();
  const [page, setPage] = useState("overview");
  const currentPage = useRef("overview");
  const [date, setDate] = useState(today);
  const [view, setView] = useState<"week" | "day">("week");
  const [semester, setSemester] = useState("");
  const [subject, setSubject] = useState("");
  const [period, setPeriod] = useState<Period>("upcoming");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const previousToday = useRef(today);
  useEffect(() => {
    const previous = previousToday.current;
    setDate((selected) => (selected === previous ? today : selected));
    previousToday.current = today;
  }, [today]);

  const selectPage = useCallback(
    (destination: string) => {
      currentPage.current = destination;
      setPage(destination);
      setMenu(false);
      setSubject("");
      setJournalLesson("");
    },
    [setMenu, setJournalLesson],
  );

  useEffect(() => {
    function syncHash() {
      const route = routeForHash(window.location.hash, pages);
      // go() already selected this page and may have opened a particular journal.
      if (route.page === currentPage.current && !route.invite) return;
      const next = route.invite ? { type: "owner-setup", value: { invite: route.invite } } : null;
      const accepted = setModal(next);
      if (accepted) selectPage(route.page);
      if (!accepted || route.invite)
        window.history.replaceState(window.history.state, "", "#" + currentPage.current);
    }
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, [selectPage, setModal]);

  function go(destination: string) {
    if (!setModal(null)) return;
    selectPage(destination);
    window.location.hash = destination;
  }
  return {
    ...dialogs,
    ...theme,
    page,
    go,
    date,
    setDate,
    view,
    setView,
    semester,
    setSemester,
    subject,
    setSubject,
    period,
    setPeriod,
    from,
    setFrom,
    to,
    setTo,
  };
}
