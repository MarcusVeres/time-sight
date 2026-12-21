// THE ALMANAC: a line to carry through the day, with where it comes from. Shown on the status line (StatusLine.svelte),
// one a day; a click shows the next.

export interface Quote {
  text: string;
  source: string;
}

export const QUOTES: Quote[] = [
  { text: "Lost time is never found again.", source: "Benjamin Franklin, Poor Richard's Almanack, 1748" },
  { text: "It is not that we have a short time to live, but that we waste a lot of it.", source: "Seneca, On the Shortness of Life" },
  { text: "Well done is better than well said.", source: "Benjamin Franklin, Poor Richard's Almanack, 1737" },
  { text: "It is not enough to be busy; so are the ants. The question is: what are we busy about?", source: "Henry David Thoreau, a letter, 1857" },
  { text: "Nature does not hurry, yet everything is accomplished.", source: "attributed to Lao Tzu" },
];

/** Today's line: the same all day, a new one tomorrow. */
export function quoteOfTheDay(at = new Date()): number {
  const start = new Date(at.getFullYear(), 0, 0);
  return Math.floor((at.getTime() - start.getTime()) / 86_400_000) % QUOTES.length;
}
