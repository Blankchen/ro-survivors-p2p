import { CHAPTERS, chapterIndex, ORDER, powerOf } from "./stages/chapters.js";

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
 * 第三章起，敵人的強度跟著打到第幾波與主線進度往上爬，配裝才有差。乘在上面那些原本的數值上。
 * 每一格是 [第三章第一關, 最後一關]，或 [第三章第一關, 第四章最後一關, 最後一關]，中間按關卡順序等比例推算，章節之間不會突然跳一段。
 *   mvp、mini 頭目血量（mvp 以一般裝備 40～90 秒打完過關主王為準，再高裝備普通的人就打不完）；boss 頭目傷害；mobHp、mob 小怪的血量與傷害，各有 open 開場、late 第 9 分鐘兩組，中間慢慢上升。
 *   tough 首領韌性的秒數 [主王, 小頭目]：越後面的波減傷越少，輸出高低的差距越看得出來。
 * 過關前要讓只穿自己打到的裝備、照主線走的角色過得去；第 3 波要配好才過得去。用 tests/content-balance.mjs 與 tests/content-progression.mjs 量。
 */
export const PRESSURE = Object.freeze([
  { mvp: [3.7, 7, 7], mini: [1.3, 2], boss: [1.05, 1.6], mobHp: { open: [1.1, 1.2], late: [1.5, 2] }, mob: { open: [1.4, 2], late: [1.65, 2.5] }, tough: [80, 30] },
  { mvp: [4.3, 8, 9], mini: [2, 4], boss: [1.08, 1.6], mobHp: { open: [1.2, 1.3], late: [1.8, 2.7] }, mob: { open: [1.45, 2], late: [1.72, 2.5] }, tough: [60, 22] },
  { mvp: [5, 9.5, 15], mini: [2.5, 6.5], boss: [1.1, 1.7], mobHp: { open: [1.2, 1.4], late: [2, 3.3] }, mob: { open: [1.48, 2.1], late: [1.76, 2.7] }, tough: [50, 18] },
  { mvp: [5.6, 14, 25], mini: [3, 7, 10], boss: [1.1, 1.65, 1.8], mobHp: { open: [1.2, 1.5, 1.5], late: [2.1, 3.4, 4.4] }, mob: { open: [1.5, 2.1, 2.2], late: [1.8, 2.7, 2.9] }, tough: [40, 15] },
].map(Object.freeze));
const FROM = ORDER.indexOf(CHAPTERS[2].stages[0]), LATE = 540;
const TURNING = (ORDER.indexOf(CHAPTERS[3].stages.at(-1)) - FROM) / (ORDER.length - 1 - FROM);
const between = (from, to, at) => from * (to / from) ** at;
const climb = (steps, at) => steps.length === 2 ? between(...steps, at) : at < TURNING ? between(steps[0], steps[1], at / TURNING) : between(steps[1], steps[2], (at - TURNING) / (1 - TURNING));
/** 這一關在第三章到最後一關之間的位置，0～1；第一、二章與沒有章節的關卡（祭典、討伐、無限塔）是 null。支線算到它那一章的最後一關。 */
export function pressureAt(stage) {
  const chapter = chapterIndex(stage);
  if (chapter < 2) return null;
  const at = ORDER.indexOf(stage);
  return ((at < 0 ? ORDER.indexOf(CHAPTERS[chapter].stages.at(-1)) : at) - FROM) / (ORDER.length - 1 - FROM);
}
/** 只有單人、有分四級的一般遠征才套用。簡單模式、組隊、每週挑戰、深淵、無限塔、劇情與討伐戰照原本的數值。 */
export function pressureOf(game) {
  const { level, easy } = game.difficulty ?? {}, at = pressureAt(game.stageId);
  if (at === null || easy === 1 || !PRESSURE[level] || game.coop || game.challenge || game.endless || game.isStory || game.glastStory || game.raid || game.pvp || game.script?.arena) return null;
  return { at, level, row: PRESSURE[level] };
}
/** 過關那次主王血量另外打折的關卡：天津常常是還沒三轉就要打，血量維持原樣；生體研究所一次有六隻主王；第 7 章三關在暴擊溢出改少後降 15%。之後的波次照表。 */
export const GATE = Object.freeze({ c3_amatsu: .345, biolab_b1: .6, bd1_ma_lake: .85, bd1_marsh_f1: .85, bd1_marsh_b: .85 });
const mvpHp = (stage, level, at) => climb(PRESSURE[level].mvp, at) * (level ? 1 : GATE[stage] ?? 1);
const during = ({ open, late }, at, time) => { const from = climb(open, at); return from + (climb(late, at) - from) * Math.min(1, time / LATE); };
/** 這隻敵人現在出場的倍率：{ hp, damage }。 */
export function pressureOn(game, boss) {
  const now = pressureOf(game);
  if (!now) return { hp: 1, damage: 1 };
  // 過關後的每一波都照最晚的時候算，提早叫主王也一樣。
  const { at, level, row } = now, time = game.waveNo > 0 ? LATE : game.time;
  return boss ? { hp: boss === "mvp" ? mvpHp(game.stageId, level, at) : climb(row.mini, at), damage: climb(row.boss, at) }
    : { hp: during(row.mobHp, at, time), damage: during(row.mob, at, time) };
}

/** 說明與測試用：這一關打到第 level 波時，各項比過關前多幾倍（只算這張表的部分，小怪取第 9 分鐘）。第一、二章都是 1。 */
export function pressureVs(stage, level) {
  const at = pressureAt(stage), row = PRESSURE[level], base = PRESSURE[0];
  if (at === null || !row) return { mvp: 1, mini: 1, hp: 1, damage: 1 };
  const ratio = pick => climb(pick(row), at) / climb(pick(base), at);
  return { mvp: mvpHp(stage, level, at) / mvpHp(stage, 0, at), mini: ratio(r => r.mini), hp: ratio(r => r.mobHp.late), damage: ratio(r => r.mob.late) };
}

/**
 * 首領韌性：掉血速度超過「這麼多秒打完」的步調時開始減傷，打得越猛減得越多。輸出是步調的 4 倍時，大約快一倍打完。
 * 強的配裝還是比較快，但不會幾秒就結束。第三章起的一般遠征看 PRESSURE 的 tough，其他依目前是幾轉的章節決定；對戰、討伐戰、無限塔與深淵有自己的規則，不套用。
 */
export const TOUGH = Object.freeze({ 1: { mvp: 45, mini: 15 }, 2: { mvp: 75, mini: 25 }, 3: { mvp: 160, mini: 60 } });
const WINDOW = 3, pressure = new WeakMap();
export const stageRank = id => { const i = chapterIndex(id); return i < 0 || i > 2 ? 3 : i ? 2 : 1; };
const toughFor = (game, enemy) => {
  const { boss } = enemy.def ?? {};
  if (!boss || game.pvp || game.raid || game.endless || game.isStory || game.challenge?.abyss) return 0;
  const now = pressureOf(game), at = boss === "mvp" ? 0 : 1;
  return now ? now.row.tough[at] : TOUGH[stageRank(game.stageId)][at ? "mini" : "mvp"];
};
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
