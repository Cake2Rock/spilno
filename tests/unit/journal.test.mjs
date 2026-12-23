import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { attendanceXlsx } from "../../src/server/services/journal-export.ts";
test("journal groups subjects and records each absence under its exact lesson date and time", async () => {
  const data = {
    settings: { group: "Тестова група" },
    subjects: [
      { id: "s1", name: "Психологія", teacherId: "t" },
      { id: "s2", name: "Педагогіка", teacherId: "t" },
    ],
    teachers: [{ id: "t", name: "Викладач" }],
    students: [
      {
        id: "u",
        lastName: "Тестова",
        firstName: "Студентка",
        joined: "2026-09-01",
        order: 1,
      },
      {
        id: "v",
        lastName: "Нова",
        firstName: "Студентка",
        joined: "2026-10-02",
        order: 2,
      },
    ],
    lessons: [
      {
        id: "a",
        subjectId: "s1",
        date: "2026-10-01",
        start: "10:00",
        end: "11:20",
        type: "Лекція",
      },
      {
        id: "b",
        subjectId: "s1",
        date: "2026-10-01",
        start: "11:30",
        end: "12:50",
        type: "Семінар",
      },
      {
        id: "c",
        subjectId: "s2",
        date: "2026-10-02",
        start: "10:00",
        end: "11:20",
      },
    ],
    attendance: [
      { id: "a_u", lessonId: "a", studentId: "u", absent: true },
      {
        id: "b_u",
        lessonId: "b",
        studentId: "u",
        status: "present",
        absent: false,
      },
      {
        id: "c_v",
        lessonId: "c",
        studentId: "v",
        status: "absent",
        absent: true,
      },
    ],
  };
  function unzip(bytes) {
    const b = Buffer.from(bytes),
      files = {};
    let at = 0;
    while (b.readUInt32LE(at) === 0x04034b50) {
      const size = b.readUInt32LE(at + 18),
        nl = b.readUInt16LE(at + 26),
        extra = b.readUInt16LE(at + 28),
        start = at + 30 + nl + extra;
      files[b.subarray(at + 30, at + 30 + nl).toString()] = b
        .subarray(start, start + size)
        .toString();
      at = start + size;
    }
    return files;
  }
  const bytes = attendanceXlsx(data),
    files = unzip(bytes);
  assert.equal(
    Object.keys(files).filter((f) => f.startsWith("xl/worksheets/")).length,
    2,
    "same teacher must still yield separate subject sheets",
  );
  assert.match(files["xl/workbook.xml"], /name="Психологія"/);
  const sheet = Object.values(files).find((v) =>
    v.includes('<t xml:space="preserve">Психологія</t>'),
  );
  assert.match(sheet, /<c r="C5"[^>]*>.*?10:00–11:20/);
  assert.match(sheet, /<c r="D5"[^>]*>.*?11:30–12:50/);
  assert.match(sheet, /<c r="C7"[^>]*><is><t xml:space="preserve">Н<\/t>/);
  assert.match(sheet, /<c r="D7"[^>]*><is><t xml:space="preserve"><\/t>/);
  assert.doesNotMatch(sheet, /Усього Н|COUNTIF|✓|не відмічено/);
  assert.match(sheet, /<c r="C4"[^>]*>.*?01.10.2026/);
  assert.match(sheet, /<c r="D4"[^>]*>.*?01.10.2026/);
  assert.doesNotMatch(
    sheet,
    /<mergeCell ref="D4:D6"/,
    "last lesson must keep its date, time and type in separate header rows",
  );
  assert.match(sheet, /topLeftCell="C7"/);
  const filtered = unzip(attendanceXlsx(data, { subject: "s1" }));
  assert.equal(Object.keys(filtered).filter((f) => f.startsWith("xl/worksheets/")).length, 1);
  data.attendance = data.attendance.filter((a) => a.id !== "a_u");
  const fresh = unzip(attendanceXlsx(data));
  const updated = Object.values(fresh).find((v) =>
    v.includes('<t xml:space="preserve">Психологія</t>'),
  );
  assert.match(
    updated,
    /<c r="C7"[^>]*><is><t xml:space="preserve"><\/t>/,
    "every export must reflect current marks",
  );
  data.subjects.push({
    id: "empty",
    name: "Абетка без занять",
    teacherId: "t",
  });
  const withEmpty = unzip(attendanceXlsx(data));
  const firstSheet = withEmpty["xl/worksheets/sheet1.xml"];
  assert.doesNotMatch(
    firstSheet,
    /Абетка без занять/,
    "sheets with actual lessons must appear before empty subjects",
  );
  const empty = Object.values(withEmpty).find((v) =>
    v.includes('<t xml:space="preserve">Абетка без занять</t>'),
  );
  assert.match(empty, /Занять для експорту ще немає/);
  assert.doesNotMatch(empty, /Усього Н|COUNTIF|<v>0<\/v>/);
  assert.match(empty, /<c r="C7"[^>]*><is><t xml:space="preserve"><\/t>/);
  if (process.env.JOURNAL_QA_FILE) await writeFile(process.env.JOURNAL_QA_FILE, bytes);
});
