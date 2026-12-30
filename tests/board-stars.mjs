// 每顆大點與基石「有沒有感覺」：同一個角色、同一套裝備，整條主題都點好，只拿掉這一顆前後比。
//   node tests/board-stars.mjs [主題或核心…]
// 四個數字：打一隻、打八隻的每秒傷害；實戰（會死、會打人的怪一直補上）的擊倒速度；實戰中每秒掉的 HP（越低越好）。
import { openLab } from "./helpers/jobs-lab.mjs";
const only = process.argv.slice(2), lab = await openLab({ patch: s => s + "\n;window.B={thirdJobs};" });
const JOB = { counter: ["royal_guard", "shield"], stun: ["rune_knight", "spear"], area: ["mechanic", "cannon"], summon: ["genetic", "plant"], dot: ["guillotine_cross", "venom"], crit: ["guillotine_cross", "execute"], double: ["minstrel", "vulcan"], range: ["ranger", "sharp"], freeze: ["warlock", "frost"], cast: ["warlock", "comet"], buff: ["arch_bishop", "judge"], heal: ["arch_bishop", "grove"] };
const todo = [];
for (const [theme, who] of Object.entries(JOB)) for (const key of "ABCK") if (!only.length || only.includes(theme)) todo.push([...who, theme, `${theme}.${key}`]);
for (const [i, core] of ["giant", "chaos", "glass", "phantom", "still", "blood"].entries()) if (!only.length || only.includes(core)) todo.push(["rune_knight", "spear", null, `edge.${i}`]);
for (const i of [1, 2]) if (!only.length || only.includes("arrow")) todo.push(["warlock", "comet", null, `arrow.${i}`]);
async function one([job, route, theme, id]) {
  const at = name => import(new URL("extensions/content/" + name, document.baseURI)), { boardGraph, boardPath, boardState } = await at("board/board.js"), { give } = await at("tree/styles.js"), T = B.thirdJobs, L = window.jobsLab, graph = boardGraph();
  const build = nodes => { const c = L.hero(job, { third: 0 }); delete c.board; T.setPath(c, route); T.setStars(c, nodes); return c; };
  const arm = theme ? [...graph.nodes.values()].filter(n => n.theme === theme) : [];
  /** 核心基石直接照規則走過去點；主題的把整條的好處加在能力上，兩邊只差這一顆。 */
  const reach = on => { const s = boardState({ job, tier: 3, level: 70, nodes: [] }), way = boardPath(s, id); return on ? way : way.filter(n => n !== id); };
  async function scene(on, count, live, start = 7) {
    const c = build(theme ? [] : reach(on)), g = await L.battle(c, count);
    if (theme) { const apply = g.loadout.applyStats; g.loadout.applyStats = function (s) { apply.call(this, s); for (const n of arm) if (on || n.id !== id) give(s, n.gain); }; }
    let seed = start; const native = Math.random; Math.random = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    try {
      L.reset(g, L.tree.lit(c), 4);
      // 距離主題是站遠打的，怪放在 250 外。
      if (theme === "range") for (const e of g.labMobs) { const x = e.home.x - g.origin.x, y = e.home.y - g.origin.y, k = 250 / (Math.hypot(x, y) || 1); e.home.x = g.origin.x + (x || 250) * k; e.home.y = g.origin.y + y * k; }
      const sum = () => [...g.dmgLog].reduce((n, [, rows]) => n + [...rows.values()].reduce((a, b) => a + b, 0), 0);
      if (!live) { const x = g.origin.x; for (let i = 0; i < 600; i++) { g.origin.x = x + Math.abs(i % 40 - 20) * 5 - 50; g.stillTime = Math.min(g.stillTime, 2.5); L.run(g, .05); } return { dps: sum() / 30, ms: 0 }; }
      // 實戰：血量照這個角色的輸出訂（live），倒了馬上補一隻；每 0.4 秒挨一下 6% 的傷害。
      delete g.hurtPlayer; let kills = 0, lost = 0, n = 0;
      const hurt = g.hurtPlayer, spots = g.labMobs.map(e => ({ ...e.home })), fresh = i => { const e = g.spawnEnemy("poring", 1, false, spots[i]); e.def = { ...e.def, damage: 0, speed: 0, exp: 0 }; e.damage = 0; e.maxHp = e.hp = live; e.home = spots[i]; return e; };
      g.labMobs.forEach((e, i) => { e.maxHp = e.hp = live; });
      for (let i = 0; i < 800; i++) {
        g.player.x = g.origin.x; g.player.y = g.origin.y; g.stillTime = Math.min(g.stillTime, 2.5); g.pendingLevelUps = 0; g.state = "playing"; g.player.invulnUntil = 0;
        for (const [k, e] of g.labMobs.entries()) if (e.dead || e.removed) { kills++; g.labMobs[k] = fresh(k); } else { e.x = e.home.x; e.y = e.home.y; }
        if (i % 8 === 0) { g.lastHurt = -9; g.hurtUntil = 0; const before = g.hp; hurt.call(g, g.stats.maxHp * .06, g.labMobs[n++ % g.labMobs.length]); lost += Math.max(0, before - g.hp); }
        const before = g.hp; g.step(.05); lost -= Math.max(0, g.hp - before); if (g.hp < g.stats.maxHp * .4) g.hp = g.stats.maxHp * .4;
      }
      return { kills, lost: lost / 40 / g.stats.maxHp };
    } finally { Math.random = native; }
  }
  const row = { id, zh: graph.nodes.get(id).zh };
  // 亂數會讓單場差到一兩成，換幾組種子平均。
  const many = async (n, on, count, live) => { const all = []; for (let i = 0; i < n; i++) all.push(await scene(on, count, live, 7 + i * 101)); return Object.fromEntries(Object.keys(all[0]).map(k => [k, all.reduce((s, r) => s + r[k], 0) / n])); };
  const base8 = await many(3, false, 8), on8 = await many(3, true, 8), base1 = await many(4, false, 1), on1 = await many(4, true, 1), hp = base8.dps / 8 * 1.2;
  const offLive = await many(3, false, 10, hp), onLive = await many(3, true, 10, hp);
  return { ...row, one: on1.dps / base1.dps, eight: on8.dps / base8.dps, kills: onLive.kills / Math.max(1, offLive.kills), k: [offLive.kills, onLive.kills], lost: [offLive.lost, onLive.lost] };
}
try {
  const p = v => `${v >= 1 ? "+" : ""}${Math.round((v - 1) * 100)}%`;
  const show = (r, ms) => console.log(`${r.id.padEnd(10)} ${r.zh}`.padEnd(22), `單體 ${p(r.one)}`.padEnd(10), `八隻 ${p(r.eight)}`.padEnd(10), `擊倒 ${r.k.map(Math.round).join("→")}（${p(r.kills)}）`.padEnd(24), `每秒掉血 ${r.lost.map(v => (v * 100).toFixed(1) + "%").join("→")}`, `${Math.round(ms / 1000)}s`);
  await Promise.all([0, 1, 2, 3, 4].map(async i => { const page = await lab.person("p" + i); for (let next; next = todo.shift();) { const at = Date.now(); try { show(await page.evaluate(one, next), Date.now() - at); } catch (e) { console.log(next.join(), e.message.slice(0, 300)); } } }));
  if (lab.errors.length) { console.log("errors", lab.errors.slice(0, 5)); process.exitCode = 1; }
} finally { await lab.close(); }
