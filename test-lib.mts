import { DAY, deckStats, deckToCsv, dueCards, formatDue, gradeCard, newCard, parseImport, sampleDecks, shuffle } from "./lib/flash.ts";

let pass = 0, fail = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { pass++; } else { fail++; console.log(`FAIL ${name}: got ${JSON.stringify(got)} want ${JSON.stringify(want)}`); }
};
const ok = (name: string, cond: boolean) => eq(name, cond, true);
const now = 1_700_000_000_000;

const c = newCard(" Q ", " A ", "tag", now);
eq("trim", [c.front, c.back, c.box, c.dueAt], ["Q", "A", 0, now]);

const again = gradeCard(c, 0, now);
eq("again box/lapse", [again.box, again.lapses, again.reviews], [0, 1, 1]);
eq("again due 10m", again.dueAt - now, 10 * 60 * 1000);
ok("again ease drops", again.ease < 2.5);

const good1 = gradeCard(c, 2, now);
eq("good first 1d box1", [good1.intervalDays, good1.box], [1, 1]);
const good2 = gradeCard(good1, 2, now);
eq("good second 3d box2", [good2.intervalDays, good2.box], [3, 2]);
const good3 = gradeCard(good2, 2, now);
eq("good third 3*2.5=8d", good3.intervalDays, 8);

const easy = gradeCard(c, 3, now);
eq("easy first 4d box2", [easy.intervalDays, easy.box], [4, 2]);
const hard = gradeCard(good2, 1, now);
eq("hard 3*1.2=4d", hard.intervalDays, 4);
ok("ease floor 1.3", gradeCard({ ...c, ease: 1.35 }, 0, now).ease >= 1.3);
eq("box cap 5", gradeCard({ ...c, box: 5, intervalDays: 30 }, 3, now).box, 5);

const deck = { id: "d", name: "T", emoji: "📚", color: "#000", createdAt: now, cards: [c, { ...newCard("x", "y", "", now), dueAt: now + DAY, box: 5, reviews: 4, lapses: 1 }] };
eq("due count", dueCards(deck, now).length, 1);
const s = deckStats(deck, now);
eq("stats", [s.total, s.due, s.mastered, s.masteryPct, s.retentionPct], [2, 1, 1, 50, 75]);
eq("empty stats", deckStats({ ...deck, cards: [] }, now).masteryPct, 0);

eq("import pipe", parseImport("a | b\nc :: d\ne\tf\ng, h\nbadline\n\n"), [
  { front: "a", back: "b" }, { front: "c", back: "d" }, { front: "e", back: "f" }, { front: "g", back: "h" },
]);
eq("import empty", parseImport(""), []);
ok("csv header+quote", deckToCsv(deck).startsWith("front,back,tag,box,reviews") && deckToCsv(deck).includes('"Q"'));
eq("formatDue now", formatDue(c, now), "due now");
eq("formatDue days", formatDue({ ...c, dueAt: now + 3 * DAY }, now), "in 3d");
eq("shuffle keeps items", shuffle([1, 2, 3], () => 0).sort(), [1, 2, 3]);

const samples = sampleDecks(now);
eq("samples", [samples.length, samples[0].cards.length, samples[1].cards.length], [2, 8, 8]);
ok("sample all due", samples.every((d) => dueCards(d, now).length === d.cards.length));

console.log(`${pass}/${pass + fail} tests pass`);
if (fail) process.exit(1);
