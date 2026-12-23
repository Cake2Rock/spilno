import { addDays, kyivNow, monday } from "../domain/calendar.ts";
import { defaultSettings } from "../domain/defaults.ts";
import type { Data, Entity } from "../domain/models.ts";

export function demoData(): Data {
  const today = kyivNow().date,
    mon = monday(today),
    autumn = Number(today.slice(5, 7)) >= 9;
  const start = today.slice(0, 4) + (autumn ? "-09-01" : "-01-01"),
    end = today.slice(0, 4) + (autumn ? "-12-31" : "-08-31");
  const teachers = [
    {
      id: "t1",
      name: "Олена Коваленко",
      email: "",
      note: "Кандидатка психологічних наук",
    },
    {
      id: "t2",
      name: "Андрій Мельник",
      email: "",
      note: "Доцент кафедри психології",
    },
    { id: "t3", name: "Марія Шевченко", email: "", note: "" },
    { id: "t4", name: "Ірина Бондар", email: "", note: "" },
  ];
  const subjects = [
    {
      id: "s1",
      name: "Клінічна психологія",
      teacherId: "t1",
      type: "Лекція",
      color: "#7e91b9",
      description: "Психологічні аспекти здоров’я, діагностики та допомоги.",
      instruction: "Матеріали та завдання викладача — у просторі курсу.",
      link: "",
      classroom: "",
      materials: "",
      credits: "5",
    },
    {
      id: "s2",
      name: "Соціальна психологія",
      teacherId: "t2",
      type: "Семінар",
      color: "#b59b70",
      description: "Особистість у групі. Соціальна взаємодія та комунікація.",
      instruction: "Підготуйте запитання до теми семінару.",
      link: "",
      classroom: "",
      materials: "",
      credits: "4",
    },
    {
      id: "s3",
      name: "Психодіагностика",
      teacherId: "t3",
      type: "Практика",
      color: "#849f87",
      description: "Методи психологічної діагностики та інтерпретації результатів.",
      instruction: "Візьміть робочий зошит.",
      link: "",
      classroom: "",
      materials: "",
      credits: "5",
    },
    {
      id: "s4",
      name: "Вікова психологія",
      teacherId: "t4",
      type: "Лекція",
      color: "#bc8a86",
      description: "Розвиток людини на різних етапах життя.",
      instruction: "",
      link: "",
      classroom: "",
      materials: "",
      credits: "4",
    },
    {
      id: "s5",
      name: "Експериментальна психологія",
      teacherId: "t2",
      type: "Лабораторна",
      color: "#a38bb0",
      description: "Планування та проведення психологічних досліджень.",
      instruction: "",
      link: "",
      classroom: "",
      materials: "",
      credits: "4",
    },
    {
      id: "s6",
      name: "Англійська за фахом",
      teacherId: "t4",
      type: "Практика",
      color: "#6f9da6",
      description: "Професійна комунікація англійською мовою.",
      instruction: "",
      link: "",
      classroom: "",
      materials: "",
      credits: "3",
    },
  ];
  const slots = [
    { id: "slot1", name: "1 пара", start: "08:30", end: "09:50", order: 1 },
    { id: "slot2", name: "2 пара", start: "10:00", end: "11:20", order: 2 },
    { id: "slot3", name: "3 пара", start: "11:30", end: "12:50", order: 3 },
    { id: "slot4", name: "4 пара", start: "13:10", end: "14:30", order: 4 },
  ];
  const lessons: Entity[] = [];
  const pattern = [
    [0, 1, 2],
    [3, 4, 5],
    [2, 0, 1],
    [4, 3, 5],
    [0, 2, 1],
  ];
  for (let w = -1; w < 2; w++)
    for (let d = 0; d < 5; d++) {
      const date = addDays(mon, w * 7 + d);
      if (date < start || date > end) continue;
      for (let p = 0; p < 3; p++)
        lessons.push({
          id: `l${w + 1}${d}${p}`,
          subjectId: subjects[pattern[d][p]].id,
          semesterId: "sem1",
          date,
          start: slots[p].start,
          end: slots[p].end,
          status: "scheduled",
          room: p === 0 ? "Ауд. 304" : "Онлайн",
          comment: "",
          seriesId: "",
        });
    }
  function lessonFor(subjectId: string) {
    const matches = lessons.filter((lesson) => lesson.subjectId === subjectId);
    return (matches.find((lesson) => lesson.date >= today) ?? matches[matches.length - 1]).id;
  }
  const tasks = [
    {
      id: "a1",
      lessonId: lessonFor("s1"),
      title: "Аналіз клінічного випадку",
      description:
        "Опрацюйте кейс та підготуйте короткий письмовий висновок. Обсяг — 2–3 сторінки.",
      dueDate: addDays(today, 1),
      dueTime: "23:59",
      materialUrl: "",
    },
    {
      id: "a2",
      lessonId: lessonFor("s2"),
      title: "Есе «Особистість і суспільство»",
      description: "Розкрийте роль соціального оточення у формуванні особистості.",
      dueDate: addDays(today, 3),
      dueTime: "18:00",
      materialUrl: "",
    },
    {
      id: "a3",
      lessonId: lessonFor("s3"),
      title: "Протокол психологічного дослідження",
      description: "Заповніть протокол і додайте інтерпретацію результатів.",
      dueDate: addDays(today, 5),
      dueTime: "23:59",
      materialUrl: "",
    },
  ];
  // Clearly fictional records for presenting the private journal without real group data.
  const students = [
    { id: "demo-student-1", lastName: "Тестова", firstName: "Олена", order: 1, joined: start },
    { id: "demo-student-2", lastName: "Приклад", firstName: "Марія", order: 2, joined: start },
    { id: "demo-student-3", lastName: "Навчальна", firstName: "Анна", order: 3, joined: start },
  ];
  return {
    subjects,
    teachers,
    students,
    lessons,
    tasks,
    slots,
    semesters: [
      {
        id: "sem1",
        name: (autumn ? "Осінній" : "Весняний") + " семестр " + today.slice(0, 4),
        start,
        end,
        active: true,
      },
    ],
    attendance: [],
    settings: { ...defaultSettings, demo: true },
  };
}
