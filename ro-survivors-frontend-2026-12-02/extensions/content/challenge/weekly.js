// 每週挑戰：一張圖加 2～3 個條件，題目只由週次算出，不需要伺服器。
//
// 週次以台灣時間星期一 00:00 換週，所有裝置相同。關卡每輪洗牌一次，一輪之內不重複。
// 出場的關卡或條件一改，之後每一週的題目都會跟著變，所以只在必要時調整下面兩張表。
const WEEK = 7 * 864e5;
/** 1970-01-05（星期一）00:00，UTC+8。 */
const FIRST_MONDAY = 4 * 864e5 - 8 * 36e5;
/** 存檔保留幾週的個人最佳。 */
export const KEEP_WEEKS = 12;

/** 可以出題的關卡。劇情、王座、節慶、團隊副本，以及和劇情共用入口的關卡都不列。 */
export const STAGES = [
  "geffen", "goblin_camp", "pyramid", "orc_village", "labyrinth", "geffen_dungeon", "clock_tower",
  "gl_knt01", "gl_prison1", "abyss_03", "c2_nif", "c3_amatsu", "c3_gefenia", "c3_thor", "c3_thanatos",
  "c4_juperos", "c4_kiel", "c4_biolab", "c5_sograt", "c5_anthell", "c5_sphinx", "c5_rift",
  "bd1_ma_fild", "bd1_ma_hosp", "bd1_ma_lake", 
  "bd1_marsh_f1", "bd1_marsh_b", "bd1_relic_b", 
];

/** 條件：group 相同的互斥。文字順序為西、英、中、葡、日。 */
export const RULES = {
  noHeal: { group: "health", text: ["Sin curación", "No healing", "不能補血", "Sem cura", "回復不可"],
    note: ["Ninguna curación funciona", "No healing of any kind works", "任何補血都無效", "Nenhuma cura funciona", "あらゆる回復が無効"] },
  fragile: { group: "health", hurt: 1.3, text: ["Fragilidad", "Fragile", "脆弱", "Fragilidade", "脆弱"],
    note: ["Recibes un 30% más de daño", "You take 30% more damage", "受到的傷害增加 30%", "Você recebe 30% a mais de dano", "受けるダメージが30%増加"] },
  timed: { group: "clock", time: .6, text: ["Contrarreloj", "Time limit", "限時", "Contra o tempo", "時間制限"],
    note: ["40% menos de tiempo contra el último jefe; si se acaba, pierdes", "40% less time for the last boss; you lose when it runs out", "打最後首領的時間少 40%，時間到就失敗", "40% menos tempo contra o último chefe; se acabar, você perde", "最後のボスの制限時間が40%短縮、時間切れで失敗"] },
  giant: { group: "clock", bossHp: 1.4, text: ["Jefes resistentes", "Tough bosses", "首領厚血", "Chefes resistentes", "ボス強靭"],
    note: ["Los jefes tienen un 40% más de PS", "Bosses have 40% more HP", "首領血量增加 40%", "Chefes têm 40% a mais de HP", "ボスのHPが40%増加"] },
  fury: { group: "boss", bossDamage: 1.25, bossSpeed: 1.2, cadence: 1.3, text: ["Jefes furiosos", "Raging bosses", "首領狂暴", "Chefes furiosos", "ボス狂暴化"],
    note: ["Jefes: +25% de daño, +20% de velocidad y habilidades un 30% más frecuentes", "Bosses deal 25% more damage, move 20% faster and cast 30% more often", "首領傷害 +25%、移速 +20%、出招頻率 +30%", "Chefes: +25% de dano, +20% de velocidade e habilidades 30% mais frequentes", "ボスのダメージ+25%、移動速度+20%、スキル頻度+30%"] },
  horde: { group: "crowd", hordes: 2, text: ["Hordas", "Hordes", "怪潮", "Hordas", "大群"],
    note: ["Las hordas llegan el doble de veces", "Hordes come twice as often", "怪潮出現次數加倍", "As hordas vêm duas vezes mais", "大群の出現頻度が2倍"] },
  elites: { group: "crowd", elites: 2, text: ["Élites", "Elites", "精英橫行", "Elites", "エリート"],
    note: ["Los élites aparecen el doble de veces", "Elites appear twice as often", "精英怪出現次數加倍", "Elites aparecem duas vezes mais", "エリートの出現頻度が2倍"] },
  swift: { group: "pace", mobSpeed: 1.25, text: ["Monstruos veloces", "Swift monsters", "魔物疾走", "Monstros velozes", "魔物疾走"],
    note: ["Los monstruos comunes se mueven un 25% más rápido", "Regular monsters move 25% faster", "一般魔物移速 +25%", "Monstros comuns se movem 25% mais rápido", "通常モンスターの移動速度+25%"] },
};

export function seeded(seed) {
  let a = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
  return () => {
    a = a + 0x6d2b79f5 >>> 0;
    let t = Math.imul(a ^ a >>> 15, a | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
export function shuffled(list, random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export const weekOf = (now = Date.now()) => Math.floor((now - FIRST_MONDAY) / WEEK);
export const weekEnds = week => FIRST_MONDAY + (week + 1) * WEEK;

function stageOf(week) {
  const size = STAGES.length, round = Math.floor(week / size), order = shuffled(STAGES, seeded(round));
  // 上一輪最後一張剛好是這一輪第一張時，把它換到第二張，避免連兩週同圖。
  if (order[0] === shuffled(STAGES, seeded(round - 1)).at(-1)) [order[0], order[1]] = [order[1], order[0]];
  return order[week - round * size];
}

/** 這一週的題目：{ week, stage, rules: [條件 id] }。 */
export function challengeOf(week) {
  const random = seeded(week + 1e6), count = random() < .5 ? 2 : 3, groups = new Set(), rules = [];
  for (const id of shuffled(Object.keys(RULES), random)) {
    if (rules.length === count || groups.has(RULES[id].group)) continue;
    groups.add(RULES[id].group);
    rules.push(id);
  }
  return { week, stage: stageOf(week), rules: Object.keys(RULES).filter(id => rules.includes(id)) };
}

/** 戰鬥用的倍率。題目和關卡對不上（例如改版換過題目）就當作一般遠征。 */
export function battleChallenge(week, stage) {
  if (!Number.isSafeInteger(week)) return null;
  const challenge = challengeOf(week);
  if (challenge.stage !== stage) return null;
  const mods = { hurt: 1, time: 1, bossHp: 1, bossDamage: 1, bossSpeed: 1, cadence: 1, hordes: 1, elites: 1, mobSpeed: 1 };
  for (const id of challenge.rules) for (const key in mods) mods[key] *= RULES[id][key] ?? 1;
  return { ...challenge, ...mods, noHeal: challenge.rules.includes("noHeal"), timed: challenge.rules.includes("timed") };
}

/** 魔物出場時套用條件。 */
export function toughen(enemy, challenge) {
  if (!challenge) return;
  if (!enemy.def.boss) {
    enemy.speedMult *= challenge.mobSpeed;
    if (challenge.mobHp) { enemy.maxHp = enemy.hp = Math.round(enemy.maxHp * challenge.mobHp); enemy.damage = Math.round(enemy.damage * challenge.mobDamage); }
    return;
  }
  enemy.maxHp = enemy.hp = Math.round(enemy.maxHp * challenge.bossHp);
  enemy.damage = Math.round(enemy.damage * challenge.bossDamage);
  enemy.speedMult *= challenge.bossSpeed;
}

/** 每週第一次通關的通貨石；另外送一件還沒收集到的聖物。 */
export const WEEKLY_ORBS = Object.freeze({ orb_chaos: 10, orb_alchemy: 4, orb_divine: 3, orb_exalt: 1 });

/** 通關入帳：回傳新的紀錄表（{ 週次: { time, clears, name } }）與這次的結果。 */
export function recordClear(records, week, time, name) {
  const before = records?.[week], secs = Math.floor(time), improved = !before || secs < before.time;
  const next = { ...records, [week]: { ...before, time: improved ? secs : before.time, clears: (before?.clears ?? 0) + 1, name: improved ? name : before.name } };
  for (const key of Object.keys(next).sort((a, b) => b - a).slice(KEEP_WEEKS)) delete next[key];
  return { records: next, best: next[week].time, improved, first: !before };
}
