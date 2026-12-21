// THE STATUS LINE: every change says it happened, on one line under the calendar. A message fades back to the day's
// quote (4.5 s; 8 s when it offers Undo); an error stays until it's clicked. Shown by components/plan/StatusLine.svelte.

import { QUOTES, quoteOfTheDay } from "./quotes";

export const status = $state({ text: "", error: false, undo: null as null | (() => unknown), quote: quoteOfTheDay() });

let timer: ReturnType<typeof setTimeout> | undefined;

export function say(text: string, undo?: () => unknown) {
  clearTimeout(timer);
  Object.assign(status, { text, error: false, undo: undo ?? null });
  timer = setTimeout(clearStatus, undo ? 8000 : 4500);
}

export function sayError(text: string) {
  clearTimeout(timer);
  Object.assign(status, { text, error: true, undo: null });
}

export function clearStatus() {
  Object.assign(status, { text: "", error: false, undo: null });
}

export const nextQuote = () => (status.quote = (status.quote + 1) % QUOTES.length);
