import { joinRoom } from "./vendor/trystero.js";
import config from "./config.js";
import { createMesh } from "./mesh.js";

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
export async function openRoom(code, { notify, onUpdate, onError }) {
  const room = joinRoom({
    appId: config.appId, password: code, identity: "none", turnConfig: config.turn,
    ...(config.relays ? { relayConfig: { urls: config.relays } } : {}),
  }, code);
  room.onError?.(error => onError(error));
  await room.ready;
  const { peerId: self } = await room.getSelf();
  const channel = room.makeAction("mesh");
  const mesh = createMesh({
    self, notify, onUpdate,
    post: (key, message) => { channel.send(message, { target: key }).catch(() => {}); },
  });
  channel.onMessage((message, { peerId }) => mesh.receive(peerId, message));
  room.onPeerJoin(({ peerId }) => mesh.connect(peerId), { replay: true });
  room.onPeerLeave(({ peerId }) => mesh.disconnect(peerId));
  return { mesh, close() { mesh.close(); return room.leave(); } };
}
