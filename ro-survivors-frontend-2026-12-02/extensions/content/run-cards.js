// 戰場卡：職業星盤的場內升級。數值強化每次升級自動給，玩家只挑「這一場才有」的特殊效果，打完就消失。
// 星盤決定帶哪些招、怎麼打；裝備決定多痛、多耐打；這裡只管這一場的變化。純邏輯與掛鉤，不匯入主程式。
import { describeRule } from "./jobs/rules.js";
import { pickLevelCard } from "./run-skills.js";
import { applyRunJobs, growable, installRunJobs, ownSkills, owedSkills, reachLevel, rollSkillCards, savedPath, setOwed, usesRunCards } from "./run-jobs.js";

export const MAX_RANK = 3;
/** 第 3 級起每 4 級挑一張，一場大約 12 次。 */
export const FIRST = 3, EVERY = 4;
export const isPick = level => level >= FIRST && (level - FIRST) % EVERY === 0;

const PREFIX = "battle:", ROMAN = ["", "I", "II", "III"];
const pct = v => `${Math.round(v * 100)}%`;
export { usesRunCards };
export const isRunCard = card => typeof card?.id === "string" && card.id.startsWith(PREFIX);

// 通用卡：v 是三階的數值；rule 產生規則引擎的規則，其他的由下面的掛鉤處理。
const COMMON = {
  tally: { icon: "asura_strike", zh: "殺意累積", en: "Killing Intent", v: [50, 40, 30], rule: (v, main) => ["tally", v, main, 1.5] },
  roulette: { icon: "abracadabra", zh: "隨機詠唱", en: "Wild Casting", v: [10, 8, 6], rule: v => ["roulette", v, 1] },
  chain: { icon: "chain_combo", zh: "連鎖反應", en: "Chain Reaction", v: [.12, .2, .28], rule: v => ["chain", v, .8] },
  counter: { icon: "auto_counter", zh: "以牙還牙", en: "Payback", v: [.8, 1.2, 1.6], rule: (v, main) => ["hurt", 5, main, v] },
  blast: { icon: "demonstration", zh: "屍爆", en: "Corpse Blast", v: [.1, .15, .2], line: v => [`擊倒的敵人會爆炸，對周圍造成牠最大 HP ${pct(v)} 的傷害。`, `Slain enemies explode for ${pct(v)} of their max HP.`] },
  snowball: { icon: "fury", zh: "越戰越勇", en: "Snowball", v: [.04, .06, .08], line: v => [`每擊倒 50 隻，這一場的傷害 +${pct(v)}，最多 +${pct(v * 6)}。`, `Every 50 kills add ${pct(v)} damage for this run, up to ${pct(v * 6)}.`] },
  slayer: { icon: "provoke", zh: "弒王者", en: "Kingslayer", v: [.08, .12, .16], line: v => [`每擊倒一名首領，這一場的傷害 +${pct(v)}。`, `Every boss slain adds ${pct(v)} damage for this run.`] },
  frenzy: { icon: "crazy_uproar", zh: "殺戮狂熱", en: "Frenzy", v: [.15, .25, .35], line: v => [`3 秒內擊倒 8 隻，接下來 5 秒傷害 +${pct(v)}。`, `8 kills within 3 s grant ${pct(v)} damage for 5 s.`] },
  opener: { icon: "sonic_blow", zh: "先發制人", en: "First Strike", v: [.5, .8, 1.1], line: v => [`對 HP 全滿的敵人傷害 +${pct(v)}。`, `${pct(v)} more damage to enemies at full HP.`] },
  rage: { icon: "endure", zh: "背水一戰", en: "Last Resort", v: [.3, .45, .6], line: v => [`自己的 HP 低於一半時，傷害 +${pct(v)}。`, `${pct(v)} more damage while you are below half HP.`] },
  execute: { icon: "back_stab", zh: "斬殺", en: "Execute", v: [.1, .15, .2], line: v => [`打到 HP 低於 ${pct(v)} 的敵人直接擊倒（首領除外）。`, `Hits finish off enemies below ${pct(v)} HP (bosses excepted).`] },
  gravity: { icon: "napalm", zh: "引力漩渦", en: "Gravity Well", v: [12, 10, 8], line: v => [`每 ${v} 秒把附近的敵人拉成一團（首領除外）。`, `Drags nearby enemies together every ${v} s (bosses excepted).`] },
  harvest: { icon: "heal", zh: "收割生命", en: "Harvest", v: [.03, .05, .07], line: v => [`每擊倒 30 隻，回復 ${pct(v)} HP。`, `Every 30 kills heal ${pct(v)} HP.`] },
  ward: { icon: "safety_wall", zh: "守護之壁", en: "Ward", v: [25, 20, 15], line: v => [`每 ${v} 秒擋下一次傷害。`, `Blocks one hit every ${v} s.`] },
  guts: { icon: "kaizel", zh: "絕境重生", en: "Second Wind", v: [.3, .45, .6], line: v => [`受到致命傷時不會倒下，HP 回到 ${pct(v)}（120 秒一次）。`, `A fatal hit leaves you at ${pct(v)} HP instead (every 120 s).`] },
};

let kit = null;
const say = (zh, en) => kit ? kit.text(en, zh) : zh;
const nameOf = (game, id) => game.skillDef?.(id)?.name ?? kit?.skills[id]?.name ?? id;
const attacks = game => ownSkills(game).filter(id => kit.skills[id]?.create && !["buff", "orbit"].includes(kit.skills[id].type));

/** 每招各自的卡：攻擊招可以暴走，主招以外的招可以接主招。 */
function cardOf(game, key) {
  if (COMMON[key]) return COMMON[key];
  const [kind, id] = key.split("/"), name = nameOf(game, id), icon = id;
  if (kind === "surge") return { icon, zh: `${name}・暴走`, en: `${name} Surge`, v: [5, 4, 3], rule: v => ["nth", id, v, id, 1] };
  if (kind === "link") return { icon, zh: `${name}・連攜`, en: `${name} Link`, v: [.3, .45, .6], rule: (v, main) => ["after", id, main, v] };
  return null;
}
function poolOf(game) {
  const main = attacks(game)[0];
  if (!main) return [];
  // 只帶一招攻擊技能時，「再放另一招」沒有東西可放。
  // 借來的招式不給專屬卡，強化留給流派的招式。
  const lit = ownSkills(game).filter(id => game.loadout.lit.includes(id));
  return [...Object.keys(COMMON).filter(key => key !== "chain" || attacks(game).length > 1), ...attacks(game).filter(id => lit.includes(id)).map(id => `surge/${id}`), ...lit.filter(id => id !== main && kit.skills[id]?.create).map(id => `link/${id}`)];
}

// ───── 這一場的狀態 ─────
const memory = new WeakMap();
const fresh = () => ({ ranks: new Map(), rules: [], kills: 0, bosses: 0, recent: [], frenzy: -1, next: {} });
const stateOf = game => { if (!memory.has(game)) memory.set(game, fresh()); return memory.get(game); };
const value = (state, key) => { const rank = state.ranks.get(key); return rank ? COMMON[key].v[rank - 1] : 0; };
export const runCardRanks = game => memory.get(game)?.ranks ?? new Map();

function rebuild(game, state) {
  const main = attacks(game)[0];
  // 規則引擎用規則物件記住計數與冷卻，沒變的規則要留著同一個。
  state.rules = [...state.ranks].flatMap(([key, rank]) => {
    const card = cardOf(game, key), old = state.rules.find(r => r.card === key && r.rank === rank && r.owner === main);
    return card?.rule ? [old ?? Object.assign(card.rule(card.v[rank - 1], main), { card: key, rank, owner: main })] : [];
  });
}
/** 每次重算能力時把規則接在星盤的規則後面。 */
export function applyRunCards(game, stats) {
  applyRunJobs(game, stats);
  const state = memory.get(game);
  // 學到新招式後主招可能換了，卡片跟著換。
  if (state?.ranks.size && usesRunCards(game)) rebuild(game, state);
  if (state?.rules.length && usesRunCards(game)) stats.ext.rules = [...stats.ext.rules ?? [], ...state.rules];
}

// ───── 升級 ─────
/** 升了 n 級：不是挑卡的那幾級直接給一個數值強化，不停下來。 */
export function growLevels(game, n, random) {
  if (!usesRunCards(game)) return;
  for (let level = game.level - n + 1; level <= game.level; level++) {
    const skill = reachLevel(game, level);
    if (isPick(level) || skill === "wait" || game.pendingLevelUps <= 0) continue;
    game.pendingLevelUps--;
    if (skill === "done") continue;
    const all = growable(game, game.upgradeChoices()), cards = [];
    while (all.length && cards.length < 3) cards.push(game.takeChoice(all));
    if (cards.length) game.applyCard(pickLevelCard(cards, new Set(), random));
  }
}
const cardFor = (game, key) => { const rank = (stateOf(game).ranks.get(key) ?? 0) + 1; return { id: PREFIX + key, rank, isNew: false, rarity: rank }; };
const available = (game, skip = []) => poolOf(game).filter(key => (stateOf(game).ranks.get(key) ?? 0) < MAX_RANK && !game.banished.has(PREFIX + key) && !skip.some(card => card.id === PREFIX + key)).map(key => cardFor(game, key));
export function rollRunCards(game, n = 3) {
  const skills = rollSkillCards(game);
  if (skills.length) return skills;
  const all = available(game), out = [];
  while (all.length && out.length < n) out.push(game.takeChoice(all));
  return out;
}
/** 換成一張不在手上的卡（單張重抽、放逐後補位）；沒有就傳回 null。 */
export function spareRunCard(game, hand = []) {
  const all = available(game, hand);
  return all.length ? game.takeChoice(all) : null;
}
export function takeRunCard(game, card) {
  const key = card.id.slice(PREFIX.length), state = stateOf(game);
  if (!usesRunCards(game) || !cardOf(game, key)) return;
  state.ranks.set(key, Math.min(MAX_RANK, (state.ranks.get(key) ?? 0) + 1));
  rebuild(game, state);
  game.recomputeStats();
}

// ───── 存檔：重新整理後接著打 ─────
export function captureRunCards(game) {
  const state = memory.get(game) ?? fresh(), owed = owedSkills(game), path = savedPath(game);
  return state.ranks.size || state.kills || owed || path.path || path.run ? { battleCards: { ranks: Object.fromEntries(state.ranks), kills: state.kills, bosses: state.bosses, ...owed ? { owed } : {}, ...path } } : {};
}
export function restoreRunCards(game, saved) {
  if (!saved || typeof saved !== "object" || !usesRunCards(game)) return;
  const state = fresh(), pool = new Set(poolOf(game)), whole = n => Number.isInteger(n) && n > 0 ? n : 0;
  setOwed(game, Math.min(99, whole(saved.owed)));
  for (const [key, rank] of Object.entries(saved.ranks ?? {})) if (pool.has(key) && whole(rank)) state.ranks.set(key, Math.min(MAX_RANK, rank));
  state.kills = whole(saved.kills); state.bosses = whole(saved.bosses);
  memory.set(game, state);
  rebuild(game, state);
  game.recomputeStats();
}

// ───── 畫面 ─────
function lineOf(game, key, rank) {
  const card = cardOf(game, key), v = card.v[rank - 1];
  return card.line ? say(...card.line(v)) : describeRule(card.rule(v, attacks(game)[0]), kit.text, id => nameOf(game, id));
}
const iconOf = card => kit.icon(kit.skills[card.icon]?.icon) ?? "";
export function runCardView(game, card) {
  const key = card.id.slice(PREFIX.length), info = cardOf(game, key), lines = [lineOf(game, key, card.rank)];
  if (card.rank > 1) lines.push(`<small>${say("目前：", "Now: ")}${lineOf(game, key, card.rank - 1)}</small>`);
  return { icon: iconOf(info), badge: say(`第 ${card.rank} 階`, `Rank ${ROMAN[card.rank]}`), name: say(info.zh, info.en), sub: say("只在這一場有效", "This run only"), lines };
}
/** 戰鬥畫面多一格，點了看這一場拿到的戰場卡。 */
export const RUN_CARD_SLOT = "battle-cards";
export function runCardSlot(game) {
  if (!usesRunCards(game)) return "";
  const total = [...runCardRanks(game).values()].reduce((a, b) => a + b, 0);
  return total ? `<div class="run-slot r4" data-item="${RUN_CARD_SLOT}"><img src="${iconOf(COMMON.tally)}" alt=""><span class="lvl">${total}</span></div>` : "";
}
export const runCardSig = game => [...runCardRanks(game)].join("|");
export function runCardTip(game) {
  const { ranks } = stateOf(game), rows = [...ranks].map(([key, rank]) => { const card = cardOf(game, key); return `<li><b>${say(card.zh, card.en)} ${ROMAN[rank]}</b> ${lineOf(game, key, rank)}</li>`; });
  return rows.length ? `<div class="st-head"><img src="${iconOf(COMMON.tally)}"><div><b>${say("戰場卡", "Battle cards")}</b><small>${say("只在這一場有效", "This run only")}</small></div></div><ul class="st-hist st-item">${rows.join("")}</ul>` : "";
}

// ───── 戰鬥中 ─────
const active = game => { const state = memory.get(game); return state && usesRunCards(game) ? state : null; };
const PART = "Carta";
export function installRunCards(listeners, parts) {
  kit = parts;
  installRunJobs(parts);
  const { ring } = parts;
  const due = (game, state, key, seconds) => { if (game.time < (state.next[key] ?? 0)) return false; state.next[key] = game.time + seconds; return true; };

  listeners.kill.push((game, enemy) => {
    if (!usesRunCards(game)) return;
    const state = stateOf(game);
    state.kills++;
    if (enemy.def?.boss) state.bosses++;
    if (state.ranks.has("frenzy")) {
      state.recent = [...state.recent.filter(t => t > game.time - 3), game.time];
      if (state.recent.length >= 8) { state.frenzy = game.time + 5; state.recent = []; }
    }
    if (state.ranks.has("harvest") && state.kills % 30 === 0) game.healPlayer(game.stats.maxHp * value(state, "harvest"));
    const blast = value(state, "blast") * enemy.maxHp;
    // 爆炸擊倒的敵人也會再爆，間隔拉開才不會一瞬間清光整張圖。
    if (blast > 0 && due(game, state, "blast", .15)) {
      const near = game.enemiesInRadius(enemy.x, enemy.y, 130).filter(e => e !== enemy && !e.dead);
      ring?.(game, { x: enemy.x, y: enemy.y }, 130, 0xffb070, 320);
      if (near.length) game.schedule(.08, () => { for (const e of near) if (!e.dead) game.damageEnemy(e, blast, { src: attacks(game)[0], part: PART, final: true }); });
    }
  });
  listeners.damageMult.push((game, enemy, hit) => {
    const state = active(game);
    if (!state?.ranks.size || hit.final) return 1;
    let x = 1 + Math.min(6, Math.floor(state.kills / 50)) * value(state, "snowball") + state.bosses * value(state, "slayer");
    if (state.frenzy > game.time) x += value(state, "frenzy");
    if (enemy.hp >= enemy.maxHp) x += value(state, "opener");
    if (game.hp < game.stats.maxHp / 2) x += value(state, "rage");
    return x;
  });
  listeners.hit.push((game, enemy, dealt, hit) => {
    const state = active(game), line = state && value(state, "execute");
    if (!line || !(dealt > 0) || enemy.def?.boss || enemy.hp <= 0 || enemy.hp >= enemy.maxHp * line || hit.part === PART) return;
    game.schedule(.02, () => { if (!enemy.dead) game.damageEnemy(enemy, enemy.maxHp * line + 1, { src: hit.src, part: PART, final: true }); });
  });
  listeners.tick.push(game => {
    const state = active(game), every = state && value(state, "gravity");
    if (!every || game.time < (state.next.gravity ?? 0)) return;
    const { x, y } = game.player;
    if (game.enemiesInRadius(x, y, 380).filter(e => !e.dead && !e.def?.boss).length < 4) return;
    state.next.gravity = game.time + every;
    const target = game.nearestEnemy(380) ?? game.player;
    game.vortexPull(target.x, target.y, 300, .8);
    ring?.(game, { x: target.x, y: target.y }, 210, 0xc9b6ff, 420);
  });
  listeners.hurt.push((game, damage) => {
    const state = active(game);
    if (!state?.ranks.size || !(damage > 0)) return damage;
    if (state.ranks.has("ward") && due(game, state, "ward", value(state, "ward"))) { ring?.(game, game.player, 60, 0x9fd8ff, 320); return 0; }
    if (damage >= game.hp && state.ranks.has("guts") && due(game, state, "guts", 120)) {
      game.hp = Math.max(game.hp, game.stats.maxHp * value(state, "guts"));
      ring?.(game, game.player, 110, 0xffe08a, 600);
      return 0;
    }
    return damage;
  });
}
