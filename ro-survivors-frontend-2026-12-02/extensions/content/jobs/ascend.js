// 三轉昇華：每個三轉職業 4 個大點，最多選 2 個，用自己的招式組成新的打法。存在 thirdJob.ascend = [key…]，隨時免費更換。
// 每個昇華由幾種規則組成，說明文字也由規則產生，所以文字和實際效果一定一致。
// 規則：
//   ["after", 招式, 追加招式, 威力]          施放後免費追加
//   ["every", 秒, 招式, 威力]                每隔幾秒自動施放
//   ["hurt", 秒, 招式, 威力]                 受到傷害時反擊，秒是最短間隔
//   ["kill", 秒, 招式 | null, 追加招式, 威力] 擊倒敵人時追加；null 表示任何攻擊
//   ["basic", 機率, 招式, 威力]              普通攻擊命中時追加
//   ["spread", 招式, 數量, 比例]             命中後彈向其他敵人
//   ["expose", 招式, 比例, 秒]               命中的敵人受到你的傷害提高
//   ["skill", 招式, { 技能欄位 }]            直接改這招
//   ["stats", { 角色欄位 }]                  角色能力，負的是代價
// 以下目前只有流派（styles.js）在用：
//   ["nth", 招式, 次數, 追加招式, 威力]      每放幾次就免費追加
//   ["leech", 招式, 比例]                    造成傷害的一部分轉為 HP
//   ["cull", 招式, HP 比例, 加成]            對殘血敵人傷害提高
//   ["burst", 招式, 比例]                    擊倒的敵人爆炸
//   ["final", 招式, 種類]                    三轉天賦的終極效果，種類見 effects.js
import { thirdState, setAscend } from "./state.js";
import { PERK_LEVELS, styleGrowth } from "./styles.js";
import { EFFECT_KINDS } from "./effects.js";

export const ASCEND_LIMIT = 2, ASCEND_LEVELS = Object.freeze([20, 50]);
export const ASCENDANCIES = Object.freeze({
  rune_knight: [
    ["runes", "符文連鎖", "Chained Runes", ["spread", "ignition_break", 2, .25]],
    ["dragon", "龍騎共鳴", "Dragon Resonance", ["after", "dragon_howling", "dragon_breath", .7]],
    ["giant", "狂戰符文", "Berserker Rune", ["every", 12, "giant_growth", 1], ["stats", { damageReduction: -.06 }]],
    ["spears", "槍風合一", "Spear and Wind", ["after", "hundred_spear", "wind_cutter", .4]]],
  royal_guard: [
    ["wrath", "聖光反擊", "Holy Retaliation", ["hurt", 2.5, "genesis_ray", .6]],
    ["wall", "移動城牆", "Walking Wall", ["skill", "shield_press", { count: 1 }], ["stats", { damageReduction: .08, speedMult: -.08 }]],
    ["lance", "破陣聖矛", "Breaching Lance", ["after", "cannon_spear", "earth_drive", .5]],
    ["majesty", "不滅威望", "Undying Prestige", ["every", 14, "prestige", 1]]],
  warlock: [
    ["meteors", "彗星雨", "Comet Shower", ["skill", "comet", { count: 2 }]],
    ["overload", "元素過載", "Elemental Overload", ["after", "tetra_vortex", "crimson_rock", .9]],
    ["winter", "極寒領域", "Deep Winter", ["every", 7, "jack_frost", 1]],
    ["magma", "熔岩連鎖", "Chained Magma", ["spread", "crimson_rock", 2, .4]]],
  sorcerer: [
    ["twins", "雙生精靈", "Twin Spirits", ["skill", "elemental_spirit", { count: 1 }], ["stats", { maxHpPct: -.08 }]],
    ["storm", "真空雷矛", "Vacuum Lance", ["after", "vacuum_extreme", "varetyr_spear", .9]],
    ["diamond", "鑽石風暴", "Diamond Storm", ["skill", "diamond_dust", { area: .3, cd: .25 }]],
    ["mind", "念力護體", "Psychic Guard", ["hurt", 5, "psychic_wave", .5]]],
  guillotine_cross: [
    ["cross", "十字連環", "Linked Crosses", ["after", "cross_impact", "cross_ripper_slasher", .5]],
    ["mist", "劇毒之霧", "Living Miasma", ["every", 10, "poison_smoke", .7]],
    ["spin", "無盡迴旋", "Endless Rotation", ["skill", "rolling_cutter", { cd: .5, dmg: -.1 }]],
    ["claw", "死亡烙印", "Death Brand", ["expose", "dark_claw", .2, 6]]],
  shadow_chaser: [
    ["trick", "三角跳彈", "Ricochet", ["spread", "triangle_shot", 2, .4]],
    ["ball", "假面舞會", "Masked Ball", ["after", "masquerade", "fatal_menace", .7]],
    ["dodge", "致命反擊", "Lethal Riposte", ["hurt", 2.5, "fatal_menace", .6]],
    ["bombs", "連環爆彈", "Serial Bombs", ["kill", 2.5, null, "feint_bomb", .5]]],
  arch_bishop: [
    ["verdict", "審判連鎖", "Chained Verdict", ["spread", "judex", 2, .4]],
    ["hymn", "聖歌審判", "Hymn of Judgment", ["after", "adoramus", "judex", .6]],
    ["grove", "常駐聖樹", "Evergreen", ["every", 14, "epiclesis", 1]],
    ["martyr", "殉道者", "Martyr", ["hurt", 3, "adoramus", .5]]],
  sura: [
    ["web", "天羅連打", "Endless Web", ["skill", "skynet_blow", { double: .5 }]],
    ["tiger", "龍虎相搏", "Dragon and Tiger", ["after", "raising_dragon", "tiger_cannon", 1]],
    ["roar", "獅吼反擊", "Answering Roar", ["hurt", 4, "howling_of_lion", 1]],
    ["spheres", "氣彈連爆", "Sphere Chain", ["spread", "rampage_blaster", 2, .35]]],
  ranger: [
    ["volley", "箭雨跳彈", "Skipping Volley", ["spread", "arrow_storm", 1, .3]],
    ["pack", "狼群之首", "Pack Leader", ["basic", .1, "warg_strike", .6]],
    ["traps", "陷阱大師", "Trap Master", ["after", "cluster_bomb", "electric_shocker", .7]],
    ["eagle", "鷹眼", "Eagle Eye", ["skill", "aimed_bolt", { cd: .3 }], ["stats", { critChance: .08, maxHpPct: -.06 }]]],
  minstrel: [
    ["rain", "雨中迴響", "Singing in the Rain", ["after", "severe_rainstorm", "great_echo", .6]],
    ["march", "永恆進行曲", "Endless March", ["every", 15, "windmill_rush", 1]],
    ["resonate", "共鳴擴散", "Spreading Resonance", ["spread", "reverberation", 2, .35]],
    ["dissonance", "刺耳弱音", "Dissonance", ["expose", "metallic_sound", .2, 6]]],
  mechanic: [
    ["barrage", "雙管臂砲", "Twin Cannon", ["skill", "arms_cannon", { count: 1, dmg: -.25 }]],
    ["turret", "永動砲台", "Perpetual Turret", ["every", 14, "silver_sniper", .7]],
    ["heat", "過熱裝甲", "Overheat", ["expose", "flame_launcher", .15, 5]],
    ["coolant", "緊急冷卻", "Emergency Coolant", ["hurt", 4, "cold_slower", 1]]],
  genetic: [
    ["seeds", "屍花播種", "Corpse Bloom", ["kill", 4, null, "hells_plant", .6]],
    ["spores", "酸蝕孢子", "Acid Spores", ["after", "acid_demonstration", "spore_explosion", .6]],
    ["carts", "推車連擊", "Cart Combo", ["after", "cart_tornado", "cart_cannon", .7]],
    ["melt", "強酸腐蝕", "Meltdown", ["expose", "acid_demonstration", .2, 6]]],
  star_emperor: [
    ["flare", "日珥擴散", "Solar Flare", ["spread", "prominence_kick", 2, .3]],
    ["nova", "閃光新星", "Flash Nova", ["after", "flash_kick", "nova_explosion", .5]],
    ["cosmos", "宇宙常駐", "Everlasting Cosmos", ["every", 16, "universe_stance", 1]],
    ["fall", "重力墜星", "Falling Stars", ["after", "gravity_control", "star_emperor_advent", .5]]],
  soul_reaper: [
    ["plague", "詛咒蔓延", "Plague", ["spread", "curse_explosion", 2, .35]],
    ["spirits", "艾斯連攜", "Esper Link", ["after", "espa", "eswhoo", .5]],
    ["harvest", "永續收割", "Eternal Harvest", ["every", 15, "soul_collect", 1]],
    ["death", "亡者爆裂", "Dead Rising", ["kill", 2.5, null, "curse_explosion", .5]]],
  kagerou: [
    ["shadow", "影分身斬", "Shadow Cross", ["after", "cross_slash", "shadow_warrior", .6]],
    ["petals", "雙風魔", "Twin Petals", ["skill", "swirling_petal", { count: 1, dmg: -.2 }]],
    ["powder", "連環火藥", "Chained Powder", ["spread", "kunai_explosion", 2, .4]],
    ["substitute", "空蟬反擊", "Cicada Counter", ["hurt", 2.5, "kunai_splash", .7]]],
  rebellion: [
    ["hunt", "獵殺指令", "Hunting Order", ["after", "crimson_marker", "dragon_tail", .6]],
    ["ricochet", "跳彈", "Ricochet", ["spread", "round_trip", 1, .35]],
    ["dance", "狂舞", "Wild Dance", ["skill", "fire_dance", { double: .4 }]],
    ["mines", "地雷連環", "Minefield", ["kill", 2.5, null, "howling_mine", .5]]],
  super_novice: [
    ["limit", "永遠的極限", "Beyond Limits", ["every", 12, "sn_limit_break", 1]],
    ["shock", "破格餘波", "Aftershock", ["spread", "sn_breakthrough", 2, .2]],
    ["grit", "初心不滅", "Beginner's Grit", ["hurt", 3, "sn_breakthrough", .6]],
    ["allround", "樣樣精通", "Jack of All Trades", ["stats", { damageMult: .06, haste: .06, critChance: .04, maxHpPct: .06 }]]],
});

const SKILL = { count: ["攻擊次數", "hits", v => sign(v)], dmg: ["傷害", "damage", v => pct(v)], cd: ["冷卻加速", "haste", v => pct(v)], area: ["範圍", "area", v => pct(v)], double: ["連續施放兩次的機率", "chance to cast twice", v => pct(v)] };
const STAT = { damageReduction: ["減傷", "damage reduction"], maxHpPct: ["最大 HP", "max HP"], speedMult: ["移動速度", "movement speed"], critChance: ["暴擊率", "critical chance"], damageMult: ["所有傷害", "damage"], haste: ["冷卻加速", "haste"] };
const sign = v => `${v < 0 ? "−" : "+"}${Math.abs(v)}`, pct = v => `${v < 0 ? "−" : "+"}${Math.round(Math.abs(v) * 100)}%`, part = v => `${Math.round(v * 100)}%`;
export const skillId = key => `third_${key}`;

/** name(招式代號) 回傳招式名稱。 */
function describe([kind, ...a], text, name) {
  const at = power => power === 1 ? text("", "") : text(` at ${part(power)} power`, `，威力 ${part(power)}`);
  switch (kind) {
    case "after": return text(`Casting ${name(a[0])} also casts ${name(a[1])} free${at(a[2])}.`, `施放「${name(a[0])}」後，免費追加「${name(a[1])}」${at(a[2])}。`);
    case "every": return text(`Casts ${name(a[1])} by itself every ${a[0]} s${at(a[2])}.`, `每 ${a[0]} 秒自動施放「${name(a[1])}」${at(a[2])}${a[2] === 1 ? "；增益還在時不重複" : ""}。`);
    case "hurt": return text(`Being hit casts ${name(a[1])} free${at(a[2])} (every ${a[0]} s at most).`, `受到傷害時免費施放「${name(a[1])}」${at(a[2])}（每 ${a[0]} 秒最多一次）。`);
    case "kill": return text(`Kills${a[1] ? ` with ${name(a[1])}` : ""} cast ${name(a[2])} free${at(a[3])} (every ${a[0]} s at most).`, `${a[1] ? `用「${name(a[1])}」` : ""}擊倒敵人時免費施放「${name(a[2])}」${at(a[3])}（每 ${a[0]} 秒最多一次）。`);
    case "basic": return text(`Basic hits have a ${part(a[0])} chance to cast ${name(a[1])} free${at(a[2])}.`, `普通攻擊命中時有 ${part(a[0])} 機率免費施放「${name(a[1])}」${at(a[2])}。`);
    case "nth": return text(`Every ${a[1]} casts of ${name(a[0])} also cast ${name(a[2])} free${at(a[3])}.`, `每施放 ${a[1]} 次「${name(a[0])}」，免費追加「${name(a[2])}」${at(a[3])}。`);
    case "leech": return text(`${name(a[0])} heals you for ${part(a[1])} of its damage (shares the lifesteal cap).`, `「${name(a[0])}」造成傷害的 ${part(a[1])} 轉為 HP（與吸血共用每秒上限）。`);
    case "cull": return text(`${name(a[0])} deals ${part(a[2])} more damage below ${part(a[1])} HP.`, `「${name(a[0])}」對 HP 低於 ${part(a[1])} 的敵人傷害 +${part(a[2])}。`);
    case "burst": return text(`Enemies killed by ${name(a[0])} explode for ${part(a[1])} of their max HP.`, `被「${name(a[0])}」擊倒的敵人會爆炸，對周圍造成牠最大 HP ${part(a[1])} 的傷害。`);
    case "final": { const f = EFFECT_KINDS.finals[a[1]]; return text(`${name(a[0])}: ${f.en}.`, `「${name(a[0])}」${f.zh}。`); }
    case "spread": return text(`${name(a[0])} hits bounce to ${a[1]} more enemies for ${part(a[2])}.`, `「${name(a[0])}」命中後彈向另外 ${a[1]} 名敵人，造成 ${part(a[2])} 傷害。`);
    case "expose": return text(`Enemies hit by ${name(a[0])} take ${part(a[1])} more damage from you for ${a[2]} s.`, `被「${name(a[0])}」命中的敵人，${a[2]} 秒內受到你的傷害 +${part(a[1])}。`);
    case "skill": return `${text(`${name(a[0])}: `, `「${name(a[0])}」`)}${Object.entries(a[1]).map(([k, v]) => text(`${SKILL[k][2](v)} ${SKILL[k][1]}`, `${SKILL[k][0]} ${SKILL[k][2](v)}`)).join(text(", ", "、"))}${text(".", "。")}`;
    case "stats": return `${Object.entries(a[0]).map(([k, v]) => k === "damageReduction" && v < 0 ? text(`${pct(-v)} damage taken`, `受到的傷害 ${pct(-v)}`) : text(`${pct(v)} ${STAT[k][1]}`, `${STAT[k][0]} ${pct(v)}`)).join(text(", ", "、"))}${text(".", "。")}`;
  }
}
/** 介面用：{ key, name, lines, icon 用的招式代號 }。 */
export function ascendRows(def, text) {
  const name = key => { const s = [...def.skills.values()].find(s => s.id === skillId(key)); return s ? text(s.en, s.zh) : key; };
  return (ASCENDANCIES[def.id] ?? []).map(([key, zh, en, ...rules]) => ({ key, name: text(en, zh), lines: rules.map(rule => describe(rule, text, name)), skill: skillsIn(rules)[0] ?? [...def.skills.values()][0].id }));
}
const skillsIn = rules => rules.flatMap(rule => rule[0] === "final" ? [rule[1]] : rule.filter(x => typeof x === "string").slice(1)).map(skillId);

/** 依三轉等級給 0～2 格；測試期間由 openAll 直接全開。 */
export const ascendSlots = (level, openAll) => openAll ? ASCEND_LIMIT : ASCEND_LEVELS.filter(need => level >= need).length;
export function ascendState(character, openAll) {
  const state = thirdState(character);
  if (!state || state.style || character.pvpWeapon) return null;
  const rows = ASCENDANCIES[state.def.id] ?? [], slots = ascendSlots(state.level, openAll), saved = character.thirdJob.ascend;
  const picked = [...new Set(Array.isArray(saved) ? saved : [])].filter(key => rows.some(row => row[0] === key)).slice(0, slots);
  return { def: state.def, rows, slots, picked };
}
export function toggleAscend(character, key, openAll) {
  const state = ascendState(character, openAll);
  if (!state || !state.rows.some(row => row[0] === key)) return false;
  const on = state.picked.includes(key);
  if (!on && state.picked.length >= state.slots) return false;
  setAscend(character, on ? state.picked.filter(k => k !== key) : [...state.picked, key]);
  return true;
}

export function applyAscend(character, { mods, texts, stats, emptyMod, text }, openAll) {
  const state = ascendState(character, openAll);
  if (!state?.picked.length) return;
  const live = [], shown = ascendRows(state.def, text);
  for (const [key, , , ...rules] of state.rows) {
    if (!state.picked.includes(key)) continue;
    const row = shown.find(r => r.key === key);
    for (const rule of rules) {
      if (rule[0] === "skill") for (const [k, v] of Object.entries(rule[2])) (mods[skillId(rule[1])] ??= emptyMod())[k] += v;
      else if (rule[0] === "stats") stats.push(s => { for (const [k, v] of Object.entries(rule[1])) s[k] += v; });
      else live.push(rule);
    }
    for (const id of new Set(skillsIn(rules))) (texts[id] ??= []).push({ name: row.name, text: row.lines.join(" ") });
  }
  if (live.length) stats.push(s => { s.ext.ascend = live; });
}

// ───── 流派 ─────
const RULE_FIELDS = Object.freeze({ ...SKILL, duration: ["持續時間", "duration", v => pct(v)] });
const STYLE_STAT = { ...STAT, critMult: ["暴擊傷害", "critical damage"], bossEliteMult: ["對首領與菁英傷害", "damage to bosses and elites"], flee: ["閃避", "flee"], dotDmg: ["持續傷害", "damage over time"], areaMult: ["所有技能範圍", "area"] };
const more = (v, grow) => Math.round((1 + (v - 1) * grow) * 100) / 100;
/** 介面用：流派在這個三轉等級的加成與三個特性。 */
export function styleRow(def, style, level, openAll, text) {
  const grow = styleGrowth(level), name = key => { const s = def.skills.get(key); return s ? text(s.en, s.zh) : key; };
  const boosts = Object.entries(style.mods).map(([key, mod]) => `${text(`${name(key)}: `, `「${name(key)}」`)}${Object.entries(mod).map(([k, v]) => text(`${RULE_FIELDS[k][2](k === "count" ? v : v * grow)} ${RULE_FIELDS[k][1]}`, `${RULE_FIELDS[k][0]} ${RULE_FIELDS[k][2](k === "count" ? v : v * grow)}`)).join(text(", ", "、"))}`);
  boosts.unshift(...Object.entries(style.more).map(([key, v]) => text(`${name(key)}: final damage ×${more(v, grow)}`, `「${name(key)}」最終傷害 ×${more(v, grow)}`)));
  boosts.push(Object.entries(style.stats).map(([k, v]) => text(`${pct(v * grow)} ${STYLE_STAT[k][1]}`, `${STYLE_STAT[k][0]} ${pct(v * grow)}`)).join(text(", ", "、")));
  return { boosts, perks: style.perks.map(([zh, en, ...rules], i) => ({ name: text(en, zh), need: PERK_LEVELS[i], open: openAll || level >= PERK_LEVELS[i], lines: rules.map(rule => describe(rule, text, name)) })) };
}
/** 把流派加進 loadout：六招都會，加成隨三轉等級成長，特性依等級解鎖。 */
export function applyStyle(character, { mods, texts, stats, learned, emptyMod, text }, openAll) {
  const state = thirdState(character);
  if (!state?.style) return;
  const { def, style, level } = state, grow = styleGrowth(level), live = [], flags = [];
  learned.push(...[...def.skills.values()].map(skill => skill.id));
  for (const [key, own] of Object.entries(style.mods)) {
    const mod = mods[skillId(key)] ??= emptyMod();
    for (const [field, v] of Object.entries(own)) mod[field] += field === "count" ? v : v * grow;
  }
  stats.push(s => { for (const [key, v] of Object.entries(style.stats)) s[key] += v * grow; });
  const row = styleRow(def, style, level, openAll, text);
  style.perks.forEach(([, , ...rules], i) => {
    if (!row.perks[i].open) return;
    for (const rule of rules) if (rule[0] === "final") flags.push(`third.${rule[2]}.${skillId(rule[1])}`); else live.push(rule);
    for (const id of new Set(skillsIn(rules))) (texts[id] ??= []).push({ name: row.perks[i].name, text: row.perks[i].lines.join(" ") });
  });
  const final = new Map(Object.entries(style.more).map(([key, v]) => [skillId(key), more(v, grow)]));
  stats.push(s => { s.ext.ascend = live; s.ext.styleMore = final; for (const key of flags) s.ext[key] = 1; });
}

// ───── 戰鬥中 ─────
const memory = new WeakMap();
const recall = game => { if (!memory.has(game)) memory.set(game, { at: new Map(), casts: new Map(), loose: new Map(), marks: new WeakMap() }); return memory.get(game); };
const rulesOf = game => game.pvp || game.guildWar ? null : game.stats?.ext.ascend;
function ready(game, rule, seconds) {
  const { at } = recall(game);
  if (game.time - (at.get(rule) ?? -99) < seconds) return false;
  at.set(rule, game.time);
  return true;
}

export function installAscend(listeners, { skills, basic, random = Math.random }) {
  /** 一律用另外一把不佔格子的，沒帶著也放得出來，也不會打斷自己帶著的那招；等級跟著那招，沒帶就跟著身上最高的技能。 */
  function weaponFor(game, id) {
    const own = game.weapons.find(w => w.id === id);
    const { loose } = recall(game);
    if (!loose.has(id)) {
      const made = skills[id].create();
      if (!game.hitElem.has(id)) game.hitElem.set(id, made.element);
      loose.set(id, made);
    }
    const made = loose.get(id);
    made.level = own?.level ?? Math.max(1, ...game.weapons.filter(w => !basic(w.id)).map(w => w.level));
    return made;
  }
  /** 錯開到下一刻，讓目前的命中或受傷先結算完。 */
  const lasting = (game, id) => skills[id].type === "buff" && [...game.buffs.values()].some(b => b.skill === id && b.until > game.time + .5);
  const free = (game, key, power) => game.schedule(.05, () => {
    // 自己放的增益帶有天賦加成，還在的時候不蓋掉。
    if (lasting(game, skillId(key))) return;
    const weapon = weaponFor(game, skillId(key)), aim = weapon.isCasting() ? null : weapon.aim(game);
    if (aim) weapon.fireBoosted(game, aim, power);
  });
  listeners.cast.push((game, weapon) => { for (const r of rulesOf(game) ?? []) {
    if (r[0] === "after" && weapon.id === skillId(r[1])) free(game, r[2], r[3]);
    if (r[0] !== "nth" || weapon.id !== skillId(r[1])) continue;
    const { casts } = recall(game), n = (casts.get(r) ?? 0) + 1;
    casts.set(r, n % r[2]);
    if (n >= r[2]) free(game, r[3], r[4]);
  } });
  listeners.tick.push(game => { for (const r of rulesOf(game) ?? []) if (r[0] === "every" && !lasting(game, skillId(r[2])) && ready(game, r, r[1])) free(game, r[2], r[3]); });
  listeners.hurt.push((game, damage) => {
    if (damage > 0) for (const r of rulesOf(game) ?? []) if (r[0] === "hurt" && ready(game, r, r[1])) free(game, r[2], r[3]);
    return damage;
  });
  listeners.damageMult.push((game, enemy, hit) => {
    const rules = rulesOf(game);
    if (!rules || hit.final) return 1;
    const mark = recall(game).marks.get(enemy);
    let x = game.stats.ext.styleMore?.get(hit.src) ?? 1;
    if (mark && mark.until > game.time) x *= 1 + mark.value;
    for (const r of rules) if (r[0] === "cull" && hit.src === skillId(r[1]) && enemy.hp < enemy.maxHp * r[2]) x *= 1 + r[3];
    return x;
  });
  listeners.hit.push((game, enemy, dealt, hit) => {
    const rules = rulesOf(game);
    if (!rules || !(dealt > 0)) return;
    for (const r of rules) {
      if (r[0] === "kill" && enemy.hp <= 0 && (!r[2] || hit.src === skillId(r[2])) && ready(game, r, r[1])) free(game, r[3], r[4]);
      if (hit.part) continue;
      if (r[0] === "basic" && basic(hit.src) && random() < r[1] && ready(game, r, .4)) free(game, r[2], r[3]);
      if (hit.src !== skillId(r[1])) continue;
      if (r[0] === "leech") game.stealLife(dealt * r[2]);
      if (r[0] === "burst" && enemy.hp <= 0) {
        const blast = enemy.maxHp * r[2], near = game.enemiesInRadius(enemy.x, enemy.y, 130).filter(e => e !== enemy && !e.dead);
        if (near.length) game.schedule(.08, () => { for (const e of near) if (!e.dead) game.damageEnemy(e, blast, { src: hit.src, part: "Estallido", final: true }); });
      }
      if (r[0] === "expose") recall(game).marks.set(enemy, { value: r[2], until: game.time + r[3] });
      if (r[0] === "spread") {
        const next = game.enemiesInRadius(enemy.x, enemy.y, 240).filter(e => e !== enemy && !e.dead).slice(0, r[2]);
        if (next.length) game.schedule(.12, () => { for (const e of next) if (!e.dead) game.damageEnemy(e, dealt * r[3], { src: hit.src, part: "Rebote", final: true }); });
      }
    }
  });
}
