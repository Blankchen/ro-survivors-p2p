// 世界頻道：打開遊戲就能用的公開聊天，與公開房間列表。
import { rooms } from "../mesh/index.js";

const NAME = "ro-world:name";
const read = (store, key) => { try { return globalThis[store]?.getItem(key) ?? ""; } catch { return ""; } };
const write = (store, key, value) => { try { value ? globalThis[store].setItem(key, value) : globalThis[store].removeItem(key); } catch { /* This visit only. */ } };
let view, place = { at: "title", name: read("localStorage", NAME) };

function move(next) {
  place = { ...place, ...next };
  if (next.name) write("localStorage", NAME, next.name);
  view?.moved(place);
}
const visit = at => ({ name }) => { move({ at, name: name || place.name }); return () => move({ at: "title" }); };

export const world = {
  id: "world", apiVersion: 1,
  hooks: {
    ready({ cleanText, trade, stageName }) {
      let gone = false;
      void (async () => {
        const { createWorldView } = await import("./view.js");
        if (gone) return;
        view = createWorldView({ rooms, stageName, cleanText: cleanText ?? (text => text), place, trade });
      })().catch(error => console.warn("[world]", error));
      return () => { gone = true; view?.destroy(); view = null; };
    },
    town: visit("town"),
    battle: visit("battle"),
  },
};
