// 施法風格：天賦星盤、卡片套卡與 MVP 卡共用的一套機制。星盤、套卡與場內的戰場卡疊的是同一套效果。
//   STYLES[標籤]  small 小星（輪流給）、a b 大星、k 頂點；set 是 2／4／6 張的套卡；core 是 MVP 卡的核心效果，pair 是同風格的 MVP 卡湊到兩張的共鳴；KINGS 是不分風格的 MVP 套卡
//     每一格是 { stats: 加在能力上的數值, fx: 加在 stats.ext.style 的機制 }
//   FX[機制]      數值越高越強；說明與效果讀同一個數字
// 對戰與公會戰都不生效。純邏輯與掛鉤，不匯入主程式。
import { freeChance, overflowMult } from "../overflow.js";
import { isMiniCard, isMvpCard, isSmallCard, tagsOf } from "../data/card-tags.js";

const pct = v => `${Math.round(Math.abs(v) * 100)}%`;
/** 每隻亡靈每一下的威力。 */
const SPIRIT = .12;
const times = v => `${+v.toFixed(1)}`;
/** 機制說明 [中文, 英文]。 */
export const FX = Object.freeze({
  power: v => [`招式傷害 ${v < 0 ? "−" : "+"}${pct(v)}。`, `${v < 0 ? "−" : "+"}${pct(v)} skill damage.`],
  slow: v => [`攻擊招式冷卻 +${pct(v)}。`, `Attack skills take ${pct(v)} longer to recharge.`],
  taken: v => [`受到的傷害 +${pct(v)}。`, `You take ${pct(v)} more damage.`],
  // 雙重施放
  echoMore: v => v >= 1 ? [`雙重施放時一定再多放一次，變成三重${v % 1 > .001 ? `，還有 ${pct(v % 1)} 機率再加一次` : ""}。`, `Every double cast becomes a triple cast${v % 1 > .001 ? `, with a ${pct(v % 1)} chance of one more` : ""}.`] : [`雙重施放時有 ${pct(v)} 機率再多放一次。`, `Double casts have a ${pct(v)} chance to repeat once more.`],
  echoPower: v => [`多放出來的那幾次威力 +${pct(v)}。`, `Repeated casts deal ${pct(v)} more damage.`],
  // 詠唱
  castRush: v => [`每放一招，接下來 4 秒冷卻快 ${pct(v)}，最多疊 5 次。`, `Each cast speeds up recharging by ${pct(v)} for 4 s, up to 5 stacks.`],
  castNova: v => [`每放 8 招，身邊炸開一圈，每隻敵人受到你每秒傷害的 ${pct(v)}。`, `Every 8 casts release a nova for ${pct(v)} of your damage per second to each enemy.`],
  castFree: v => [`放完招有 ${pct(v)} 機率不用等冷卻（加總最多 60%，超過的轉成傷害）。`, `${pct(v)} chance for a skill to recharge at once (60% in total at most; the rest becomes damage).`],
  // 範圍
  crowd: v => [`身邊每多一隻敵人，招式傷害 +${times(v * 100)}%，最多算 10 隻。`, `+${times(v * 100)}% skill damage per enemy nearby, up to 10.`],
  lone: v => [`身邊少於 3 隻敵人時，招式傷害 −${pct(v)}（首領在場不算）。`, `−${pct(v)} skill damage with fewer than 3 enemies nearby (unless a boss is present).`],
  quake: v => [`每放 6 招震動地面，畫面內每隻敵人受到你每秒傷害的 ${pct(v)}。`, `Every 6 casts shake the ground for ${pct(v)} of your damage per second to each enemy.`],
  // 暈眩
  stunHurt: v => [`暈眩的敵人受到的招式傷害 +${pct(v)}。首領不會暈，但會被震到 2 秒，一樣加傷。`, `Stunned enemies take ${pct(v)} more skill damage. Bosses are shaken for 2 s instead, which counts.`],
  stunBurst: v => [`暈眩的敵人倒下時震暈旁邊的敵人，並造成牠最大 HP ${pct(v)} 的傷害。`, `Stunned enemies burst when slain, stunning those nearby for ${pct(v)} of their max HP.`],
  stunLong: v => [`暈眩時間 +${pct(v)}。`, `Stuns last ${pct(v)} longer.`],
  stunOnly: v => [`沒暈眩的敵人受到的招式傷害 −${pct(v)}。`, `−${pct(v)} skill damage to enemies that are not stunned.`],
  stunWave: v => ["每 5 秒震暈身邊所有敵人。", "Stuns everyone nearby every 5 s."],
  // 冰凍
  chill: v => [`招式命中有 ${pct(v)} 機率凍住敵人 1 秒。首領不會凍住，但會受寒 2 秒。`, `${pct(v)} chance on hit to freeze for 1 s. Bosses are chilled for 2 s instead.`],
  coldHurt: v => [`凍結或受寒的敵人受到的招式傷害 +${pct(v)}。`, `Frozen or chilled enemies take ${pct(v)} more skill damage.`],
  coldBurst: v => [`凍結的敵人倒下時碎裂，凍住旁邊的敵人並造成牠最大 HP ${pct(v)} 的傷害。`, `Frozen enemies shatter when slain, freezing those nearby for ${pct(v)} of their max HP.`],
  coldLong: v => [`凍結時間 +${pct(v)}。`, `Freezes last ${pct(v)} longer.`],
  coldOnly: v => [`沒凍結也沒受寒的敵人受到的招式傷害 −${pct(v)}。`, `−${pct(v)} skill damage to enemies that are neither frozen nor chilled.`],
  coldCull: v => [`凍結的敵人 HP 低於 ${pct(v)} 時直接碎掉（首領除外）。`, `Frozen enemies below ${pct(v)} HP shatter at once (bosses excepted).`],
  // 持續傷害
  rot: v => [`招式命中後再侵蝕 3 秒，總共追加 ${pct(v)} 傷害（吃持續傷害加成）。`, `Skill hits corrode for ${pct(v)} extra damage over 3 s, scaling with damage over time.`],
  rotSpread: v => [`被侵蝕的敵人倒下時，把 ${pct(v)} 的侵蝕傳給旁邊的敵人。`, `Corroded enemies pass ${pct(v)} of the corrosion on when slain.`],
  rotHurt: v => [`中毒、燃燒、流血或被侵蝕的敵人受到的招式傷害 +${pct(v)}。`, `Poisoned, burning, bleeding or corroded enemies take ${pct(v)} more skill damage.`],
  rotCrit: v => [`暴擊會引爆敵人身上的侵蝕，一次造成剩餘傷害的 ${times(v)} 倍。`, `Critical hits detonate corrosion for ${times(v)}× what is left.`],
  // 暴擊
  critSplash: v => [`暴擊會濺射，對旁邊 3 隻敵人造成 ${pct(v)} 傷害。`, `Critical hits splash to 3 enemies for ${pct(v)} damage.`],
  critRush: v => [`暴擊讓所有招式的冷卻少 ${v.toFixed(2)} 秒（每 0.2 秒最多一次）。`, `Critical hits cut all cooldowns by ${v.toFixed(2)} s (every 0.2 s at most).`],
  critOnly: v => [`沒暴擊的招式傷害 −${pct(v)}。`, `−${pct(v)} skill damage on hits that are not critical.`],
  critFourth: v => ["每第 4 下招式命中必定暴擊。", "Every 4th skill hit is a critical hit."],
  // 反擊
  riposte: v => [`受到傷害時免費放一次主招，威力 ${pct(v)}（每 2.5 秒最多一次）。`, `Being hit casts your main skill free at ${pct(v)} power (every 2.5 s at most).`],
  rage: v => [`受到傷害後 4 秒內，招式傷害 +${pct(v)}。`, `+${pct(v)} skill damage for 4 s after being hit.`],
  backlash: v => [`受到傷害時往外炸開，身邊每隻敵人受到你每秒傷害的 ${pct(v)}（每秒最多一次）。`, `Being hit blasts everyone nearby for ${pct(v)} of your damage per second (once a second at most).`],
  // 召喚
  spirit: v => [`${v} 隻亡靈跟著你，每隻每秒撲向一名敵人，造成你每秒傷害的 ${pct(SPIRIT)}，並波及旁邊。`, `${v} spirits follow you, each striking an enemy and those beside it every second for ${pct(SPIRIT)} of your damage per second.`],
  royal: v => [`每 12 秒震懾身邊的敵人：暈眩 1 秒，並受到你每秒傷害的 ${pct(v)}。`, `Every 12 s nearby enemies are stunned for 1 s and take ${pct(v)} of your damage per second.`],
  // 每條分支末端的保命效果，只有天賦星盤的頂點有
  echoMend: v => [`雙重施放時回復 ${times(v * 100)}% 最大 HP（每秒最多一次）。`, `Double casts restore ${times(v * 100)}% max HP (once a second at most).`],
  castWard: v => [`每放 ${v} 招得到一層護盾，擋下下一次傷害，最多一層。`, `Every ${v} casts grant a ward that blocks the next hit, one at a time.`],
  crowdGuard: v => [`身邊每多一隻敵人，受到的傷害 −${times(v * 100)}%，最多算 10 隻。`, `Take ${times(v * 100)}% less damage per enemy nearby, up to 10.`],
  stunGuard: v => [`暈眩或被震到的敵人對你造成的傷害 −${pct(v)}，首領也算。`, `Stunned or shaken enemies, bosses included, deal ${pct(v)} less damage to you.`],
  coldShell: v => [`HP 掉到 35% 以下時凍住身邊的敵人，自己 2.5 秒不會受傷（每 ${v} 秒一次）。`, `Falling below 35% HP freezes everyone nearby and keeps you unharmed for 2.5 s (every ${v} s).`],
  rotLeech: v => [`侵蝕造成傷害時回復 ${times(v * 100)}% 最大 HP（每秒最多一次）。`, `Corrosion damage restores ${times(v * 100)}% max HP (once a second at most).`],
  critMend: v => [`暴擊回復 ${times(v * 100)}% 最大 HP（每秒最多一次）。`, `Critical hits restore ${times(v * 100)}% max HP (once a second at most).`],
  lastStand: v => [`受到致命傷時撐住，並回復 35% HP（每 ${v} 秒一次）。`, `Survive a killing blow and restore 35% HP (every ${v} s).`],
  spiritGuard: v => [`亡靈替你擋下一次傷害，之後休息 ${v} 秒。`, `A spirit takes a hit for you, then rests for ${v} s.`],
  // 只有大星盤有
  brace: v => [`HP 低於一半時，受到的傷害 −${pct(v)}。`, `Take ${pct(v)} less damage while below half HP.`],
  sweep: v => [`每放 5 招往四周橫掃，震暈身邊敵人，每隻受到你每秒傷害的 ${pct(v)}。`, `Every 5 casts sweep around you, stunning enemies nearby for ${pct(v)} of your damage per second each.`],
  killBurst: v => [`擊倒敵人時爆炸，旁邊的敵人受到牠最大 HP ${pct(v)} 的傷害。`, `Slain enemies explode for ${pct(v)} of their max HP.`],
  ally: v => [`召喚、陷阱、砲台類招式傷害 +${pct(v)}。`, `+${pct(v)} damage from summons, traps and turrets.`],
  cull: v => [`HP 低於 35% 的敵人受到的招式傷害 +${pct(v)}，首領也算。`, `Enemies below 35% HP, bosses included, take ${pct(v)} more skill damage.`],
  bounce: v => [`招式命中時彈向另外 2 名敵人，各造成 ${pct(v)} 傷害（每 0.15 秒最多一次）。`, `Skill hits bounce to 2 more enemies for ${pct(v)} damage each (every 0.15 s at most).`],
  far: v => [`距離 150 以上的敵人受到的招式傷害 +${pct(v)}。`, `+${pct(v)} skill damage to enemies at least 150 away.`],
  mark: v => [`招式打中的敵人被標記 4 秒，期間受到的招式傷害 +${pct(v)}。`, `Skill hits mark enemies for 4 s; marked enemies take ${pct(v)} more skill damage.`],
  snipe: v => [`離敵人越遠傷害越高，距離 240 以上招式傷害 +${pct(v)}；貼身時 −${pct(v / 2)}。`, `Up to +${pct(v)} skill damage at 240 range, down to −${pct(v / 2)} up close.`],
  refresh: v => [`擊倒敵人時主招立刻冷卻完成（每 ${v} 秒最多一次）。`, `Kills recharge your main skill at once (every ${v} s at most).`],
  charge: v => [`身上每有一種招式給的增益，招式傷害 +${pct(v)}，最多算 3 種。`, `+${pct(v)} skill damage per skill buff on you, up to 3.`],
  special: v => [`主招（帶進場的第一招）傷害 +${pct(v)}。`, `Your main skill, the first one you bring, deals ${pct(v)} more damage.`],
  free: v => [`普通攻擊命中有 ${pct(v)} 機率免費放一次主招，威力 50%（每 0.5 秒最多一次）。`, `Basic hits have a ${pct(v)} chance to cast your main skill free at 50% power (every 0.5 s at most).`],
  encore: v => [`招式給自己的增益時間加倍，每種增益讓招式傷害 +${pct(v)}，最多算 4 種。`, `Your skill buffs last twice as long, and each gives +${pct(v)} skill damage, up to 4.`],
  grace: v => [`受到的治療 +${pct(v)}。`, `+${pct(v)} healing received.`],
  drain: v => [`招式傷害的 ${times(v * 100)}% 轉為 HP（和吸血共用每秒上限）。`, `Skills heal ${times(v * 100)}% of their damage (shares the lifesteal cap).`],
  hallow: v => [`每 6 秒在腳下展開聖域 4 秒：裡面的敵人每秒受到你每秒傷害的 ${pct(v)}，你每秒回復 1% 最大 HP。`, `Every 6 s, hallowed ground lasts 4 s: enemies in it take ${pct(v)} of your damage per second, and you restore 1% max HP a second.`],
  overflow: v => [`滿血時多出來的治療會存起來，存滿 5% 最大 HP 就爆發聖光，造成你每秒傷害的 ${pct(v)}（每 2 秒最多一次）。`, `Healing past full HP is stored; at 5% max HP it bursts for ${pct(v)} of your damage per second (every 2 s at most).`],
  spiritRise: v => [`擊倒敵人有 ${pct(v)} 機率讓亡靈立刻多攻擊一次。`, `${pct(v)} chance on kill for your spirits to strike again at once.`],
});
const STAT = { damageMult: ["招式傷害", "damage"], maxHpPct: ["最大 HP", "max HP"], critChance: ["暴擊率", "critical chance"], critMult: ["暴擊傷害", "critical damage"], damageReduction: ["減傷", "damage reduction"],
  areaMult: ["範圍", "area"], doubleChance: ["雙重施放", "double cast"], castHaste: ["詠唱速度", "casting speed"], haste: ["冷卻加速", "haste"], stunChance: ["命中暈眩", "stun on hit"], dotDmg: ["持續傷害", "damage over time"], pierceChance: ["貫穿率", "pierce chance"], speedMult: ["移動速度", "movement speed"] };
/** 召喚、陷阱、砲台類技能。 */
export const COMPANIONS = new Set(["claymore_trap", "blitz_beat", "summon_flora", "call_homunculus", "call_spirits", "marine_sphere", "advanced_sphere_mine",
  "advanced_falcon_assault", "advanced_freezing_trap", "advanced_ankle_snare", "advanced_cultivation", "third_hells_plant", "third_elemental_spirit", "third_summon_spheres",
  "third_cluster_bomb", "third_warg_strike", "third_silver_sniper", "third_shadow_warrior", "third_howling_mine"]);

export const part = (stats, fx = {}) => Object.freeze({ stats, fx });
const big = (zh, en, stats, fx) => Object.freeze({ zh, en, stats, fx });
export const STYLES = Object.freeze({
  double: { zh: "雙重施放", en: "Double cast", short: "雙重", color: "#c9a2ff", icon: "mirror_image", small: [{ doubleChance: .04 }, { damageMult: .06 }],
    a: big("回音加劇", "Louder Echo", { doubleChance: .03 }, { echoPower: .3 }), b: big("連環回音", "Echo Chain", {}, { echoMore: .35 }), k: big("千重回響", "Endless Echo", { doubleChance: .2 }, { echoPower: .3, slow: .15, echoMend: .015 }),
    set: { 2: part({ doubleChance: .06 }), 4: part({ doubleChance: .04 }, { echoMore: .4 }), 6: part({ doubleChance: .2 }, { echoPower: .35, slow: .15 }) },
    core: part({ doubleChance: .1 }, { echoMore: 1, slow: .1 }),
    pair: part({ doubleChance: .12 }, { echoPower: .3 }) },
  cast: { zh: "詠唱", en: "Casting", short: "詠唱", color: "#7fd4ff", icon: "sight", small: [{ castHaste: .06, haste: .03 }, { damageMult: .06 }],
    a: big("越唱越快", "Quickening", {}, { castRush: .04 }), b: big("魔力外溢", "Overflow", {}, { castNova: .5 }), k: big("無詠唱", "Instant Casting", { castHaste: .15 }, { castFree: .25, power: -.08, castWard: 16 }),
    set: { 2: part({ castHaste: .1, haste: .06 }), 4: part({}, { castRush: .05 }), 6: part({ castHaste: .1 }, { castFree: .25, power: -.08 }) },
    core: part({ castHaste: .1 }, { castFree: .35, power: -.1 }),
    pair: part({}, { castRush: .04, castNova: .8 }) },
  area: { zh: "範圍", en: "Area", short: "範圍", color: "#ff9a5c", icon: "magnum", small: [{ areaMult: .05 }, { damageMult: .06 }],
    a: big("人群狂熱", "Crowd Fever", {}, { crowd: .02 }), b: big("地鳴", "Rumble", { areaMult: .04 }, { quake: .3 }), k: big("天崩地裂", "Cataclysm", { areaMult: .15 }, { power: .12, lone: .15, crowdGuard: .03 }),
    set: { 2: part({ areaMult: .08 }), 4: part({}, { crowd: .025 }), 6: part({ areaMult: .2 }, { power: .22, lone: .2 }) },
    core: part({ areaMult: .1 }, { quake: .5, crowd: .02 }),
    pair: part({ areaMult: .12 }, { crowd: .02 }) },
  stun: { zh: "暈眩", en: "Stun", short: "暈眩", color: "#ffd76a", icon: "bash", small: [{ stunChance: .03 }, { damageMult: .06 }],
    a: big("落井下石", "Kick Them Down", { stunChance: .02 }, { stunHurt: .2 }), b: big("連鎖震盪", "Shock Chain", {}, { stunBurst: .15 }), k: big("動彈不得", "Lockdown", { stunChance: .05 }, { stunLong: 1, stunHurt: .3, stunOnly: .15, stunGuard: .35 }),
    set: { 2: part({ stunChance: .05 }), 4: part({ stunChance: .02 }, { stunBurst: .15 }), 6: part({ stunChance: .04 }, { stunLong: 1, stunHurt: .35, stunOnly: .15 }) },
    core: part({ stunChance: .03 }, { stunWave: 1, stunHurt: .2 }),
    pair: part({}, { stunHurt: .25, stunBurst: .15 }) },
  freeze: { zh: "冰凍", en: "Freeze", short: "冰凍", color: "#8fdcff", icon: "frost_diver", small: [{ damageMult: .06 }, { damageReduction: .02, maxHpPct: .04 }],
    a: big("刺骨", "Bone Chill", {}, { chill: .12, coldHurt: .2 }), b: big("碎冰", "Shatter", {}, { chill: .04, coldBurst: .15 }), k: big("永凍", "Permafrost", {}, { chill: .1, coldLong: 1, coldHurt: .35, coldOnly: .1, coldShell: 40 }),
    set: { 2: part({}, { chill: .08 }), 4: part({}, { chill: .05, coldBurst: .15 }), 6: part({}, { chill: .1, coldLong: 1, coldHurt: .35, coldOnly: .1 }) },
    core: part({}, { chill: .1, coldHurt: .25, coldCull: .2 }),
    pair: part({}, { coldHurt: .25, coldBurst: .15 }) },
  dot: { zh: "持續傷害", en: "Damage over time", short: "持續", color: "#a4d65a", icon: "envenom", small: [{ dotDmg: .08 }, { damageMult: .06 }],
    a: big("侵蝕", "Corrosion", { dotDmg: .1 }, { rot: .12 }), b: big("蔓延", "Contagion", {}, { rotSpread: .5, rotHurt: .08 }), k: big("慢性死亡", "Slow Death", { dotDmg: .2 }, { rot: .38, power: -.12, rotLeech: .015 }),
    set: { 2: part({ dotDmg: .1 }, { rot: .06 }), 4: part({}, { rot: .04, rotSpread: .6 }), 6: part({ dotDmg: .2 }, { rot: .38, power: -.12 }) },
    core: part({ dotDmg: .1 }, { rot: .15, rotCrit: 1.4 }),
    pair: part({ dotDmg: .15 }, { rot: .15 }) },
  crit: { zh: "暴擊", en: "Critical", short: "暴擊", color: "#ff7a86", icon: "sonic_blow", small: [{ critChance: .04 }, { critMult: .12 }],
    a: big("血花四濺", "Spatter", { critChance: .02 }, { critSplash: .15 }), b: big("殺意加速", "Killer's Pace", {}, { critRush: .05 }), k: big("一擊必殺", "Lethal", { critMult: .6 }, { critOnly: .2, critMend: .015 }),
    set: { 2: part({ critChance: .06 }), 4: part({ critMult: .1 }, { critSplash: .2 }), 6: part({ critMult: .6 }, { critOnly: .2 }) },
    core: part({ critMult: .25 }, { critFourth: 1 }),
    pair: part({ critChance: .08 }, { critRush: .05 }) },
  counter: { zh: "反擊", en: "Counter", short: "反擊", color: "#9be29b", icon: "auto_counter", small: [{ damageReduction: .02, maxHpPct: .06 }, { damageMult: .06 }],
    a: big("以牙還牙", "Riposte", { maxHpPct: .08 }, { riposte: 1.2 }), b: big("越打越怒", "Rising Anger", { damageReduction: .02 }, { rage: .2 }), k: big("荊棘之身", "Body of Thorns", { maxHpPct: .15 }, { rage: .25, backlash: .8, taken: .12, lastStand: 90 }),
    set: { 2: part({ damageReduction: .04, maxHpPct: .08 }), 4: part({ maxHpPct: .06 }, { backlash: .6 }), 6: part({ maxHpPct: .15 }, { rage: .4, riposte: 1.5, taken: .12 }) },
    core: part({ maxHpPct: .1 }, { rage: .35, riposte: 1.5 }),
    pair: part({ damageReduction: .04 }, { backlash: .8 }) },
  summon: { zh: "召喚", en: "Summon", short: "召喚", color: "#d0b8ff", icon: "soul_strike", small: [{ damageMult: .06 }, { haste: .04 }],
    a: big("亡靈隨行", "Escort", {}, { spirit: 1 }), b: big("亡者歸來", "Return", {}, { spiritRise: .15 }), k: big("亡靈大軍", "Legion", {}, { spirit: 3, power: -.1, spiritGuard: 10 }),
    set: { 2: part({}, { spirit: 1 }), 4: part({}, { spirit: 1, spiritRise: .15 }), 6: part({}, { spirit: 4, power: -.1 }) },
    core: part({}, { spirit: 3, spiritRise: .2 }),
    pair: part({}, { spirit: 2, spiritRise: .15 }) },
});
export const TAGS = Object.freeze(Object.keys(STYLES));

/** 一格的說明，一行一句。 */
export const linesOf = ({ stats, fx }, text) => [...Object.keys(stats).length ? [Object.entries(stats).map(([k, v]) => text(`${v < 0 ? "−" : "+"}${pct(v)} ${STAT[k][1]}`, `${STAT[k][0]} ${v < 0 ? "−" : "+"}${pct(v)}`)).join(text(", ", "、")) + text(".", "。")] : [], ...Object.entries(fx).map(([k, v]) => { const [zh, en] = FX[k](v); return text(en, zh); })];
/** 把一格加進能力。 */
export function give(stats, { stats: gain, fx }) {
  for (const [k, v] of Object.entries(gain)) stats[k] += v;
  const own = stats.ext.style = { ...stats.ext.style };
  for (const [k, v] of Object.entries(fx)) own[k] = (own[k] ?? 0) + v;
}

// ───── 套卡 ─────
export const STEPS = Object.freeze([2, 4, 6]), SIDE_CAP = 4;
/** 身上的卡（只算生效的）湊了哪些標籤。同一種卡只算一張；主流派最多到 6 張，副流派最多到 4 張，其他標籤只湊數不生效。 */
export function cardSets(cards, chosen) {
  const count = Object.fromEntries(TAGS.map(tag => [tag, 0])), own = [...new Set(cards.filter(Boolean))];
  for (const id of own) for (const tag of tagsOf(id)) count[tag]++;
  const rank = [...TAGS].sort((a, b) => (b === chosen) - (a === chosen) || count[b] - count[a] || TAGS.indexOf(a) - TAGS.indexOf(b)), [main, side] = rank.filter(tag => count[tag] >= STEPS[0] || tag === chosen);
  const steps = (tag, cap) => tag ? STEPS.filter(n => n <= Math.min(cap, count[tag])) : [];
  return { count, main, side, on: { ...main ? { [main]: steps(main, 6) } : {}, ...side ? { [side]: steps(side, SIDE_CAP) } : {} }, mvps: own.filter(isMvpCard) };
}
export const coreOf = id => isMvpCard(id) ? STYLES[tagsOf(id)[0]].core : null;
/** MVP 卡不限張數。每種風格的核心各算一次，同風格兩張多一個共鳴；不同張的 MVP 卡湊到 3／6／9 張，另有王者套卡。 */
export const KING_STEPS = Object.freeze([3, 6, 9]);
export const KINGS = Object.freeze({ 3: part({ damageMult: .08, maxHpPct: .08 }), 6: part({ haste: .08, damageReduction: .05 }), 9: part({ critMult: .15 }, { royal: 2 }) });
/** 身上的 MVP 卡起了哪些作用：cores 是有核心的風格，pairs 是有共鳴的風格，steps 是王者套卡的階段。 */
export function mvpSet(mvps) {
  const own = mvps.map(id => tagsOf(id)[0]), cores = TAGS.filter(tag => own.includes(tag));
  return { cores, pairs: cores.filter(tag => own.filter(t => t === tag).length > 1), steps: KING_STEPS.filter(n => n <= mvps.length) };
}
/** 小怪卡「群聚」：每多一種不同的小怪卡，小怪卡上的數值加多少，最多算幾種。 */
export const SWARM = Object.freeze({ each: .1, max: 8 });
export const swarmBonus = cards => Math.min(SWARM.max, Math.max(0, new Set(cards.filter(id => id && isSmallCard(id))).size - 1)) * SWARM.each;
/** 小王卡「副官」：同風格的小王卡讓身上那個風格的 MVP 核心變強。沒有那個風格的 MVP 卡就沒有作用。 */
export const AIDE = Object.freeze({ each: .25, max: 3 });
export const aidesOf = (cards, tag) => Math.min(AIDE.max, new Set(cards.filter(id => id && isMiniCard(id) && tagsOf(id).includes(tag))).size);
const WHOLE = new Set(["spirit"]), FLAG = new Set(["stunWave", "critFourth", "echoMend", "castWard", "crowdGuard", "stunGuard", "coldShell", "rotLeech", "critMend", "lastStand", "spiritGuard", "refresh"]), PRICE = new Set(["slow", "taken", "lone"]), LIMIT = { castFree: .5, coldCull: .3, brace: .5 };
/** 一格的好處放大成 x 倍：代價不變，有或沒有的那種也不變。 */
export function boosted(gain, x) {
  const up = (k, v) => v < 0 || FLAG.has(k) || PRICE.has(k) ? v : WHOLE.has(k) ? Math.round(v * x) : Math.min(LIMIT[k] ?? Infinity, v * x);
  return part(...[gain.stats, gain.fx].map(side => Object.fromEntries(Object.entries(side).map(([k, v]) => [k, up(k, v)]))));
}
/** 有 n 張副官時的核心。 */
export const aidedCore = (tag, n) => n ? boosted(STYLES[tag].core, 1 + AIDE.each * n) : STYLES[tag].core;
/** 加進 loadout 的函式；沒有任何效果時是 null。 */
export function cardStyles(cards, chosen) {
  const { on, mvps } = cardSets(cards, chosen), { cores, pairs, steps: kings } = mvpSet(mvps), sets = Object.fromEntries(Object.entries(on).filter(([, steps]) => steps.length).map(([tag, steps]) => [tag, steps.at(-1)]));
  const parts = [...Object.entries(on).flatMap(([tag, steps]) => steps.map(n => STYLES[tag].set[n])), ...cores.map(tag => aidedCore(tag, aidesOf(cards, tag))), ...pairs.map(tag => STYLES[tag].pair), ...kings.map(n => KINGS[n])];
  return parts.length ? stats => { for (const p of parts) give(stats, p); stats.ext.cardTags = { sets, mvp: cores }; } : null;
}
/** 卡片說明用：標籤，MVP 卡多一段核心效果。 */
export function cardTagHtml(id, text) {
  const list = tagsOf(id), core = coreOf(id);
  return (list.length ? `<div class="ct-tags">${list.map(tag => `<i style="--tag:${STYLES[tag].color}">${text(STYLES[tag].en, STYLES[tag].zh)}</i>`).join("")}</div>` : "")
    + (core ? `<div class="ct-core"><b>${text("MVP core", "MVP 核心")}</b>${linesOf(core, text).map(line => `<span>${line}</span>`).join("")}</div><div class="ct-core"><b>${text("With another card of this style: resonance", "再裝一張同風格的 MVP 卡：共鳴")}</b>${linesOf(STYLES[list[0]].pair, text).map(line => `<span>${line}</span>`).join("")}<span>${text("Each style's core counts once. Any 3, 6 or 9 different MVP cards add the King set.", "同風格的核心只算一次；任意 3、6、9 張不同的 MVP 卡另有王者套卡。")}</span></div>` : "")
    + (isMiniCard(id) && list.length ? `<div class="ct-core"><b>${text("Aide", "副官")}</b><span>${text(`Makes your MVP core of ${list.map(tag => STYLES[tag].en).join(" or ")} ${pct(AIDE.each)} stronger, up to ${AIDE.max} mini-boss cards.`, `讓身上「${list.map(tag => STYLES[tag].zh).join("」「")}」的 MVP 核心 +${pct(AIDE.each)}，最多算 ${AIDE.max} 張不同的小王卡。`)}</span></div>` : "")
    + (isSmallCard(id) ? `<div class="ct-core"><b>${text("Swarm", "群聚")}</b><span>${text(`Each other kind of monster card you wear makes this card's bonuses ${pct(SWARM.each)} stronger, up to ${pct(SWARM.each * SWARM.max)}.`, `身上每多一種小怪卡，小怪卡的數值 +${pct(SWARM.each)}，最多 +${pct(SWARM.each * SWARM.max)}。`)}</span></div>` : "");
}

// ───── 戰鬥中 ─────
const minds = new WeakMap();
const mindOf = game => { if (!minds.has(game)) minds.set(game, { each: 0, sum: 0, seen: new Set(), casts: 0, hits: 0, rush: [], next: {}, rot: new Map(), angry: -1, near: 0, boss: false, crit: null, ward: false, shell: -1, marks: new WeakMap(), pool: 0 }); return minds.get(game); };
const styleOf = game => !game || game.pvp || game.guildWar ? null : game.stats?.ext.style ?? null;
const due = (game, mind, key, seconds) => { if (game.time < (mind.next[key] ?? 0)) return false; mind.next[key] = game.time + seconds; return true; };
const stunned = (game, e) => e.stunUntil > game.time || e.shakenUntil > game.time;
const cold = (game, e) => e.freezeUntil > game.time || e.chillUntil > game.time || e.frostUntil > game.time;
const ailing = (game, e, mind) => e.poisonUntil > game.time || e.burnUntil > game.time || e.bleedUntil > game.time || mind.rot.has(e);
let kit = null;
const attack = weapon => !!weapon && !kit?.basic(weapon.id) && !["buff", "orbit"].includes(weapon.type);
const PART = "Eco";

/** 冷卻倍率；主程式每次放完招都會問。 */
export function styleCooldown(game, weapon) {
  const fx = styleOf(game);
  if (!fx || !attack(weapon)) return 1;
  const mind = mindOf(game);
  if (fx.castFree && Math.random() < freeChance(fx.castFree)) return .05; // 加總最多 60%，超過的換成傷害
  if (fx.castRush) mind.rush = mind.rush.filter(t => t > game.time - 4);
  return (1 + (fx.slow ?? 0)) / (1 + (fx.castRush ?? 0) * Math.min(5, mind.rush.length));
}
/** 這一下必定暴擊時加滿暴擊率。 */
export const styleCrit = game => styleOf(game)?.critFourth && mindOf(game).hits % 4 === 3 ? 1 : 0;
/** 各種「每秒最多一次」的回復共用一個冷卻，點了兩條以上取先觸發的。 */
const mend = (game, mind, share) => { if (!game.player.dead && due(game, mind, "mend", 1)) game.healPlayer(game.stats.maxHp * share); };
/** 雙重施放的那一次：傳回威力，並決定要不要再多放。 */
export function styleEcho(game, weapon, aim) {
  const fx = styleOf(game);
  if (!fx || !attack(weapon)) return 1;
  if (fx.echoMend) mend(game, mindOf(game), fx.echoMend);
  const power = 1 + (fx.echoPower ?? 0), more = Math.floor(fx.echoMore ?? 0) + (Math.random() < (fx.echoMore ?? 0) % 1 ? 1 : 0);
  for (let i = 1; i <= Math.min(3, more); i++) game.schedule(.22 * i, () => {
    if (game.player.dead) return;
    const now = aim?.kind === "enemy" ? weapon.echoAim(game, aim) : aim;
    if (now) weapon.fireBoosted(game, now, power);
  });
  return power;
}

/** 招式給自己的增益有幾種。 */
const ownBuffs = game => { const found = new Set(); for (const buff of game.buffs.values()) if (buff.skill && buff.until > game.time && game.weapons.some(w => w.id === buff.skill)) found.add(buff.skill); return found.size; };
/** 增益時間：安可只算自己的招式給自己的正面效果。 */
export const styleBuffTime = (game, effect, value, seconds, skill) => styleOf(game)?.encore && value > 0 && effect !== "slow" && effect !== "silence" && game.weapons.some(w => w.id === skill) ? seconds * 2 : seconds;
/** 治療量：祝禱放大，滿血多出來的交給聖光滿溢。 */
export function styleHeal(game, value) {
  const fx = styleOf(game);
  if (!fx || !(value > 0)) return value;
  const healed = value * (1 + (fx.grace ?? 0));
  if (fx.overflow) mindOf(game).pool += Math.max(0, game.hp + healed - game.stats.maxHp);
  return healed;
}

export function installStyles(listeners, native) {
  kit = native;
  const { ring } = native, near = (game, at, r) => game.enemiesInRadius(at.x, at.y, r).filter(e => !e.dead);
  const strike = (game, e, damage, src) => { if (!e.dead && damage > 0) game.damageEnemy(e, damage, { src, part: PART, final: true }); };
  const main = game => game.weapons.find(attack)?.id;
  // each：最近每秒對一隻敵人造成多少傷害，附帶效果的威力都跟著它走，不受單發大小影響。
  const blast = (game, at, r, damage, color) => { ring?.(game, { x: at.x, y: at.y }, r, color, 380); const src = main(game); for (const e of near(game, at, r)) strike(game, e, damage, src); };
  const hold = (game, e, key, until) => { e[key] = Math.max(e[key] ?? 0, until); };
  const stun = (game, e, fx, secs = 1) => e.def?.boss ? hold(game, e, "shakenUntil", game.time + 2) : hold(game, e, "stunUntil", game.time + secs * (1 + (fx.stunLong ?? 0)));
  const freeze = (game, e, fx, secs = 1) => { if (e.def?.boss) return hold(game, e, "frostUntil", game.time + 2); hold(game, e, "freezeUntil", game.time + secs * (1 + (fx.coldLong ?? 0))); e.petrified = false; };
  const haunt = (game, mind, n) => {
    const foes = near(game, game.player, 420);
    for (let i = 0; i < n && foes.length; i++) { const e = foes[Math.floor(Math.random() * foes.length)]; ring?.(game, { x: e.x, y: e.y }, 34, 0xd0b8ff, 260); for (const o of near(game, e, 80)) strike(game, o, mind.each * SPIRIT, main(game)); }
  };

  listeners.cast.push((game, weapon) => {
    const fx = styleOf(game);
    if (!fx || !attack(weapon)) return;
    const mind = mindOf(game);
    mind.casts++;
    if (fx.castRush) mind.rush.push(game.time);
    if (fx.castWard && !mind.ward && mind.casts % fx.castWard === 0) { mind.ward = true; ring?.(game, { x: game.player.x, y: game.player.y }, 46, 0x7fd4ff, 420); }
    if (fx.castNova && mind.casts % 8 === 0) blast(game, game.player, 190 * game.stats.areaMult, mind.each * fx.castNova, 0x7fd4ff);
    if (fx.sweep && mind.casts % 5 === 0) { const at = { x: game.player.x, y: game.player.y }; blast(game, at, 210 * game.stats.areaMult, mind.each * fx.sweep, 0xffd76a); for (const e of near(game, at, 210 * game.stats.areaMult)) stun(game, e, fx, .6); }
    if (fx.quake && mind.casts % 6 === 0) blast(game, game.player, 420, mind.each * fx.quake, 0xff9a5c);
  });
  // 雙重施放、穿透、不用等冷卻溢出的部分。final 是由另一次命中換算來的傷害，已經乘過了。
  listeners.damageMult.push((game, _enemy, hit) => {
    if (hit.final || !hit.src) return 1;
    const weapon = game.weapons.find(w => w.id === hit.src);
    return overflowMult(game, weapon, !!weapon && !["buff", "orbit"].includes(weapon.type));
  });
  listeners.damageMult.push((game, enemy, hit, crit) => {
    const fx = styleOf(game);
    if (!fx || hit.final || !hit.src || kit.basic(hit.src)) return 1;
    const mind = mindOf(game);
    mind.crit = crit ? hit : null;
    let more = 1 + (fx.crowd ?? 0) * Math.min(10, mind.near), x = 1 + (fx.power ?? 0);
    if (fx.stunHurt && stunned(game, enemy)) more += fx.stunHurt; else if (fx.stunOnly && !stunned(game, enemy)) x *= 1 - fx.stunOnly;
    if (fx.coldHurt && cold(game, enemy)) more += fx.coldHurt; else if (fx.coldOnly && !cold(game, enemy)) x *= 1 - fx.coldOnly;
    if (fx.rotHurt && ailing(game, enemy, mind)) more += fx.rotHurt;
    if (mind.angry > game.time) more += fx.rage ?? 0;
    if (fx.cull && enemy.hp < enemy.maxHp * .35) more += fx.cull;
    if (fx.mark) { if (mind.marks.get(enemy) > game.time) more += fx.mark; mind.marks.set(enemy, game.time + 4); }
    if (fx.special && hit.src === main(game)) more += fx.special;
    if (fx.ally && COMPANIONS.has(hit.src)) more += fx.ally;
    if (fx.charge || fx.encore) { const n = ownBuffs(game); more += (fx.charge ?? 0) * Math.min(3, n) + (fx.encore ?? 0) * Math.min(4, n); }
    if (fx.far || fx.snipe) { const far = Math.hypot(enemy.x - game.player.x, enemy.y - game.player.y); if (far >= 150) more += fx.far ?? 0; if (fx.snipe) more += fx.snipe * Math.max(-.5, Math.min(1, (far - 120) / 120)); }
    if (fx.critOnly && !crit) x *= 1 - fx.critOnly;
    if (fx.lone && mind.near < 3 && !mind.boss) x *= 1 - fx.lone;
    return more * Math.max(.2, x);
  });
  listeners.hit.push((game, enemy, dealt, hit) => {
    const fx = styleOf(game);
    if (!fx || hit.final || !(dealt > 0) || !hit.src) return;
    if (kit.basic(hit.src)) {
      if (fx.free && !hit.part && Math.random() < fx.free && due(game, mindOf(game), "free", .5)) { const weapon = game.weapons.find(attack), aim = weapon && !weapon.isCasting() ? weapon.aim(game) : null; if (aim) weapon.fireBoosted(game, aim, .5); }
      return;
    }
    const mind = mindOf(game), crit = mind.crit === hit, boss = !!enemy.def?.boss;
    mind.sum += dealt; mind.seen.add(enemy);
    mind.hits++;
    const chance = game.stats.stunChance;
    if (chance > 0 && (boss || fx.stunLong) && Math.random() < chance) stun(game, enemy, fx);
    if (fx.chill && Math.random() < fx.chill) freeze(game, enemy, fx);
    if (fx.coldCull && !boss && enemy.freezeUntil > game.time && enemy.hp > 0 && enemy.hp < enemy.maxHp * fx.coldCull) game.schedule(.02, () => strike(game, enemy, enemy.maxHp * fx.coldCull + 1, hit.src));
    if (fx.rot) {
      const old = mind.rot.get(enemy), left = old ? old.left : 0;
      mind.rot.set(enemy, { left: left + dealt * fx.rot * (1 + game.stats.dotDmg), until: game.time + 3, src: hit.src });
    }
    if (fx.drain) game.stealLife(dealt * fx.drain);
    if (fx.bounce && due(game, mind, "bounce", .15)) { const side = near(game, enemy, 240).filter(e => e !== enemy).slice(0, 2); if (side.length) game.schedule(.1, () => { for (const e of side) strike(game, e, dealt * fx.bounce, hit.src); }); }
    if (!crit) return;
    if (fx.critMend) mend(game, mind, fx.critMend);
    if (fx.rotCrit && mind.rot.has(enemy) && due(game, mind, "detonate", .15)) {
      const { left } = mind.rot.get(enemy);
      mind.rot.delete(enemy);
      ring?.(game, { x: enemy.x, y: enemy.y }, 60, 0xa4d65a, 300);
      game.schedule(.03, () => strike(game, enemy, left * fx.rotCrit, hit.src));
    }
    if (fx.critSplash && due(game, mind, "splash", .04)) {
      const side = near(game, enemy, 95).filter(e => e !== enemy).slice(0, 3);
      if (side.length) game.schedule(.03, () => { for (const e of side) strike(game, e, dealt * fx.critSplash, hit.src); });
    }
    if (fx.critRush && due(game, mind, "critRush", .2)) for (const w of game.weapons) if (attack(w) && w.timer > .05) w.timer = Math.max(.05, w.timer - fx.critRush);
  });
  listeners.kill.push((game, enemy) => {
    const fx = styleOf(game);
    if (!fx) return;
    const mind = mindOf(game), rot = mind.rot.get(enemy), spot = { x: enemy.x, y: enemy.y };
    mind.rot.delete(enemy);
    if (rot && fx.rotSpread) for (const e of near(game, spot, 130).filter(e => e !== enemy).slice(0, 4)) { const old = mind.rot.get(e); mind.rot.set(e, { left: Math.max(old?.left ?? 0, Math.min((old?.left ?? 0) + rot.left * fx.rotSpread, mind.each * 8)), until: game.time + 3, src: rot.src }); } // 一路擴散不能越滾越大
    // 爆炸擊倒的敵人也會再爆，間隔拉開才不會一瞬間清光整張圖。
    const burst = (v, key, color, apply) => {
      if (!v || !due(game, mind, key, .15)) return;
      ring?.(game, spot, 120, color, 320);
      const side = near(game, spot, 120).filter(e => e !== enemy), damage = enemy.maxHp * v, src = main(game);
      game.schedule(.06, () => { for (const e of side) if (!e.dead) { apply(e); strike(game, e, damage, src); } });
    };
    burst(fx.killBurst, "killBurst", 0xff9a5c, () => {});
    if (fx.refresh && due(game, mind, "refresh", 2)) { const weapon = game.weapons.find(attack); if (weapon) game.schedule(.02, () => { weapon.timer = Math.min(weapon.timer, .3); }); }
    if (stunned(game, enemy)) burst(fx.stunBurst, "stunBurst", 0xffd76a, e => stun(game, e, fx));
    if (cold(game, enemy)) burst(fx.coldBurst, "coldBurst", 0x8fdcff, e => freeze(game, e, fx));
    if (fx.spiritRise && fx.spirit && Math.random() < fx.spiritRise && due(game, mind, "rise", .2)) haunt(game, mind, fx.spirit);
  });
  listeners.tick.push(game => {
    const fx = styleOf(game);
    if (!fx) return;
    const mind = mindOf(game);
    if ((fx.crowd || fx.lone || fx.crowdGuard) && due(game, mind, "near", .25)) { mind.near = near(game, game.player, 320).length; mind.boss = game.bosses?.some(b => !b.dead) ?? false; }
    if (mind.sum && due(game, mind, "each", 1)) { const now = mind.sum / mind.seen.size; mind.each = mind.each ? mind.each * .75 + now * .25 : now; mind.sum = 0; mind.seen.clear(); }
    if (mind.rot.size && due(game, mind, "rot", .5)) for (const [e, r] of [...mind.rot]) {
      if (e.dead || e.removed) { mind.rot.delete(e); continue; }
      const steps = Math.max(1, Math.round((r.until - game.time) / .5)), bite = r.left / steps;
      if (steps <= 1) mind.rot.delete(e); else r.left -= bite;
      strike(game, e, bite, r.src);
      if (fx.rotLeech) mend(game, mind, fx.rotLeech);
    }
    if (fx.spirit && due(game, mind, "spirit", 1)) haunt(game, mind, fx.spirit);
    if (fx.hallow && mind.each && due(game, mind, "hallow", 6)) {
      const at = { x: game.player.x, y: game.player.y }, r = 170 * game.stats.areaMult;
      kit.decal?.(game, { kind: "circle", ...at, r }, 0xffe9a0, 4);
      for (let s = 1; s <= 4; s++) game.schedule(s, () => { for (const e of near(game, at, r)) strike(game, e, mind.each * fx.hallow, main(game)); if (!game.player.dead && Math.hypot(game.player.x - at.x, game.player.y - at.y) < r) game.healPlayer(game.stats.maxHp * .01); });
    }
    if (fx.overflow && mind.pool >= game.stats.maxHp * .05 && due(game, mind, "overflow", 2)) { mind.pool = 0; blast(game, game.player, 170 * game.stats.areaMult, mind.each * fx.overflow, 0xffe9a0); }
    if (fx.royal && due(game, mind, "royal", 12)) { for (const e of near(game, game.player, 300)) stun(game, e, fx, 1); blast(game, game.player, 300, mind.each * fx.royal, 0xffcf5a); }
    if (fx.stunWave && due(game, mind, "wave", 5)) { ring?.(game, { x: game.player.x, y: game.player.y }, 260, 0xffd76a, 420); for (const e of near(game, game.player, 260)) stun(game, e, fx, 1.2); }
  });
  // 加傷排在最前面，免死與擋傷才看得到加過的數字；挨打才發動的留在後面。
  listeners.hurt.unshift((game, damage) => damage > 0 ? damage * (1 + (styleOf(game)?.taken ?? 0)) : damage);
  listeners.hurt.push((game, damage, from) => {
    const fx = styleOf(game);
    if (!fx || !(damage > 0)) return damage;
    const mind = mindOf(game);
    if (mind.shell > game.time) return 0;
    if (mind.ward) { mind.ward = false; ring?.(game, { x: game.player.x, y: game.player.y }, 60, 0x7fd4ff, 300); return 0; }
    if (fx.spiritGuard && due(game, mind, "guard", fx.spiritGuard)) { ring?.(game, { x: game.player.x, y: game.player.y }, 60, 0xd0b8ff, 300); return 0; }
    if (fx.brace && game.hp < game.stats.maxHp * .5) damage *= 1 - Math.min(.5, fx.brace);
    if (fx.crowdGuard) damage *= 1 - fx.crowdGuard * Math.min(10, mind.near);
    if (fx.stunGuard && from && stunned(game, from)) damage *= 1 - fx.stunGuard;
    if (fx.rage) mind.angry = game.time + 4;
    if (fx.backlash && due(game, mind, "backlash", 1)) game.schedule(.03, () => blast(game, game.player, 170, mind.each * fx.backlash, 0x9be29b));
    if (fx.riposte && due(game, mind, "riposte", 2.5)) game.schedule(.03, () => {
      const weapon = game.weapons.find(attack), aim = !game.player.dead && weapon?.aim(game);
      if (!aim) return;
      const kept = weapon.extraCast;
      weapon.extraCast = true;
      try { weapon.fireBoosted(game, aim, fx.riposte); } finally { weapon.extraCast = kept; }
    });
    // 保命放最後：看扣完這一下剩多少。
    const left = game.hp - damage, max = game.stats.maxHp;
    if (fx.coldShell && left < max * .35 && due(game, mind, "shell", fx.coldShell)) {
      mind.shell = game.time + 2.5;
      ring?.(game, { x: game.player.x, y: game.player.y }, 220, 0x8fdcff, 500);
      for (const e of near(game, game.player, 220)) freeze(game, e, fx, 2);
      return 0;
    }
    if (fx.lastStand && left <= 0 && due(game, mind, "last", fx.lastStand)) { mind.shell = game.time + 1; game.schedule(.02, () => game.player.dead || game.healPlayer(max * .35)); ring?.(game, { x: game.player.x, y: game.player.y }, 120, 0x9be29b, 500); return Math.max(0, Math.min(damage, game.hp - 1)); }
    return damage;
  });
}
