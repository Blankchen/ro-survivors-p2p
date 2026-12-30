// 溢出轉傷害：暴擊率、雙重施放、穿透、不用等冷卻超過上限的部分換成傷害，配裝與場內強化滿了也不會白費。
// 傷害計算、角色頁、本局素質、戰場卡與寶箱的說明都讀這裡的同一組數字。純邏輯，不匯入主程式。
export const CAP = Object.freeze({ crit: 1, double: 1, pierce: .75, free: .6, guard: .6, flee: .5 });
/** 每超過 1 換成多少：crit 加在暴擊傷害上，其他乘在傷害上。crit 分兩段，溢出的前 50% 換得多，再多的換得少，堆滿暴擊的裝備才不會一路倍增。 */
export const RATE = Object.freeze({ crit: 3, critMore: 1, double: 1, pierce: .5, free: 1 });
export const CRIT_STEP = .5;
/** 對戰與公會戰減半。 */
export const VERSUS = .5;
const EPS = 1e-9;
export const extra = (kind, value) => { const over = (value ?? 0) - CAP[kind]; return over <= EPS ? 0 : kind === "crit" ? Math.min(over, CRIT_STEP) * RATE.crit + Math.max(0, over - CRIT_STEP) * RATE.critMore : over * RATE[kind]; };
const versus = game => game.pvp || game.guildWar ? VERSUS : 1;

/** 暴擊時多加的暴擊傷害。chance 是這一下自己的暴擊率，「必定暴擊」不算在內。 */
export const critExtra = (game, chance) => extra("crit", chance) * versus(game);
/** 不用等冷卻的實際機率。 */
export const freeChance = value => Math.min(CAP.free, value ?? 0);
/** 雙重施放、穿透、不用等冷卻溢出後的傷害倍率。weapon 是打出這一下的招式；「一定連放兩次」（+1）不算在內。同一刻的每一下都一樣，只算一次。 */
const last = new WeakMap();
export function overflowMult(game, weapon, attack) {
  if (!weapon) return 1;
  const { stats } = game, old = last.get(weapon);
  if (old?.stats === stats && old.time === game.time) return old.x;
  const mod = weapon.mod?.(game), free = attack && !(game.pvp || game.guildWar) ? extra("free", stats.ext.style?.castFree) : 0;
  const double = attack && !weapon.noRepeat ? extra("double", stats.doubleChance + (mod?.double ?? 0) % 1) : 0;
  const pierce = weapon.pierceChance && !weapon.piercesAll?.() ? extra("pierce", weapon.pierceChance(game, mod)) : 0;
  const x = 1 + (double + pierce) * versus(game) + free;
  last.set(weapon, { stats, time: game.time, x });
  return x;
}

/** 到了上限、再加也沒有用的場內能力。 */
export const isFull = (stats, kind) => (kind === "guard" ? stats.damageReduction : stats.flee) >= CAP[kind] - EPS;
const DEAD = { e_armor: "guard", e_dodge: "flee" };
/** 寶箱不再給沒有用的東西。 */
export const deadItems = stats => Object.keys(DEAD).filter(id => isFull(stats, DEAD[id]));
/** 只給減傷或閃避的被動招式，到上限就不再出現；另外還給 HP、移動速度的照舊。 */
const DEAD_SKILLS = { energy_coat: "guard", cicada: "flee" };
export const deadSkill = (stats, id) => !!DEAD_SKILLS[id] && isFull(stats, DEAD_SKILLS[id]);

const pct = v => `${Math.round(v * 100)}%`;
const GAIN = { crit: ["暴擊傷害", "critical damage"], double: ["傷害", "damage"], pierce: ["傷害", "damage"], free: ["傷害", "damage"] };
const NAME = { crit: ["暴擊率", "Critical chance"], double: ["雙重施放", "Double cast"], pierce: ["穿透", "Pierce"], free: ["不用等冷卻", "Instant recharge"] };
const ITEMS = { e_crit: "crit", b_double: "double" };
/** 數值還沒超過上限就是空字串，超過就寫「溢出 115% → 暴擊傷害 +575%」。 */
export function overflowText(kind, value, text) {
  const over = extra(kind, value);
  return over >= .005 ? text(`${pct(value - CAP[kind])} over → +${pct(over)} ${GAIN[kind][1]}`, `溢出 ${pct(value - CAP[kind])} → ${GAIN[kind][0]} +${pct(over)}`) : "";
}
/** 本局素質用的整行說明。pierce 是普攻實際的穿透率。 */
export const overflowRows = (stats, { pierce = stats.pierceChance, noCrit = false } = {}, text) => [["crit", noCrit ? 0 : stats.critChance], ["double", stats.doubleChance], ["pierce", pierce], ["free", stats.ext.style?.castFree]]
  .map(([kind, value]) => [kind, value, overflowText(kind, value, text)]).filter(row => row[2]).map(([kind, value, line]) => text(`${NAME[kind][1]} ${pct(value)} (${line})`, `${NAME[kind][0]} ${pct(value)}（${line}）`));
/** 再加 gain 之後，有多少是溢出換來的；全部都還有用就是空字串。 */
export function gainText(kind, now, gain, text) {
  const more = extra(kind, now + gain) - extra(kind, now);
  return gain > 0 && more >= .005 ? text(`${NAME[kind][1]} is capped: turns into +${pct(more)} ${GAIN[kind][1]}.`, `${NAME[kind][0]}已滿，轉成${GAIN[kind][0]} +${pct(more)}。`) : "";
}
export const itemGainText = (stats, item, gain, text) => ITEMS[item] ? gainText(ITEMS[item], ITEMS[item] === "crit" ? stats.critChance : stats.doubleChance, gain, text) : "";
/** 加暴擊率或雙重施放的被動招式，每 1 級給多少。 */
const SKILLS = { owls_eye: ["crit", .04], mild_wind: ["crit", .02], single_action: ["crit", .03], double_attack: ["double", .05], chain_action: ["double", .05] };
export const skillGainText = (stats, id, power, text) => SKILLS[id] ? gainText(SKILLS[id][0], SKILLS[id][0] === "crit" ? stats.critChance : stats.doubleChance, SKILLS[id][1] * (power ?? 1), text) : "";
/** 一張風格卡這一階給的能力裡，哪些會變成溢出、哪些已經沒有用。 */
export function partNotes(stats, { stats: gain, fx }, text) {
  const full = [["damageReduction", "guard", "減傷", "Damage reduction"], ["flee", "flee", "閃避", "Dodge"]].filter(([key, kind]) => gain[key] > 0 && isFull(stats, kind)).map(([, , zh, en]) => text(`${en} is already at its cap.`, `${zh}已到上限，這部分不會再增加。`));
  return [gainText("crit", stats.critChance, gain.critChance ?? 0, text), gainText("double", stats.doubleChance, gain.doubleChance ?? 0, text), gainText("free", stats.ext?.style?.castFree ?? 0, fx.castFree ?? 0, text), ...full].filter(Boolean);
}
/** 主程式的畫面（素質、寶箱、招式強化）用的是「爆擊」「雙重詠唱」，在那些地方跟著用同樣的詞。 */
export const pageWords = text => (en, zh) => text(en, zh.replaceAll("暴擊率", "爆擊").replaceAll("暴擊", "爆擊").replaceAll("雙重施放", "雙重詠唱"));
