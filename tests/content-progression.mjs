// 新帳號連續打關：建立 Lv 1 新角色，照主線一關一關打，只穿自己打到的裝備，條件到了才轉職。用來看新手、中期、後期的節奏。
//   --second 帳號裡已經有一隻三轉角色，量第二隻的升級速度
//   --jump=N 不照主線，每場打建議等級不超過自己 N 級的最高關卡（第二隻角色共用過關紀錄時的打法）
//   --auto 改用遊戲的自動配點（素質、天賦、星盤都照新角色的預設）
//   --fresh=N 不連續打：每場都用全新的 Lv 1 角色打第一關，共 N 場，列出選卡次數、招式解鎖時間、存活時間
//   --react=N 每 N 格才重新決定往哪走（預設 6 格＝0.1 秒；45 大約是手慢的新手）
//   --kite=N 不看走位好壞，敵人進到 N 以內就直直後退，同時會被事件點和掉落物拉過去，沒事做才往怪走；--random-cards 升級隨便挑一張。兩個一起用很接近不會玩的新手
//   --waves 過關後一直留下來打，看撐到第幾波
//   node tests/content-progression.mjs --job=swordsman [--save=檔案] [--minutes=9] [--until=c3_thor]
// 每場結束走遊戲真正的結算（經驗、掉落、過關紀錄）。輸了就回上一張打贏的圖練一場再挑戰。--save 會接著上次的進度跑。
// 腳本不喝水、不精煉、不花點數，走位也比真人差，所以結果是「最慢也不過如此」的下限，不是斷言測試。
import { strict as assert } from "node:assert";
import { readFile, writeFile } from "node:fs/promises";
import { openStageLab } from "./helpers/stage-lab.mjs";

const args = process.argv.slice(2), option = (name, fallback) => args.find(a => a.startsWith(`--${name}=`))?.split("=")[1] ?? fallback;
const job = option("job", "swordsman"), file = option("save"), until = option("until"), minutes = Number(option("minutes", 9));

const hook = `
const AUTO = ${args.includes("--auto")};
const REACT = ${Number(option("react", 6))};
const KITE = ${Number(option("kite", 0))}, RANDOM_CARDS = ${args.includes("--random-cards")};
const WAVES = ${args.includes("--waves")};
const RANGE = ${Number(option("range", 150))};
import { TREES } from "../extensions/content/tree/data.js"; import { routeNodes } from "../extensions/content/tree/chart.js"; import { hasWheel, wheelNodes } from "../extensions/content/tree/wheel.js";
Object.assign(progress, { skipStory: true, gates: false, openAll: false });
const MELEE = ["swordsman", "merchant", "thief"], CASTER = ["mage", "acolyte"];
const pick = (list, prefer) => list.find(row => prefer.includes(row.id)) ?? list[0];
import { STAGED_SINCE } from "../extensions/content/progress.js";
window.progressSaved = progressSaved;
window.prog = {
  create(job) {
    Yo({ inventory: [], cards: {}, kafra: 0, materials: {}, unlocks: [] }); // 背包是共用的，不清掉就會穿到前一場打到的裝備
    const c = { ...OI(job, false), id: "prog", slot: 0, name: "Prog", job, look: { gender: "m", hair: 1, hairColor: 0, cloth: 0 }, record: II(), createdAt: Math.max(Date.now(), STAGED_SINCE), ...AUTO ? { autoBuild: newAuto() } : {} };
    if (${args.includes("--second")}) { const first = { ...structuredClone(c), id: "first", slot: 1, name: "First", level: 90, jobLevel: 100 }; first.advancedJob = "rune_knight"; first.thirdJob = { id: "rune_knight", level: 1, exp: 0, stars: [] }; io(first); }
    io(c); js(); return this.info();
  },
  // 角色存在 IndexedDB，接續時直接帶整個角色與共用背包。
  dump() { return { hero: st("prog"), stash: Pt() }; },
  load({ hero, stash }) { Yo(stash); js(); io({ ...hero, inventory: stash.inventory, cards: stash.cards }); js(); },
  info() { const c = st("prog"); return { level: c.level, job: c.jobLevel, name: thirdJobs.name(c) ?? c.advancedJob ?? c.job, third: c.thirdJob?.level, score: Math.round(hl(c)), worn: Object.keys(c.equipped).length, bag: c.inventory.length, stars: 0 }; },
  /** 能轉就轉、配點、換上最好的裝備。 */
  prepare() {
    js(); let c = st("prog"); const did = [];
    if (directJobChange(c) && canChangeJob(c)) {
      const step = directJobChange(c);
      if (step.stage === "prt_castle") Aw(c, pick(sr(c.job), ["knight", "wizard", "assassin", "hunter", "priest", "blacksmith"]).id);
      else { c.advancedJob = glastAdvancement(c).id; c.glastRescued = true; io(c); }
      did.push(step.label); c = st("prog");
    }
    const def = thirdJobs.thirdOptions(c)[0];
    if (def && !c.thirdJob && thirdJobs.changeToThird(c, def, { cap: h => Wi(h), stageName: Th })) { did.push(def.zh); io(c); c = st("prog"); }
    if (AUTO) { fillBuild(c); io(c); c = st("prog"); } else {
    const main = CASTER.includes(ao(c.job)[0]) ? ["int", "dex", "vit"] : MELEE.includes(ao(c.job)[0]) ? ["str", "vit", "agi"] : ["dex", "agi", "vit"];
    for (let moved = true; moved;) { moved = false; for (const k of main) { const next = { ...c.stats, [k]: c.stats[k] + 1 }; if (next[k] <= 99 && _r(c.level, next) >= 0) { c.stats = next; moved = true; } } }
    if ((_e(c.job).rank ?? 1) > 1) { c.spec ??= 0; if (c.advancedJob) c.secondarySpec ??= 1; }
    const open = activeAdvancedTalents(c);
    c.talents = PE(Object.values(It).filter(x => ao(c.job).includes(x.job) && (!x.advanced || open.has(x))).map(x => [x.id, x.maxRank]), c.job, c.jobLevel, Mv(c));
    io(c); c = st("prog");
    if (c.thirdJob && thirdJobs.treeOn(c)) thirdJobs.setStars(c, PROG_ROUTE(c));
    }
    const wornBy = nu(c), plan = planEquipment(c, { slots: ua.map(s => s.id), define: id => Ae[id], usable: item => Lo(c, item) && Ao(c, Ae[item.itemId]) && !wornBy.has(item.uid),
      fits: (slot, d) => W5(c.job, d, slot), twoHanded: Vo, score: item => Xo(item, c.job, { ...c, equipped: {} }),
      cardFits: (id, d) => Zt[id]?.compound === LE(d.slot), cardScore: id => Wl(id, c.job), unique: id => !!Zt[id]?.uniquePerCharacter });
    applyPlan(c, plan); io(c);
    return did;
  },
  next() { const c = st("prog"), beaten = c.mvpsDefeated ?? []; if (${Number(option("jump", -1))} >= 0) return stageOrder.filter(id => (Number.parseInt(We.find(s => s.id === id)?.levels) || 1) <= c.level + ${Number(option("jump", 0))}).at(-1);
    return stageOrder.filter(id => !chapterSkips(id)).find(id => !chapterCleared(beaten)(id)) ?? null; },
  async run(stageId) {
    await Zi(st("prog"), undefined, { ...Nr(), waves: 1, bank: 0, pace: 1 }, stageId);
    const g = W; await g.world3d.whenReady(); Es.ticker.stop();
    const range = RANGE, melee = MELEE.includes(ao(g.jobId ?? st("prog").job)[0]), dodge = true, before = this.info(), out = { stage: stageId, hits: {} };
    let offer = null, ended = null; g.events.onLevelUp = cards => { offer = cards; }; g.events.onGameOver = win => { ended = win; }; g.events.onStay = () => WAVES ? g.stayOn() : g.leaveNow(); // 過關就走，只看過不過得了
    const value = card => (card.isNew ? (we[card.id]?.kind === "weapon" ? 20 : 6) : (we[card.id]?.kind === "weapon" ? 8 : 5)) + (card.rarity ?? 0) * 2;
    out.picks = []; out.skills = {}; const chosen = g.choose; g.choose = function (card) { out.picks.push([Math.round(this.time), card.id, card.rank]); return chosen.call(this, card); };
    const learned = () => { for (const id of [...g.weapons.map(w => w.id), ...g.passives.keys()]) if (id !== g.basicAttack) out.skills[id] ??= Math.round(g.time); };
    g.autoChest = true; g.autoDeity = true; g.events.onDrop = () => { g.state = "playing"; };
    const hurt = g.hurtPlayer; g.hurtPlayer = function (n, from, ...rest) { const hp = this.hp; hurt.call(this, n, from, ...rest); const key = from?.def?.id ?? "ground"; if (hp > this.hp) { out.hits[key] = (out.hits[key] ?? 0) + Math.round((hp - this.hp) / this.stats.maxHp * 100); out.lost[from?.def?.boss ? "boss" : "mobs"] += (hp - this.hp) / this.stats.maxHp * 100; } };
    // 危險區：記下每個預警貼花，結束就移除。
    const zones = new Set(), native = g.zoneDecal;
    g.zoneDecal = function (kind, arg) { const z = native.call(this, kind, arg), item = { z, kind, arg, born: this.time }; zones.add(item); if (inside(item, this.player.x, this.player.y)) item.caught = true; const end = z.dispose; z.dispose = function () { zones.delete(item); if (z.w > 0) { const w = out.warned ??= {}; const k = w[kind] ??= [0, 0, 0]; k[0]++; if (inside(item, g.player.x, g.player.y)) k[1]++; k[2] += g.time - item.born; } return end.call(this); }; return z; };
    const inside = ({ z, kind, arg }, x, y) => {
      const dx = x - z.x, dy = y - z.y, d = Math.hypot(dx, dy), pad = 22;
      if (kind === "circle") return d < z.w / 2 + pad;
      if (kind === "ring") return d < z.w / 2 + pad && d > z.w / 2 * arg - pad;
      if (kind === "cone") { let a = Math.atan2(dy, dx) - z.rotation; a = Math.atan2(Math.sin(a), Math.cos(a)); return d < z.w / 2 + pad && Math.abs(a) < arg + pad / Math.max(40, d); }
      if (kind === "rect") { const cos = Math.cos(z.rotation), sin = Math.sin(z.rotation); return Math.abs(dx * cos + dy * sin) < z.w / 2 + pad && Math.abs(-dx * sin + dy * cos) < z.h / 2 + pad; }
      return false;
    };
    // 月夜貓的鐘：數到零以前要站進鐘下，否則直接倒下。
    const bells = new Set(), place = g.fx3d;
    g.fx3d = function (x, y, item, ...rest) { if (typeof item?.toll === "function") { const bell = { x, y }, toll = item.toll; bells.add(bell); item.toll = function (...a) { bells.delete(bell); return toll.apply(this, a); }; } return place.call(this, x, y, item, ...rest); };
    const want = melee || ao(g.jobId ?? st("prog").job)[0] === "acolyte" ? 70 : range, /* 服事拿鈍器近戰 */ origin = { x: g.player.x, y: g.player.y };
    let think = 0;
    // 新手走位：離太近的怪一起把人推開，事件點與掉落物把人拉過去，所以會自己穿過怪群。
    const flee = () => {
      const p = g.player; let x = 0, y = 0, near = 0, goal = null, reach = 900, pull = 1.3;
      for (const e of g.enemies) {
        if (e.dead) continue;
        const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1, r = e.def.boss ? KITE < 100 ? 200 : 240 : KITE;
        if (d < r) { const push = (r - d) / r * (e.def.boss ? 3 : 1); x += dx / d * push; y += dy / d * push; near++; }
      }
      const closest = list => { for (const q of list) { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < reach) { reach = d; goal = q; } } };
      closest(eventPoints(g));
      if (goal && reach < 40) pull = 0;
      if (!goal) { reach = 600; pull = near ? .5 : 1; closest(g.pickups); }
      if (!goal && !near) { goal = g.nearestEnemy?.(2000); if (goal) reach = Math.hypot(goal.x - p.x, goal.y - p.y); }
      if (goal) { x += (goal.x - p.x) / (reach || 1) * pull; y += (goal.y - p.y) / (reach || 1) * pull; }
      g.touchMove.x = g.touchMove.y = 0; if (Math.hypot(x, y) < .05) return;
      const way = Math.atan2(y, x);
      for (const turn of [0, .6, -.6, 1.2, -1.2, 2, -2]) { const X = Math.cos(way + turn), Y = Math.sin(way + turn); if (!g.walk || g.walk.walkable(p.x + X * 50, p.y + Y * 50)) { g.touchMove.x = X; g.touchMove.y = Y; return; } }
    };
    const steer = () => {
      if (KITE) return flee();
      const p = g.player, boss = g.bosses.filter(b => !b.dead).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
      const near = g.enemies.filter(e => !e.dead && Math.hypot(e.x - p.x, e.y - p.y) < 260), goals = eventPoints(g), marks = new Set(goals.map(q => q.zone)), goal = goals.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0], live = [...zones].filter(q => g.time - q.born > .25 && !marks.has(q.z));
      let best = 1e9, move = [0, 0];
      for (let i = 0; i <= 16; i++) {
        const a = i / 16 * Math.PI * 2, r = i === 16 ? 0 : 1; let cost = r * .1;
        for (const reach of [55, 120]) {
          const x = p.x + Math.cos(a) * reach * r, y = p.y + Math.sin(a) * reach * r;
          if (g.walk && !g.walk.walkable(x, y)) cost += 30;
          for (const b of bells) cost += Math.max(0, Math.hypot(b.x - x, b.y - y) - 60) / 12;
          for (const q of live) if (inside(q, x, y)) cost += reach === 55 ? 9 : 5;
          for (const e of near) { const d = Math.hypot(e.x - x, e.y - y); cost += Math.max(0, 1 - d / 110) * (melee && !dodge ? .5 : 1.6); }
          if (boss) cost += Math.abs(Math.hypot(boss.x - x, boss.y - y) - want) / 130;
          else if (goal) cost += Math.max(0, Math.hypot(goal.x - x, goal.y - y) - (goal.zone ? 25 : 150)) / 60; else cost += Math.hypot(origin.x - x, origin.y - y) / 900;
        }
        if (cost < best) { best = cost; move = [Math.cos(a) * r, Math.sin(a) * r]; }
      }
      g.touchMove.x = move[0]; g.touchMove.y = move[1];
    };
    const started = performance.now(), seen = new Map(); out.bosses = {}; out.lost = { boss: 0, mobs: 0 };
    for (let i = 0; i < 60 * (WAVES ? 2400 : 960) && ended === null; i++) {
      if (g.state === "levelup" && g.hand?.chest?.length) g.chooseChest(g.hand.chest[0]); // 寶箱也要拿，跟真人一樣
    if (g.state === "levelup") {
        const cards = offer ?? g.rollChoices(); offer = null;
        if (g.pendingLevelUps > 0) g.choose(RANDOM_CARDS ? cards[Math.floor(Math.random() * cards.length)] : cards.reduce((a, b) => value(b) > value(a) ? b : a)); else g.state = "playing";
      } else if (g.state !== "playing" && g.state !== "over") g.state = "playing";
      if (g.needsSkillDeity?.()) { const s = g.skillDeitySkills?.()[0]; if (s) try { g.chooseSkillDeity(s); } catch {} }
      if ((think -= 1) <= 0) { think = REACT; steer(); }
      g.step(1 / 60);
      if (i % 30 === 0) { learned(); (out.levels ??= {})[g.level] ??= Math.round(g.time); }
      for (const b of g.bosses) if (!seen.has(b)) { seen.set(b, g.time); out.bosses[b.def.id] = { mvp: b.def.boss === "mvp", hp: b.maxHp }; }
      for (const [b, at] of seen) if (b.dead && out.bosses[b.def.id].took === undefined) out.bosses[b.def.id].took = Math.round(g.time - at);
      const minute = Math.floor(g.time / 60); out.trace ??= []; out.maxHp ??= g.stats.maxHp; out.worn ??= Object.keys(st("prog").equipped).length;
      if (out.trace.length <= minute) out.trace.push([minute, "L" + g.level, "殺" + g.kills, "場上" + g.enemies.filter(e => !e.dead).length, "掉" + Math.round(out.lost.mobs + out.lost.boss) + "%", "血" + Math.round(g.hp / g.stats.maxHp * 100) + "%"].join(" "));
      if (i % 240 === 0) await new Promise(r => setTimeout(r));
      if (performance.now() - started > (WAVES ? 240000 : 90000)) { out.slow = true; break; }
    }
    const c = st("prog");
    out.win = ended === true; out.time = Math.round(g.time); out.runLevel = g.level; out.wave = g.waveNo ?? 0; out.cleared = !!g.waves?.cleared; out.events = eventState(g)?.done ?? 0; out.rage = eventState(g)?.rage ?? 0; out.gear = g.runLoot.length; out.cards = g.runCards.length;
    out.boss = g.bosses.filter(b => !b.dead).map(b => b.def.id + " " + Math.round(b.hp / b.maxHp * 100) + "%");
    g.perksLeft.revive = 0; await Pc(out.win);
    out.after = this.info(); out.before = before;
    out.hits = Object.entries(out.hits).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => k + " " + v + "%").join("、");
    return out;
  },
};
const PROG_ROUTE = c => { const id = c.thirdJob.id, level = thirdJobs.thirdState(c).level, key = TREES[id].routes[0].key; return hasWheel(id) ? wheelNodes(id, key, level) : routeNodes(id, key, level); };
`;
const saved = file && await readFile(file, "utf8").then(JSON.parse, () => null);
const lab = await openStageLab({ hook }); let end = Date.now() + minutes * 60000;
let log = saved?.log ?? [];
// 存檔寫進 IndexedDB 要幾十毫秒，寫完才能重新整理，否則這一場的經驗會不見。
const open = async () => { assert.equal(await lab.page.evaluate(() => progressSaved()), true); await lab.page.reload(); await lab.page.waitForFunction(() => window.lab && document.querySelector("#sp-play")?.disabled === false, null, { timeout: 120000 }); await lab.page.evaluate(() => lab.hide()); };
try {
  if (option("fresh")) {
    for (let run = 0; run < Number(option("fresh")); run++) {
      await lab.page.evaluate(job => { prog.create(job); prog.prepare(); }, job);
      const r = await lab.page.evaluate(async id => prog.run(id ?? prog.next()), option("stage"));
      console.log("FRESH " + JSON.stringify({ job, win: r.win, time: r.time, level: r.runLevel, picks: r.picks, skills: r.skills, levels: r.levels, slow: r.slow, bosses: r.bosses, lost: r.lost, kills: r.kills, hits: r.hits, worn: r.worn, maxHp: r.maxHp, trace: r.trace, wave: r.wave, cleared: r.cleared, events: r.events, rage: r.rage }));
      if (r.slow) console.log("逾時"); await open();
    }
    process.exitCode = lab.errors.length ? 1 : 0; end = 0;
  } else if (saved) await lab.page.evaluate(hero => prog.load(hero), saved.hero);
  else await lab.page.evaluate(job => prog.create(job), job);
  while (Date.now() < end) {
    const changed = await lab.page.evaluate(() => prog.prepare()), next = await lab.page.evaluate(() => prog.next());
    if (!next || next === until) { console.log("DONE"); break; }
    const last = log.at(-1), won = [...log].reverse().find(r => r.win)?.stage;
    const stage = last && !last.win && last.stage === next && won ? won : next;
    const r = await lab.page.evaluate(id => prog.run(id), stage);
    log.push({ ...r, changed });
    console.log([log.length, changed.length ? `【${changed.join("、")}】` : "", stage, r.win ? "過" : "敗", `${r.time}秒`, `${r.before.name}${r.before.third ? "三轉" + r.before.third : ""} Lv${r.before.level}/J${r.before.job}→${r.after.level}/${r.after.job}`, `分${r.before.score} 穿${r.before.worn}`, `場內${r.runLevel}`, `王 ${Object.entries(r.bosses).map(([id, b]) => `${b.mvp ? "★" : ""}${id} ${b.took ?? "✗"}秒`).join(" ")}`, `掉血 王${Math.round(r.lost.boss)}% 怪${Math.round(r.lost.mobs)}%`, `掉${r.gear}件${r.cards}卡`, r.win ? "" : `剩 ${r.boss.join(",")}｜${r.hits}`, r.slow ? "逾時" : ""].filter(Boolean).join(" | "));
    if (file) await writeFile(file, JSON.stringify({ log, hero: await lab.page.evaluate(() => prog.dump()) }));
    await open();
  }
  if (lab.errors.length) console.log(lab.errors.join("\n").slice(0, 1500));
} finally { await lab.close(); }
