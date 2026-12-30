// 素質門檻：自己點的 AGI、VIT、DEX、LUK 到 30、60、90 各給一個效果，讓主屬性以外的點數也看得出差別。
// 只看自己點的點數，裝備加的不算。說明與效果讀同一個數字；對戰不生效。純邏輯與掛鉤，不匯入主程式。
export const STEPS = Object.freeze([30, 60, 90]);
const pct = v => `${Math.round(v * 100)}%`;
export const PERKS = Object.freeze({
  agi: [
    { v: .08, text: v => [`移動速度 +${pct(v)}`, `+${pct(v)} movement speed`], stats: (s, v) => { s.speedMult += v; } },
    { v: .3, key: "tailwind", text: v => [`迴避成功後 3 秒，移動與冷卻快 ${pct(v)}`, `Dodging grants ${pct(v)} faster movement and cooldowns for 3 s`] },
    { v: .08, text: v => [`迴避 +${pct(v)}`, `+${pct(v)} dodge`], stats: (s, v) => { s.flee += v; } },
  ],
  vit: [
    { v: .06, text: v => [`減傷 ${pct(v)}`, `${pct(v)} less damage taken`], stats: (s, v) => { s.damageReduction += v; } },
    { v: .25, key: "recover", text: v => [`HP 低於 40% 時，5 秒內回復 ${pct(v)}（30 秒一次）`, `Below 40% HP, recover ${pct(v)} over 5 s (every 30 s)`] },
    { v: .4, key: "sturdy", text: v => [`單次受傷最多扣最大 HP 的 ${pct(v)}`, `No single hit takes more than ${pct(v)} of max HP`] },
  ],
  dex: [
    { v: .08, text: v => [`攻擊距離與範圍 +${pct(v)}`, `+${pct(v)} reach and area`], stats: (s, v) => { s.reachMult += v; s.areaMult += v; s.projSpeedMult += v; } },
    { v: .1, text: v => [`穿透機率 +${pct(v)}`, `+${pct(v)} pierce chance`], stats: (s, v) => { s.pierceChance += v; } },
    { v: .08, text: v => [`雙重施放 +${pct(v)}`, `+${pct(v)} double cast`], stats: (s, v) => { s.doubleChance += v; } },
  ],
  luk: [
    { v: .2, text: v => [`暴擊傷害 +${pct(v)}`, `+${pct(v)} critical damage`], stats: (s, v) => { s.critMult += v; } },
    { v: .15, text: v => [`掉寶率 +${pct(v)}`, `+${pct(v)} drop rate`], stats: (s, v) => { s.discovery += v; } },
    { v: .1, key: "lucky", text: v => [`${pct(v)} 機率完全不受傷，擋不掉的大招也算`, `${pct(v)} chance to take no damage, even from unavoidable hits`] },
  ],
});

/**
 * 一轉新手期的底子：hp 是多的血量，heavy 是被小怪衝撞時受傷的比例（新手期八成五的傷害來自衝撞），
 * boss 是被小王與主王打到時受傷的比例（法師撐到主王時，兩三下就倒）。
 * 盜賊要貼身打、法師血最少，所以特別容易死；服事反過來，靠治癒術幾乎不會死，所以 healing 讓招式補血少一點（藥水不變）。其他職業照舊。會看預告閃開的人不受影響，也不佔迴避上限。
 * 二轉有自己的血量，不再加；對戰與公會戰不套用。
 */
export const STARTER_GUARD = Object.freeze({
  thief: Object.freeze({ hp: 25, heavy: .5 }),
  mage: Object.freeze({ hp: 40, heavy: .5, boss: .7 }),
  acolyte: Object.freeze({ healing: .55 }),
});
export const starterHp = (stats, job) => { const guard = STARTER_GUARD[job]; if (guard) { if (guard.hp) stats.maxHp += guard.hp; if (guard.heavy) stats.ext.heavyTaken = guard.heavy; if (guard.boss) stats.ext.bossTaken = guard.boss; if (guard.healing) stats.skillHealMult = (stats.skillHealMult ?? 1) * guard.healing; } };

/** AGI 每點的迴避。對戰與公會戰沒有套用，那邊維持原本的 0.2%。 */
export const AGI_FLEE = .0035;
/** 紫色招式不能完全閃掉，但迴避成功只受一半；一下就倒的即死招不算。 */
export function purpleDodge(game, part, random = Math.random) {
  if (game.pvp || game.guildWar || game.player.dead || !(part < 1)) return false;
  const buff = game.buffValue("flee"), flee = 1 - (1 - game.stats.flee) * (1 - Math.max(0, buff));
  return flee > 0 && random() < flee;
}

/** 開到第幾個門檻：0～3。 */
export const reached = points => STEPS.filter(step => (points ?? 0) >= step).length;
/** 把點數達到的效果加進能力；觸發型的記在 ext.perks。 */
export function applyStatPerks(stats, points) {
  const own = {};
  for (const [id, list] of Object.entries(PERKS)) for (const perk of list.slice(0, reached(points[id]))) if (perk.stats) perk.stats(stats, perk.v); else own[perk.key] = perk.v;
  if (Object.keys(own).length) stats.ext.perks = own;
}

const memory = new WeakMap();
const stateOf = game => { if (!memory.has(game)) memory.set(game, { windUntil: -1, healUntil: -1, healReady: 0 }); return memory.get(game); };
const perkOf = (game, key) => game.pvp ? 0 : game.stats?.ext?.perks?.[key] ?? 0;
const windy = game => perkOf(game, "tailwind") && stateOf(game).windUntil > game.time ? perkOf(game, "tailwind") : 0;
/** 迴避成功時呼叫。 */
export function perkDodge(game) { if (perkOf(game, "tailwind")) stateOf(game).windUntil = game.time + 3; }
export const perkSpeed = game => 1 + windy(game);
export const perkCooldown = game => 1 / (1 + windy(game));

export function installStatPerks(listeners, { ring, random = Math.random } = {}) {
  listeners.hurt.push((game, damage, enemy) => {
    if (!(damage > 0)) return damage;
    const guard = enemy?.def?.boss && !game.pvp && damage < game.stats.maxHp ? game.stats.ext?.bossTaken : 0; // 一下就倒的即死招不減
    if (guard) damage = Math.max(1, Math.round(damage * guard));
    const lucky = perkOf(game, "lucky"), sturdy = perkOf(game, "sturdy");
    if (lucky && random() < lucky) { ring?.(game, game.player, 55, 0xffe58a, 260); return 0; }
    return sturdy ? Math.min(damage, Math.max(1, Math.round(game.stats.maxHp * sturdy))) : damage;
  });
  listeners.tick.push((game, dt) => {
    const heal = perkOf(game, "recover");
    if (!heal || game.player.dead) return;
    const state = stateOf(game), max = game.stats.maxHp;
    if (game.hp < max * .4 && game.time >= state.healReady) { state.healReady = game.time + 30; state.healUntil = game.time + 5; ring?.(game, game.player, 70, 0x9be29b, 420); }
    if (state.healUntil > game.time) game.hp = Math.min(max, game.hp + max * heal * dt / 5);
  });
}

/** 素質頁每一項底下的三個門檻；已經拿到的亮起來。 */
export function perkHtml(id, points, text) {
  const list = PERKS[id];
  if (!list) return "";
  const got = reached(points);
  return `<div class="prim-perks">${list.map((perk, i) => { const [zh, en] = perk.text(perk.v); return `<span class="${i < got ? "on" : ""}"><b>${STEPS[i]}</b>${text(en, zh)}</span>`; }).join("")}</div>`;
}
