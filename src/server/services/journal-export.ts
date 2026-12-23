import { indexAbsences } from "../../domain/attendance.ts";
import { type Data, type Entity, eligible, resolvedLesson } from "../../domain/index.ts";
const enc = new TextEncoder();
const xml = (s: any) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&apos;",
      })[c]!,
  );
function crc(bytes: Uint8Array) {
  let c = 0xffffffff;
  for (const b of bytes) {
    c ^= b;
    for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}
export function zip(files: Record<string, string | Uint8Array>) {
  const chunks: Uint8Array[] = [],
    central: Uint8Array[] = [];
  let offset = 0;
  for (const [name, value] of Object.entries(files)) {
    const n = enc.encode(name),
      d = typeof value === "string" ? enc.encode(value) : value,
      c = crc(d);
    const h = new Uint8Array(30 + n.length),
      v = new DataView(h.buffer);
    v.setUint32(0, 0x04034b50, true);
    v.setUint16(4, 20, true);
    v.setUint16(6, 0x800, true);
    v.setUint32(14, c, true);
    v.setUint32(18, d.length, true);
    v.setUint32(22, d.length, true);
    v.setUint16(26, n.length, true);
    h.set(n, 30);
    chunks.push(h, d);
    const z = new Uint8Array(46 + n.length),
      w = new DataView(z.buffer);
    w.setUint32(0, 0x02014b50, true);
    w.setUint16(4, 20, true);
    w.setUint16(6, 20, true);
    w.setUint16(8, 0x800, true);
    w.setUint32(16, c, true);
    w.setUint32(20, d.length, true);
    w.setUint32(24, d.length, true);
    w.setUint16(28, n.length, true);
    w.setUint32(42, offset, true);
    z.set(n, 46);
    central.push(z);
    offset += h.length + d.length;
  }
  const size = central.reduce((a, b) => a + b.length, 0),
    end = new Uint8Array(22),
    e = new DataView(end.buffer);
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, central.length, true);
  e.setUint16(10, central.length, true);
  e.setUint32(12, size, true);
  e.setUint32(16, offset, true);
  const out = new Uint8Array(offset + size + 22);
  let pos = 0;
  for (const x of [...chunks, ...central, end]) {
    out.set(x, pos);
    pos += x.length;
  }
  return out;
}
const col = (i: number): string =>
  i < 26
    ? String.fromCharCode(65 + i)
    : col(Math.floor(i / 26) - 1) + String.fromCharCode(65 + (i % 26));
export function attendanceXlsx(data: Data, filters: Record<string, string> = {}) {
  const lessons = data.lessons
    .filter(
      (l) =>
        (!filters.lesson || l.id === filters.lesson) &&
        (!filters.subject || l.subjectId === filters.subject) &&
        (!filters.semester || l.semesterId === filters.semester) &&
        (!filters.from || l.date >= filters.from) &&
        (!filters.to || l.date <= filters.to) &&
        (!filters.teacher ||
          (l.teacherId || data.subjects.find((s) => s.id === l.subjectId)?.teacherId) ===
            filters.teacher),
    )
    .sort((a, b) => (a.date + a.start + a.id).localeCompare(b.date + b.start + b.id));
  const groups = new Map<string, { name: string; lessons: Entity[] }>();
  for (const subject of [...data.subjects].sort((a, b) => a.name.localeCompare(b.name, "uk"))) {
    if (
      (!filters.lesson || lessons.some((lesson) => lesson.subjectId === subject.id)) &&
      (!filters.subject || subject.id === filters.subject) &&
      (!filters.teacher ||
        subject.teacherId === filters.teacher ||
        lessons.some((l) => l.subjectId === subject.id)) &&
      (!subject.archived || lessons.some((l) => l.subjectId === subject.id))
    )
      groups.set(subject.id, { name: subject.name, lessons: [] });
  }
  for (const l of lessons) {
    if (!groups.has(l.subjectId))
      groups.set(l.subjectId, {
        name: resolvedLesson(l, data).name,
        lessons: [],
      });
    groups.get(l.subjectId)!.lessons.push(l);
  }
  if (!groups.size) groups.set("empty", { name: "Журнал", lessons: [] });
  const absences = indexAbsences(data.attendance);
  const files: Record<string, string> = {},
    names: string[] = [],
    used = new Set<string>();
  let index = 0;
  const orderedGroups = [...groups.values()].sort(
    (a, b) =>
      Number(b.lessons.length > 0) - Number(a.lessons.length > 0) ||
      a.name.localeCompare(b.name, "uk"),
  );
  for (const { name: subjectName, lessons: ls } of orderedGroups) {
    index++;
    const base =
      subjectName
        .replace(/[\\/?*\[\]:]/g, " ")
        .replace(/^'+|'+$/g, "")
        .trim()
        .slice(0, 31) || "Журнал";
    let name = base,
      n = 1;
    while (used.has(name.toLocaleLowerCase("uk"))) {
      const suffix = " " + ++n;
      name = base.slice(0, 31 - suffix.length) + suffix;
    }
    used.add(name.toLocaleLowerCase("uk"));
    names.push(name);
    const lastCol = Math.max(2, ls.length + 1),
      end = col(lastCol);
    const cell = (r: number, c: number, value: any, style = 0, formula?: string) =>
      `<c r="${col(c)}${r}" s="${style}"${formula ? "" : ' t="inlineStr"'}>${formula ? `<f>${xml(formula)}</f><v>${value}</v>` : `<is><t xml:space="preserve">${xml(value)}</t></is>`}</c>`;
    const header = (r: number, text: string, style: number) =>
      `<row r="${r}" ht="${r === 1 ? Math.max(34, Math.ceil(text.length / (ls.length > 2 ? 80 : 38)) * 24) : r === 2 ? 38 : 25}" customHeight="1">${cell(r, 0, text, style)}</row>`;
    const teachers = [...new Set(ls.map((l) => resolvedLesson(l, data).teacher))];
    const subject = data.subjects.find((s) => s.id === ls[0]?.subjectId || s.name === subjectName);
    if (!teachers.length && subject?.teacherId)
      teachers.push(data.teachers.find((t) => t.id === subject.teacherId)?.name || "");
    const rows = [
      header(1, subjectName, 1),
      header(2, `${data.settings.group} · Журнал відвідуваності`, 6),
      header(3, teachers.filter(Boolean).join(" · "), 6),
    ];
    for (let r = 4; r <= 6; r++) {
      rows.push(
        `<row r="${r}" ht="${r === 6 ? 34 : 25}" customHeight="1">${cell(r, 0, r === 4 ? "№" : "", 2)}${cell(r, 1, r === 4 ? "ПІБ студента" : "", 2)}${ls
          .map((l, i) => {
            const date = l.date.slice(8, 10) + "." + l.date.slice(5, 7) + "." + l.date.slice(0, 4);
            const value =
              r === 4
                ? date
                : r === 5
                  ? `${l.start}–${l.end}`
                  : `${resolvedLesson(l, data).type}${l.status === "cancelled" ? " · Скасовано" : ""}`;
            return cell(r, i + 2, value, l.status === "cancelled" ? 7 : 2);
          })
          .join(
            "",
          )}${ls.length ? "" : cell(r, 2, r === 4 ? "Занять для експорту ще немає" : "", 2)}</row>`,
      );
    }
    const students = data.students
      .filter((s) => (ls.length ? ls.some((l) => eligible(s, l)) : !s.left))
      .sort(
        (a, b) => Number(a.order) - Number(b.order) || a.lastName.localeCompare(b.lastName, "uk"),
      );
    students.forEach((s, i) => {
      const r = i + 7;
      const missed = absences.get(s.id);
      const cells = ls
        .map((l, j) => {
          if (!eligible(s, l)) return cell(r, j + 2, "—", 7);
          return missed?.has(l.id) ? cell(r, j + 2, "Н", 4) : cell(r, j + 2, "", 0);
        })
        .join("");
      rows.push(
        `<row r="${r}" ht="26" customHeight="1">${cell(r, 0, s.order || i + 1)}${cell(r, 1, [s.lastName, s.firstName, s.middleName].filter(Boolean).join(" "), 3)}${cells || cell(r, 2, "", 7)}</row>`,
      );
    });
    const legendRow = students.length + 8;
    rows.push(
      `<row r="${legendRow}" ht="42" customHeight="1">${cell(legendRow, 0, "Н — відсутність · порожньо — присутність · — — поза складом групи", 6)}</row>`,
    );
    const merges = [
      `A1:${end}1`,
      `A2:${end}2`,
      `A3:${end}3`,
      "A4:A6",
      "B4:B6",
      ...(!ls.length ? ["C4:C6"] : []),
      `A${legendRow}:${end}${legendRow}`,
    ];
    files[`xl/worksheets/sheet${index}.xml`] =
      `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:${end}${legendRow}"/><sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane xSplit="2" ySplit="6" topLeftCell="C7" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="26"/><cols><col min="1" max="1" width="5" customWidth="1"/><col min="2" max="2" width="34" customWidth="1"/><col min="3" max="${lastCol + 1}" width="${ls.length ? 14 : 32}" customWidth="1"/></cols><sheetData>${rows.join("")}</sheetData><mergeCells count="${merges.length}">${merges.map((ref) => `<mergeCell ref="${ref}"/>`).join("")}</mergeCells><printOptions horizontalCentered="1"/><pageMargins left="0.25" right="0.25" top="0.4" bottom="0.4" header="0.2" footer="0.2"/><pageSetup orientation="landscape" paperSize="9" fitToWidth="0" fitToHeight="0"/><headerFooter><oddFooter>&amp;L${xml(data.settings.group)}&amp;RСторінка &amp;P з &amp;N</oddFooter></headerFooter></worksheet>`;
  }
  files["[Content_Types].xml"] =
    `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${names.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`;
  files["_rels/.rels"] =
    '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>';
  files["xl/workbook.xml"] =
    `<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names.map((name, i) => `<sheet name="${xml(name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames>${names.map((name, i) => `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${xml(name.replace(/'/g, "''"))}'!$1:$6,'${xml(name.replace(/'/g, "''"))}'!$A:$B</definedName>`).join("")}</definedNames><calcPr fullCalcOnLoad="1"/></workbook>`;
  files["xl/_rels/workbook.xml.rels"] =
    `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${names.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${names.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
  const font = (size: number, bold = false, color = "FF263D33") =>
    `<font>${bold ? "<b/>" : ""}<sz val="${size}"/><color rgb="${color}"/><name val="Calibri"/></font>`;
  const fill = (color: string) =>
    `<fill><patternFill patternType="solid"><fgColor rgb="${color}"/><bgColor indexed="64"/></patternFill></fill>`;
  const style = (fontId: number, fillId: number, borderId = 1, align = "center", wrap = false) =>
    `<xf numFmtId="0" fontId="${fontId}" fillId="${fillId}" borderId="${borderId}" xfId="0" applyAlignment="1"><alignment horizontal="${align}" vertical="center"${wrap ? ' wrapText="1"' : ""}/></xf>`;
  files["xl/styles.xml"] =
    `<?xml version="1.0"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="6">${font(11)}${font(16, true)}${font(11, true, "FFAD3838")}${font(11, true)}${font(10, false, "FF68766F")}${font(11, true, "FF2E6F4C")}</fonts><fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fill("FFE5EDE7")}${fill("FFFBE7E6")}${fill("FFF1F2F2")}${fill("FFEAF4EC")}</fills><borders count="2"><border/><border><left style="thin"><color rgb="FFBBC8BF"/></left><right style="thin"><color rgb="FFBBC8BF"/></right><top style="thin"><color rgb="FFBBC8BF"/></top><bottom style="thin"><color rgb="FFBBC8BF"/></bottom></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="9">${style(0, 0)}${style(1, 0, 0, "left", true)}${style(3, 2, 1, "center", true)}${style(0, 0, 1, "left")}${style(2, 3)}${style(3, 2)}${style(4, 0, 0, "left", true)}${style(4, 4)}${style(5, 5)}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  return zip(files);
}
