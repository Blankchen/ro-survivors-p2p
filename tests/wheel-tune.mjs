// 天賦星盤各流派的威力微調：量一次、把太弱或太強的流派拉回範圍、再量，重複三輪後寫回 tree/wheel-power.js。
//   node tests/wheel-tune.mjs [輪數]
// 看的是單體與八隻傷害的幾何平均（百萬），範圍取自先推出的十字斬首者與咒術士。那兩個職業不調。
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
const LOW = 3.3, HIGH = 9.5, root = new URL("../ro-survivors-frontend-2026-12-02/extensions/content/tree/", import.meta.url), file = new URL("wheel-power.js", root);
const { TREES } = await import(new URL("data.js", root)), power = { ...(await import(file)).WHEEL_POWER };
for (let turn = 0; turn < Number(process.argv[2] ?? 3); turn++) {
  const out = execFileSync(process.execPath, ["tests/style-balance.mjs", "--wheel"], { encoding: "utf8" }), rows = [...out.matchAll(/^(\w+) (\w+)  wheel\s+([\d.]+)M \/ ([\d.]+)M/gm)].map(m => [m[1], m[2], Math.sqrt(m[3] * m[4])]), want = {};
  for (const [job, route, now] of rows) {
    if (["guillotine_cross", "warlock"].includes(job)) continue;
    const goal = Math.min(HIGH, Math.max(LOW, now));
    console.log(turn, job, route, now.toFixed(2), goal === now ? "" : `→ ${goal}`);
    for (const id of new Set(TREES[job].routes.find(r => r.key === route).targets.map(t => t.replace(/\.\w$/, "")))) (want[`${job}:${id}`] ??= []).push(goal / now);
  }
  // 同一招出現在好幾條流派時取幾何平均。
  for (const [key, list] of Object.entries(want)) { const x = list.reduce((a, b) => a * b, 1) ** (1 / list.length); if (Math.abs(x - 1) > .02) power[key] = Math.round(Math.min(6, Math.max(.3, (power[key] ?? 1) * x)) * 100) / 100; }
  writeFileSync(file, `// 用天賦星盤時，各職業招式的最終傷害倍率「職業:招式」。由 tests/wheel-tune.mjs 量出來，不要手改。\nexport const WHEEL_POWER = Object.freeze(${JSON.stringify(power, null, 2).replace(/"(\w+:\w+)": /g, '"$1": ')});\n`);
}
