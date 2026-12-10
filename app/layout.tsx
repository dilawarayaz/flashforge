import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "FlashForge — Flashcard Maker & Spaced Repetition Study",
  description:
    "Create flashcard decks, study with a smart spaced-repetition schedule, import cards from text or CSV, and track mastery. Free, no sign-up, 100% client-side — your cards never leave your browser.",
  keywords: ["flashcards", "spaced repetition", "study tool", "memorize", "anki alternative", "flashcard maker", "leitner"],
  openGraph: {
    title: "FlashForge — Flashcards That Remember For You",
    description: "Build decks, flip cards, and let spaced repetition schedule reviews right before you forget. Free and private.",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-slate-100 text-slate-900 antialiased">{children}</body>
    </html>
  );
}
