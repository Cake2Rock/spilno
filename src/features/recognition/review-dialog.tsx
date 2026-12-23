import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import type { Entity } from "../../domain/index.ts";
type Props = {
  lesson: Entity;
  subject: Entity | undefined;
  onClose: () => void;
  hasWork: boolean;
  children: ReactNode;
  footer: ReactNode;
};
export function ReviewDialog({ lesson, subject, onClose, hasWork, children, footer }: Props) {
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.querySelector<HTMLButtonElement>("[data-close]")?.focus();
    return () => {
      document.body.style.overflow = old;
      previous?.focus();
    };
  }, []);
  useEffect(() => {
    if (!hasWork) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasWork]);
  const close = () => {
    if (
      hasWork &&
      !window.confirm(
        "Закрити перевірку скрінів? Фото та незастосовані виправлення буде прибрано. Збережені правила залишаться.",
      )
    )
      return;
    onClose();
  };

  return (
    <div className="ocr-overlay">
      <div
        className="ocr-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ocr-title"
        ref={dialog}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.stopPropagation();
            close();
          }
          if (event.key === "Tab") {
            const nodes = Array.from(
              dialog.current?.querySelectorAll<HTMLElement>(
                'button:not(:disabled),input:not(:disabled),select:not(:disabled),summary,[tabindex="0"]',
              ) || [],
            ).filter((node) => node.getClientRects().length);
            const first = nodes[0],
              last = nodes.at(-1);
            if (event.shiftKey && document.activeElement === first) {
              event.preventDefault();
              last?.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
              event.preventDefault();
              first?.focus();
            }
          }
        }}
      >
        <header className="ocr-header">
          <div>
            <span className="ocr-eyebrow">ЖУРНАЛ / РОЗПІЗНАВАННЯ</span>
            <h2 id="ocr-title">Відвідуваність зі скрінів</h2>
            <p>
              {subject?.name} · {lesson.date} · {lesson.start}–{lesson.end}
            </p>
          </div>
          <button
            className="icon-btn"
            data-close
            aria-label="Закрити розпізнавання"
            onClick={close}
          >
            <X />
          </button>
        </header>
        <div className="ocr-body">
          {lesson.status === "cancelled" && (
            <div className="notice">Пару скасовано. Перенесення відміток недоступне.</div>
          )}

          {children}
        </div>
        {footer}
      </div>
    </div>
  );
}
