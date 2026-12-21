// MESSAGES: every change says it happened. A message fades after a while; an error stays until it's clicked.
// Shown by components/Messages.svelte, which the layout holds.

export interface Message {
  id: number;
  text: string;
  error: boolean;
}

const STAY = 10_000;
let next = 0;

export const messages = $state<Message[]>([]);

export function say(text: string, error = false) {
  const id = next++;
  messages.push({ id, text, error });
  if (!error) setTimeout(() => dismiss(id), STAY);
}

export function dismiss(id: number) {
  const at = messages.findIndex((m) => m.id === id);
  if (at >= 0) messages.splice(at, 1);
}
