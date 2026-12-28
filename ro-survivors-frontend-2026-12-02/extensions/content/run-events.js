// 場內隨機事件：每隔一陣子在附近冒出一件事，走過去才拿得到好處；放著不管，魔氣就會讓怪物變強。每一場還有一個隨機異象。
// 只在單人的一般遠征與深淵出現；組隊、對戰、公會戰、世界王、討伐與無盡維持原樣。純邏輯與掛鉤，不匯入主程式。
import { keyChoices } from "./run-jobs.js";
import { offerCard, offerPact, hasPact } from "./run-cards.js";
import { LINGER, runPerk } from "./run-perks.js";

export const FIRST = [45, 60], GAP = [38, 55];
/** 魔氣：每層怪物傷害加成、自己傷害減成、最多幾層。 */
export const RAGE = Object.freeze({ hurt: .12, weak: .06, max: 6 });
const STORM = Object.freeze({ every: .75, warn: .95, radius: 88, hurt: .15, gentle: .07, allow: 1 });
const MAP = { reach: [260, 430], margin: 60 };

/** life 幾秒內要完成；points 幾個地點；radius 站進多近；need 累積幾秒；圈子外 near 以內擊倒一隻怪也算 kill 秒，衝來衝去的近戰才不必站著不動。 */
export const EVENTS = Object.freeze({
  altar: { zh: "古老祭壇", en: "Ancient altar", hint: ["站上祭壇，用代價換力量", "Step on it to trade a price for power"], life: 26, points: 1, radius: 75, need: 1, tint: [.75, .45, 1], beam: 0xb67bff },
  hold: { zh: "守住陣地", en: "Hold the ground", hint: ["在圈裡邊走邊打，擊倒怪物會更快，滿了拿一張戰場卡", "Fight inside the circle; kills fill it faster. Earns a battle card"], life: 32, points: 1, radius: 190, need: 6, near: 110, kill: .5, tint: [.35, .75, 1], beam: 0x5cc4ff },
  shards: { zh: "散落的星石", en: "Fallen star shards", hint: ["把四顆都撿齊，拿兩個寶箱", "Collect all four for two chests"], life: 24, points: 4, radius: 55, need: 0, tint: [1, .85, .35], beam: 0xffd75a },
  hunt: { zh: "懸賞菁英", en: "Bounty", hint: ["牠守在原地不動，去打倒牠拿兩個寶箱", "It holds its ground: slay it for two chests"], life: 34, points: 1, radius: 0, tint: [1, .4, .3], beam: 0xff6a4d },
  storm: { zh: "流星雨", en: "Meteor shower", hint: ["一直移動，最多被砸到一次，就拿一張戰場卡", "Keep moving: take one hit at most to earn a battle card"], life: 10, points: 0 },
});
/** 每一場隨機一個異象，有好有壞。 */
export const OMENS = Object.freeze({
  blood: { zh: "血月", en: "Blood moon", line: ["你和怪物的傷害都 +20%", "you and the monsters both deal 20% more damage"], deal: 1.2, take: 1.2 },
  gold: { zh: "黃金潮", en: "Gold rush", line: ["zeny +60%，怪物傷害 +10%", "+60% zeny, monsters deal 10% more damage"], take: 1.1, stats: { zenyMult: .6 } },
  meteors: { zh: "流星夜", en: "Night of meteors", line: ["流星雨常常出現，躲過多拿一個寶箱", "meteor showers are common, and dodging one also earns a chest"] },
  restless: { zh: "躁動之地", en: "Restless land", line: ["事件來得更快，魔氣一次漲兩層", "events come faster, but ignoring one adds two layers of miasma"] },
  insight: { zh: "先祖啟示", en: "Ancestral insight", line: ["開場先拿一張戰場卡，怪物傷害 +10%", "start with a battle card, monsters deal 10% more damage"], take: 1.1 },
  thin: { zh: "稀薄空氣", en: "Thin air", line: ["冷卻加速 +15%，最大 HP −15%", "+15% haste, −15% max HP"], stats: { haste: .15, maxHpPct: -.15 } },
});

let kit = null;
const memory = new WeakMap(), say = ([zh, en]) => kit ? kit.text(en, zh) : zh, nameOf = def => say([def.zh, def.en]);
const rnd = () => (kit?.random ?? Math.random)(), between = ([a, b]) => a + rnd() * (b - a);
export const hasEvents = game => keyChoices(game) && !game.coop && !game.arena && !game.script?.arena;
const stateOf = game => { if (!memory.has(game)) memory.set(game, { next: null, now: null, last: null, rage: 0, done: 0, omen: null, met: false }); return memory.get(game); };
export const eventState = game => memory.get(game) ?? null;

// ───── 開始與結束 ─────
/** 從玩家直直走得到，迷宮地圖不會把事件放在牆的另一邊。 */
const straight = (game, from, x, y) => { const n = Math.ceil(Math.hypot(x - from.x, y - from.y) / 24); for (let i = 1; i < n; i++) if (game.walk && !game.walk.walkable(from.x + (x - from.x) * i / n, from.y + (y - from.y) * i / n)) return false; return true; };
function spot(game, [near, far] = MAP.reach, from = game.player, apart = []) {
  for (let i = 0; i < 90; i++) {
    const a = rnd() * Math.PI * 2, d = near + rnd() * (far - near) - Math.min(i, 60) * 3, x = from.x + Math.cos(a) * d, y = from.y + Math.sin(a) * d;
    if (game.spawnable(x, y) && [[MAP.margin, 0], [-MAP.margin, 0], [0, MAP.margin], [0, -MAP.margin]].every(([dx, dy]) => game.spawnable(x + dx, y + dy)) && apart.every(p => Math.hypot(p.x - x, p.y - y) > 170) && (i > 70 || straight(game, from, x, y))) return { x, y };
  }
  return null;
}
const mobIds = game => [...new Set(game.enemies.filter(e => !e.dead && !e.elite && !e.def.boss && !e.def.t3 && e.def.speed > 0).map(e => e.def.id))];
function mark(game, point, def) {
  if (def.radius) { point.zone = game.zoneDecal("circle"); Object.assign(point.zone, { x: point.x, y: point.y, w: def.radius * 2, h: def.radius * 2, alpha: .8 }); point.zone.setTint?.(...def.tint); }
  point.beam = game.world3d?.addBeam?.(point.x, point.y, def.beam);
}
function clear(game, point) {
  point.zone?.dispose(); if (point.beam) game.world3d.removeBeam(point.beam);
  point.zone = point.beam = null;
}
/** 開始一件事；地圖太窄找不到地點時傳回 false。 */
export function startEvent(game, kind) {
  const state = stateOf(game), def = EVENTS[kind], now = { kind, until: game.time + def.life * (kind === "storm" ? 1 : 1 + LINGER * runPerk(game, "linger")), points: [], stood: 0, hits: 0, met: false, next: 0 };
  for (let i = 0; i < def.points; i++) { const at = spot(game, kind === "hunt" ? [360, 480] : kind === "shards" ? [170, 380] : undefined, game.player, now.points); if (!at) return false; now.points.push(at); }
  if (kind === "hunt") {
    const ids = mobIds(game), [at] = now.points, foe = ids.length && game.spawnElite(ids[Math.floor(rnd() * ids.length)], at.x, at.y);
    if (!foe) return false;
    foe.maxHp = foe.hp = Math.round(foe.maxHp * 6); foe.damage = Math.round(foe.damage * 1.4); foe.speedMult = 0; foe.sprite?.scale?.set?.(foe.sprite.scale.x * 1.5, foe.sprite.scale.y * 1.5);
    now.foe = foe;
  }
  for (const point of now.points) mark(game, point, def);
  state.now = now; state.last = kind;
  game.events?.onAnnounce?.(`${nameOf(def)}${say(["：", ": "])}${say(def.hint)}`); kit?.sound?.("start");
  return true;
}
function finish(game, won) {
  const state = stateOf(game), { now } = state, omen = state.omen;
  for (const point of now.points) clear(game, point);
  if (now.foe && !now.foe.dead) game.vanishEnemy?.(now.foe);
  state.now = null; state.next = game.time + between(GAP) * (omen === "restless" ? .65 : 1);
  if (won) {
    state.done++; state.rage = Math.max(0, state.rage - 1);
    const greedy = hasPact(game, "greed") ? 1 : 0;
    if (now.kind === "altar") offerPact(game);
    if (now.kind === "hold" || now.kind === "storm") offerCard(game);
    chests(game, (now.kind === "shards" || now.kind === "hunt" ? 2 : 0) + (now.kind === "storm" && omen === "meteors" ? 1 : 0) + greedy);
    if (now.kind === "storm") game.healPlayer(game.stats.maxHp * .2);
    kit?.sound?.("won");
  } else if (now.kind !== "storm") {
    state.rage = Math.min(RAGE.max - runPerk(game, "calm"), state.rage + (omen === "restless" ? 2 : 1));
    game.events?.onAnnounce?.(say([`錯過了${EVENTS[now.kind].zh}，魔氣 ${state.rage} 層：怪物傷害 +${Math.round(state.rage * RAGE.hurt * 100)}%`, `Missed: miasma ${state.rage}, monsters deal +${Math.round(state.rage * RAGE.hurt * 100)}% damage`]));
  }
  game.events?.onLoot?.(won ? say([`${EVENTS[now.kind].zh}完成！`, `${EVENTS[now.kind].en} complete!`]) : now.kind === "storm" ? say(["流星雨結束，被砸到太多次", "The shower ends: too many hits"]) : "", 3);
}
/** 免費寶箱：錢先補給玩家，箱子掉在腳邊。 */
function chests(game, n) {
  for (let i = 0; i < n; i++) game.schedule(.1 + i * .5, () => { game.zeny += game.chestCost(); game.dropPickup("chest", game.player.x + 26 * (i ? 1 : -1), game.player.y + 18, 0); });
}
function surge(game, at, n) {
  const ids = mobIds(game);
  for (let i = 0; ids.length && i < n; i++) {
    const a = (i + rnd() * .5) / n * Math.PI * 2, x = at.x + Math.cos(a) * 330, y = at.y + Math.sin(a) * 330;
    if (!game.spawnable(x, y)) continue;
    const foe = game.spawnMinion(ids[Math.floor(rnd() * ids.length)], x, y);
    if (foe) game.monsterMerge?.pack?.(foe, game);
  }
}

// ───── 進行中 ─────
const mvpTime = game => game.mvpUntil >= 0 || game.lootUntil >= 0 || game.bosses?.some(b => !b.dead && b.def.boss === "mvp");
function choose(game, state) {
  const pool = Object.keys(EVENTS).filter(kind => kind !== state.last && (kind !== "hunt" || mobIds(game).length));
  if (state.omen === "meteors" && state.last !== "storm") pool.push("storm", "storm");
  while (pool.length) { const [kind] = pool.splice(Math.floor(rnd() * pool.length), 1); if (startEvent(game, kind)) return; }
  state.next = game.time + 15;
}
function meteor(game, now) {
  const gentle = kit?.gentle?.(game), { player } = game, r = STORM.radius, lead = rnd() < .35 ? 70 : 0, a = rnd() * Math.PI * 2, x = player.x + Math.cos(a) * lead, y = player.y + Math.sin(a) * lead;
  const zone = game.zoneDecal("circle"), born = game.time;
  Object.assign(zone, { x, y, w: r * 2, h: r * 2, alpha: .9 }); zone.setTint?.(1, .45, .2);
  now.zones = [...now.zones ?? [], { zone, born }];
  game.schedule(STORM.warn, () => {
    zone.dispose(); if (now.zones) now.zones = now.zones.filter(row => row.zone !== zone);
    kit?.ring?.(game, { x, y }, r, 0xff9a4a, 380);
    if (game.player.dead || Math.hypot(game.player.x - x, game.player.y - y) > r + 10) return;
    now.hits++; game.hurtPlayer(game.stats.maxHp * (gentle ? STORM.gentle : STORM.hurt), null, true);
  });
}
function run(game, state, dt) {
  const { now } = state, def = EVENTS[now.kind], { x, y } = game.player, inside = p => Math.hypot(p.x - x, p.y - y) <= def.radius;
  if (now.kind === "storm") {
    if (game.time < now.until - STORM.warn && game.time >= now.next) { now.next = game.time + STORM.every; meteor(game, now); }
    for (const { zone, born } of now.zones ?? []) zone.progress = Math.min(1, (game.time - born) / STORM.warn);
    return game.time >= now.until ? finish(game, now.hits <= STORM.allow) : undefined;
  }
  if (now.kind === "hunt") {
    if (now.foe.dead) return finish(game, true);
    Object.assign(now.points[0], { x: now.foe.x, y: now.foe.y });
  } else if (now.kind === "shards") {
    for (const p of now.points) if (!p.got && inside(p)) { p.got = true; clear(game, p); kit?.sound?.("shard"); }
    if (now.points.every(p => p.got)) return finish(game, true);
  } else if (inside(now.points[0])) {
    if (!now.met && now.kind === "hold") surge(game, now.points[0], 8);
    now.met = true; now.stood += dt;
  }
  if (def.need && now.points[0]?.zone) now.points[0].zone.progress = Math.min(1, now.stood / def.need);
  if (def.need && now.stood >= def.need) return finish(game, true);
  if (game.time >= now.until) finish(game, false);
}
const live = game => { const state = memory.get(game); return state && hasEvents(game) ? state : null; };
export function installRunEvents(listeners, parts) {
  kit = parts;
  listeners.tick.push((game, dt = 0) => {
    if (!hasEvents(game) || game.state !== "playing" || game.player.dead) return;
    const state = stateOf(game);
    if (!state.omen) { state.omen = Object.keys(OMENS)[Math.floor(rnd() * Object.keys(OMENS).length)]; state.next ??= game.time + between(FIRST); if (OMENS[state.omen].stats) game.recomputeStats(); }
    if (!state.met && game.time >= 4) { state.met = true; const omen = OMENS[state.omen]; game.events?.onAnnounce?.(`${say(["本場異象", "Omen"])}${say(["：", ": "])}${nameOf(omen)}${say(["，", ", "])}${say(omen.line)}`); const first = runPerk(game, "opener") + (state.omen === "insight" ? 1 : 0); if (first) offerCard(game, first); chests(game, runPerk(game, "supply")); }
    if (state.now) return run(game, state, dt);
    if (game.time >= state.next) mvpTime(game) ? state.next = game.time + 10 : choose(game, state);
  });
  listeners.damageMult.push((game, _enemy, hit) => { const state = live(game); return state && !hit?.final ? (1 - state.rage * RAGE.weak) * (OMENS[state.omen]?.deal ?? 1) : 1; });
  listeners.kill?.push(holdKill);
  // 流星雨照最大 HP 算，不再乘魔氣。排在最前面：免死、擋傷這些要看加過的傷害。
  listeners.hurt.unshift((game, damage, from) => { const state = live(game); return state && from && damage > 0 ? damage * (1 + state.rage * RAGE.hurt) * (OMENS[state.omen]?.take ?? 1) : damage; });
}
/** 守住陣地：在圈子附近擊倒怪物會加快進度。 */
export function holdKill(game, enemy) {
  const now = live(game)?.now, def = EVENTS.hold;
  if (now?.kind !== "hold" || !now.met || Math.hypot(enemy.x - now.points[0].x, enemy.y - now.points[0].y) > def.radius + def.near) return;
  now.stood = Math.min(def.need, now.stood + def.kill);
}
/** 重算能力時加上異象。 */
export function applyRunEvents(game, stats) {
  for (const [key, v] of Object.entries(OMENS[live(game)?.omen]?.stats ?? {})) stats[key] += v;
}

// ───── 存檔與畫面 ─────
export function captureRunEvents(game) {
  const state = memory.get(game);
  return state?.omen ? { runEvents: { omen: state.omen, rage: state.rage, done: state.done, wait: Math.max(8, Math.round((state.now ? 15 : state.next - game.time))) } } : {};
}
export function restoreRunEvents(game, saved) {
  if (!saved || typeof saved !== "object" || !hasEvents(game)) return;
  const whole = (n, max) => Number.isInteger(n) && n > 0 ? Math.min(max, n) : 0, omen = Object.hasOwn(OMENS, saved.omen) ? saved.omen : null;
  if (!omen) return;
  memory.set(game, { next: game.time + Math.max(8, whole(saved.wait, 90)), now: null, last: null, rage: whole(saved.rage, RAGE.max), done: whole(saved.done, 99), omen, met: true });
  game.recomputeStats();
}
/** 目前要去的地點，小地圖與方向箭頭用。 */
export const eventPoints = game => live(game)?.now?.points.filter(p => !p.got) ?? [];
/** 畫面上的提示列；沒有事件時只剩魔氣，兩者都沒有是 null。 */
export function eventView(game) {
  const state = live(game);
  if (!state?.omen) return null;
  const { now, rage } = state, miasma = rage ? say([`魔氣 ${rage}`, `Miasma ${rage}`]) : "";
  if (!now) return rage ? { title: "", hint: "", left: 0, progress: 0, miasma } : null;
  const def = EVENTS[now.kind], progress = now.kind === "shards" ? now.points.filter(p => p.got).length / now.points.length : now.kind === "hunt" ? 1 - Math.max(0, now.foe.hp / now.foe.maxHp) : now.kind === "storm" ? 1 - (now.until - game.time) / def.life : Math.min(1, now.stood / def.need);
  return { kind: now.kind, title: nameOf(def), hint: say(def.hint), left: Math.max(0, Math.ceil(now.until - game.time)), progress, miasma };
}
/** 戰場卡說明上面加一行異象與魔氣。 */
export function omenLine(game) {
  const state = live(game), omen = OMENS[state?.omen];
  return omen ? `<li><b>${say(["異象：", "Omen: "])}${nameOf(omen)}</b> ${say(omen.line)}</li>${state.rage ? `<li><b>${say(["魔氣", "Miasma"])} ${state.rage}</b> ${say([`怪物傷害 +${Math.round(state.rage * RAGE.hurt * 100)}%，你的傷害 −${Math.round(state.rage * RAGE.weak * 100)}%；完成事件會少一層`, `monsters deal +${Math.round(state.rage * RAGE.hurt * 100)}%, you deal −${Math.round(state.rage * RAGE.weak * 100)}%; each finished event removes a layer`])}</li>` : ""}` : "";
}
