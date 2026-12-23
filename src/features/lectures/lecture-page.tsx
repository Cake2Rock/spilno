import { Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "../../shared/ui/primitives";
import { useRecording } from "./use-recording";
import { Transcript } from "./transcript";
import { LinkForm, PastedTranscript, Processing } from "./recording-source";
import { YouTubePlayer, type CuePoint } from "./youtube-player";
const formats = ".mp4,.webm,.m4a,.wav,.mp3,.mov,.mkv,.ogg,.flac,.srt,.vtt,.json";

export default function LecturePage({ active }: { active: boolean }) {
  const recording = useRecording();
  const { youtube } = recording;
  const [point, setPoint] = useState<CuePoint | null>(null);
  const { file, url, connected, job, hasText, status, open, run, clear, check } = recording;
  const [drag, setDrag] = useState(false);
  const [scan, setScan] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [time, setTime] = useState(0);
  const [playable, setPlayable] = useState(false);
  const media = useRef<HTMLVideoElement>(null);
  const mediaPanel = useRef<HTMLDivElement>(null);
  const previewEnd = useRef<number | undefined>(undefined);
  const picker = useRef<HTMLInputElement>(null);
  const video = file && !file.type.startsWith("audio/") && /\.(mp4|mov|webm|mkv)$/i.test(file.name);
  const local = ["127.0.0.1", "localhost"].includes(location.hostname) && location.port === "8897";
  useEffect(() => {
    if (!active) media.current?.pause();
  }, [active]);
  useEffect(() => {
    previewEnd.current = undefined;
    setPoint(null);
    setSpeed(1);
    setTime(0);
    setPlayable(false);
  }, [url, youtube]);
  function seek(seconds: number, stopAt?: number) {
    const panel = mediaPanel.current;
    if (panel && !stopAt && window.innerWidth <= 900 && panel.getBoundingClientRect().top < -30)
      panel.scrollIntoView({ block: "start" });
    if (youtube) {
      setPoint({ at: seconds, end: stopAt });
      setTime(seconds);
      return;
    }
    const player = media.current;
    if (!player) return;
    previewEnd.current = stopAt;
    player.currentTime = seconds;
    setTime(seconds);
    void player.play().catch(() => {});
  }
  function track(player: HTMLVideoElement) {
    setTime(player.currentTime);
    if (previewEnd.current !== undefined && player.currentTime >= previewEnd.current) {
      previewEnd.current = undefined;
      player.pause();
    }
  }
  const locked = recording.editing !== null;
  function pick(accept: string) {
    if (!picker.current) return;
    picker.current.accept = accept;
    picker.current.click();
  }
  return (
    <section
      className={"lecture" + (hasText ? " with-text" : "")}
      data-lecture-unsaved={recording.unsaved ? "true" : undefined}
    >
      <input
        type="file"
        hidden
        aria-label="Файл лекції"
        accept={formats}
        ref={picker}
        onChange={(e) => {
          const input = e.currentTarget.files?.[0];
          e.currentTarget.value = "";
          if (input) void open(input);
        }}
      />
      <div ref={mediaPanel} className="lecture-media">
        {youtube ? (
          <YouTubePlayer
            key={youtube}
            id={youtube}
            point={point}
            active={active}
            connected={!!connected}
            track={setTime}
          />
        ) : !file ? (
          <button
            className={"lecture-drop" + (drag ? " over" : "")}
            disabled={locked || !!job}
            onClick={() => pick(formats)}
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              const input = e.dataTransfer.files[0];
              if (input) void open(input);
            }}
          >
            <Upload size={26} strokeWidth={1.6} aria-hidden />
            <strong>{hasText ? "Додати запис для перегляду" : "Вибрати запис пари"}</strong>
            <span>Перетягніть відео або аудіо сюди</span>
            <span>До 4 ГБ · до 6 годин</span>
          </button>
        ) : (
          <>
            <div className="lecture-player-title">
              <h2 title={file.name}>{file.name}</h2>
              {playable && (
                <select
                  aria-label="Швидкість відтворення"
                  value={speed}
                  onChange={(event) => {
                    if (media.current) media.current.playbackRate = Number(event.target.value);
                  }}
                >
                  {[0.75, 1, 1.25, 1.5, 1.75, 2].map((rate) => (
                    <option key={rate} value={rate}>
                      {rate.toLocaleString("uk")}×
                    </option>
                  ))}
                </select>
              )}
            </div>
            {url && (
              <video
                className={video ? "" : "lecture-audio"}
                key={url}
                controls
                playsInline
                preload="metadata"
                ref={media}
                src={url}
                onLoadedMetadata={() => setPlayable(true)}
                onRateChange={(e) => setSpeed(e.currentTarget.playbackRate)}
                onError={() => setPlayable(false)}
                onTimeUpdate={(e) => track(e.currentTarget)}
                onPause={() => {
                  previewEnd.current = undefined;
                }}
              />
            )}
            {!playable && url && (
              <small>Для перегляду в браузері рекомендовано MP4 або WebM.</small>
            )}
          </>
        )}
        {job ? (
          <Processing recording={recording} />
        ) : (
          file &&
          connected && (
            <div className="lecture-controls lecture-recognize">
              {video && (
                <label className="lecture-scan">
                  <input
                    type="checkbox"
                    checked={scan}
                    onChange={(e) => setScan(e.target.checked)}
                  />
                  Зчитати слайди
                </label>
              )}
              <Button
                primary={!hasText}
                disabled={locked}
                onClick={() => void run(!!video && scan)}
              >
                {hasText ? "Розпізнати заново" : "Розпізнати мовлення"}
              </Button>
            </div>
          )
        )}
        {hasText && !job && !file && !youtube && <LinkForm recording={recording} />}
        {status && (
          <p className="lecture-status" role="status">
            {status}
          </p>
        )}
        {!job && (
          <div className="lecture-controls lecture-files">
            <button disabled={locked} onClick={() => pick(".srt,.vtt,.json")}>
              {hasText ? "Імпортувати інший текст" : "Відкрити субтитри чи проєкт"}
            </button>
            {(file || youtube || hasText) && (
              <button disabled={locked} onClick={clear}>
                Очистити
              </button>
            )}
          </div>
        )}
        {connected === false && !youtube && !hasText && (
          <div className="lecture-offline">
            {local ? (
              <>
                <p>
                  Щоб розпізнавати записи, виконайте <code>npm run lectures:setup</code> і
                  перезапустіть демо.
                </p>
                <Button onClick={() => void check()}>Перевірити підключення</Button>
              </>
            ) : (
              <p>
                Розпізнавання записів доступне в локальній версії. Тут можна відкрити SRT, VTT або
                JSON.
              </p>
            )}
          </div>
        )}
      </div>
      {hasText ? (
        <Transcript
          key={recording.revision}
          recording={recording}
          time={time}
          seek={playable || youtube ? seek : undefined}
        />
      ) : (
        <div className="lecture-intro">
          <h2>Важливі моменти</h2>
          {youtube && !job ? (
            <PastedTranscript paste={recording.paste} />
          ) : (
            <>
              <p>
                Знайдіть пояснення, запитання й завдання в записі. Натисніть на мітку, щоб перейти
                до потрібної репліки.
              </p>
              {!file && !job && (
                <>
                  <LinkForm recording={recording} />
                  <small>
                    {connected === false
                      ? "Для YouTube додайте текст із часовими мітками. Записи з Диска відкривайте локально."
                      : "YouTube — відео з доступними субтитрами. Google Диск — файл, відкритий для завантаження."}
                  </small>
                </>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
