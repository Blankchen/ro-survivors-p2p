// 掉落的呼叫點。其他區域可以登記一個函式，關卡內容安裝新怪物時逐隻呼叫：
//   import { onStageMonster } from "../stages/drops.js";
//   onStageMonster(({ id, wikiId, boss, level, rows }) => { rows.push({ id: 裝備ID, rate: 20 }); });
// id 是遊戲裡的怪物 ID，wikiId 是 wiki 的怪物 ID（分身共用原怪物的卡片與裝備時用它查）。
// 先登記或後登記都會收到全部怪物；沒有人登記時，新怪物只掉同階既有裝備。
const listeners = [], installed = [];

export function onStageMonster(fn) {
  listeners.push(fn);
  for (const entry of installed) call(fn, entry);
}
export function announceMonster(entry) {
  installed.push(entry);
  for (const fn of listeners) call(fn, entry);
}
function call(fn, entry) {
  try { fn(entry); } catch (error) { console.error("[stages] 掉落登記失敗", entry.id, error); }
}

// 同階既有裝備：小怪與頭目各自輪流沿用 T4 既有怪物的掉落表。
const TEMPLATES = {
  mob: ["skel_prisoner", "injustice", "rybio", "phendark", "raydric", "raydric_archer", "alice", "novus", "ferus", "ferus_green"],
  mini: ["rybio_boss", "injustice_boss", "mighty_raydric", "whisper_boss", "acidus"],
  mvp: ["zealotus", "dark_illusion", "hydrolancer", "detale"],
};
export function defaultDrops(table, monster, index) {
  const names = TEMPLATES[monster.boss ?? "mob"].filter(id => table[id]?.length);
  return names.length ? table[names[index % names.length]].map(row => ({ ...row })) : [];
}
