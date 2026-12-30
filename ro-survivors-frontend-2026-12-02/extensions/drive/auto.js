// Someone who has connected before should not have to press anything again. The
// page goes to Google and straight back (prompt=none shows no window), before the
// game has loaded. If Google does want an answer, it returns an error and the
// button on the title screen takes over.
import {leaveForGoogle, returned} from "./redirect.js";

export const stateKey = "ro-survivors.drive.v1";
export const scope = "https://www.googleapis.com/auth/drive.appdata";
// An attempt that never came back also counts, so this can not go round in circles.
export const maxTries = 2;

export function readState() {
  try { return JSON.parse(localStorage.getItem(stateKey)) ?? {}; } catch { return {}; }
}
export const mayContinue = state => state.used === true && !(state.tries >= maxTries);

const onTitle = () => document.getElementById("splash")?.matches(":not(.hidden, .menu, .leaving)");
/** Nothing is open and no room is connected: leaving the page interrupts nobody. */
export const undisturbed = () => !document.querySelector("dialog[open]") && !document.getElementById("mesh-shown")?.textContent;

async function reachable(clientId) {
  if (!clientId || !navigator.onLine || !mayContinue(readState())) return false;
  // Without this check a player without a connection would end up on an error page.
  try { await fetch("https://accounts.google.com/gsi/client", {mode: "no-cors", cache: "no-store", credentials: "omit", signal: AbortSignal.timeout(3000)}); }
  catch { return false; }
  return true;
}
function leave(clientId) {
  const state = readState();
  if (!mayContinue(state)) return false;
  try { localStorage.setItem(stateKey, JSON.stringify({...state, tries: (state.tries ?? 0) + 1})); }
  catch { return false; }
  leaveForGoogle(clientId, scope, "none", {hint: state.email, auto: true});
  return true;
}

/** Goes to Google without a window. Resolves to false when it stays here. */
export async function continueSilently(clientId, ready) {
  return await reachable(clientId) && await ready() && leave(clientId) && (globalThis.roBoot?.note("drive", "reload"), true);
}

// The page start-up decides when to go: a new version and this trip share one
// departure, and nothing leaves once the loading screen is gone (index.html).
async function begin() {
  const {clientId} = await (await fetch(new URL("../../google-drive-config.json", import.meta.url))).json();
  return await reachable(clientId) && (() => onTitle() && undisturbed() && leave(clientId));
}
let hop = null;
if (globalThis.window === globalThis && window.top === window && !returned && !location.search && !location.hash && mayContinue(readState()))
  hop = begin().catch(error => { console.warn("[drive] auto", error.message); return null; });
globalThis.roBoot?.drive?.(hop);
