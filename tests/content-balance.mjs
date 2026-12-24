// 全部關卡共用的難度試算，可以用真的三轉角色（--third=warlock --branch=0，等級 70 滿配點）。量法沿用第五章的試算腳本：讓同階裝備滿配的進階二轉角色由簡單的閃避腳本操作，跑完整場 720 秒。
//   node tests/content-balance.mjs c5_rift --third=warlock [--branch=0] [--job=wizard] [--tier=7] [--refine=7]
//   --packs=off 關掉「怪少而強」、--still 站著不動，用來比較走位有沒有用
//死亡會原地補滿並計次；這是比較各關難度的量尺，不是斷言測試，腳本不喝水、走位也比真人差。
import { readFile } from "node:fs/promises";
import { openStageLab } from "./helpers/stage-lab.mjs";

const args = process.argv.slice(2), option = (name, fallback) => args.find(a => a.startsWith(`--${name}=`))?.split("=")[1] ?? fallback;
const job = option("job", "knight"), power = Number(option("power", 1)), stages = args.filter(a => !a.startsWith("--"));

const hook = `
window.balance = async (stageId, { job, power, ilvl, refine, tier, third, branch, packs, still }) => {
  const def = third && thirdJobs.thirdDefs.get(third); if (def) job = def.from[0];
  const stage = We.find(s => s.id === stageId), at = We.indexOf(stage);
  const c = { ...OI(job, true), id: "bal", slot: 0, name: "Bal", job, look: { gender: "m", hair: 1, hairColor: 0, cloth: 0 }, record: II(), createdAt: Date.now(),
    level: 99, jobLevel: 100, glastRescued: true, stagesCleared: Object.keys(pt), mvpsDefeated: We.map(s => s.mvp.id) };
  const step = glastAdvancement(c); if (step) c.advancedJob = step.id;
  c.jobLevel = Wi(job, c);
  const melee = ["knight", "crusader", "blacksmith", "assassin", "monk", "alchemist", "taekwon"].includes(job);
  c.stats = job === "wizard" || job === "priest" || job === "sage" ? { ...zi(), int: 90, dex: 60, vit: 50 } : melee ? { ...zi(), str: 90, vit: 60, agi: 50 } : { ...zi(), dex: 90, agi: 60, vit: 50 };
  c.spec = 0; c.secondarySpec = 1;
  const allowed = Mv(c), advanced = activeAdvancedTalents(c);
  c.talents = PE(Object.values(It).filter(t => ao(job).includes(t.job) && (!t.advanced || advanced.has(t))).map(t => [t.id, t.maxRank]), job, c.jobLevel, allowed);
  if (def) {
    if (!thirdJobs.changeToThird(c, def, { cap: h => Wi(h), stageName: Th })) throw Error(third + "：轉職條件不符");
    c.thirdJob.level = thirdJobs.LEVEL_CAP;
    const weight = n => n.kind === "learn" ? 0 : n.key.endsWith("f") ? 1 : n.path ? 2 : /^(dmg|haste|crit|critDmg|boss|double)$/.test(n.kind) ? 3 : 4;
    const order = def.branches[branch].nodes.filter(n => !n.path || n.path[2] === "b").sort((a, b) => weight(a) - weight(b) || a.row - b.row);
    while (order.some(n => thirdJobs.addTalent(c, n, 1)));
  }
  const items = Object.values(Ae).filter(p => !p.starter && !Du(p.id) && Ao(c, p));
  const weapon = p0(c, items, "weapon", ilvl).find(p => Ae[p.g.itemId].jobs?.includes(job)) ?? p0(c, items, "weapon", ilvl)[0];
  const wear = [["weapon", weapon.g], ...ua.filter(p => p.id !== "weapon" && (p.id !== "shield" || !Vo(Ae[weapon.g.itemId]))).map(p => [p.id, p0(c, items, p.gear, ilvl)[0]?.g]).filter(x => x[1])];
  c.equipped = {};
  const bag = Pt(); // 裝備放在帳號共用的背包
  for (const [slot, g] of wear) { const item = { ...g, uid: "b-" + slot, owner: c.id, refine, tier }; bag.inventory = bag.inventory.filter(i => i.uid !== item.uid); bag.inventory.push(item); c.equipped[slot] = item.uid; }
  Yo(bag); io(c);
  const score = Math.round(hl(st("bal")));
  await Zi(st("bal"), undefined, { ...An, bank: 0 }, stageId);
  const g = W; await g.world3d.whenReady();
  Es.ticker.stop();
  if (packs === "off") g.monsterMerge = undefined; // 比較「怪少而強」前後
  let offer = null; g.events.onLevelUp = cards => { offer = cards; };
  // 升級挑卡：技能格沒滿先拿新的攻擊技能，之後挑稀有度最高的強化。
  const value = card => (card.isNew ? (we[card.id]?.kind === "weapon" ? 20 : 6) : (we[card.id]?.kind === "weapon" ? 8 : 5)) + (card.rarity ?? 0) * 2;
  g.autoChest = true; g.autoDeity = true; g.events.onDrop = () => { g.state = "playing"; };
  const out = { stage: stageId, job: third ?? job, branch, power, score, tier, weapon: to(weapon.g.itemId, ""), maxHp: Math.round(g.stats.maxHp), deaths: [], lost: 0, byBoss: {}, bosses: {}, minute: [] };
  // 血量：先墊高再扣，歸零就記一次死亡並補滿。
  const hurt = g.hurtPlayer;
  g.hurtPlayer = function (n, from, ...rest) {
    const before = this.hp; this.hp = before + 1e7;
    hurt.call(this, n, from, ...rest);
    const loss = before + 1e7 - this.hp; this.hp = before - loss;
    if (loss > 0) { out.lost += loss; const key = from?.def?.boss ? from.def.id : "mobs"; out.byBoss[key] = (out.byBoss[key] ?? 0) + loss; }
    if (this.hp <= 0) { out.deaths.push([Math.round(this.time), from?.def?.id]); this.hp = this.stats.maxHp; }
  };
  const damage = g.damageEnemy;
  g.damageEnemy = function (e, n, ...rest) { const hp = e.hp; const r = damage.call(this, e, n * power, ...rest); this.dealt = (this.dealt ?? 0) + Math.max(0, hp - e.hp); return r; };
  // 危險區：記下每個預警貼花，結束就移除。
  const zones = new Set(), native = g.zoneDecal;
  g.zoneDecal = function (kind, arg) { const z = native.call(this, kind, arg), item = { z, kind, arg, born: this.time }; zones.add(item); const end = z.dispose; z.dispose = function () { zones.delete(item); return end.call(this); }; return z; };
  const inside = ({ z, kind, arg }, x, y) => {
    const dx = x - z.x, dy = y - z.y, d = Math.hypot(dx, dy), pad = 22;
    if (kind === "circle") return d < z.w / 2 + pad;
    if (kind === "ring") return d < z.w / 2 + pad && d > z.w / 2 * arg - pad;
    if (kind === "cone") { let a = Math.atan2(dy, dx) - z.rotation; a = Math.atan2(Math.sin(a), Math.cos(a)); return d < z.w / 2 + pad && Math.abs(a) < arg + pad / Math.max(40, d); }
    if (kind === "rect") { const cos = Math.cos(z.rotation), sin = Math.sin(z.rotation); return Math.abs(dx * cos + dy * sin) < z.w / 2 + pad && Math.abs(-dx * sin + dy * cos) < z.h / 2 + pad; }
    return false;
  };
  const want = melee ? 70 : 230, origin = { x: g.player.x, y: g.player.y };
  let think = 0;
  const steer = () => {
    const p = g.player, boss = g.bosses.filter(b => !b.dead).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    const near = g.enemies.filter(e => !e.dead && Math.hypot(e.x - p.x, e.y - p.y) < 260), live = [...zones].filter(q => g.time - q.born > .25);
    let best = 1e9, move = [0, 0];
    for (let i = 0; i <= 16; i++) {
      const a = i / 16 * Math.PI * 2, r = i === 16 ? 0 : 1; let cost = r * .1;
      for (const reach of [55, 120]) {
        const x = p.x + Math.cos(a) * reach * r, y = p.y + Math.sin(a) * reach * r;
        if (g.walk && !g.walk.walkable(x, y)) cost += 30;
        for (const q of live) if (inside(q, x, y)) cost += reach === 55 ? 9 : 5;
        for (const e of near) { const d = Math.hypot(e.x - x, e.y - y); cost += Math.max(0, 1 - d / 110) * (melee ? .5 : 1.6); }
        if (boss) cost += Math.abs(Math.hypot(boss.x - x, boss.y - y) - want) / 130;
        else cost += Math.hypot(origin.x - x, origin.y - y) / 900;
      }
      if (cost < best) { best = cost; move = [Math.cos(a) * r, Math.sin(a) * r]; }
    }
    g.touchMove.x = move[0]; g.touchMove.y = move[1];
  };
  // 每種怪物等級給的原始經驗（還沒套等級差），用來推算升級要幾場。
  out.exp = {}; const gain = g.charExp.kill;
  g.charExp.kill = function (level, amount) { out.exp[level] = (out.exp[level] ?? 0) + amount; return gain.call(this, level, amount); };
  const alive = [], money = { zeny: 0, gear: 0, card: 0 }, take = g.collect;
  g.collect = function (item, ...rest) { if (item.kind === "zeny") money.zeny += item.value; else if (item.kind === "loot") money.gear++; else if (item.kind === "card") money.card++; return take.call(this, item, ...rest); };
  const seen = new Map(), started = performance.now(); let minute = 0, last = 0;
  for (let i = 0; i < 60 * 900; i++) {
    if (W !== g || g.closeAt >= 0 || g.time > 720) break;
    if (g.state === "levelup") {
      const cards = offer ?? g.rollChoices(); offer = null;
      if (g.pendingLevelUps > 0) { g.choose(cards.reduce((a, b) => value(b) > value(a) ? b : a)); out.picks = (out.picks ?? 0) + 1; } else g.state = "playing";
    } else if (g.state !== "playing") g.state = "playing";
    if (g.needsSkillDeity?.()) { const s = g.skillDeitySkills?.()[0]; if (s) try { g.chooseSkillDeity(s); } catch {} }
    if ((think -= 1) <= 0) { think = 6; if (!still) steer(); }
    g.step(1 / 60);
    if (i % 60 === 0) { const n = g.enemies.filter(e => !e.dead).length; out.mobs = Math.max(out.mobs ?? 0, n); alive.push(n); out.items = Math.max(out.items ?? 0, g.pickups.length); }
    for (const b of g.bosses) if (!seen.has(b)) { seen.set(b, 1); out.bosses[b.def.id] = { at: Math.round(g.time), hp: b.maxHp }; }
    for (const b of seen.keys()) if (b.dead && seen.get(b)) { seen.set(b, 0); const o = out.bosses[b.def.id]; o.took = Math.round(g.time - o.at); }
    if (Math.floor(g.time / 120) > minute) { minute++; out.minute.push(Math.round(((g.dealt ?? 0) - last) / 120)); last = g.dealt ?? 0; }
    if (i % 120 === 0) await new Promise(r => setTimeout(r));
    if (performance.now() - started > 195000) { out.timeout = true; break; }
  }
  out.jobCap = g.charExp.jobCap; out.jobMult = g.charExp.jobMult; out.baseMult = g.charExp.baseMult; out.time = Math.round(g.time); out.level = g.level; out.kills = g.kills;
  out.mobsAvg = Math.round(alive.reduce((a, n) => a + n, 0) / Math.max(1, alive.length)); out.found = money;
  out.skills = g.weapons.map(w => w.id);
  out.left = g.bosses.filter(b => !b.dead).map(b => [b.def.id, +(b.hp / b.maxHp).toFixed(2)]);
  out.lostPct = Math.round(out.lost / out.maxHp * 100); delete out.lost;
  for (const k in out.byBoss) out.byBoss[k] = Math.round(out.byBoss[k] / out.maxHp * 100) + "%";
  return out;
};`;
const { stages: all } = JSON.parse(await readFile(new URL("../ro-survivors-frontend-2026-12-02/extensions/content/data/stages-maps.json", import.meta.url), "utf8"));
const lab = await openStageLab({ hook });
try {
  for (const id of stages) {
    const r = await lab.page.evaluate(([id, o]) => balance(id, o), [id, { job, power, third: option("third"), branch: Number(option("branch", 0)), packs: option("packs"), still: args.includes("--still"), ilvl: Number(option("ilvl", 98)), refine: Number(option("refine", 7)), tier: Number(option("tier", 7)) }]);
    console.log(JSON.stringify(r));
    await lab.page.reload(); await lab.page.waitForFunction(() => window.lab && document.querySelector("#sp-play")?.disabled === false, null, { timeout: 120000 }); await lab.page.evaluate(() => lab.hide());
  }
  if (lab.errors.length) console.log(lab.errors.join("\n").slice(0, 2000));
} finally { await lab.close(); }
