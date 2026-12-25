// An app opened from the home screen has no second window to sign in with, so
// the whole page goes to Google and comes back with the answer behind the "#".
const pendingKey = "ro-survivors.drive-sign-in.v1";
const lifetime = 15 * 60000;

export const inApp = () => navigator.standalone === true
  || matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches;

export function leaveForGoogle(clientId, scope, prompt, {hint, auto} = {}) {
  const state = crypto.randomUUID();
  // iOS can return in a fresh page, where sessionStorage would be empty.
  localStorage.setItem(pendingKey, JSON.stringify({state, at: Date.now(), auto}));
  const query = new URLSearchParams({client_id: clientId, redirect_uri: new URL("./", document.baseURI).href,
    response_type: "token", scope, state, include_granted_scopes: "false"});
  if (prompt) query.set("prompt", prompt);
  if (hint) query.set("login_hint", hint);
  const url = "https://accounts.google.com/o/oauth2/v2/auth?" + query;
  // Nobody pressed anything, so "back" should not lead there either.
  if (auto) location.replace(url); else location.assign(url);
}

// Only an answer to the request this browser made is accepted.
export function readAnswer(hash, pending, now = Date.now()) {
  const answer = new URLSearchParams(hash.slice(1)), state = answer.get("state");
  if (!state || !pending || state !== pending.state || !(now - pending.at < lifetime)) return null;
  if (answer.get("error")) return {error: answer.get("error")};
  const value = answer.get("access_token"), seconds = Number(answer.get("expires_in"));
  if (!value || !(seconds > 60)) return {error: "unknown"};
  return {value, expires: now + (seconds - 60) * 1000, scope: answer.get("scope") ?? ""};
}

// Runs as soon as this file loads: the key must not stay in the address bar.
function takeAnswer() {
  if (!/[#&](access_token|error)=/.test(location.hash) || !/[#&]state=/.test(location.hash)) return null;
  let pending;
  try {
    pending = JSON.parse(localStorage.getItem(pendingKey));
    localStorage.removeItem(pendingKey);
  } catch { /* Without a request there is nothing to accept. */ }
  const {hash} = location;
  history.replaceState(history.state, "", location.pathname + location.search);
  const answer = readAnswer(hash, pending);
  return answer && pending.auto ? {...answer, auto: true} : answer;
}
export const returned = globalThis.window === globalThis && globalThis.location ? takeAnswer() : null;
