// FlashForge core logic — pure, testable, no React.

export type Grade = 0 | 1 | 2 | 3; // Again, Hard, Good, Easy

export interface Card {
  id: string;
  front: string;
  back: string;
  tag: string;
  box: number; // Leitner box 0..5
  ease: number; // SM-2 ease factor, starts 2.5
  intervalDays: number;
  dueAt: number; // epoch ms
  reviews: number;
  lapses: number;
  createdAt: number;
}

export interface Deck {
  id: string;
  name: string;
  emoji: string;
  color: string;
  cards: Card[];
  createdAt: number;
}

export const DAY = 24 * 60 * 60 * 1000;
export const BOX_LABELS = ["New", "Learning", "Familiar", "Confident", "Strong", "Mastered"];

export function uid(): string {
  return Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
}

export function newCard(front: string, back: string, tag = "", now = Date.now()): Card {
  return {
    id: uid(), front: front.trim(), back: back.trim(), tag: tag.trim(),
    box: 0, ease: 2.5, intervalDays: 0, dueAt: now, reviews: 0, lapses: 0, createdAt: now,
  };
}

/**
 * Grade a card (SM-2 inspired, simplified):
 * Again -> back to box 0, due in 10 minutes, ease drops.
 * Hard  -> small step, interval x1.2 (min 1 day).
 * Good  -> interval x ease (1d, then 3d, then geometric).
 * Easy  -> interval x ease x 1.3, box jumps.
 */
export function gradeCard(card: Card, grade: Grade, now = Date.now()): Card {
  const c = { ...card, reviews: card.reviews + 1 };
  if (grade === 0) {
    c.box = 0;
    c.lapses = card.lapses + 1;
    c.ease = Math.max(1.3, card.ease - 0.2);
    c.intervalDays = 0;
    c.dueAt = now + 10 * 60 * 1000;
    return c;
  }
  if (grade === 1) {
    c.ease = Math.max(1.3, card.ease - 0.15);
    c.intervalDays = Math.max(1, Math.round((card.intervalDays || 1) * 1.2));
    c.box = Math.min(5, Math.max(1, card.box));
  } else if (grade === 2) {
    c.intervalDays = card.intervalDays === 0 ? 1 : card.intervalDays === 1 ? 3 : Math.round(card.intervalDays * card.ease);
    c.box = Math.min(5, card.box + 1);
  } else {
    c.ease = Math.min(3.0, card.ease + 0.15);
    c.intervalDays = card.intervalDays === 0 ? 4 : Math.round(card.intervalDays * card.ease * 1.3);
    c.box = Math.min(5, card.box + 2);
  }
  c.dueAt = now + c.intervalDays * DAY;
  return c;
}

export function isDue(card: Card, now = Date.now()): boolean {
  return card.dueAt <= now;
}

export function dueCards(deck: Deck, now = Date.now()): Card[] {
  return deck.cards.filter((c) => isDue(c, now)).sort((a, b) => a.dueAt - b.dueAt);
}

export interface DeckStats {
  total: number; due: number; mastered: number; learning: number;
  masteryPct: number; totalReviews: number; retentionPct: number | null;
}

export function deckStats(deck: Deck, now = Date.now()): DeckStats {
  const total = deck.cards.length;
  const due = deck.cards.filter((c) => isDue(c, now)).length;
  const mastered = deck.cards.filter((c) => c.box >= 5).length;
  const learning = deck.cards.filter((c) => c.box >= 1 && c.box < 5).length;
  const boxSum = deck.cards.reduce((s, c) => s + c.box, 0);
  const totalReviews = deck.cards.reduce((s, c) => s + c.reviews, 0);
  const lapses = deck.cards.reduce((s, c) => s + c.lapses, 0);
  return {
    total, due, mastered, learning,
    masteryPct: total ? Math.round((boxSum / (total * 5)) * 100) : 0,
    totalReviews,
    retentionPct: totalReviews ? Math.round(((totalReviews - lapses) / totalReviews) * 100) : null,
  };
}

/** Parse pasted text: one card per line, front/back split by tab, " | ", " ; ", " :: " or first comma. */
export function parseImport(text: string): { front: string; back: string }[] {
  const out: { front: string; back: string }[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    let parts: string[] | null = null;
    for (const sep of ["\t", " :: ", " | ", " ; ", " - "]) {
      if (line.includes(sep)) { parts = line.split(sep); break; }
    }
    if (!parts && line.includes(",")) {
      const i = line.indexOf(",");
      parts = [line.slice(0, i), line.slice(i + 1)];
    }
    if (!parts || parts.length < 2) continue;
    const front = parts[0].trim().replace(/^"|"$/g, "");
    const back = parts.slice(1).join(" ").trim().replace(/^"|"$/g, "");
    if (front && back) out.push({ front, back });
  }
  return out;
}

export function deckToCsv(deck: Deck): string {
  const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const rows = [["front", "back", "tag", "box", "reviews"].join(",")];
  for (const c of deck.cards) rows.push([esc(c.front), esc(c.back), esc(c.tag), String(c.box), String(c.reviews)].join(","));
  return rows.join("\n");
}

export function formatDue(card: Card, now = Date.now()): string {
  const diff = card.dueAt - now;
  if (diff <= 0) return "due now";
  const mins = Math.round(diff / 60000);
  if (mins < 60) return `in ${mins}m`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `in ${hrs}h`;
  const days = Math.round(hrs / 24);
  if (days < 30) return `in ${days}d`;
  return `in ${Math.round(days / 30)}mo`;
}

export function shuffle<T>(arr: T[], rand: () => number = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function sampleDecks(now = Date.now()): Deck[] {
  const mk = (name: string, emoji: string, color: string, pairs: [string, string, string][]): Deck => ({
    id: uid(), name, emoji, color, createdAt: now,
    cards: pairs.map(([f, b, t]) => newCard(f, b, t, now)),
  });
  return [
    mk("JavaScript Interview", "💻", "#4f46e5", [
      ["What is a closure?", "A function that remembers variables from its outer scope even after that scope has finished executing.", "core"],
      ["== vs === ?", "== compares with type coercion; === compares value AND type with no coercion. Prefer ===.", "core"],
      ["What does the event loop do?", "It moves callbacks from the task/microtask queues onto the call stack when the stack is empty.", "async"],
      ["Promise.all vs Promise.allSettled?", "all rejects on the first failure; allSettled waits for every promise and reports each outcome.", "async"],
      ["What is hoisting?", "Declarations are moved to the top of their scope before execution; var is initialised to undefined, let/const stay in the temporal dead zone.", "core"],
      ["How do you debounce a function?", "Delay execution until calls stop for N ms — clear the previous timer on every call and set a new one.", "patterns"],
      ["What is event delegation?", "Attach one listener on a parent and use event.target to handle events from many children.", "dom"],
      ["Array.map vs Array.forEach?", "map returns a new array of transformed values; forEach returns undefined and is for side effects.", "arrays"],
    ]),
    mk("Spanish Essentials", "🇪🇸", "#e11d48", [
      ["Hello / Good morning", "Hola / Buenos días", "greetings"],
      ["Thank you very much", "Muchas gracias", "greetings"],
      ["Where is the bathroom?", "¿Dónde está el baño?", "travel"],
      ["How much does it cost?", "¿Cuánto cuesta?", "travel"],
      ["I would like a coffee", "Quisiera un café", "food"],
      ["See you tomorrow", "Hasta mañana", "greetings"],
      ["I don't understand", "No entiendo", "basics"],
      ["Can you help me?", "¿Puedes ayudarme?", "basics"],
    ]),
  ];
}
