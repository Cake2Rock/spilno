"use client";
import { useEffect, useRef } from "react";
import { analyticsPages } from "../../domain/analytics.ts";
export default function usePageAnalytics(page: string, role: string | undefined) {
  const tracked = useRef(""),
    opened = useRef(false);
  useEffect(() => {
    if (role !== "visitor" || !Object.hasOwn(analyticsPages, page) || tracked.current === page)
      return;
    const track = () => {
      if (document.visibilityState !== "visible" || tracked.current === page) return;
      const entry = !opened.current;
      tracked.current = page;
      opened.current = true;
      void fetch("/api/analytics/event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ page, entry }),
        keepalive: true,
      }).catch(() => {});
    };
    const timer = setTimeout(track, 400);
    document.addEventListener("visibilitychange", track);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", track);
    };
  }, [page, role]);
}
