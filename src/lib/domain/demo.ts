// THE DEMO: about a year and a half of a made-up person's evenings and weekends, to poke around in. Always up to today:
// the past mostly done, today and the days after pencilled, one chapter under way. Made up, and the same every time for
// the same day. It fills a database that's only in memory (open_demo in src-tauri/src/cores.rs), so nothing is kept.

import type { Db, Step } from "../db";
import { addDays } from "../time";
import { startTypes } from "./types";

interface Thing {
  name: string; color: number; type: string;
  at: [number, number]; // it begins between these hours
  long: [number, number]; // and takes this long
  days: string; // on these weekdays, Sunday first: "0123456"
  often: number; // how likely, on such a day
  notes: string[];
}

const THINGS: Thing[] = [
  { name: "Novel", color: 1, type: "Creative", at: [19, 20.5], long: [1, 2.5], days: "0123456", often: 0.42, notes: ["", "", "chapter 3", "the storm scene", "read it aloud", "cut two pages"] },
  { name: "Piano", color: 2, type: "Creative", at: [17.5, 19], long: [0.5, 1.25], days: "12345", often: 0.4, notes: ["", "scales", "the slow one", "left hand"] },
  { name: "Running", color: 7, type: "Exercise", at: [8, 9.5], long: [0.5, 1.25], days: "0246", often: 0.55, notes: ["", "5 km", "by the river", "slow and easy"] },
  { name: "Yoga", color: 9, type: "Exercise", at: [8, 9], long: [0.5, 1], days: "135", often: 0.4, notes: [""] },
  { name: "Cooking", color: 8, type: "Food", at: [17, 18.5], long: [0.75, 2], days: "0123456", often: 0.5, notes: ["", "", "lasagna", "soup for the week", "bread"] },
  { name: "Garden", color: 5, type: "Home", at: [10, 14], long: [1, 3.5], days: "06", often: 0.6, notes: ["", "tomatoes", "weeding", "the back fence"] },
  { name: "Tidying", color: 6, type: "Home", at: [10, 11.5], long: [0.5, 1.5], days: "06", often: 0.45, notes: ["", "the garage", "laundry"] },
  { name: "Board games", color: 4, type: "Games", at: [19, 20], long: [2, 3.5], days: "5", often: 0.5, notes: ["", "won, somehow"] },
  { name: "Family", color: 3, type: "Friends + family", at: [13, 16], long: [2, 4], days: "0", often: 0.6, notes: ["", "lunch at Mom's", "video call"] },
  { name: "Movies", color: 3, type: "TV + movies", at: [20.5, 21.5], long: [1.5, 2.5], days: "456", often: 0.4, notes: ["", "an old western"] },
];

/** Chapters, by how many days ago they began and how long they ran; `more` came up more often in them. */
const CHAPTERS: { name: string; ago: number; days: number; more: string[] }[] = [
  { name: "New in town", ago: 540, days: 42, more: ["Tidying", "Family"] },
  { name: "First draft", ago: 490, days: 63, more: ["Novel"] },
  { name: "Training for the 10K", ago: 420, days: 70, more: ["Running", "Yoga"] },
  { name: "A slow month", ago: 338, days: 30, more: ["Movies", "Board games"] },
  { name: "The garden project", ago: 300, days: 56, more: ["Garden"] },
  { name: "A week by the sea", ago: 270, days: 7, more: ["Family", "Running"] },
  { name: "Back to the piano", ago: 230, days: 70, more: ["Piano"] },
  { name: "Second draft", ago: 150, days: 63, more: ["Novel"] },
  { name: "Slowing down", ago: 75, days: 63, more: ["Cooking", "Yoga"] },
  { name: "Finishing the novel", ago: 4, days: 10, more: ["Novel", "Cooking"] },
];

const OCCASIONS: { name: string; days: number; yearly: boolean; icon: string }[] = [
  { name: "Robin", days: 3 - 730, yearly: true, icon: "cake" }, { name: "Dinner with old friends", days: 2, yearly: false, icon: "star" },
  { name: "Send it to the publisher", days: 4, yearly: false, icon: "flag" }, { name: "Ash", days: 40 - 1095, yearly: true, icon: "cake" },
  { name: "The 10K", days: -351, yearly: false, icon: "flag" }, { name: "Moved in", days: -540, yearly: true, icon: "heart" },
];

export interface DemoCard { thing: number; day: string; start: number; end: number; done: boolean; note: string }

/** Every card of the made-up life, in order, none on top of another. */
export function demoCards(today: string): DemoCard[] {
  let seed = 20_261;
  const chance = () => (seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647;
  const quarter = (h: number) => Math.round(h * 4) / 4, between = ([a, b]: [number, number]) => quarter(a + chance() * (b - a));
  const cards: DemoCard[] = [], end = CHAPTERS[CHAPTERS.length - 1];
  for (let n = -CHAPTERS[0].ago; n < end.days - end.ago; n++) {
    const day = addDays(today, n), weekday = String(new Date(day + "T12:00").getDay());
    const chapter = [...CHAPTERS].reverse().find((c) => n >= -c.ago && n < -c.ago + c.days);
    const mine: DemoCard[] = [];
    for (const [i, t] of THINGS.entries()) {
      const more = chapter?.more.includes(t.name), often = t.often * (more ? 1.7 : chapter ? 0.8 : 0.35) * (n > 4 ? 0.5 : 1);
      if (!t.days.includes(weekday) && !(more && chance() < 0.35)) continue;
      if (chance() > often) continue;
      const start = between(t.at), length = quarter(between(t.long) * (more ? 1.2 : 1)), stop = Math.min(23.5, start + length);
      if (mine.some((c) => start < c.end && stop > c.start)) continue;
      mine.push({ thing: i, day, start, end: stop, done: n < 0 && chance() < 0.87, note: t.notes[Math.floor(chance() * t.notes.length)] });
    }
    cards.push(...mine.sort((a, b) => a.start - b.start));
  }
  return cards;
}

/** Fills an empty, migrated database with it. */
export async function fillDemo(db: Db, today: string): Promise<void> {
  await startTypes(db);
  await db.write([{ sql: "INSERT OR IGNORE INTO types (name, color, icon) VALUES ('Creative', 1, 'pen-line')" }]);
  const cards = demoCards(today), steps: Step[] = [];
  THINGS.forEach((t, i) => steps.push({ sql: "INSERT INTO projects (id, name, color, type_id) VALUES (?, ?, ?, (SELECT id FROM types WHERE name = ?))", params: [i + 1, t.name, t.color, t.type] }));
  CHAPTERS.forEach((c, i) => {
    const first = addDays(today, -c.ago), last = addDays(first, c.days - 1);
    steps.push({ sql: "INSERT INTO chapters (id, name, first, last, wake, bed, eating) VALUES (?, ?, ?, ?, 8, 23, 0)", params: [i + 1, c.name, first, last] });
    // Budgets a person might have given: about what it came to, in whole hours, a little hopeful.
    THINGS.forEach((_, t) => {
      const placed = cards.filter((x) => x.thing === t && x.day >= first && x.day <= last).reduce((a, x) => a + x.end - x.start, 0);
      if (placed) steps.push({ sql: "INSERT INTO budgets (chapter_id, project_id, hours) VALUES (?, ?, ?)", params: [i + 1, t + 1, Math.ceil(placed * 1.15)] });
    });
  });
  for (const c of cards) steps.push({ sql: "INSERT INTO blocks (project_id, label, day, starts, ends, done, note) VALUES (?, ?, ?, ?, ?, ?, ?)",
    params: [c.thing + 1, THINGS[c.thing].name, c.day, c.start, c.end, c.done ? 1 : 0, c.note] });
  for (const o of OCCASIONS) steps.push({ sql: "INSERT INTO occasions (name, day, yearly, icon) VALUES (?, ?, ?, ?)", params: [o.name, addDays(today, o.days), o.yearly ? 1 : 0, o.icon] });
  steps.push({ sql: "INSERT OR REPLACE INTO settings (key, value) VALUES ('chapter', ?)", params: [String(CHAPTERS.length)] });
  await db.write(steps);
}
