"use client";
import { Download, ExternalLink, RotateCcw, Upload } from "lucide-react";
import { api } from "../../shared/api/client.ts";
import { Button } from "../../shared/ui/primitives.tsx";
import type { DashboardModel } from "../../shell/model";
type Props = {
  model: Pick<
    DashboardModel,
    "backups" | "busy" | "loadBackups" | "notify" | "payload" | "run" | "setBusy"
  >;
};
export function BackupsPage({ model }: Props) {
  const { backups, busy, loadBackups, notify, payload, run, setBusy } = model;
  return (
    <div className="backups">
      <section className="backup-row">
        <div>
          <h2>Повна резервна копія</h2>
          <p>Предмети, заняття, студенти, завдання, відмітки й налаштування в одному архіві.</p>
        </div>
        <Button
          primary
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const b = await api("backup", {});
              await loadBackups();
              window.location.href = "/api/backup/" + b.id;
              notify("Резервну копію створено");
            } catch (e) {
              notify((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <Download size={16} />
          Завантажити повну копію
        </Button>
      </section>
      <section className="backup-row">
        <div>
          <h2>Відновлення даних</h2>
          <p>Виберіть архів .json.gz. Перед заміною даних автоматично збережемо захисну копію.</p>
        </div>
        <label className="btn file-label">
          <Upload size={16} />
          Відновити з копії
          <input
            type="file"
            accept=".gz,.json"
            disabled={busy}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              if (
                !window.confirm(
                  "Поточні навчальні дані будуть замінені. Перед відновленням буде створена захисна копія. Продовжити?",
                )
              ) {
                e.target.value = "";
                return;
              }
              await run(async () => {
                const r = await fetch("/api/restore", {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/octet-stream",
                    "X-Revision": String(payload.revision),
                  },
                  body: file,
                });
                const b: any = await r.json();
                if (!r.ok) throw new Error(b.error);
                await loadBackups();
              }, "Дані успішно відновлено");
              e.target.value = "";
            }}
          />
        </label>
      </section>
      {backups && (
        <p className="backup-status">
          Копії зберігаються в приватному сховищі. Зовнішнє дублювання{" "}
          <strong>
            {backups.mirrorConfigured || backups.drive?.active ? "підключено" : "не підключено"}
          </strong>
          . {backups.schedule || "Щоденне копіювання не налаштовано."}
        </p>
      )}
      {backups?.drive && (
        <section className="backup-row">
          <div>
            <h2>Google Drive</h2>
            <p>
              {backups.drive.active
                ? backups.drive.schedule
                : "Папка готова. Автоматичний запуск ще налаштовується."}
            </p>
            {backups.lastDriveArchive && (
              <p>
                Останній архів:{" "}
                <a
                  className="backup-link"
                  href={backups.lastDriveArchive.folderUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {new Intl.DateTimeFormat("uk-UA", {
                    timeZone: "Europe/Kyiv",
                    dateStyle: "short",
                    timeStyle: "short",
                  }).format(new Date(backups.lastDriveArchive.completedAt))}
                  <ExternalLink size={14} />
                </a>
              </p>
            )}
            <p>В архіві є дані групи, журнал Excel, опис і контрольні суми файлів.</p>
          </div>
          <a
            className="btn"
            href={backups.drive.folderUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            <ExternalLink size={15} />
            Відкрити папку
          </a>
        </section>
      )}
      <section>
        <div className="backup-row">
          <h2>Історія резервних копій</h2>
          <Button onClick={loadBackups}>
            <RotateCcw size={14} />
            Оновити
          </Button>
        </div>
        {backups?.backups.length ? (
          <div className="table-scroll record-list">
            <table className="records-table backup-history" aria-label="Історія резервних копій">
              <thead>
                <tr>
                  <th>Створено</th>
                  <th>Тип</th>
                  <th>Розмір</th>
                  <th>Зовнішня копія</th>
                  <th aria-label="Дії" />
                </tr>
              </thead>
              <tbody>
                {backups.backups.map((b) => {
                  const createdAt = new Date(b.createdAt).toLocaleString("uk-UA", {
                    timeZone: "Europe/Kyiv",
                  });
                  return (
                    <tr key={b.id}>
                      <td>{createdAt}</td>
                      <td data-label="Тип">
                        {b.kind === "daily" ? "Щоденна" : b.kind === "safety" ? "Захисна" : "Ручна"}
                      </td>
                      <td data-label="Розмір">{(b.size / 1024).toFixed(1)} КБ</td>
                      <td data-label="Зовнішня копія">
                        {b.mirrorStatus === "saved"
                          ? "Збережено"
                          : b.mirrorStatus === "failed"
                            ? "Помилка"
                            : "Не підключено"}
                      </td>
                      <td>
                        <a
                          className="icon-btn"
                          aria-label={`Завантажити копію від ${createdAt}`}
                          href={"/api/backup/" + b.id}
                        >
                          <Download size={17} />
                        </a>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p role="status" className="backup-status">
            {backups ? "Копій поки немає." : "Завантаження історії…"}
          </p>
        )}
      </section>
      {backups && backups.excel.length > 0 && (
        <section className="excel-archive">
          <h2>Щоденні Excel-журнали</h2>
          {backups.excel.map((b) => (
            <a
              key={b.key}
              className="archive-file"
              href={"/api/excel-archive?key=" + encodeURIComponent(b.key)}
            >
              {b.key.slice(6)}
              <Download size={16} />
            </a>
          ))}
        </section>
      )}
    </div>
  );
}
