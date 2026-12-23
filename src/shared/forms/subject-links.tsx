import { Plus, Trash2 } from "lucide-react";
import { lessonTypes } from "../../domain/defaults.ts";
import { Button } from "../ui/primitives.tsx";
import { initialTypeLinks } from "./form-rules.ts";
import type { TypeLink, TimeLink } from "./types.ts";

function replaceLink<T>(entries: T[], index: number, patch: Partial<T>) {
  return entries.map((entry, i) => (i === index ? { ...entry, ...patch } : entry));
}

function LinkUrl({ url, onChange }: { url: string; onChange: (value: string) => void }) {
  return (
    <label>
      Посилання
      <input type="url" required value={url} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

type TypeProps = {
  links: TypeLink[];
  defaultLink: string;
  defaultType: string;
  onChange: (links: TypeLink[]) => void;
};
export function TypeLinks({ links, defaultLink, defaultType, onChange }: TypeProps) {
  const unused = lessonTypes.filter((type) => !links.some((link) => link.type === type));
  function update(index: number, patch: Partial<TypeLink>) {
    onChange(replaceLink(links, index, patch));
  }
  return (
    <section className="form-section type-links-section">
      <label className="checkbox-label">
        <input
          type="checkbox"
          checked={!!links.length}
          onChange={(e) =>
            onChange(e.target.checked ? initialTypeLinks(defaultType, defaultLink) : [])
          }
        />
        Різні посилання для типів занять
      </label>
      {links.map((link, index) => (
        <div className="type-link-row" key={index}>
          <label>
            Тип заняття
            <select value={link.type} onChange={(e) => update(index, { type: e.target.value })}>
              {lessonTypes
                .filter((type) => type === link.type || unused.includes(type))
                .map((type) => (
                  <option key={type}>{type}</option>
                ))}
            </select>
          </label>
          <LinkUrl url={link.url} onChange={(url) => update(index, { url })} />
          <label>
            Код конференції
            <input
              value={link.accessCode || ""}
              maxLength={100}
              onChange={(e) => update(index, { accessCode: e.target.value })}
            />
          </label>
          <button
            className="icon-btn danger"
            type="button"
            aria-label={"Прибрати тип " + link.type}
            onClick={() => onChange(links.filter((_, i) => i !== index))}
          >
            <Trash2 size={16} />
          </button>
        </div>
      ))}
      {!!links.length && (
        <Button
          type="button"
          disabled={links.length >= lessonTypes.length}
          onClick={() => onChange([...links, { type: unused[0], url: "" }])}
        >
          <Plus size={16} />
          Додати тип
        </Button>
      )}
    </section>
  );
}

type TimeProps = { links: TimeLink[]; onChange: (links: TimeLink[]) => void };
export function TimeLinks({ links, onChange }: TimeProps) {
  function update(index: number, patch: Partial<TimeLink>) {
    onChange(replaceLink(links, index, patch));
  }
  return (
    <details className="form-section timed-links-section">
      <summary>Посилання за часом (винятки)</summary>
      <div className="section-heading">
        <h3>Посилання за часом заняття</h3>
        <Button
          type="button"
          disabled={links.length >= 12}
          onClick={() => onChange([...links, { start: "", url: "" }])}
        >
          <Plus size={14} />
          Додати
        </Button>
      </div>
      {links.map((link, index) => (
        <div className="timed-link-row" key={index}>
          <label>
            Час пари
            <input
              type="time"
              step="60"
              required
              value={link.start}
              onChange={(e) => update(index, { start: e.target.value })}
            />
          </label>
          <LinkUrl url={link.url} onChange={(url) => update(index, { url })} />
          <button
            className="icon-btn danger"
            type="button"
            aria-label={"Прибрати посилання " + (index + 1)}
            onClick={() => onChange(links.filter((_, i) => i !== index))}
          >
            <Trash2 size={16} />
          </button>
        </div>
      ))}
    </details>
  );
}
