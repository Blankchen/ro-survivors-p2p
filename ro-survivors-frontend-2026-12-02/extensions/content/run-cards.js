// 戰場卡：場內升級的關鍵選擇，各階段職業都有。招式、星盤、裝備都在場外配好，場內只挑「什麼情況下變強」，打完就消失。
// 三種卡：風格卡（和天賦星盤、套卡同一套效果，見 tree/styles.js）、條件卡（站位、血量、擊倒數、屬性…）、保命卡。都不綁特定招式。
// 和自己的配裝對得上（星盤主要分支、套卡、MVP 卡、最高的素質、招式屬性）的卡一次升 2 階，也比較常出現。純邏輯與掛鉤，不匯入主程式。
import { pickLevelCard } from "./run-skills.js";
import { keyChoices, lockedSkills, ownSkills, restoreLocks } from "./run-jobs.js";
import { runPerk } from "./run-perks.js";
import { give, linesOf, STYLES, TAGS } from "./tree/styles.js";
import { partNotes } from "./overflow.js";

export const MAX_RANK = 3;
/** 停下來挑卡的等級：前 3 分鐘（大約 16 級）最密，主王前一共 10 次；之後每 8 級一次。 */
export const PICKS = Object.freeze([2, 3, 5, 8, 11, 14, 17, 20, 24, 28]), EVERY = 8;
/** 這幾級挑的是新招式，其他是戰場卡；三轉的最後一招大約在第 6 分鐘學會。跳過沒學的，之後每次都再給。 */
export const LEARN = Object.freeze([2, 5, 11, 17, 24]);
export const isPick = level => PICKS.includes(level) || level > PICKS.at(-1) && (level - PICKS.at(-1)) % EVERY === 0;

const PREFIX = "battle:", ROMAN = ["", "I", "II", "III"];
const pct = v => `${Math.round(v * 100)}%`;
export { keyChoices };
export const isRunCard = card => typeof card?.id === "string" && card.id.startsWith(PREFIX);
const more = (zh, en) => v => [`${zh}，傷害 +${pct(v)}。`, `${pct(v)} more damage ${en}.`];

// 條件卡與保命卡：v 是三階的數值；tags、stat 是和哪種風格、哪項素質搭配；guard 是保命卡。效果在最下面的掛鉤。
const CARDS = {
  snowball: { icon: "fury", zh: "越戰越勇", en: "Snowball", v: [.06, .09, .13], tags: ["summon", "area"], stat: "str", line: v => [`每擊倒 50 隻，這一場的傷害 +${pct(v)}，最多 +${pct(v * 6)}。`, `Every 50 kills add ${pct(v)} damage for this run, up to ${pct(v * 6)}.`] },
  slayer: { icon: "provoke", zh: "弒王者", en: "Kingslayer", v: [.12, .18, .25], tags: ["crit"], stat: "luk", line: v => [`每擊倒一名首領，這一場的傷害 +${pct(v)}。`, `Every boss slain adds ${pct(v)} damage for this run.`] },
  frenzy: { icon: "crazy_uproar", zh: "殺戮狂熱", en: "Frenzy", v: [.25, .4, .6], tags: ["area", "double"], stat: "agi", line: v => [`3 秒內擊倒 8 隻，接下來 5 秒傷害 +${pct(v)}。`, `8 kills within 3 s grant ${pct(v)} damage for 5 s.`] },
  opener: { icon: "sonic_blow", zh: "先發制人", en: "First Strike", v: [.8, 1.2, 1.7], tags: ["crit"], stat: "dex", line: more("對 HP 全滿的敵人", "to enemies at full HP") },
  rage: { icon: "endure", zh: "背水一戰", en: "Last Resort", v: [.4, .65, .9], tags: ["counter"], stat: "str", line: more("自己的 HP 低於一半時", "while you are below half HP") },
  vigor: { icon: "blessing", zh: "氣勢如虹", en: "In Full Vigor", v: [.2, .32, .45], tags: ["cast", "freeze"], stat: "vit", line: more("自己的 HP 在九成以上時", "while you are above 90% HP") },
  runner: { icon: "mirror_image", zh: "疾風步", en: "On the Move", v: [.22, .35, .5], tags: ["double"], stat: "agi", line: more("連續移動 1 秒以上時", "after moving for 1 s") },
  still: { icon: "sight", zh: "穩如泰山", en: "Stand Firm", v: [.3, .48, .7], tags: ["cast", "summon"], stat: "int", line: more("站定不動 1 秒以上時", "after standing still for 1 s") },
  close: { icon: "bash", zh: "短兵相接", en: "Close Quarters", v: [.25, .4, .58], tags: ["counter", "stun"], stat: "str", line: more("對身邊的敵人", "to enemies close to you") },
  far: { icon: "soul_strike", zh: "百步穿楊", en: "Long Shot", v: [.25, .4, .58], tags: ["double", "crit"], stat: "dex", line: more("對遠處的敵人", "to distant enemies") },
  flawless: { icon: "safety_wall", zh: "毫髮無傷", en: "Untouched", v: [.05, .08, .12], tags: ["cast", "freeze"], stat: "agi", line: v => [`每 4 秒沒受傷，傷害 +${pct(v)}，最多 +${pct(v * 5)}；受傷就歸零。`, `Every 4 s without being hurt adds ${pct(v)} damage, up to ${pct(v * 5)}. Being hurt resets it.`] },
  revenge: { icon: "auto_counter", zh: "以牙還牙", en: "Payback", v: [.3, .48, .7], tags: ["counter"], stat: "vit", line: more("受傷後 4 秒內", "for 4 s after being hurt") },
  brittle: { icon: "envenom", zh: "趁虛而入", en: "Exploit Weakness", v: [.25, .4, .58], tags: ["dot", "stun", "freeze"], stat: "luk", line: more("對暈眩、凍結、中毒、燃燒或流血的敵人", "to stunned, frozen, poisoned, burning or bleeding enemies") },
  element: { icon: "magnum", zh: "屬性相剋", en: "Elemental Edge", v: [.3, .48, .7], element: true, line: v => [`對怕你招式屬性的敵人，傷害 +${pct(v)}；會抵抗的敵人 +${pct(v / 2)}。`, `${pct(v)} more damage to enemies weak to your element, ${pct(v / 2)} to those that resist it.`] },
  blast: { icon: "demonstration", zh: "屍爆", en: "Corpse Blast", v: [.15, .22, .3], tags: ["area", "dot"], stat: "int", line: v => [`擊倒的敵人會爆炸，對周圍造成牠最大 HP ${pct(v)} 的傷害。`, `Slain enemies explode for ${pct(v)} of their max HP.`] },
  execute: { icon: "back_stab", zh: "斬殺", en: "Execute", v: [.15, .22, .3], tags: ["dot", "crit"], stat: "luk", line: v => [`打到 HP 低於 ${pct(v)} 的敵人直接擊倒（首領除外）。`, `Hits finish off enemies below ${pct(v)} HP (bosses excepted).`] },
  gravity: { guard: true, icon: "napalm", zh: "引力漩渦", en: "Gravity Well", v: [10, 8, 6], tags: ["area", "freeze"], stat: "int", line: v => [`每 ${v} 秒把附近的敵人拉成一團（首領除外）。`, `Drags nearby enemies together every ${v} s (bosses excepted).`] },
  harvest: { guard: true, icon: "heal", zh: "收割生命", en: "Harvest", v: [.05, .08, .12], tags: ["dot", "summon"], stat: "str", line: v => [`每擊倒 30 隻，回復 ${pct(v)} HP。`, `Every 30 kills heal ${pct(v)} HP.`] },
  ward: { guard: true, icon: "safety_wall", zh: "守護之壁", en: "Ward", v: [20, 14, 9], tags: ["cast"], stat: "dex", line: v => [`每 ${v} 秒擋下一次傷害。`, `Blocks one hit every ${v} s.`] },
  evade: { guard: true, icon: "cloaking", zh: "身輕如燕", en: "Light Feet", v: [.15, .23, .32], tags: ["double", "crit"], stat: "agi", line: v => [`移動中受到的傷害 −${pct(v)}。`, `You take ${pct(v)} less damage while moving.`] },
  guts: { guard: true, icon: "kaizel", zh: "絕境重生", en: "Second Wind", v: [.4, .7, 1], tags: ["counter", "stun"], stat: "vit", line: v => [`受到致命傷時不會倒下，HP 回到 ${pct(v)}（120 秒一次）。`, `A fatal hit leaves you at ${pct(v)} HP instead (every 120 s).`] },
};
// 風格卡：每一階多給天賦星盤上那條分支的一段，已經點了就疊上去。
const STYLE = "style/", styleOf = key => key.startsWith(STYLE) ? key.slice(STYLE.length) : null;
const stepsOf = tag => { const { set, a, b, k } = STYLES[tag]; return [merge([set[2], a]), b, k]; };
function merge(parts) {
  const out = { stats: {}, fx: {} };
  for (const part of parts) for (const side of ["stats", "fx"]) for (const [key, v] of Object.entries(part[side])) out[side][key] = (out[side][key] ?? 0) + v;
  return out;
}
// 契約：場內事件的祭壇才拿得到，有得有失，每種一場一次，不會出現在升級裡。give 是能力的增減，其餘效果在掛鉤。
const PACT = "pact/", pactOf = key => key.startsWith(PACT) ? key.slice(PACT.length) : null;
const PACTS = {
  glass: { icon: "sonic_blow", zh: "玻璃之刃", en: "Glass Blade", give: { stats: { maxHpPct: -.35 }, fx: { power: .4 } } },
  blood: { icon: "heal", zh: "嗜血", en: "Bloodthirst", give: { stats: {}, fx: { taken: .2 } }, line: ["每擊倒 10 隻回復 4% HP。", "Every 10 kills heal 4% HP."] },
  greed: { icon: "zeny_rain", zh: "貪婪", en: "Greed", give: { stats: {}, fx: { taken: .15 } }, line: ["之後每完成一個事件，多拿一個寶箱。", "Every finished event gives one more chest."] },
  rush: { icon: "mirror_image", zh: "停不下來", en: "Restless", give: { stats: { haste: .2 }, fx: {} }, line: ["移動中傷害 +25%，站定 1 秒以上傷害 −35%。", "+25% damage while moving, −35% after standing still for 1 s."] },
  giant: { icon: "magnum", zh: "巨人", en: "Giant", give: { stats: { areaMult: .25, maxHpPct: .25 }, fx: { slow: .12 } } },
  gamble: { icon: "fury", zh: "賭徒", en: "Gambler", give: { stats: {}, fx: {} }, line: ["每一下的傷害在 30%～200% 之間亂跳。", "Every hit deals anywhere from 30% to 200% damage."] },
  leave: { icon: "blessing", zh: "離開祭壇", en: "Walk away", give: { stats: {}, fx: {} }, line: ["不立契約，回復 30% HP。", "No pact. Heal 30% HP."] },
};
const KEYS = [...TAGS.map(tag => STYLE + tag), ...Object.keys(CARDS)];
const infoOf = key => { if (pactOf(key)) return PACTS[pactOf(key)]; const tag = styleOf(key); return tag ? { icon: STYLES[tag].icon, zh: `${STYLES[tag].zh}之道`, en: `Way of ${STYLES[tag].en}`, tags: [tag] } : CARDS[key]; };
const known = key => KEYS.includes(key) || Object.hasOwn(PACTS, pactOf(key) ?? "") && pactOf(key) !== "leave";
export const isPactCard = card => isRunCard(card) && card.id.startsWith(PREFIX + PACT);
export const hasPact = (game, key) => memory.get(game)?.ranks.has(PACT + key) === true;

let kit = null;
const say = (zh, en) => kit ? kit.text(en, zh) : zh;
const attacks = game => ownSkills(game).filter(id => kit.skills[id]?.create && !["buff", "orbit"].includes(kit.skills[id].type));

// ───── 和配裝的搭配 ─────
const STATS = ["str", "agi", "vit", "int", "dex", "luk"], ELEMENTS = { water: ["水", "Water"], earth: ["地", "Earth"], fire: ["火", "Fire"], wind: ["風", "Wind"], poison: ["毒", "Poison"], holy: ["聖", "Holy"], shadow: ["暗", "Shadow"], ghost: ["念", "Ghost"], undead: ["不死", "Undead"] };
/** 最投入的兩種風格：星盤分支點幾顆、套卡湊幾張、MVP 卡算 3；再加最高的素質與招式的屬性。 */
export function leaning(game) {
  const { ext = {}, ...stats } = game.stats ?? {}, { arms = {}, cardTags = {} } = ext, { sets = {}, mvp = [] } = cardTags;
  const weight = tag => (arms[tag] ?? 0) + (sets[tag] ?? 0) + 3 * mvp.filter(own => own === tag).length;
  const tags = TAGS.filter(tag => weight(tag) >= 2).sort((a, b) => weight(b) - weight(a)).slice(0, 2), stat = [...STATS].sort((a, b) => (stats[b] ?? 0) - (stats[a] ?? 0))[0];
  const element = attacks(game).map(id => game.hitElem?.get(id)).find(e => ELEMENTS[e]);
  return { tags, stat: stats[stat] >= 30 ? stat : null, element, from: tag => [arms[tag] && say(`星盤 ${arms[tag]} 顆`, `${arms[tag]} stars`), sets[tag] && say(`套卡 ${sets[tag]} 張`, `${sets[tag]}-card set`), mvp.includes(tag) && say("MVP 卡", "MVP card")].filter(Boolean).join(say("、", ", ")) };
}
/** 搭配的理由，沒有就是空字串。 */
function matchOf(game, key, lean = leaning(game)) {
  const { tags = [], stat, element } = infoOf(key), tag = lean.tags.find(t => tags.includes(t));
  if (tag) return `${say(STYLES[tag].zh, STYLES[tag].en)}${say("（", " (")}${lean.from(tag)}${say("）", ")")}`;
  if (element && lean.element) return say(`${ELEMENTS[lean.element][0]}屬性招式`, `${ELEMENTS[lean.element][1]} skills`);
  return stat && stat === lean.stat ? say(`${stat.toUpperCase()} 最高`, `highest ${stat.toUpperCase()}`) : "";
}

// ───── 這一場的狀態 ─────
const memory = new WeakMap();
const fresh = () => ({ ranks: new Map(), kills: 0, bosses: 0, recent: [], frenzy: -1, hurt: -9, since: null, moved: 0, pact: false, next: {}, learn: 0 });
const stateOf = game => { if (!memory.has(game)) memory.set(game, fresh()); return memory.get(game); };
const value = (state, key) => { const rank = state.ranks.get(key); return rank ? CARDS[key].v[rank - 1] : 0; };
export const runCardRanks = game => memory.get(game)?.ranks ?? new Map();
/** 每次重算能力時把風格卡疊上去。 */
export function applyRunCards(game, stats) {
  const state = memory.get(game);
  if (!state?.ranks.size || !keyChoices(game)) return;
  for (const [key, rank] of state.ranks) if (pactOf(key)) give(stats, PACTS[pactOf(key)].give); else if (styleOf(key)) for (const part of stepsOf(styleOf(key)).slice(0, rank)) give(stats, part);
}

// ───── 升級 ─────
/** 升了 n 級：不是挑卡的那幾級直接給一個數值強化，不停下來。 */
export function growLevels(game, n, random) {
  if (!keyChoices(game)) return;
  for (let level = game.level - n + 1; level <= game.level; level++) {
    if (isPick(level) && lockedSkills(game).length && (LEARN.includes(level) || level > LEARN.at(-1))) stateOf(game).learn++;
    if (isPick(level) || game.pendingLevelUps <= 0) continue;
    game.pendingLevelUps--;
    const all = game.upgradeChoices(), cards = [];
    while (all.length && cards.length < 3) cards.push(game.takeChoice(all));
    if (cards.length) game.applyCard(pickLevelCard(cards, new Set(), random));
  }
}
const GROUPS = [["風格", "Style"], ["條件", "Condition"], ["保命", "Guard"]];
const groupOf = key => styleOf(key) ? 0 : CARDS[key].guard ? 2 : 1;
function cardFor(game, key, lean) {
  const now = stateOf(game).ranks.get(key) ?? 0, match = matchOf(game, key, lean);
  return { id: PREFIX + key, rank: Math.min(MAX_RANK, now + (match ? 2 : 1)), isNew: false, rarity: match ? 3 : 1 };
}
const available = (game, skip = []) => {
  if (!attacks(game).length) return [];
  const { ranks } = stateOf(game), lean = leaning(game);
  return KEYS.filter(key => (ranks.get(key) ?? 0) < MAX_RANK && !game.banished.has(PREFIX + key) && !skip.some(card => card.id === PREFIX + key)).map(key => cardFor(game, key, lean));
};
/** 對得上配裝的機率是其他卡的三倍。 */
const draw = (game, list) => game.takeChoice(list.flatMap(card => card.rarity === 3 ? [card, card, card] : [card]));
/** 場內事件送的：多挑一張戰場卡，或跳出契約。等這一步算完才停下來。 */
export function offerCard(game, n = 1) {
  game.pendingLevelUps += n;
  game.schedule(.05, () => game.openLevelUp());
}
export function offerPact(game) { stateOf(game).pact = true; offerCard(game); }
/** 代價由小到大，自動選契約時照這個順序。 */
export const MILD_PACTS = Object.freeze(["giant", "gamble", "greed", "rush", "blood", "glass"]);
/** 自動選契約：mode 1 一律離開、2 挑代價小的；其他傳回 null，由玩家自己選。 */
export function autoPact(hand, mode) {
  const find = key => hand.find(card => card.id === `${PREFIX}${PACT}${key}`);
  return mode === 1 ? find("leave") ?? null : mode === 2 ? MILD_PACTS.map(find).find(Boolean) ?? find("leave") ?? null : null;
}
/** 輪到學新招時，手上先給兩招（下一招與隨機一招），剩下一張是戰場卡；自動選卡會學下一招。 */
function unlockCards(game) {
  if (!(stateOf(game).learn > 0)) return [];
  const left = [...lockedSkills(game)].map((id, i) => ({ id, rank: 1, isNew: true, rarity: i ? 0 : 1, power: 1 }));
  return left.length > 1 ? [left.shift(), game.takeChoice(left)] : left;
}
/** 三張各給一種方向：風格、條件、保命，至少一張對得上自己的配裝。 */
export function rollRunCards(game, n = 3) {
  if (stateOf(game).pact) { // 兩張契約（事蹟可多一張）加上不立約
    const left = Object.keys(PACTS).filter(key => key !== "leave" && !hasPact(game, key)).map(key => ({ id: PREFIX + PACT + key, rank: 1, isNew: false, rarity: 2 })), out = [];
    while (left.length && out.length < 2 + runPerk(game, "altar")) { const card = game.takeChoice([...left]); left.splice(left.findIndex(row => row.id === card.id), 1); out.push(card); }
    return [...out, { id: `${PREFIX}${PACT}leave`, rank: 1, isNew: false, rarity: 0 }];
  }
  const learn = unlockCards(game), room = n - learn.length;
  const all = available(game), out = [], take = list => { const card = draw(game, list); all.splice(all.indexOf(card), 1); out.push(card); };
  const of = group => all.filter(card => groupOf(card.id.slice(PREFIX.length)) === group);
  for (let group = 0; group < GROUPS.length && out.length < room; group++) if (of(group).length) take(of(group));
  const fits = all.filter(card => card.rarity === 3);
  if (out.length && fits.length && !out.some(card => card.rarity === 3)) { const same = fits.filter(card => groupOf(card.id.slice(PREFIX.length)) === 0); out.shift(); take(same.length ? same : fits); out.unshift(out.pop()); }
  while (all.length && out.length < room) take(all);
  return [...learn, ...out];
}
/** 換成一張不在手上的卡（單張重抽、放逐後補位）；沒有就傳回 null。 */
export function spareRunCard(game, hand = []) {
  const all = available(game, hand);
  return all.length ? draw(game, all) : null;
}
/** 這次學新招的機會用掉了。 */
export function usedLearn(game) { const state = memory.get(game); if (state?.learn > 0) state.learn--; }
export function takeRunCard(game, card) {
  const key = card.id.slice(PREFIX.length);
  if (!keyChoices(game)) return;
  if (!pactOf(key)) usedLearn(game);
  if (pactOf(key)) stateOf(game).pact = false;
  if (key === `${PACT}leave`) return void game.healPlayer(game.stats.maxHp * .3);
  if (!known(key)) return;
  if (pactOf(key)) { stateOf(game).ranks.set(key, 1); return void game.recomputeStats(); }
  stateOf(game).ranks.set(key, cardFor(game, key).rank);
  stateOf(game).since ??= game.time;
  game.recomputeStats();
}

// ───── 存檔：重新整理後接著打 ─────
export function captureRunCards(game) {
  const state = memory.get(game) ?? fresh();
  const locked = lockedSkills(game);
  return state.ranks.size || state.kills || state.pact || locked.length ? { battleCards: { ...locked.length ? { locked, learn: state.learn } : {}, ...state.pact ? { pact: true } : {}, ranks: Object.fromEntries(state.ranks), kills: state.kills, bosses: state.bosses } } : {};
}
export function restoreRunCards(game, saved) {
  if (!keyChoices(game)) return;
  // 沒有這一欄：改版前剛開場就存的進度，或全部學完又還沒拿卡，都算已經解鎖。
  if (!saved || typeof saved !== "object") return restoreLocks(game);
  const state = fresh(), whole = n => Number.isInteger(n) && n > 0 ? n : 0;
  restoreLocks(game, saved.locked);
  // 改版前欠的選招不用選了；那時跟招式綁在一起的卡，每一階換成一次重新挑卡。
  game.pendingLevelUps = Math.max(0, (game.pendingLevelUps ?? 0) - whole(saved.owed));
  for (const [key, rank] of Object.entries(saved.ranks ?? {})) if (!whole(rank)) continue; else if (known(key)) state.ranks.set(key, Math.min(MAX_RANK, rank)); else if (RETIRED.test(key)) game.pendingLevelUps += Math.min(MAX_RANK, rank);
  state.kills = whole(saved.kills); state.bosses = whole(saved.bosses); state.learn = lockedSkills(game).length ? whole(saved.learn) : 0; state.pact = saved.pact === true && game.pendingLevelUps > 0; state.since = game.time;
  memory.set(game, state);
  game.recomputeStats();
}
const RETIRED = /^(tally|roulette|chain|counter|(surge|link)\/\w+)$/;

// ───── 畫面 ─────
/** 從 from 階升到 rank 階拿到什麼。 */
const lineOf = (key, rank, from = 0) => pactOf(key) ? [PACTS[pactOf(key)].line && say(...PACTS[pactOf(key)].line), ...linesOf(PACTS[pactOf(key)].give, kit.text)].filter(Boolean).join(" ") : styleOf(key) ? linesOf(merge(stepsOf(styleOf(key)).slice(from, rank)), kit.text).join(" ") : say(...CARDS[key].line(CARDS[key].v[rank - 1]));
const iconOf = card => kit.icon(kit.skills[card.icon]?.icon) ?? "";
export function runCardView(game, card) {
  if (isPactCard(card)) { const key = card.id.slice(PREFIX.length); return { icon: iconOf(infoOf(key)), badge: say("這一場有效", "This run"), name: say(infoOf(key).zh, infoOf(key).en), sub: say("契約", "Pact"), lines: [lineOf(key, 1)] }; }
  const key = card.id.slice(PREFIX.length), info = infoOf(key), now = stateOf(game).ranks.get(key) ?? 0, match = matchOf(game, key), lines = [lineOf(key, card.rank, now)];
  if (styleOf(key) && game.stats) lines.push(...partNotes(game.stats, merge(stepsOf(styleOf(key)).slice(now, card.rank)), kit.text).map(line => `<small>${line}</small>`));
  if (now && !styleOf(key)) lines.push(`<small>${say("目前：", "Now: ")}${lineOf(key, now)}</small>`);
  if (match) lines.push(`<small>${say("搭配你的", "Fits your ")}${match}${card.rank - now > 1 ? say("，一次升 2 階", ": two ranks at once") : ""}</small>`);
  return { icon: iconOf(info), badge: now ? `${ROMAN[now]} → ${ROMAN[card.rank]}` : say(`第 ${card.rank} 階`, `Rank ${ROMAN[card.rank]}`), name: say(info.zh, info.en), sub: `${say(...GROUPS[groupOf(key)])}${match ? say("・搭配", " · Match") : ""}`, lines };
}
/** 戰鬥畫面多一格，點了看這一場拿到的戰場卡。 */
export const RUN_CARD_SLOT = "battle-cards";
const SLOT_ICON = { icon: "asura_strike" };
export function runCardSlot(game, extra = "") {
  if (!keyChoices(game)) return "";
  const total = [...runCardRanks(game).values()].reduce((a, b) => a + b, 0);
  return total || extra ? `<div class="run-slot r4" data-item="${RUN_CARD_SLOT}"><img src="${iconOf(SLOT_ICON)}" alt="">${total ? `<span class="lvl">${total}</span>` : ""}</div>` : "";
}
export const runCardSig = game => [...runCardRanks(game)].join("|");
/** extra 是場內事件的異象。 */
export function runCardTip(game, extra = "") {
  const rows = [extra, ...[...stateOf(game).ranks].map(([key, rank]) => `<li><b>${say(infoOf(key).zh, infoOf(key).en)}${pactOf(key) ? "" : ` ${ROMAN[rank]}`}</b> ${lineOf(key, rank)}</li>`)].filter(Boolean);
  return rows.length ? `<div class="st-head"><img src="${iconOf(SLOT_ICON)}"><div><b>${say("戰場卡", "Battle cards")}</b><small>${say("只在這一場有效", "This run only")}</small></div></div><ul class="st-hist st-item">${rows.join("")}</ul>` : "";
}

// ───── 戰鬥中 ─────
const active = game => { const state = memory.get(game); return state && keyChoices(game) ? state : null; };
const PART = "Carta", AILING = ["stunUntil", "shakenUntil", "freezeUntil", "chillUntil", "frostUntil", "poisonUntil", "burnUntil", "bleedUntil"];
export function installRunCards(listeners, parts) {
  kit = parts;
  const { ring } = parts;
  const due = (game, state, key, seconds) => { if (game.time < (state.next[key] ?? 0)) return false; state.next[key] = game.time + seconds; return true; };

  listeners.kill.push((game, enemy) => {
    if (!keyChoices(game)) return;
    const state = stateOf(game);
    state.kills++;
    if (enemy.def?.boss) state.bosses++;
    if (state.ranks.has("frenzy")) {
      state.recent = [...state.recent.filter(t => t > game.time - 3), game.time];
      if (state.recent.length >= 8) { state.frenzy = game.time + 5; state.recent = []; }
    }
    if (state.ranks.has("harvest") && state.kills % 30 === 0) game.healPlayer(game.stats.maxHp * value(state, "harvest"));
    if (state.ranks.has("pact/blood") && state.kills % 10 === 0) game.healPlayer(game.stats.maxHp * .04);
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
    if (game.hp >= game.stats.maxHp * .9) x += value(state, "vigor");
    if (state.moved >= 1) x += value(state, "runner");
    if (game.stillTime >= 1) x += value(state, "still");
    if (state.hurt > game.time - 4) x += value(state, "revenge");
    if (state.ranks.has("flawless")) x += value(state, "flawless") * Math.min(5, Math.floor((game.time - Math.max(state.hurt, state.since ?? 0)) / 4));
    if (state.ranks.has("close") || state.ranks.has("far")) { const d = Math.hypot(enemy.x - game.player.x, enemy.y - game.player.y); x += d < 160 ? value(state, "close") : d > 240 ? value(state, "far") : 0; }
    if (state.ranks.has("brittle") && AILING.some(key => enemy[key] > game.time)) x += value(state, "brittle");
    if (state.ranks.has("pact/rush")) x += state.moved > 0 ? .25 : game.stillTime >= 1 ? -.35 : 0;
    if (state.ranks.has("element")) { const edge = game.hitElementMult(hit.src, enemy.def.id); x += edge > 1 ? value(state, "element") : edge < 1 ? value(state, "element") / 2 : 0; }
    if (state.ranks.has("pact/gamble")) x *= .3 + 1.7 * (kit.random ?? Math.random)();
    return Math.max(.2, x);
  });
  listeners.hit.push((game, enemy, dealt, hit) => {
    const state = active(game), line = state && value(state, "execute");
    if (!line || !(dealt > 0) || enemy.def?.boss || enemy.hp <= 0 || enemy.hp >= enemy.maxHp * line || hit.part === PART) return;
    game.schedule(.02, () => { if (!enemy.dead) game.damageEnemy(enemy, enemy.maxHp * line + 1, { src: hit.src, part: PART, final: true }); });
  });
  listeners.tick.push((game, dt = 0) => {
    const state = active(game), every = state && value(state, "gravity");
    if (state) state.moved = game.stillTime > 0 ? 0 : state.moved + dt;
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
    if (state.moved > 0) damage *= 1 - value(state, "evade");
    if (state.ranks.has("ward") && due(game, state, "ward", value(state, "ward"))) { ring?.(game, game.player, 60, 0x9fd8ff, 320); return 0; }
    if (damage >= game.hp && state.ranks.has("guts") && due(game, state, "guts", 120)) {
      game.hp = Math.max(game.hp, game.stats.maxHp * value(state, "guts"));
      ring?.(game, game.player, 110, 0xffe08a, 600);
      return 0;
    }
    state.hurt = game.time;
    return damage;
  });
}
