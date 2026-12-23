import { useEffect, useRef, useState } from "react";
import { endpoint } from "./local-client";

export type CuePoint = { at: number; end?: number };

type Props = {
  id: string;
  point: CuePoint | null;
  active: boolean;
  connected: boolean;
  track: (time: number) => void;
};

export function YouTubePlayer({ id, point, active, connected, track }: Props) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [blocked, setBlocked] = useState(false);
  const [state, setState] = useState<"loading" | "ready" | "fallback">(
    connected ? "loading" : "fallback",
  );
  useEffect(() => {
    if (state === "fallback") return;
    const timeout = state === "loading" ? setTimeout(() => setState("fallback"), 12000) : undefined;
    function receive({ origin, source, data }: MessageEvent) {
      if (origin !== endpoint || source !== frame.current?.contentWindow) return;
      if (data?.event === "ready") setState("ready");
      if (data?.event === "unavailable") setState("fallback");
      if (data?.event === "blocked") setBlocked(true);
      if (data?.event === "time" && Number.isFinite(data.time)) {
        setBlocked(false);
        track(data.time);
      }
    }
    window.addEventListener("message", receive);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener("message", receive);
    };
  }, [state, track]);

  useEffect(() => {
    if (state === "ready" && point) frame.current?.contentWindow?.postMessage(point, endpoint);
  }, [state, point]);
  useEffect(() => {
    if (!active && state === "ready")
      frame.current?.contentWindow?.postMessage({ pause: true }, endpoint);
  }, [active, state]);

  const start = Math.floor(point?.at ?? 0);
  const query = new URLSearchParams({ playsinline: "1", start: String(start) });
  if (point) query.set("autoplay", "1");
  if (point?.end) query.set("end", String(Math.ceil(point.end)));
  // Direct embedding still works without the local module, for imported captions.
  const fallback = state === "fallback";
  const src = fallback
    ? "https://www.youtube-nocookie.com/embed/" + id + "?" + query
    : endpoint + "/player#" + id;
  return (
    <>
      {(!fallback || active) && (
        <iframe
          ref={frame}
          className="lecture-youtube"
          title="Відео з YouTube"
          referrerPolicy="strict-origin-when-cross-origin"
          src={src}
          allow="autoplay; encrypted-media; picture-in-picture"
          allowFullScreen
        />
      )}
      {blocked && !fallback && <p role="status">Натисніть відтворення у плеєрі YouTube.</p>}
      <a
        className="lecture-external"
        target="_blank"
        rel="noopener noreferrer"
        href={"https://www.youtube.com/watch?v=" + id + "&t=" + start + "s"}
      >
        Відкрити на YouTube ↗
      </a>
    </>
  );
}
