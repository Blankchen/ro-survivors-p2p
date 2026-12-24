// Which build of the game this page runs. scripts/precache.py hashes every
// shipped script, style and data file into the cache name inside sw.js, so the
// answer changes with each deployment and nobody has to remember a number.
// "" means unknown, for example offline without a Service Worker.
const read = value => /^(?:ro-shell-)?([0-9a-f]{12})$/.exec(value ?? "")?.[1] ?? "";

// A page under a Service Worker runs what that worker has cached, which may be
// older than what the site offers. Only the worker itself can tell.
const ask = worker => new Promise(done => {
  const { port1, port2 } = new MessageChannel();
  const finish = value => { clearTimeout(timer); port1.close(); done(value); };
  const timer = setTimeout(finish, 5000, "");
  port1.onmessage = ({ data }) => finish(read(data?.shell));
  worker.postMessage({ t: "release?" }, [port2]);
});

// What the site offers right now. sw.js itself is never served from a cache.
export async function latestVersion() {
  try {
    const response = await fetch(new URL("../../sw.js", import.meta.url), { cache: "no-store", signal: AbortSignal.timeout(8000) });
    return response.ok ? read(/ro-shell-[0-9a-f]{12}/.exec(await response.text())?.[0]) : "";
  } catch { return ""; }
}

let running;
// Asked as early as possible, because a new worker may take over later.
export function runningVersion() {
  const worker = globalThis.navigator?.serviceWorker?.controller;
  return running ??= (worker ? ask(worker) : latestVersion()).then(version => {
    if (!version) running = undefined; // Try again next time.
    return version;
  });
}

// Builds before this check announce nothing at all, and are always different.
export const sameVersion = (mine, theirs) => typeof theirs === "string" && (theirs === mine || !mine || !theirs);
