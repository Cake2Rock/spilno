import { type Data, kinds, kyivNow } from "../../domain/index.ts";
import { attendanceXlsx } from "./journal-export.ts";

export type ArchiveFile = {
  name: string;
  mimeType: string;
  size: number;
  sha256: string;
};
export type DriveArchive = {
  id: string;
  date: string;
  createdAt: string;
  folderName: string;
  revision: number;
  files: ArchiveFile[];
};
export const archiveNames = ["spilno-backup.json.gz", "attendance.xlsx", "manifest.json"];
export async function sha256(bytes: Uint8Array) {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as BufferSource))]
    .map((n) => n.toString(16).padStart(2, "0"))
    .join("");
}
export async function buildDriveArchive(
  data: Data,
  revision: number,
  createdAt: string,
  id: string,
) {
  const local = kyivNow(new Date(createdAt));
  const folderName = `${local.date}_${local.time.replace(":", "-")}-${new Date(createdAt).getUTCSeconds().toString().padStart(2, "0")}_Київ`;
  const backup = JSON.stringify({
    format: "spilno-backup",
    version: 1,
    createdAt,
    data,
  });
  const compressed = await new Response(
    new Blob([backup]).stream().pipeThrough(new CompressionStream("gzip")),
  ).arrayBuffer();
  const contents: Record<string, Uint8Array> = {
    "spilno-backup.json.gz": new Uint8Array(compressed),
    "attendance.xlsx": attendanceXlsx(data),
  };
  const files: ArchiveFile[] = [];
  for (const [name, bytes] of Object.entries(contents))
    files.push({
      name,
      mimeType: name.endsWith(".gz")
        ? "application/gzip"
        : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      size: bytes.length,
      sha256: await sha256(bytes),
    });
  const attachments = data.tasks.flatMap((task) =>
    (task.attachments || []).map((file: any) => ({
      taskId: task.id,
      ...file,
      archiveName: `attachment-${file.id}.bin`,
    })),
  );
  const seen = new Set<string>();
  for (const file of attachments) {
    if (seen.has(file.id)) continue;
    seen.add(file.id);
    files.push({
      name: file.archiveName,
      mimeType: "application/octet-stream",
      size: file.size,
      sha256: file.sha256,
    });
  }
  const manifest = {
    format: "spilno-archive",
    version: 1,
    id,
    createdAt,
    timezone: "Europe/Kyiv",
    folderName,
    revision,
    counts: Object.fromEntries(kinds.map((k) => [k, data[k].length])),
    files: [...files],
    attachments,
    restore:
      "Відкрийте на сайті «Резервні копії» → «Відновити з копії» та виберіть spilno-backup.json.gz. Вкладення відновлюються на цьому сайті зі сховища; окремі attachment-*.bin є копіями для перенесення, оригінальні назви наведені в attachments. Excel містить табелі; зовнішні матеріали зберігаються як посилання.",
  };
  const bytes = new TextEncoder().encode(JSON.stringify(manifest, null, 2));
  contents["manifest.json"] = bytes;
  files.push({
    name: "manifest.json",
    mimeType: "application/json",
    size: bytes.length,
    sha256: await sha256(bytes),
  });
  return {
    archive: {
      id,
      date: local.date,
      createdAt,
      folderName,
      revision,
      files,
    } satisfies DriveArchive,
    contents,
  };
}

export function validateDriveFolder(id: unknown, url: unknown) {
  if (typeof id !== "string" || !/^[A-Za-z0-9_-]{10,200}$/.test(id) || typeof url !== "string")
    throw new Error("Некоректна папка Google Drive");
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("Некоректне посилання на папку");
  }
  if (
    parsed.protocol !== "https:" ||
    parsed.hostname !== "drive.google.com" ||
    parsed.pathname !== "/drive/folders/" + id
  )
    throw new Error("Посилання має вести на вибрану папку Google Drive");
  return { id, url };
}
