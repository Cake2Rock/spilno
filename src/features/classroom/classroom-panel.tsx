"use client";
import { ExternalLink, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import type { Entity } from "../../domain/index.ts";

async function api<T = Record<string, unknown>>(path: string, body?: unknown) {
  const r = await fetch(
    "/api/classroom/" + path,
    body === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
  );
  const data = (await r.json()) as any;
  if (!r.ok) throw new Error(data.error || "Не вдалося виконати дію");
  return data as T;
}
type Course = { id: string; name: string; section?: string };
type Mapping = { courseId: string; subjectId: string };
type ClassroomStatus = {
  configured: boolean;
  encryptionReady: boolean;
  connected: boolean;
  email: string;
  clientId: string;
  redirectUri: string;
  enabled: boolean;
  mappings: Mapping[];
  error?: string;
  schedule?: { intervalMinutes: number };
  lastSync?: { at: string; created: number; updated: number; hidden: number };
};

export default function ClassroomPanel({
  subjects,
  refresh,
}: {
  subjects: Entity[];
  refresh: () => Promise<any>;
}) {
  const [status, setStatus] = useState<ClassroomStatus | null>(null),
    [courses, setCourses] = useState<Course[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({}),
    [enabled, setEnabled] = useState(false);
  const [clientId, setClientId] = useState(""),
    [clientSecret, setClientSecret] = useState("");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const [dirty, setDirty] = useState(false);
  async function load() {
    const value = await api<ClassroomStatus>("status");
    setStatus(value);
    setClientId(value.clientId);
    setEnabled(value.enabled);
    setMapping(Object.fromEntries(value.mappings.map((m) => [m.courseId, m.subjectId])));
    setDirty(false);
    if (value.connected) setCourses((await api<{ courses: Course[] }>("courses")).courses);
    else setCourses([]);
  }
  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, []);
  async function run(fn: () => Promise<void>, success: string) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await fn();
      await load();
      await refresh();
      setMessage(success);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const redirectUri =
    status?.redirectUri ||
    (typeof window !== "undefined" ? window.location.origin + "/api/classroom/callback" : "");
  return (
    <div className="classroom">
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}
      <section className="classroom-section">
        <h2>Обліковий запис Google</h2>
        {!status && !error && <p role="status">Завантаження…</p>}
        {status && (
          <>
            <p>
              {status.connected ? (
                <>
                  <strong>{status.email}</strong> · Підключено
                </>
              ) : (
                "Обліковий запис не підключено."
              )}{" "}
              Доступ лише для читання. Пароль вводиться на сторінці Google.
            </p>
            <p className="classroom-disclosure">
              Дедлайни будуть публічними. Підключайте лише курси, матеріали яких можна поширювати.{" "}
              <a href="/privacy" target="_blank" rel="noopener noreferrer">
                Політика конфіденційності
              </a>
              {" · "}
              <a href="/terms" target="_blank" rel="noopener noreferrer">
                Умови користування
              </a>
            </p>
            <div className="classroom-actions">
              {status.configured && (
                <button
                  className={status.connected ? "btn" : "btn primary"}
                  disabled={busy || !status.encryptionReady}
                  onClick={() => {
                    setBusy(true);
                    setError("");
                    api<{ url: string }>("connect", {})
                      .then((v) => window.location.assign(v.url))
                      .catch((e) => {
                        setError(e.message);
                        setBusy(false);
                      });
                  }}
                >
                  {status.connected ? "Змінити Google-акаунт" : "Увійти через Google"}
                </button>
              )}
              {status.connected && (
                <button
                  className="btn"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await api("disconnect", {});
                    }, "Google-акаунт відключено. Імпортовані дедлайни збережено.")
                  }
                >
                  Відключити
                </button>
              )}
            </div>
            {status.error && (
              <p className="notice error" role="alert">
                {status.error}
              </p>
            )}
            {!status.encryptionReady && (
              <p className="notice error" role="alert">
                На сервері потрібно налаштувати шифрування Classroom.
              </p>
            )}
          </>
        )}
      </section>
      {status?.connected && (
        <section className="classroom-section">
          <div className="classroom-heading">
            <h2>Курси та предмети</h2>
            <button
              className="btn"
              disabled={busy || dirty}
              onClick={() =>
                run(async () => {
                  setCourses((await api<{ courses: Course[] }>("courses")).courses);
                }, "Список курсів оновлено")
              }
            >
              <RefreshCw size={16} />
              Оновити курси
            </button>
          </div>
          <p>
            Оберіть предмет для кожного курсу. Імпортуються опубліковані завдання для всієї групи зі
            строком здачі. Матеріали відкриваються за посиланнями з дозволами Google.
          </p>
          {courses.length ? (
            courses.map((course) => (
              <label className="classroom-mapping" key={course.id}>
                <span>
                  <strong>{course.name}</strong>
                  {course.section && <small>{course.section}</small>}
                </span>
                <select
                  aria-label={"Предмет для курсу " + course.name}
                  value={mapping[course.id] || ""}
                  disabled={busy}
                  onChange={(e) => {
                    setMapping((v) => ({ ...v, [course.id]: e.target.value }));
                    setDirty(true);
                  }}
                >
                  <option value="">Не імпортувати</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
            ))
          ) : (
            <p>Немає доступних активних курсів. Перевірте Google-акаунт та участь у курсах.</p>
          )}
          <label className="classroom-sync">
            <input
              type="checkbox"
              checked={enabled}
              disabled={busy}
              onChange={(e) => {
                setEnabled(e.target.checked);
                setDirty(true);
              }}
            />
            Оновлювати дедлайни щогодини, навіть коли сайт закрито
          </label>
          <div className="classroom-actions">
            <button
              className="btn primary"
              disabled={busy || !dirty}
              onClick={() =>
                run(async () => {
                  await api("mappings", {
                    enabled,
                    mappings: Object.entries(mapping)
                      .filter(([, id]) => id)
                      .map(([courseId, subjectId]) => ({ courseId, subjectId })),
                  });
                }, "Прив’язки збережено")
              }
            >
              Зберегти прив’язки
            </button>
            <button
              className="btn"
              disabled={busy || dirty || !status.mappings.length}
              onClick={() =>
                run(async () => {
                  await api("sync", {});
                }, "Дедлайни синхронізовано")
              }
            >
              <RefreshCw size={16} />
              {busy ? "Зачекайте…" : "Синхронізувати зараз"}
            </button>
          </div>
          {dirty && <p className="muted">Збережіть прив’язки перед синхронізацією.</p>}
          {!status.schedule && (
            <p>Фоновий розклад ще налаштовується. Доступна ручна синхронізація.</p>
          )}
          {status.lastSync && (
            <p>
              Остання перевірка:{" "}
              {new Intl.DateTimeFormat("uk-UA", {
                timeZone: "Europe/Kyiv",
                dateStyle: "short",
                timeStyle: "short",
              }).format(new Date(status.lastSync.at))}
              . Додано: {status.lastSync.created}, оновлено: {status.lastSync.updated}, прибрано з
              актуальних: {status.lastSync.hidden}.
            </p>
          )}
        </section>
      )}
      <section className="classroom-section classroom-advanced">
        <details open={status ? !status.configured : false}>
          <summary>Налаштування підключення Google Cloud</summary>
          <div className="classroom-config">
            <div>
              <p>Authorized redirect URI</p>
              <code className="classroom-uri">{redirectUri}</code>
              <details className="classroom-guide">
                <summary>Як отримати ключі OAuth</summary>
                <ol className="classroom-setup">
                  <li>
                    У Google Cloud створіть проєкт і ввімкніть{" "}
                    <a
                      href="https://console.cloud.google.com/apis/library/classroom.googleapis.com"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Google Classroom API <ExternalLink size={13} />
                    </a>
                    .
                  </li>
                  <li>
                    У Google Auth Platform вкажіть назву застосунку, пошту й аудиторію. У режимі
                    Testing додайте пошту старости до Test users.
                  </li>
                  <li>
                    Створіть OAuth Client типу Web application. Додайте в Authorized redirect URIs
                    адресу з цього розділу.
                  </li>
                  <li>
                    Внесіть Client ID та Client Secret, збережіть і натисніть «Увійти через Google»
                    у звичайному браузері.
                  </li>
                </ol>
                <p className="muted">
                  У режимі Google Testing фоновий доступ може завершитися через 7 днів. Для
                  постійної роботи налаштуйте Production або внутрішній застосунок вашого Workspace.
                  Політика університету може вимагати дозволу адміністратора Google.
                </p>
              </details>
            </div>
            <form
              className="classroom-credentials"
              onSubmit={(e) => {
                e.preventDefault();
                run(async () => {
                  await api("config", { clientId: clientId.trim(), clientSecret });
                  setClientSecret("");
                }, "OAuth налаштовано. Тепер увійдіть через Google.");
              }}
            >
              <label>
                Client ID
                <input
                  required
                  value={clientId}
                  autoComplete="off"
                  disabled={busy}
                  onChange={(e) => setClientId(e.target.value)}
                  placeholder="…apps.googleusercontent.com"
                />
              </label>
              <label>
                Client Secret
                <input
                  type="password"
                  required={!status?.configured}
                  autoComplete="new-password"
                  value={clientSecret}
                  disabled={busy}
                  onChange={(e) => setClientSecret(e.target.value)}
                  placeholder={
                    status?.configured
                      ? "Залиште порожнім, щоб зберегти чинний"
                      : "Client Secret із Google Cloud"
                  }
                />
              </label>
              {status?.configured && (
                <p className="muted">
                  Збереження OAuth-налаштувань відключає поточний Google-акаунт і скидає прив’язки.
                  Дедлайни залишаються.
                </p>
              )}
              <button
                className="btn primary"
                disabled={busy || !status?.encryptionReady}
                type="submit"
              >
                Зберегти OAuth-налаштування
              </button>
            </form>
          </div>
        </details>
      </section>
      <section className="classroom-section classroom-advanced">
        <details>
          <summary>Публічний API</summary>
          <p>
            <a href="/api/classroom/deadlines" target="_blank" rel="noopener noreferrer">
              /api/classroom/deadlines <ExternalLink size={14} />
            </a>
          </p>
          <p className="muted">
            Доступні лише імпортовані дедлайни. Список курсів і налаштування прив’язок закриті.
          </p>
        </details>
      </section>
    </div>
  );
}
