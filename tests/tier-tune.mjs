// 讀 tests/tier-balance.mjs 的結果，把同一轉的招式跨職業拉齊，改寫 tree/wheel-power.js。
//   node tests/tier-tune.mjs <一轉招式的目標，每秒傷害> <結果檔…> [--write]
// 每招的分數是單體與八隻（除以 5）的幾何平均，單體打不到的招式不調；兩種打法各自拉齊；目標是「一轉目標 × TIER_BASE」。一次只修正九成，重量兩三輪就會收斂。
import { readFileSync, writeFileSync } from "node:fs";
const tree = new URL("../ro-survivors-frontend-2026-12-02/extensions/content/tree/", import.meta.url), { TIER_BASE, tierOf } = await import("./helpers/tier-power.mjs"), { WHEEL_POWER } = await import(new URL("wheel-power.js", tree));
const args = process.argv.slice(2), write = args.includes("--write"), [goal, ...files] = args.filter(a => a !== "--write"), seen = new Map();
const score = r => Math.sqrt(Math.max(r.one, 1000) * Math.max(r.eight, 5000) / 5);
for (const file of files) for (const line of readFileSync(file, "utf8").split("\n")) if (line.startsWith("{")) { const r = JSON.parse(line); if (r.one) { const key = `${r.job}:${r.skill}.${r.end}`; seen.set(key, [...seen.get(key) ?? [], score(r)]); } }
const next = { ...WHEEL_POWER }, spread = { 1: [], 2: [], 3: [] };
for (const [name, list] of seen) {
  const key = name.slice(0, -2), end = name.endsWith("b") ? 1 : 0, tier = tierOf(...key.split(":")), off = list.reduce((a, b) => a + b, 0) / list.length / (Number(goal) * TIER_BASE[tier]);
  spread[tier].push(off);
  next[key] = [...next[key] ?? [1, 1]];
  next[key][end] = +Math.min(6, Math.max(.1, next[key][end] * Math.min(3, Math.max(.33, off ** -.9)))).toFixed(2);
}
for (const [tier, list] of Object.entries(spread)) { list.sort((a, b) => a - b); const at = q => list[Math.floor(q * (list.length - 1))]?.toFixed(2); console.log(`${tier} 轉 ${list.length} 招，離目標：最弱 ${at(0)}　一成 ${at(.1)}　中間 ${at(.5)}　九成 ${at(.9)}　最強 ${at(1)}`); }
if (write) {
  const file = new URL("wheel-power.js", tree), head = "// 用天賦星盤時，各職業招式的最終傷害倍率「職業:招式」: [打法 a, 打法 b]。由 tests/tier-balance.mjs 量、tests/tier-tune.mjs 改寫：同一轉的招式跨職業一樣強，三轉 ＞ 二轉 ＞ 一轉，比例見 tests/helpers/tier-power.mjs。\n";
  writeFileSync(file, `${head}export const WHEEL_POWER = Object.freeze({\n${Object.keys(next).sort().map(key => `  "${key}": [${next[key].join(", ")}],`).join("\n")}\n});\n`);
}
