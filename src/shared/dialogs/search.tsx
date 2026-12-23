"use client";
import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Empty } from "../ui/primitives.tsx";
import type { DialogContext } from "./types";
import { createSearchIndex, searchWorkspace } from "./search-index";

type SearchProps = Pick<DialogContext, "d" | "tasks" | "setModal">;

export function WorkspaceSearch({ d, tasks, setModal }: SearchProps) {
  const [query, setQuery] = useState("");
  const index = useMemo(
    () => createSearchIndex(d.subjects, tasks, d.lessons),
    [d.subjects, tasks, d.lessons],
  );
  const results = searchWorkspace(index, query);
  return (
    <>
      <div className="inline-search modal-search">
        <Search size={18} />
        <input
          autoFocus
          aria-label="Предмет, завдання або дата"
          placeholder="Предмет, завдання, дата"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div className="search-results">
        {results.map((r) => (
          <button key={r.key} onClick={() => setModal(r.modal)}>
            <span>
              <strong>{r.label}</strong>
              <small>{r.sub}</small>
            </span>
          </button>
        ))}
        {!results.length && (
          <Empty icon={Search} title="Нічого не знайшлося" text="Спробуйте інший запит." />
        )}
      </div>
    </>
  );
}
