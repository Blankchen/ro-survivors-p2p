// 全部關卡共用的難度試算，可以用真的三轉角色（--third=warlock --branch=0，等級 70 滿配點）。量法沿用第五章的試算腳本：讓同階裝備滿配的進階二轉角色由簡單的閃避腳本操作，跑完整場 720 秒。
//   node tests/content-balance.mjs c5_rift --third=warlock [--branch=0] [--job=wizard] [--tier=7] [--refine=7]
//   --jewels=all|珠寶代號… 帶滿階的星盤珠寶
//   --packs=off 關掉「怪少而強」、--still 站著不動、--ignore 會走位但不理場內事件、--calm 整場沒有事件、--cards=mvp|aide|swarm|tag|all 插滿 MVP 卡／兩張 MVP 配小王／只有小怪／沒有 MVP／全部挑最好的，用來比較走位與事件有沒有用
//   --arrive 用「一路打上來剛到這一關」的等級、職業階段與剛過裝分門檻的裝備，看實際遊玩的難度
//   --grown  同上，但等級是練到要離開這一關時、裝備精良 +7，看練過之後過不過得了關
//   --built --route=blade  改用職業星盤的推薦路線（tree/data.js）
//   --classic  改用舊的職業星盤
//   --cores=blood,glass  加點核心星（要配 --route）
//   --built  套用推薦流派（--use=boss|clear|alt）並升星 5；--short 只印一行重點
//   --level=0..3  普通、困難、惡夢、地獄；省略就是沒有分級的原始強度
//   --seed=N  固定亂數，用來比對兩次量測；多數關卡會打出一模一樣的結果，少數（例如 c5_rift）受素材載入時機影響，仍會有小差異
// 一次量很多場：
//   node tests/content-balance.mjs --list=場次.txt [--jobs=2] [每一場共用的選項]
//   檔案一行一場，寫法和命令列一樣（# 開頭是註解），--list=- 從標準輸入讀。整批共用一個 Chrome 與伺服器，每一場用全新的存檔。
//   --jobs 是同時跑幾場，預設 2。不要用 xargs -P 平行開很多個程序，每個都會各開一個 Chrome。
//死亡會原地補滿並計次；這是比較各關難度的量尺，不是斷言測試，腳本不喝水、走位也比真人差。
import { readFileSync } from "node:fs";
import { floorOf } from "../ro-survivors-frontend-2026-12-02/extensions/content/challenge/abyss.js";
import { freshPage, openStageHost, openStageLab } from "./helpers/stage-lab.mjs";

// 依升級節奏推算（每張圖打到收穫變少就往下一張）：到達時的 Base、Job、轉職階段（1 一轉、2 二轉、3 進階二轉）、三轉等級。
const ARRIVE = { prontera: [1, 1, 1], sewer: [9, 14, 1], sunken: [12, 22, 1], byalan: [15, 28, 1], payon: [18, 29, 1], payon_cave: [24, 35, 1], prt_castle: [29, 50, 1],
  geffen: [34, 1, 2], goblin_camp: [35, 26, 2], goblin_throne: [37, 33, 2], pyramid: [39, 38, 2], orc_village: [42, 42, 2], labyrinth: [45, 45, 2], glast_heim: [49, 49, 2], geffen_dungeon: [54, 50, 3], clock_tower: [60, 76, 3],
  biolab_b1: [63, 82, 3], gl_knt01: [66, 86, 3], gl_prison1: [70, 92, 3], abyss_03: [72, 95, 3], c2_glast: [80, 100, 3, 1], c3_thor: [83, 100, 3, 31], c4_juperos: [96, 100, 3, 56] };

const hook = `
window.balance = async (stageId, { job, power, ilvl, refine, tier, third, branch, packs, dodge, still, ignore, calm, deck, gems, arrive, grown, built, use, route, cores, wheel, abyss: deep, level: grade, seed }) => {
  if (seed) { let n = seed >>> 0; Math.random = () => { n = n + 0x6D2B79F5 | 0; let t = Math.imul(n ^ n >>> 15, 1 | n); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const [level, jobLevel, rank, thirdLevel] = arrive ?? [99, 100, 3, 70];
  if (arrive && !thirdLevel) third = undefined;
  const def = third && thirdJobs.thirdDefs.get(third); if (def) job = def.from[0];
  if (rank === 1) job = _e(job).base ?? job;
  const stage = We.find(s => s.id === stageId), at = We.indexOf(stage);
  const c = { ...OI(job, true), id: "bal", slot: 0, name: "Bal", job, look: { gender: "m", hair: 1, hairColor: 0, cloth: 0 }, record: II(), createdAt: Date.now(),
    level: 99, jobLevel: 100, glastRescued: true, stagesCleared: Object.keys(pt), mvpsDefeated: We.map(s => s.mvp.id) };
  if (rank < 3) c.glastRescued = stageId === "glast_heim"; // 沒救過人會先進古城劇情，量不到一般關卡
  else { const step = glastAdvancement(c); if (step) c.advancedJob = step.id; }
  if (arrive) { c.stagesCleared = We.slice(0, at).map(s => s.id); c.mvpsDefeated = We.slice(0, at).map(s => s.mvp.id); }
  c.jobLevel = Math.min(jobLevel, Wi(job, c));
  const melee = ["knight", "crusader", "blacksmith", "assassin", "monk", "alchemist", "taekwon", "star_gladiator", "rogue", "swordsman", "merchant", "thief"].includes(job);
  c.stats = job === "wizard" || job === "priest" || job === "sage" || job === "soul_linker" || job === "mage" || job === "acolyte" ? { ...zi(), int: 90, dex: 60, vit: 50 } : melee ? { ...zi(), str: 90, vit: 60, agi: 50 } : { ...zi(), dex: 90, agi: 60, vit: 50 };
  if (arrive) { // 依等級縮小素質，主素質先點到和等級差不多，再點其他
    const goal = c.stats, main = Object.keys(goal).sort((a, b) => goal[b] - goal[a]).slice(0, 3);
    c.level = level; c.stats = zi();
    for (const list of [main.slice(0, 1), main]) for (let moved = true; moved;) { moved = false; for (const k of list) { if (list.length === 1 && c.stats[k] >= level) break; const next = { ...c.stats, [k]: c.stats[k] + 1 }; if (next[k] <= goal[k] && _r(level, next) >= 0) { c.stats = next; moved = true; } } }
  }
  if (rank > 1) { c.spec = 0; if (rank > 2) c.secondarySpec = 1; }
  const allowed = Mv(c), advanced = activeAdvancedTalents(c);
  c.talents = PE(Object.values(It).filter(t => ao(job).includes(t.job) && (!t.advanced || advanced.has(t))).map(t => [t.id, t.maxRank]), job, c.jobLevel, allowed);
  if (def) {
    if (!thirdJobs.changeToThird(c, def, { cap: h => Wi(h), stageName: Th })) throw Error(third + "：轉職條件不符");
    c.thirdJob.level = thirdLevel;
    const weight = n => n.kind === "learn" ? 0 : n.key.endsWith("f") ? 1 : n.path ? 2 : /^(dmg|haste|crit|critDmg|boss|double)$/.test(n.kind) ? 3 : 4;
    const order = def.branches[branch].nodes.filter(n => !n.path || n.path[2] === "b").sort((a, b) => weight(a) - weight(b) || a.row - b.row);
    while (order.some(n => thirdJobs.addTalent(c, n, 1)));
  }
  const items = Object.values(Ae).filter(p => !p.starter && !Du(p.id) && Ao(c, p));
  const weapon = p0(c, items, "weapon", ilvl).find(p => Ae[p.g.itemId].jobs?.includes(c.job)) ?? p0(c, items, "weapon", ilvl)[0];
  const wear = [["weapon", weapon.g], ...ua.filter(p => p.id !== "weapon" && (p.id !== "shield" || !Vo(Ae[weapon.g.itemId]))).map(p => [p.id, p0(c, items, p.gear, ilvl)[0]?.g]).filter(x => x[1])];
  c.equipped = {};
  const bag = Pt(); // 裝備放在帳號共用的背包
  for (const [slot, g] of wear) { const item = { ...g, uid: "b-" + slot, owner: c.id, refine, tier }; bag.inventory = bag.inventory.filter(i => i.uid !== item.uid); bag.inventory.push(item); c.equipped[slot] = item.uid; }
  Yo(bag); io(c);
  let score = Math.round(hl(st("bal")));
  if (arrive) search: for (let q = grown ? 2 : 1; q < 5; q++) for (let plus = grown ? 7 : 4; plus < 8; plus++) { // 從優良品質 +4 起，取剛好過裝分門檻的組合
    const bag = Pt(), natural = En({ itemId: weapon.g.itemId, ilvl });
    for (const i of bag.inventory) if (i.owner === "bal") Object.assign(i, { quality: q, refine: plus, tier: natural, affixes: Sh(q, natural, i.itemId, job) });
    Yo(bag); score = Math.round(hl(st("bal")));
    if (score >= (stage.gsMin ?? 0)) { refine = "q" + q + "+" + plus; tier = natural; break search; }
  }
  if (built) { // 配好的角色：升星 5、一鍵推薦流派
    const at = name => import(new URL("extensions/content/" + name, document.baseURI));
    const bag = Pt(); for (const i of bag.inventory) if (i.owner === "bal") i.star = 5; Yo(bag);
    const h = st("bal"), { recommendedBuilds, applyRecommended } = await at("star/recommended.js"); thirdJobs.switchTree(h, false);
    const list = recommendedBuilds(h);
    applyRecommended(h, list.find(b => b.use === use) ?? list[0], c => nativeTowerSkills(c, []).pool);
    if (route && wheel) { const { wheelNodes } = await at("tree/wheel.js"); thirdJobs.switchTree(h, true); thirdJobs.setStars(h, [...wheelNodes(h.thirdJob.id, route, thirdJobs.thirdState(h).level), ...(cores ?? [])], route); }
    else if (route) { const { routeNodes } = await at("tree/chart.js"), nodes = [...routeNodes(h.thirdJob.id, route, thirdJobs.thirdState(h).level), ...(cores ?? [])]; thirdJobs.switchTree(h, true); thirdJobs.setClassic(h, true); if (!nodes || !thirdJobs.setStars(h, nodes)) throw Error("沒有這條路線：" + route); }
    const main = route ? thirdJobs.lit(h)[0] : h.starChart.main;
    io(h); score = Math.round(hl(st("bal")));
    window.builtAs = { route, main, gems: h.starChart.supports, nodes: h.starChart.nodes?.length, ascend: h.thirdJob?.ascend };
  }
  if (deck) { // 每種卡一張，依星盤前兩條分支一鍵裝上
    const bag = Pt(), { routeTags } = await import(new URL("extensions/content/tree/card-panel.js", document.baseURI));
    for (const i of bag.inventory) if (i.owner === "bal") { i.quality = 4; i.cards = Array(ig(i.itemId, 4)).fill(null); }
    const tags = routeTags(third, route), pair = Object.keys(Zt).map(Number).filter(id => isMvpCard(id) && cardTagsOf(id)[0] === tags[0]).slice(0, 2), ok = id => ({ all: true, mvp: isMvpCard(id), aide: isMiniCard(id) || pair.includes(id), swarm: isSmallCard(id), tag: !isMvpCard(id) })[deck];
    bag.cards = Object.fromEntries(Object.keys(Zt).map(Number).filter(id => cardTagsOf(id).length && ok(id)).map(id => [id, 1])); Yo(bag);
    const hero = st("bal"), plan = planTagCards(hero, tags, { slots: ua.map(s => s.id), define: id => Ae[id], cardFits: (id, d) => Zt[id]?.compound === LE(d.slot), cardScore: id => socketScore(id, hero, deck === "swarm"), first: socketFirst(deck === "swarm" ? null : tags[0]), unique: id => !!Zt[id]?.uniquePerCharacter, tagsOf: cardTagsOf });
    applyPlan(hero, plan); io(hero); window.deckOf = Object.values(plan.cards).flat().filter(Boolean).reduce((n, id) => (n[isMvpCard(id) ? 0 : isMiniCard(id) ? 1 : 2]++, n), [0, 0, 0]);
  }
  if (gems) { // 滿階珠寶照「自動嵌好」；gems 是 all 或指定的幾種
    const { fitJewels, wornJewels } = await import(new URL("extensions/content/tree/wheel-jewels.js", document.baseURI)), { JEWELS } = await import(new URL("extensions/content/star/jewels.js", document.baseURI));
    const bag = Pt(); for (const { id } of JEWELS) if (gems === "all" || gems.split(",").includes(id)) bag.materials = { ...bag.materials, ["star_jewel_" + id]: 6 }; Yo(bag);
    const hero = st("bal"); fitJewels(hero, true); io(hero); window.gemsOf = wornJewels(st("bal")).map(row => row.tag + ":" + row.id).join(" ");
  }
  await Zi(st("bal"), undefined, { ...An, bank: 0, ...(deep ? { abyss: deep } : {}), ...(grade === undefined ? {} : { level: grade }) }, stageId);
  const g = W; await g.world3d.whenReady();
  Es.ticker.stop();
  if (calm) { restoreRunEvents(g, { omen: "restless" }); eventState(g).next = 1e9; }
  if (packs === "off") g.monsterMerge = undefined; // 比較「怪少而強」前後
  let offer = null; g.events.onLevelUp = cards => { offer = cards; };
  // 升級挑卡：技能格沒滿先拿新的攻擊技能，之後挑稀有度最高的強化。
  const value = card => (card.isNew ? (we[card.id]?.kind === "weapon" ? 20 : 6) : (we[card.id]?.kind === "weapon" ? 8 : 5)) + (card.rarity ?? 0) * 2;
  g.autoChest = true; g.autoDeity = true; g.events.onDrop = () => { g.state = "playing"; };
  const out = { stage: stageId, grade: g.difficulty.level, built: built && window.builtAs, deck: deck && window.deckOf, gems: gems && window.gemsOf, job: third ?? job, branch, power, base: c.level, jobLevel: c.jobLevel, talents: Object.values(c.talents).reduce((a, n) => a + n, 0), stats: c.stats, score, gsMin: stage.gsMin, refine, tier, weapon: to(weapon.g.itemId, ""), maxHp: Math.round(g.stats.maxHp), deaths: [], kinds: {}, lost: 0, byBoss: {}, bosses: {}, minute: [] };
  // 血量：先墊高再扣，歸零就記一次死亡並補滿。
  const hurt = g.hurtPlayer;
  g.hurtPlayer = function (n, from, ...rest) {
    const before = this.hp; this.hp = before + 1e7;
    hurt.call(this, n, from, ...rest);
    // 挨打當下的反擊會吸血，補血把墊高的血量壓回上限；這一下量不到，用受傷前的血量繼續。
    if (this.hp < 5e6) { out.unread = (out.unread ?? 0) + 1; this.hp = Math.min(before, this.hp); return; }
    const loss = before + 1e7 - this.hp; this.hp = before - loss;
    if (loss > 0) { out.lost += loss; const key = from?.def?.boss ? from.def.id : "mobs"; out.byBoss[key] = (out.byBoss[key] ?? 0) + loss; }
    if (loss > 0) { const kind = !from ? "ground" : from.def.boss ? "boss" : this.hitKind ?? (from.def.ranged && from.attackCd !== 1.4 ? "ranged" : from.attackCd === 1.4 ? "touch" : "heavy"); const share = loss / this.stats.maxHp, k = out.kinds[kind] ??= { lives: 0, hits: 0, max: 0 }; k.lives += share; k.hits++; k.max = Math.max(k.max, share); if (kind === "boss" || kind === "ground") { const at = new Error().stack.split(String.fromCharCode(10)).slice(2, 5).map(s => s.replace(/^.*?at /, "").replace(/http[^ ]*[/]/, "")).join(" < "); const w = (out.where ??= {})[at] ??= [0, 0]; w[0]++; w[1] = +(w[1] + share).toFixed(2); } }
    if (this.hp <= 0) { out.deaths.push([Math.round(this.time), from?.def?.id]); this.hp = this.stats.maxHp; }
  };
  const damage = g.damageEnemy;
  g.damageEnemy = function (e, n, ...rest) { const hp = e.hp; const r = damage.call(this, e, n * power, ...rest); this.dealt = (this.dealt ?? 0) + Math.max(0, hp - e.hp); const from = rest[0]?.src ?? "?"; (out.bySkill ??= {})[from] = Math.round((out.bySkill[from] ?? 0) + Math.max(0, hp - e.hp)); return r; };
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
  const want = melee ? 70 : 230, origin = { x: g.player.x, y: g.player.y };
  let think = 0;
  const steer = () => {
    const p = g.player, boss = g.bosses.filter(b => !b.dead).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    const near = g.enemies.filter(e => !e.dead && Math.hypot(e.x - p.x, e.y - p.y) < 260), goals = eventPoints(g), marks = new Set(goals.map(q => q.zone)), goal = ignore ? null : goals.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0], live = [...zones].filter(q => g.time - q.born > .25 && !marks.has(q.z) );
    let best = 1e9, move = [0, 0];
    for (let i = 0; i <= 16; i++) {
      const a = i / 16 * Math.PI * 2, r = i === 16 ? 0 : 1; let cost = r * .1;
      for (const reach of [55, 120]) {
        const x = p.x + Math.cos(a) * reach * r, y = p.y + Math.sin(a) * reach * r;
        if (g.walk && !g.walk.walkable(x, y)) cost += 30;
        for (const q of live) if (inside(q, x, y)) cost += reach === 55 ? 9 : 5;
        for (const e of near) { const d = Math.hypot(e.x - x, e.y - y); cost += Math.max(0, 1 - d / 110) * (melee && !dodge ? .5 : 1.6); }
        if (boss) cost += Math.abs(Math.hypot(boss.x - x, boss.y - y) - want) / 130;
        else if (goal) { const gap = Math.hypot(goal.x - x, goal.y - y); cost += Math.max(0, gap - (goal.zone ? 25 : 150)) / 60; } else cost += Math.hypot(origin.x - x, origin.y - y) / 900;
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
  for (let i = 0; i < 60 * 960; i++) {
    if (W !== g || g.closeAt >= 0 || g.time > 900) break;
    if (g.state === "levelup" && g.hand?.chest?.length) g.chooseChest(g.hand.chest[0]); // 寶箱也要拿，跟真人一樣
    if (g.state === "levelup") {
      const cards = offer ?? g.rollChoices(); offer = null;
      if (g.pendingLevelUps > 0) { g.choose(cards.reduce((a, b) => value(b) > value(a) ? b : a)); out.picks = (out.picks ?? 0) + 1; } else g.state = "playing";
    } else if (g.state !== "playing") g.state = "playing";
    const px = g.player.x, py = g.player.y; if (g.needsSkillDeity?.()) { const s = g.skillDeitySkills?.()[0]; if (s) try { g.chooseSkillDeity(s); } catch {} }
    if ((think -= 1) <= 0) { think = 6; if (!still) steer(); }
    g.step(1 / 60); out.speed = Math.max(out.speed ?? 0, i % 60 ? 0 : Math.round(Math.hypot(g.player.x - px, g.player.y - py) * 60));
    if (g.level > (out.lastLevel ?? 0)) { out.lastLevel = g.level; if ([2, 5, 9, 13, 17, 21, 25, 29, 40].includes(g.level)) (out.levelAt ??= {})[g.level] = Math.round(g.time); }
    if (i % 60 === 0) { const n = g.enemies.filter(e => !e.dead).length; out.mobs = Math.max(out.mobs ?? 0, n); alive.push(n); out.items = Math.max(out.items ?? 0, g.pickups.length); }
    for (const b of g.bosses) if (!seen.has(b)) { seen.set(b, 1); out.bosses[b.def.id] = { at: Math.round(g.time), hp: b.maxHp }; }
    for (const b of seen.keys()) if (b.dead && seen.get(b)) { seen.set(b, 0); const o = out.bosses[b.def.id]; o.took = Math.round(g.time - o.at); }
    if (Math.floor(g.time / 120) > minute) { minute++; out.minute.push(Math.round(((g.dealt ?? 0) - last) / 120)); last = g.dealt ?? 0; }
    if (i % 120 === 0) await new Promise(r => setTimeout(r));
    if (performance.now() - started > 195000) { out.timeout = true; break; }
  }
  out.jobCap = g.charExp.jobCap; out.jobExp = Math.round(g.charExp.job); out.jobMult = g.charExp.jobMult; out.baseMult = g.charExp.baseMult; out.time = Math.round(g.time); out.level = g.level; out.kills = g.kills;
  out.mobsAvg = Math.round(alive.reduce((a, n) => a + n, 0) / Math.max(1, alive.length)); out.found = money;
  // 這場撿到的裝備與卡片全部賣掉能換多少卡普拉點數；精煉礦石只能用點數買。
  money.kafra = g.runLoot.reduce((sum, i) => sum + $_(M_(Ae[i.id]), { quality: i.quality, affixes: i.affixes, cards: [], tier: i.tier }), 0) + g.runCards.reduce((sum, id) => sum + Vd(id), 0);
  out.killsBy = Object.fromEntries([...g.killsBy].sort((a, b) => b[1] - a[1])); // 每種怪的擊殺數，用來訂卡片保底
  out.skills = g.weapons.map(w => w.id); out.events = captureRunEvents(g).runEvents; out.cards = captureRunCards(g).battleCards?.ranks;
  out.left = g.bosses.filter(b => !b.dead).map(b => [b.def.id, +(b.hp / b.maxHp).toFixed(2)]);
  out.died = out.deaths.length; out.firstDeath = out.deaths[0]?.[0]; out.deaths = out.deaths.slice(0, 5);
  out.lostPct = Math.round(out.lost / out.maxHp * 100); delete out.lost;
  for (const k in out.byBoss) out.byBoss[k] = Math.round(out.byBoss[k] / out.maxHp * 100) + "%";
  return out;
};`;
/** 一行參數要打的每一關：[關卡, balance 的選項]。 */
function gamesOf(args) {
  const option = (name, fallback) => args.find(a => a.startsWith(`--${name}=`))?.split("=")[1] ?? fallback, has = name => args.includes("--" + name);
  const abyss = Number(option("abyss", 0)) || undefined, grown = has("grown"), level = option("level");
  if (level !== undefined && !/^[0-3]$/.test(level)) throw Error("--level 只能是 0 到 3");
  const stages = abyss ? [floorOf(abyss).stage] : args.filter(a => !a.startsWith("--")); // --abyss=N：深淵第 N 層，關卡 ID 自動帶入
  return stages.map(id => {
    const names = Object.keys(ARRIVE), leaving = ARRIVE[names[names.indexOf(id) + 1]] ?? [99, 100, 3, 70];
    const now = ARRIVE[id], arrive = grown && now ? [leaving[0], leaving[2] > now[2] ? 50 : leaving[1], now[2], leaving[3]] : has("arrive") ? now : undefined;
    if ((grown || has("arrive")) && !arrive) throw Error(`${id} 沒有到達等級`);
    return [id, { job: option("job", "knight"), power: Number(option("power", 1)), third: option("third"), branch: Number(option("branch", 0)), packs: option("packs"), dodge: has("dodge"), still: has("still"), ignore: has("ignore"), calm: has("calm"), deck: option("cards"), gems: option("jewels"), built: has("built"), wheel: !has("classic"), cores: option("cores", "").split(",").filter(Boolean).map(k => "core." + k), use: option("use", "boss"), route: option("route"), abyss, arrive, grown, level: level && Number(level), seed: Number(option("seed", 0)) || undefined, ilvl: Number(option("ilvl", arrive?.[0] ?? 98)), refine: Number(option("refine", 7)), tier: Number(option("tier", 7)) }];
  });
}
/** 打一關並印出結果；label 是清單裡的那一行，讓平行跑完的結果認得出是哪一場。 */
async function play(lab, id, o, short, label) {
  const r = await lab.page.evaluate(([id, o]) => balance(id, o), [id, o]);
  if (r.unread) console.log(...(label ? [label] : []), "量不到的挨打次數", r.unread);
  if (short) console.log([...(label ? [label] : []), o.abyss ? `深淵 ${o.abyss}` : "", r.stage, r.job, r.built ? "配好" : "沒配", `T${r.tier}+${r.refine}`, `分數 ${r.score}/${r.gsMin}`, `頭目 ${Object.values(r.bosses).map(b => b.took ?? "✗").join(",")}`, `死 ${r.died}`, `掉血 ${r.lostPct}%`, r.left.length ? `剩 ${JSON.stringify(r.left)}` : "過關", `時間 ${r.time}`, r.built ? JSON.stringify(r.built) : ""].join(" | "));
  else console.log(JSON.stringify(label ? { game: label, ...r } : r));
}
const report = (errors, label) => { if (errors.length) console.log([...(label ? [label] : []), ...errors].join("\n").slice(0, 2000)); };

const args = process.argv.slice(2), list = args.find(a => a.startsWith("--list="))?.slice(7), jobs = Number(args.find(a => a.startsWith("--jobs="))?.slice(7) ?? 2);
if (list === undefined) {
  const games = gamesOf(args), lab = await openStageLab({ hook });
  try {
    for (const [i, [id, o]] of games.entries()) {
      if (i) await freshPage(lab.page);
      await play(lab, id, o, args.includes("--short"));
    }
    report(lab.errors);
  } finally { await lab.close(); }
} else {
  if (!Number.isInteger(jobs) || jobs < 1) throw Error("--jobs 要是 1 以上的整數");
  const shared = args.filter(a => !/^--(list|jobs)=/.test(a)), text = readFileSync(list === "-" ? 0 : list, "utf8");
  // 同一個選項寫兩次時以前面的為準，所以每一行自己的設定放前面。
  const queue = text.split(/\r?\n/).map(line => line.trim()).filter(line => line && !line.startsWith("#"))
    .flatMap(line => { const own = [...line.split(/\s+/), ...shared]; return gamesOf(own).map(([id, o], i, all) => ({ id, o, short: own.includes("--short"), label: all.length > 1 ? `${line} [${id}]` : line })); });
  const host = await openStageHost();
  try {
    await Promise.all(Array.from({ length: Math.min(jobs, queue.length) }, async () => {
      for (let game; game = queue.shift();) {
        let lab;
        try { lab = await openStageLab({ hook, host }); await play(lab, game.id, game.o, game.short, game.label); report(lab.errors, game.label); }
        catch (error) { console.error(game.label, error.message); process.exitCode = 1; } // 一場失敗不影響其他場
        finally { await lab?.close(); }
      }
    }));
  } finally { await host.close(); }
}
