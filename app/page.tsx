"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BOX_LABELS, Card, Deck, Grade, deckStats, deckToCsv, dueCards, formatDue,
  gradeCard, isDue, newCard, parseImport, sampleDecks, shuffle, uid,
} from "../lib/flash";

const KEY = "flashforge-v1";
const COLORS = ["#4f46e5", "#e11d48", "#059669", "#d97706", "#0284c7", "#7c3aed", "#db2777", "#0f766e"];
const EMOJIS = ["📚", "💻", "🌍", "🧠", "⚗️", "🎓", "💼", "🎵", "🏥", "⚖️"];
const GRADES: { g: Grade; label: string; hint: string; cls: string }[] = [
  { g: 0, label: "Again", hint: "10m", cls: "bg-rose-600 hover:bg-rose-500" },
  { g: 1, label: "Hard", hint: "small step", cls: "bg-amber-500 hover:bg-amber-400" },
  { g: 2, label: "Good", hint: "normal", cls: "bg-emerald-600 hover:bg-emerald-500" },
  { g: 3, label: "Easy", hint: "long jump", cls: "bg-sky-600 hover:bg-sky-500" },
];

export default function Home() {
  const [decks, setDecks] = useState<Deck[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [view, setView] = useState<"decks" | "study" | "cards">("decks");
  const [queue, setQueue] = useState<string[]>([]);
  const [flipped, setFlipped] = useState(false);
  const [session, setSession] = useState({ done: 0, again: 0 });
  const [search, setSearch] = useState("");
  const [msg, setMsg] = useState("");
  const [newDeck, setNewDeck] = useState({ name: "", emoji: "📚", color: COLORS[0] });
  const [draft, setDraft] = useState({ front: "", back: "", tag: "" });
  const [editId, setEditId] = useState<string | null>(null);
  const [importText, setImportText] = useState("");
  const [showImport, setShowImport] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setDecks(JSON.parse(raw));
      else setDecks(sampleDecks());
    } catch { setDecks(sampleDecks()); }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded) localStorage.setItem(KEY, JSON.stringify(decks));
  }, [decks, loaded]);

  const active = decks.find((d) => d.id === activeId) || null;
  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(""), 3500); };

  const updateDeck = useCallback((id: string, fn: (d: Deck) => Deck) => {
    setDecks((ds) => ds.map((d) => (d.id === id ? fn(d) : d)));
  }, []);

  const totals = useMemo(() => {
    const now = Date.now();
    return {
      decks: decks.length,
      cards: decks.reduce((s, d) => s + d.cards.length, 0),
      due: decks.reduce((s, d) => s + d.cards.filter((c) => isDue(c, now)).length, 0),
      mastered: decks.reduce((s, d) => s + d.cards.filter((c) => c.box >= 5).length, 0),
    };
  }, [decks]);

  function createDeck() {
    if (!newDeck.name.trim()) return flash("Give your deck a name first.");
    const d: Deck = { id: uid(), name: newDeck.name.trim(), emoji: newDeck.emoji, color: newDeck.color, cards: [], createdAt: Date.now() };
    setDecks((ds) => [d, ...ds]);
    setNewDeck({ name: "", emoji: "📚", color: COLORS[0] });
    setActiveId(d.id); setView("cards");
    flash(`Deck “${d.name}” created — add your first card.`);
  }

  function startStudy(deck: Deck, mode: "due" | "all") {
    const pool = mode === "due" ? dueCards(deck) : deck.cards;
    if (!pool.length) return flash(mode === "due" ? "Nothing due right now — all caught up! 🎉" : "This deck has no cards yet.");
    setActiveId(deck.id);
    setQueue(shuffle(pool.map((c) => c.id)));
    setFlipped(false); setSession({ done: 0, again: 0 }); setView("study");
  }

  const currentCard: Card | null = useMemo(() => {
    if (!active || !queue.length) return null;
    return active.cards.find((c) => c.id === queue[0]) || null;
  }, [active, queue]);

  const grade = useCallback((g: Grade) => {
    if (!active || !currentCard) return;
    const updated = gradeCard(currentCard, g);
    updateDeck(active.id, (d) => ({ ...d, cards: d.cards.map((c) => (c.id === updated.id ? updated : c)) }));
    setSession((s) => ({ done: s.done + 1, again: s.again + (g === 0 ? 1 : 0) }));
    setQueue((q) => {
      const rest = q.slice(1);
      // "Again" cards come back at the end of this session too.
      return g === 0 ? [...rest, currentCard.id] : rest;
    });
    setFlipped(false);
  }, [active, currentCard, updateDeck]);

  useEffect(() => {
    if (view !== "study") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space") { e.preventDefault(); setFlipped((f) => !f); }
      if (flipped && ["1", "2", "3", "4"].includes(e.key)) grade((Number(e.key) - 1) as Grade);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [view, flipped, grade]);

  function saveCard() {
    if (!active) return;
    if (!draft.front.trim() || !draft.back.trim()) return flash("Both front and back are needed.");
    if (editId) {
      updateDeck(active.id, (d) => ({ ...d, cards: d.cards.map((c) => c.id === editId ? { ...c, front: draft.front.trim(), back: draft.back.trim(), tag: draft.tag.trim() } : c) }));
      flash("Card updated.");
    } else {
      updateDeck(active.id, (d) => ({ ...d, cards: [newCard(draft.front, draft.back, draft.tag), ...d.cards] }));
      flash("Card added — it is due now.");
    }
    setDraft({ front: "", back: "", tag: "" }); setEditId(null);
  }

  function doImport() {
    if (!active) return;
    const parsed = parseImport(importText);
    if (!parsed.length) return flash("No cards found. Use one card per line: front | back");
    updateDeck(active.id, (d) => ({ ...d, cards: [...parsed.map((p) => newCard(p.front, p.back)), ...d.cards] }));
    setImportText(""); setShowImport(false);
    flash(`Imported ${parsed.length} cards into “${active.name}”.`);
  }

  function download(name: string, content: string, type: string) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = document.createElement("a"); a.href = url; a.download = name; a.click();
    URL.revokeObjectURL(url);
  }

  function importJson(file: File) {
    file.text().then((t) => {
      try {
        const data = JSON.parse(t);
        const incoming: Deck[] = Array.isArray(data) ? data : [data];
        const valid = incoming.filter((d) => d && typeof d.name === "string" && Array.isArray(d.cards));
        if (!valid.length) return flash("That file does not contain FlashForge decks.");
        setDecks((ds) => [...valid.map((d) => ({ ...d, id: uid() })), ...ds]);
        flash(`Imported ${valid.length} deck(s) from backup.`);
      } catch { flash("Could not read that file — expected a FlashForge JSON backup."); }
    });
  }

  const filteredCards = useMemo(() => {
    if (!active) return [];
    const q = search.trim().toLowerCase();
    return active.cards.filter((c) => !q || c.front.toLowerCase().includes(q) || c.back.toLowerCase().includes(q) || c.tag.toLowerCase().includes(q));
  }, [active, search]);

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <header className="mb-8 text-center">
        <h1 className="text-4xl font-extrabold tracking-tight">⚡ FlashForge</h1>
        <p className="mx-auto mt-2 max-w-2xl text-slate-600">
          Flashcards that remember for you. Build a deck, flip through cards, and spaced
          repetition schedules each review right before you would forget it.
        </p>
        <p className="mt-2 text-sm font-medium text-slate-500">
          Free · No sign-up · 100% private — cards live only in your browser
        </p>
      </header>

      {msg && <div className="mb-4 rounded-xl bg-indigo-600 px-4 py-3 text-center font-medium text-white shadow">{msg}</div>}

      <section className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[["Decks", totals.decks], ["Cards", totals.cards], ["Due now", totals.due], ["Mastered", totals.mastered]].map(([label, v]) => (
          <div key={label as string} className="rounded-2xl bg-white p-4 text-center shadow-sm">
            <div className="text-3xl font-extrabold text-indigo-600">{v as number}</div>
            <div className="text-sm text-slate-500">{label as string}</div>
          </div>
        ))}
      </section>

      {view === "decks" && (
        <>
          <section className="mb-8 rounded-2xl bg-white p-5 shadow-sm">
            <h2 className="mb-3 text-lg font-bold">Create a deck</h2>
            <div className="flex flex-wrap items-center gap-3">
              <input value={newDeck.name} onChange={(e) => setNewDeck({ ...newDeck, name: e.target.value })}
                onKeyDown={(e) => e.key === "Enter" && createDeck()}
                placeholder="Deck name — e.g. Biology Finals" className="min-w-56 flex-1 rounded-xl border px-4 py-2.5 outline-none focus:border-indigo-500" />
              <div className="flex gap-1">{EMOJIS.map((e) => (
                <button key={e} onClick={() => setNewDeck({ ...newDeck, emoji: e })}
                  className={`rounded-lg px-2 py-1.5 text-lg ${newDeck.emoji === e ? "bg-indigo-100 ring-2 ring-indigo-500" : "hover:bg-slate-100"}`}>{e}</button>
              ))}</div>
              <div className="flex gap-1.5">{COLORS.map((c) => (
                <button key={c} onClick={() => setNewDeck({ ...newDeck, color: c })} aria-label={c}
                  className={`h-7 w-7 rounded-full ${newDeck.color === c ? "ring-2 ring-slate-800 ring-offset-2" : ""}`} style={{ background: c }} />
              ))}</div>
              <button onClick={createDeck} className="rounded-xl bg-indigo-600 px-5 py-2.5 font-semibold text-white hover:bg-indigo-500">+ Create deck</button>
            </div>
            <div className="mt-4 flex flex-wrap gap-2 text-sm">
              <button onClick={() => download("flashforge-backup.json", JSON.stringify(decks, null, 2), "application/json")}
                className="rounded-lg bg-slate-100 px-3 py-1.5 font-medium hover:bg-slate-200">⬇ Export all decks (JSON backup)</button>
              <button onClick={() => fileRef.current?.click()} className="rounded-lg bg-slate-100 px-3 py-1.5 font-medium hover:bg-slate-200">⬆ Import backup</button>
              <input ref={fileRef} type="file" accept=".json,application/json" className="hidden"
                onChange={(e) => e.target.files?.[0] && importJson(e.target.files[0])} />
              <button onClick={() => { setDecks((ds) => [...sampleDecks(), ...ds]); flash("Sample decks added."); }}
                className="rounded-lg bg-slate-100 px-3 py-1.5 font-medium hover:bg-slate-200">+ Add sample decks</button>
            </div>
          </section>

          {!loaded ? <p className="text-center text-slate-500">Loading your decks…</p> :
           decks.length === 0 ? <p className="rounded-2xl bg-white p-10 text-center text-slate-500 shadow-sm">No decks yet — create your first one above.</p> : (
            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {decks.map((deck) => {
                const s = deckStats(deck);
                return (
                  <article key={deck.id} className="flex flex-col rounded-2xl bg-white p-5 shadow-sm" style={{ borderTop: `5px solid ${deck.color}` }}>
                    <div className="mb-1 flex items-start justify-between gap-2">
                      <h3 className="text-lg font-bold">{deck.emoji} {deck.name}</h3>
                      {s.due > 0 && <span className="shrink-0 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-700">{s.due} due</span>}
                    </div>
                    <p className="text-sm text-slate-500">
                      {s.total} cards · {s.mastered} mastered · {s.totalReviews} reviews
                      {s.retentionPct !== null && <> · {s.retentionPct}% retention</>}
                    </p>
                    <div className="mt-3">
                      <div className="mb-1 flex justify-between text-xs text-slate-500"><span>Mastery</span><span>{s.masteryPct}%</span></div>
                      <div className="h-2.5 overflow-hidden rounded-full bg-slate-200">
                        <div className="h-full rounded-full transition-all" style={{ width: `${s.masteryPct}%`, background: deck.color }} />
                      </div>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button onClick={() => startStudy(deck, "due")} className="flex-1 rounded-xl bg-indigo-600 px-3 py-2 font-semibold text-white hover:bg-indigo-500">
                        ▶ Study{s.due ? ` (${s.due})` : ""}
                      </button>
                      <button onClick={() => startStudy(deck, "all")} className="rounded-xl bg-slate-100 px-3 py-2 font-medium hover:bg-slate-200">Cram all</button>
                      <button onClick={() => { setActiveId(deck.id); setView("cards"); }} className="rounded-xl bg-slate-100 px-3 py-2 font-medium hover:bg-slate-200">Cards</button>
                      <button aria-label={`Delete ${deck.name}`}
                        onClick={() => { if (confirm(`Delete deck “${deck.name}” and its ${s.total} cards?`)) setDecks((ds) => ds.filter((d) => d.id !== deck.id)); }}
                        className="rounded-xl bg-rose-50 px-3 py-2 font-medium text-rose-600 hover:bg-rose-100">Delete</button>
                    </div>
                  </article>
                );
              })}
            </section>
          )}
        </>
      )}

      {view === "study" && active && (
        <section className="mx-auto max-w-2xl">
          <div className="mb-4 flex items-center justify-between">
            <button onClick={() => setView("decks")} className="font-medium text-indigo-600 hover:underline">← All decks</button>
            <span className="font-semibold">{active.emoji} {active.name}</span>
            <span className="text-sm text-slate-500">{queue.length} left · {session.done} reviewed</span>
          </div>
          {currentCard ? (
            <>
              <button onClick={() => setFlipped((f) => !f)}
                className="flex min-h-72 w-full flex-col items-center justify-center rounded-3xl bg-white p-8 text-center shadow-md transition hover:shadow-lg"
                style={{ borderTop: `6px solid ${active.color}` }}>
                <span className="mb-3 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold uppercase tracking-wide text-slate-500">
                  {flipped ? "Answer" : "Question"} · {BOX_LABELS[currentCard.box]}{currentCard.tag ? ` · ${currentCard.tag}` : ""}
                </span>
                <span className={`whitespace-pre-wrap font-semibold ${flipped ? "text-xl text-slate-700" : "text-2xl"}`}>
                  {flipped ? currentCard.back : currentCard.front}
                </span>
                <span className="mt-6 text-sm text-slate-400">{flipped ? "How well did you know it?" : "Tap card or press Space to reveal"}</span>
              </button>
              {flipped ? (
                <div className="mt-4 grid grid-cols-4 gap-2">
                  {GRADES.map(({ g, label, hint, cls }, i) => (
                    <button key={g} onClick={() => grade(g)} className={`rounded-2xl px-2 py-3 font-bold text-white ${cls}`}>
                      {label}<span className="block text-xs font-normal opacity-80">{hint} · key {i + 1}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <button onClick={() => setFlipped(true)} className="mt-4 w-full rounded-2xl bg-slate-900 py-3.5 font-bold text-white hover:bg-slate-700">Show answer</button>
              )}
            </>
          ) : (
            <div className="rounded-3xl bg-white p-10 text-center shadow-md">
              <div className="text-5xl">🎉</div>
              <h2 className="mt-3 text-2xl font-extrabold">Session complete!</h2>
              <p className="mt-2 text-slate-600">
                You reviewed {session.done} card{session.done === 1 ? "" : "s"}
                {session.again > 0 && <> — {session.again} needed another look and will return in 10 minutes</>}.
                Spaced repetition has scheduled the rest for the perfect moment.
              </p>
              <div className="mt-6 flex justify-center gap-3">
                <button onClick={() => startStudy(active, "all")} className="rounded-xl bg-slate-100 px-5 py-2.5 font-semibold hover:bg-slate-200">Cram again</button>
                <button onClick={() => setView("decks")} className="rounded-xl bg-indigo-600 px-5 py-2.5 font-semibold text-white hover:bg-indigo-500">Back to decks</button>
              </div>
            </div>
          )}
        </section>
      )}

      {view === "cards" && active && (
        <section>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <button onClick={() => setView("decks")} className="font-medium text-indigo-600 hover:underline">← All decks</button>
            <h2 className="text-xl font-extrabold">{active.emoji} {active.name} <span className="text-sm font-normal text-slate-500">({active.cards.length} cards)</span></h2>
            <div className="flex gap-2">
              <button onClick={() => download(`${active.name.replace(/\W+/g, "-").toLowerCase()}.csv`, deckToCsv(active), "text/csv")}
                className="rounded-lg bg-white px-3 py-1.5 text-sm font-medium shadow-sm hover:bg-slate-50">⬇ CSV</button>
              <button onClick={() => startStudy(active, "due")} className="rounded-lg bg-indigo-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-indigo-500">▶ Study due</button>
            </div>
          </div>

          <div className="mb-6 grid gap-4 lg:grid-cols-2">
            <div className="rounded-2xl bg-white p-5 shadow-sm">
              <h3 className="mb-3 font-bold">{editId ? "Edit card" : "Add a card"}</h3>
              <label className="text-sm font-medium text-slate-500">Front (question)</label>
              <textarea value={draft.front} onChange={(e) => setDraft({ ...draft, front: e.target.value })} rows={2}
                placeholder="What is the powerhouse of the cell?" className="mb-3 mt-1 w-full rounded-xl border px-3 py-2 outline-none focus:border-indigo-500" />
              <label className="text-sm font-medium text-slate-500">Back (answer)</label>
              <textarea value={draft.back} onChange={(e) => setDraft({ ...draft, back: e.target.value })} rows={2}
                placeholder="The mitochondria" className="mb-3 mt-1 w-full rounded-xl border px-3 py-2 outline-none focus:border-indigo-500" />
              <div className="flex gap-2">
                <input value={draft.tag} onChange={(e) => setDraft({ ...draft, tag: e.target.value })} placeholder="Tag (optional)"
                  className="flex-1 rounded-xl border px-3 py-2 outline-none focus:border-indigo-500" />
                <button onClick={saveCard} className="rounded-xl bg-indigo-600 px-5 py-2 font-semibold text-white hover:bg-indigo-500">{editId ? "Save" : "+ Add card"}</button>
                {editId && <button onClick={() => { setEditId(null); setDraft({ front: "", back: "", tag: "" }); }} className="rounded-xl bg-slate-100 px-4 py-2 font-medium">Cancel</button>}
              </div>
            </div>
            <div className="rounded-2xl bg-white p-5 shadow-sm">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-bold">Bulk import</h3>
                <button onClick={() => setShowImport((s) => !s)} className="text-sm font-medium text-indigo-600 hover:underline">{showImport ? "Hide" : "Paste many cards"}</button>
              </div>
              {showImport ? (
                <>
                  <textarea value={importText} onChange={(e) => setImportText(e.target.value)} rows={5}
                    placeholder={"One card per line:\nCapital of France | Paris\nH2O :: Water\nLargest planet, Jupiter"}
                    className="w-full rounded-xl border px-3 py-2 font-mono text-sm outline-none focus:border-indigo-500" />
                  <p className="mt-2 text-xs text-slate-500">
                    Separators: <code>|</code>, <code>::</code>, tab, <code>;</code> or comma. {parseImport(importText).length} card(s) detected.
                  </p>
                  <button onClick={doImport} className="mt-3 rounded-xl bg-emerald-600 px-5 py-2 font-semibold text-white hover:bg-emerald-500">Import cards</button>
                </>
              ) : (
                <p className="text-sm leading-relaxed text-slate-600">
                  Already have notes or a spreadsheet? Paste them in — one card per line like
                  <code className="mx-1 rounded bg-slate-100 px-1.5 py-0.5">front | back</code>
                  and FlashForge turns them into a study deck instantly. Works with CSV and
                  tab-separated exports from Anki or Quizlet too.
                </p>
              )}
            </div>
          </div>

          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="🔍 Search cards…"
            className="mb-4 w-full rounded-xl border bg-white px-4 py-2.5 outline-none focus:border-indigo-500" />
          {filteredCards.length === 0 ? (
            <p className="rounded-2xl bg-white p-8 text-center text-slate-500 shadow-sm">
              {active.cards.length ? "No cards match your search." : "No cards yet — add one above or bulk-import your notes."}
            </p>
          ) : (
            <ul className="space-y-2">
              {filteredCards.map((c) => (
                <li key={c.id} className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-sm">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{c.front}</p>
                    <p className="truncate text-sm text-slate-500">{c.back}</p>
                  </div>
                  <span className="hidden shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 sm:block">
                    {BOX_LABELS[c.box]} · {formatDue(c)}
                  </span>
                  {c.tag && <span className="hidden shrink-0 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 md:block">{c.tag}</span>}
                  <button onClick={() => { setEditId(c.id); setDraft({ front: c.front, back: c.back, tag: c.tag }); window.scrollTo({ top: 0, behavior: "smooth" }); }}
                    className="shrink-0 rounded-lg bg-slate-100 px-3 py-1.5 text-sm font-medium hover:bg-slate-200">Edit</button>
                  <button aria-label="Delete card"
                    onClick={() => updateDeck(active.id, (d) => ({ ...d, cards: d.cards.filter((x) => x.id !== c.id) }))}
                    className="shrink-0 rounded-lg bg-rose-50 px-3 py-1.5 text-sm font-medium text-rose-600 hover:bg-rose-100">Delete</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="mx-auto mt-12 max-w-3xl rounded-2xl bg-white p-6 shadow-sm">
        <h2 className="mb-2 text-lg font-bold">How spaced repetition works</h2>
        <p className="text-sm leading-relaxed text-slate-600">
          Your brain forgets on a curve — fast at first, slower each time you successfully recall
          something. FlashForge uses an SM-2-style schedule: grade each card
          <strong> Again / Hard / Good / Easy</strong> and it sets the next review just before you
          would forget (10 minutes → 1 day → 3 days → weeks). Cards climb through six mastery
          boxes from <em>New</em> to <em>Mastered</em>, so a few minutes a day beats cramming
          the night before. Everything is stored in your browser&apos;s localStorage — export a
          JSON backup any time to move decks between devices.
        </p>
      </section>

      <footer className="mt-10 text-center text-sm text-slate-500">
        Built with Next.js, TypeScript &amp; Tailwind CSS · FlashForge — study smarter, not longer ⚡
      </footer>
    </main>
  );
}
