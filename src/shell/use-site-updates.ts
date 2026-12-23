"use client";
import { useEffect, useRef, useState } from "react";
import { createSiteUpdater } from "../domain/site-updates.ts";
import { SITE_VERSION } from "../shared/site-version.ts";

export default function useSiteUpdates(blocked: boolean) {
  const blockedRef = useRef(blocked);
  const [pending, setPending] = useState(false);
  useEffect(() => {
    blockedRef.current = blocked;
  }, [blocked]);
  useEffect(() => {
    if (SITE_VERSION === "development") return;
    let disposed = false,
      waiting = false,
      lastActivity = Date.now(),
      lastCheck = 0;
    try {
      if (sessionStorage.getItem("spilno-update-attempt") === SITE_VERSION)
        sessionStorage.removeItem("spilno-update-attempt");
    } catch {
      /* Storage is optional. */
    }
    const current = new URL(window.location.href);
    if (current.searchParams.get("_spilno_v") === SITE_VERSION) {
      current.searchParams.delete("_spilno_v");
      window.history.replaceState(window.history.state, "", current);
    }
    const isSafe = () =>
      !disposed &&
      !blockedRef.current &&
      !document.querySelector("[data-lecture-unsaved]") &&
      navigator.onLine &&
      document.visibilityState === "visible" &&
      Date.now() - lastActivity >= 15000 &&
      window.getSelection()?.isCollapsed !== false;
    const updater = createSiteUpdater({
      currentVersion: SITE_VERSION,
      isSafe,
      async fetchVersion() {
        const response = await fetch("/api/version", {
          cache: "no-store",
          signal: AbortSignal.timeout(8000),
        });
        if (!response.ok) throw new Error("Version unavailable");
        const value: unknown = await response.json();
        if (
          !value ||
          typeof value !== "object" ||
          !("version" in value) ||
          typeof value.version !== "string"
        )
          throw new Error("Invalid version");
        return value.version;
      },
      onPending(value) {
        waiting = value;
        if (!disposed) setPending(value);
      },
      reload(version) {
        const url = new URL(window.location.href);
        if (url.searchParams.get("_spilno_v") === version) return;
        try {
          if (sessionStorage.getItem("spilno-update-attempt") === version) return;
          sessionStorage.setItem("spilno-update-attempt", version);
        } catch {
          /* The URL also prevents repeated reloads if storage is unavailable. */
        }
        url.searchParams.set("_spilno_v", version);
        window.location.replace(url);
      },
    });
    const check = () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      lastCheck = Date.now();
      void updater.check();
    };
    const activity = () => {
      lastActivity = Date.now();
    };
    for (const event of ["pointerdown", "keydown", "input"])
      document.addEventListener(event, activity, true);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", check);
    const poll = window.setInterval(check, 60000);
    const idle = window.setInterval(() => {
      if (waiting && isSafe() && Date.now() - lastCheck >= 10000) check();
    }, 2000);
    check();
    return () => {
      disposed = true;
      clearInterval(poll);
      clearInterval(idle);
      for (const event of ["pointerdown", "keydown", "input"])
        document.removeEventListener(event, activity, true);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", check);
    };
  }, []);
  return pending;
}
