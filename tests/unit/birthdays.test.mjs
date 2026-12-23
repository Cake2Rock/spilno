import { test } from "node:test";
import assert from "node:assert/strict";
import {
  validBirthday,
  birthdaysOn,
  birthdayLabel,
  validateEntity,
  kyivNow,
} from "../../src/domain/index.ts";
import { birthdayWishes, nextBirthdayWish } from "../../src/domain/birthday-wishes.ts";
const data = {
  students: [],
  lessons: [],
  subjects: [],
  teachers: [],
  semesters: [],
  tasks: [],
  attendance: [],
  slots: [],
  settings: {},
};
test("birthdays are optional month/day values; invalid dates and years are rejected at save", () => {
  const student = { id: "s", firstName: "Олена", lastName: "Шевченко", joined: "2026-01-01" };
  for (const birthday of [undefined, "", "02-29", "11-09"])
    assert.doesNotThrow(() => validateEntity("students", { ...student, birthday }, data));
  for (const birthday of ["02-30", "04-31", "13-01", "11-00", "2020-11-09", null, 123])
    assert.throws(() => validateEntity("students", { ...student, birthday }, data), /народження/);
  assert.equal(validBirthday("02-29"), true);
  assert.equal(birthdayLabel("11-09"), "9 листопада");
});
test("only current group members celebrate, including multiple birthdays on one day", () => {
  const student = { birthday: "11-09", joined: "2026-01-01" };
  const members = [
    { ...student, id: "a" },
    { ...student, id: "b" },
    { ...student, id: "left", left: "2026-11-08" },
    { ...student, id: "future", joined: "2026-11-10" },
    { ...student, id: "other", birthday: "11-10" },
  ];
  assert.deepEqual(
    birthdaysOn(members, "2026-11-09").map((s) => s.id),
    ["a", "b"],
  );
  assert.equal(birthdaysOn(members, "2026-11-11").length, 0);
});
test("birthday day follows Kyiv midnight and Feb 29 celebrates Feb 28 in non-leap years", () => {
  const members = [
    { id: "s", joined: "2020-01-01", birthday: "11-09" },
    { id: "leap", joined: "2020-01-01", birthday: "02-29" },
  ];
  assert.equal(birthdaysOn(members, kyivNow(new Date("2026-11-08T21:59:59Z")).date).length, 0);
  assert.equal(birthdaysOn(members, kyivNow(new Date("2026-11-08T22:00:00Z")).date)[0].id, "s");
  assert.equal(birthdaysOn(members, "2027-02-28")[0].id, "leap");
  assert.equal(birthdaysOn(members, "2028-02-28").length, 0);
  assert.equal(birthdaysOn(members, "2028-02-29")[0].id, "leap");
});
test("Ukrainian wishes are varied and next random choice never immediately repeats", () => {
  assert.ok(birthdayWishes.length >= 20);
  assert.equal(new Set(birthdayWishes).size, birthdayWishes.length);
  for (const wish of birthdayWishes) {
    assert.match(wish, /[іїєґ]/i);
    assert.doesNotMatch(wish, /[ыэъ]/i);
  }
  for (let i = 0; i < birthdayWishes.length; i++)
    for (const value of [0, 0.4, 0.9999]) {
      const next = nextBirthdayWish(i, () => value);
      assert.notEqual(next, i);
      assert.ok(next >= 0 && next < birthdayWishes.length);
    }
});
