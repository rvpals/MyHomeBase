import type { JournalEntry } from "@/lib/journal";

// What the home screen's Random Journal card draws — plain data, because the card is a
// client island and can't be handed a `JournalEntry` with its encrypted fields, weather
// and locations it never shows. A plain module rather than part of the widget (a
// `"use client"` file can't export a function the server page calls) or the actions
// file (a `"use server"` file may only export async functions); the page and the reroll
// action both build the card through this one mapping.

export interface RandomJournalCard {
  id: number;
  date: string;
  title: string;
  categories: string[];
  content: string;
}

export function toRandomJournalCard(entry: JournalEntry): RandomJournalCard {
  return {
    id: entry.id,
    date: entry.date,
    title: entry.title,
    categories: entry.categories,
    content: entry.content,
  };
}
