import { joinRoom } from "./vendor/trystero.js";
import config from "./config.js";
import { createMesh, LIMITS } from "./mesh.js";
import { createProblems } from "./problems.js";
import { runningVersion } from "./version.js";

// Trystero reports a relay that fails at the start, but not one that is lost or
// comes back later. Watch its sockets instead. Relays outlive a room, and this
// file is loaded only for room codes; nothing else opens sockets by then.
const sockets = new Set();
globalThis.WebSocket = new Proxy(globalThis.WebSocket, {
  construct(target, args, caller) {
    const socket = Reflect.construct(target, args, caller);
    sockets.add(socket);
    socket.addEventListener("close", () => sockets.delete(socket));
    return socket;
  },
});
const relays = () => [...sockets].some(s => s.readyState === 1);
void runningVersion(); // Usually known before a room is opened.

// No I, L, O, U, 0 or 1: codes are read aloud and typed on phones.
const LETTERS = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
export const CODE_LENGTH = 10;
export function newCode() {
  let code = "";
  while (code.length < CODE_LENGTH)
    for (const byte of crypto.getRandomValues(new Uint8Array(16)))
      if (byte < 240 && code.length < CODE_LENGTH) code += LETTERS[byte % LETTERS.length];
  return code;
}
export const readCode = value => {
  const code = value.toUpperCase().replace(/[\s-]/g, "");
  return code.length === CODE_LENGTH && [...code].every(c => LETTERS.includes(c)) ? code : null;
};
export const showCode = code => code.slice(0, 5) + "-" + code.slice(5);

// Trystero introduces the browsers and keeps a direct channel to each one.
// Any member still online answers newcomers, so the code outlives its creator.
export async function openRoom(code, { notify, onUpdate, onProblems, onMaps }) {
  const version = await runningVersion();
  const room = joinRoom({
    appId: config.appId, password: code, identity: "none", turnConfig: config.turn,
    ...(config.relays ? { relayConfig: { urls: config.relays } } : {}),
  }, code);
  let mesh, problems;
  const early = []; // Failures while the room is still being opened.
  function failed(error) {
    if (!problems) return void early.push(error);
    if (error.code === "peer-connect-failed") problems.unreachable(error.peerId);
    else if (error.code === "relay-failed") problems.noRelay();
  }
  room.onError(error => { console.warn("[mesh]", error.code); failed(error); });
  await room.ready;
  const { peerId: self } = await room.getSelf();
  const channel = room.makeAction("mesh", { maxPayloadBytes: LIMITS.size });
  mesh = createMesh({
    self, version, notify, onUpdate, onMaps,
    post: (key, message) => { channel.send(JSON.stringify(message), { target: key }).catch(() => {}); },
    onBlock: key => room.getPeers()[key]?.connection?.close(),
  });
  // Sent as text, so that its size is known before anything is parsed.
  channel.onMessage((data, { peerId }) => {
    if (mesh.blocked(peerId)) return; // It may have opened a new connection.
    let message = null;
    try { message = JSON.parse(data); } catch { /* Counted, but otherwise ignored. */ }
    mesh.receive(peerId, message, typeof data === "string" ? data.length : LIMITS.size + 1);
  });
  problems = createProblems({ online: () => navigator.onLine !== false, relays, members: () => mesh.members, onChange: list => onProblems(list, version) });
  early.forEach(failed);
  room.onPeerJoin(({ peerId }) => { mesh.connect(peerId); problems.reached(peerId); }, { replay: true });
  room.onPeerLeave(({ peerId }) => mesh.disconnect(peerId));
  const timer = setInterval(problems.check, 1000);
  return { mesh, version, close() { clearInterval(timer); mesh.close(); return room.leave(); } };
}
