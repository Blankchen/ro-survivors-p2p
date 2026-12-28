import { CHAPTERS, chapterIndex, powerOf } from "./stages/chapters.js";

// 走位要有用：小怪近身攻擊有起手時間，離開就打不到；受傷後有短暫保護，不會同時被好幾隻疊著打。
export const SWING = Object.freeze({ windup: .5, reach: 26 });
export const GRACE = Object.freeze({ seconds: .7 });

/** 小怪碰到玩家：先揮擊，時間到了人還在旁邊才算打中。 */
export function swing(game, enemy) {
  game.schedule(SWING.windup, () => {
    const { player } = game;
    if (enemy.dead || enemy.removed || player.dead || enemy.stopped(game.time) || enemy.blindUntil > game.time || game.hiddenUntil > game.time) return;
    if (Math.hypot(player.x - enemy.x, player.y - enemy.y) < enemy.def.radius + SWING.reach) game.hurtPlayer(enemy.damage, enemy);
  });
}

/**
 * 保護時間內再受傷，只扣比前一下多出來的部分，所以被小怪輕輕碰一下不能拿來擋大招。
 * 對戰與討伐戰有自己的規則，不套用。
 */
export function afterGrace(game, loss) {
  if (game.pvp || game.raid || !(loss > 0)) return loss;
  if (game.graceUntil > game.time) {
    const extra = Math.max(0, loss - game.graceLoss);
    if (extra) game.graceLoss = loss;
    return extra;
  }
  game.graceUntil = game.time + GRACE.seconds;
  game.graceLoss = loss;
  return loss;
}

/** 好幾隻首領同時在場時輪流出招，預告才看得完。討伐戰有自己的節奏，不套用。 */
export const TURN = 2.4;
const turns = new WeakMap();
export function waitsTurn(game, boss) {
  const last = turns.get(game);
  return !game.raid && !!last && last.boss !== boss && !last.boss.dead && game.time - last.at < TURN && game.time >= last.at;
}
export function tookTurn(game, boss) { turns.set(game, { boss, at: game.time }); }

/**
 * 新手段（第一章一轉、第二章剛二轉）：只穿自己打到的裝備也要過得去，主王不能幾秒就把人打倒。
 * hp 是全部頭目的血量，dmg 只減頭目的傷害；小怪不變。用 tests/content-progression.mjs 量，越後面減得越少。
 */
export const STARTER = Object.freeze({
  prontera: { hp: .5, dmg: .42 }, sewer: { hp: .36, dmg: .42 }, sunken: { hp: .25, dmg: .36, mob: .8 }, byalan: { hp: .15, dmg: .32 }, payon: { hp: .19, dmg: .36 }, payon_cave: { hp: .09, dmg: .36, mob: .75 },
  geffen: { hp: .14, dmg: .48, mob: .65 }, goblin_camp: { hp: .38, dmg: .58, mob: .8 }, pyramid: { hp: .19, dmg: .6 }, orc_village: { hp: .26, dmg: .6 }, labyrinth: { hp: .5, dmg: .72 }, glast_heim: { hp: .65, dmg: .8 },
});

/** 第三章的職業經驗倍率：打完這一章大約 Job Lv 100，第四章起就能用三轉。 */
export const JOB_PACE = 3;
export const jobPace = stage => CHAPTERS[2].stages.includes(stage) ? JOB_PACE : 1;

/**
 * 升級速度跟著等級走，像 POE：前期很快，愈後面愈慢。主線打完大約 Lv 9X，最後幾級才要慢慢練。
 * levelPace 是 Base 經驗、jobRate 是 Job 經驗的倍率，都看目前的 Base 等級。
 */
export const levelPace = level => level < 30 ? 1 : level < 50 ? .7 : level < 90 ? .5 : level < 95 ? .3 : .15;
export const jobRate = level => level < 30 ? 1 : level < 60 ? .5 : .8;
/** 一場已經升了幾級：前 6 級照給（Base 50 級以前、以及一轉二轉的 Job 是 10 級），之後每多一級經驗打六折，剛轉職也不會一場跳二、三十級。 */
export const FULL_LEVELS = 6, EARLY_LEVELS = 10;
export const runPace = (gained, start = 99) => .6 ** Math.max(0, gained - (start < 50 ? EARLY_LEVELS : FULL_LEVELS) + 1);
/** 已經有別的角色練到三轉：還沒三轉的角色 Base 與 Job 經驗乘上這個倍率，一場能升的級數也放寬同樣倍數。自己三轉後就恢復正常。 */
export const FOLLOW_PACE = 2.5;
export const followPace = (hero, heroes) => !hero.thirdJob && heroes.some(other => other.id !== hero.id && other.id !== "dev" && !other.dev && other.thirdJob) ? FOLLOW_PACE : 1;

/** 裝備分數剛達到門檻的角色也要撐得住：後段關卡的怪物傷害打折。第四章起改看章節的難度表。 */
export const damageEase = (gsMin, stage, boss = false) => powerOf(stage)?.dmg ?? STARTER[stage]?.[boss ? "dmg" : "mob"] ?? (gsMin >= 1000 ? .55 : gsMin >= 490 ? .65 : 1);

/** 深淵之湖有三隻頭目，單人也要打得完；時鐘塔與生體研究所也調低，輸出低的法師、祭司才來得及。 */
const STAGE_BOSS_EASE = Object.freeze({ abyss_03: .5, clock_tower: .4, biolab_b1: .5 });

/** 剛達到門檻的角色要能在時限內打倒主王：斐揚洞穴（165）以後的頭目血量打折，更前面的本來就夠快。 */
/** 第四章起改看章節的難度表：主王要靠配裝才來得及在時限內打倒，小頭目加得比較少。 */
export const bossHpEase = (gsMin, stage, mini = false) => powerOf(stage)?.[mini ? "mini" : "mvp"] ?? STARTER[stage]?.hp ?? STAGE_BOSS_EASE[stage] ?? (gsMin >= 165 ? .9 : 1);

/**
 * 首領韌性：掉血速度超過「這麼多秒打完」的步調時開始減傷，打得越猛減得越多。輸出是步調的 4 倍時，大約快一倍打完。
 * 強的配裝還是比較快，但不會幾秒就結束。依目前是幾轉的章節決定；對戰、討伐戰、無限塔與深淵有自己的規則，不套用。
 */
export const TOUGH = Object.freeze({ 1: { mvp: 45, mini: 15 }, 2: { mvp: 75, mini: 25 }, 3: { mvp: 160, mini: 60 } });
const WINDOW = 3, pressure = new WeakMap();
export const stageRank = id => { const i = chapterIndex(id); return i < 0 || i > 2 ? 3 : i ? 2 : 1; };
const toughFor = (game, enemy) => enemy.def?.boss && !game.pvp && !game.raid && !game.endless && !game.isStory && !game.challenge?.abyss ? TOUGH[stageRank(game.stageId)][enemy.def.boss === "mvp" ? "mvp" : "mini"] : 0;
const decay = (row, now) => { row.sum *= Math.exp(-(now - row.at) / WINDOW); row.at = now; return row.sum; };
export function installToughness(listeners) {
  listeners.hit.push((game, enemy, dealt) => {
    if (!(dealt > 0) || !toughFor(game, enemy)) return;
    const row = pressure.get(enemy) ?? { sum: 0, at: game.time };
    decay(row, game.time); row.sum += dealt / enemy.maxHp; pressure.set(enemy, row);
  });
  listeners.damageMult.push((game, enemy) => {
    const seconds = toughFor(game, enemy), row = seconds && pressure.get(enemy);
    return row ? 1 / Math.max(1, decay(row, game.time) / WINDOW * seconds) : 1;
  });
}

/** 打主王的時限（秒）在關卡原本的設定上再多給一段；時間到仍會下隕石。 */
export const BOSS_EXTRA_SECONDS = 120;
export const bossTime = seconds => seconds + BOSS_EXTRA_SECONDS;
