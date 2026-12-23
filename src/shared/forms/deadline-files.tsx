import { Upload, X } from "lucide-react";
import { useState } from "react";
import { fileSize } from "../format.ts";
import { uploadError } from "./form-rules.ts";
import type { Attachment, FileChanges } from "./types.ts";

type FileRowProps = { file: Pick<Attachment, "name" | "size">; busy: boolean; remove: () => void };
function FileRow({ file, busy, remove }: FileRowProps) {
  return (
    <div className="deadline-file-row">
      <span>
        {file.name} · {fileSize(file.size)}
      </span>
      <button
        className="icon-btn danger"
        type="button"
        disabled={busy}
        aria-label={"Прибрати файл " + file.name}
        onClick={remove}
      >
        <X size={16} />
      </button>
    </div>
  );
}

type Props = {
  attachments: Attachment[];
  busy: boolean;
  changes: FileChanges;
  onChange: (changes: FileChanges) => void;
};
export function DeadlineFiles({ attachments, busy, changes, onChange }: Props) {
  const [fileError, setFileError] = useState("");
  const [draggingFiles, setDraggingFiles] = useState(false);
  const { files, removeFiles } = changes;
  const retained = attachments.filter((file) => !removeFiles.includes(file.id));
  function addFiles(selected: File[]) {
    if (busy || !selected.length) return;
    const pending = [...files, ...selected];
    const error = uploadError(retained.length, pending);
    setFileError(error);
    if (!error) onChange({ files: pending, removeFiles });
  }
  return (
    <section className="form-section deadline-attachments">
      <label
        className={`deadline-dropzone${draggingFiles ? " is-dragging" : ""}${busy ? " is-disabled" : ""}`}
        onDragEnter={(e) => {
          e.preventDefault();
          if (!busy && e.dataTransfer.types.includes("Files")) setDraggingFiles(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = busy ? "none" : "copy";
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDraggingFiles(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setDraggingFiles(false);
          addFiles(Array.from(e.dataTransfer.files));
        }}
      >
        <span aria-hidden="true">
          <Upload size={22} />
          Додати файли
        </span>
        <input
          type="file"
          multiple
          aria-label="Додати файли"
          disabled={busy}
          onChange={(e) => {
            const selected = Array.from(e.target.files || []);
            e.currentTarget.value = "";
            addFiles(selected);
          }}
        />
      </label>

      {retained.map((file) => (
        <FileRow
          key={file.id}
          file={file}
          busy={busy}
          remove={() => onChange({ files, removeFiles: [...removeFiles, file.id] })}
        />
      ))}
      {files.map((file, index) => (
        <FileRow
          key={"pending-" + index}
          file={file}
          busy={busy}
          remove={() => onChange({ files: files.filter((_, i) => i !== index), removeFiles })}
        />
      ))}
      {fileError && (
        <p className="form-error" role="alert">
          {fileError}
        </p>
      )}
    </section>
  );
}
