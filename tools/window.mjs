// DRIVING A TEST WINDOW over the WebView2 DevTools protocol (Windows), for the checks in this folder. Start the window
// with `node tools/test-window.mjs <scratch folder>`: it has its own port, data and build folder, so it never touches
// the window you're using.

/** Connects to the test window (waits up to `wait` seconds for it). */
export async function connect(wait = 300) {
  const ours = (t) => t.type === "page" && /^https?:\/\/(localhost:1530|tauri\.localhost)/.test(t.url);
  let target;
  for (let i = 0; i < wait && !target; i++) {
    try { target = (await (await fetch("http://127.0.0.1:9433/json/list")).json()).find(ours); } catch {}
    if (!target) await sleep(1000);
  }
  if (!target) throw new Error("No test window: start one with node tools/test-window.mjs <scratch folder>");
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });

  let id = 0;
  const pending = new Map();
  const listeners = [];
  const errors = []; // JavaScript errors and console.error, as they come
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id) { pending.get(msg.id)?.(msg); pending.delete(msg.id); return; }
    if (msg.method === "Runtime.exceptionThrown") errors.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
    if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") errors.push(msg.params.args.map((a) => a.value ?? a.description).join(" "));
    for (const listen of listeners) listen(msg);
  };
  const send = (method, params = {}) => new Promise((resolve) => { const i = ++id; pending.set(i, resolve); ws.send(JSON.stringify({ id: i, method, params })); });
  /** Runs an expression in the page; a thrown error is thrown here too. */
  async function js(expression) {
    const { result } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (result?.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result?.result?.value;
  }
  /** Waits until an expression is true in the page. */
  async function until(expression, what = expression, seconds = 30) {
    for (let i = 0; i < seconds * 10; i++) { if (await js(expression).catch(() => false)) return; await sleep(100); }
    throw new Error(`Waited ${seconds} s for: ${what}`);
  }
  async function screenshot() {
    return Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64");
  }
  await send("Runtime.enable");
  await until(`document.readyState === "complete" && !!document.querySelector("h1")`, "the first page", 60);
  return { send, js, until, screenshot, errors, on: (f) => listeners.push(f), close: () => ws.close() };
}

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
