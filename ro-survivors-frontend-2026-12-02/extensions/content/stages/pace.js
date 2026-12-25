// 第一章原本有幾關要打 12～17 分鐘，其他關卡最後的主王都在第 9 分鐘出場、12 分鐘結束。
// 這裡把整場等比例壓短：出怪順序、頭目強度和升級進度都照原本的比例走，只是比較快。
export const MVP_AT = 540, RUN_LENGTH = 720;
export const LONG_STAGES = Object.freeze(["prontera", "sunken", "byalan", "payon", "payon_cave", "louyang", "xmas"]);

/** 哥布靈營地：頭目 3 分鐘、主王 6 分半才出場，中間多半在等，改成主王 4 分半出場。 */
export const GOBLIN_CAMP = Object.freeze({ mvpAt: 270, runLength: 390 });
/**
 * 哥布靈王座：王一開場就在，但坐在王座上打不到，只有時間到才下場。原本是第 3、6、9 分鐘，
 * 再強也要等滿 9 分鐘才能打完；改成第 1、2、3 分半下場，出怪與難度跟著等比例提早。
 */
export const THRONE = Object.freeze({ mvpAt: 210, runLength: 210, from: 540, gems: 1.2 });
export const THRONE_PHASES = Object.freeze([{ at: 60, secs: 40, hp: .75, skills: 6 }, { at: 130, secs: 40, hp: .5, skills: 7 }, { at: 210, secs: 0, hp: 0, skills: 9 }]);
export const THRONE_BOSS_HP = .4;
/** 營地提早打王，角色少練一段，頭目血量也跟著少。 */
export const CAMP_BOSS_HP = .6;

/** 回傳縮短後的新關卡設定，不改原本的物件（故事版與其他關卡會共用其中的資料）。 */
export function shortenRun(script, { mvpAt = MVP_AT, runLength = RUN_LENGTH, from = script.bosses.at(-1).t, gems = 2 } = {}) {
  const pace = mvpAt / from, at = t => Math.round(t * pace), { ramp } = script;
  if (!(pace < 1)) return script;
  return {
    ...script,
    runLength,
    waves: script.waves.map((wave, i, all) => ({ ...wave, from: at(wave.from), to: i === all.length - 1 ? runLength : at(wave.to) })),
    bosses: script.bosses.map(boss => ({ ...boss, t: Math.max(1, at(boss.t)) })),
    ...(script.rare ? { rare: { ...script.rare, t: at(script.rare.t) } } : {}),
    ...(ramp ? { ramp: { ...ramp, full: ramp.full * pace, ...(ramp.early ? { early: { ...ramp.early, until: ramp.early.until * pace } } : {}) } } : {}),
    hpGrowth: (script.hpGrowth ?? 240) * pace,
    // 時間短、頭目又佔掉一段，打的怪少得比時間還多；經驗寶石多給一些，見到主王時的等級才會和原本差不多。
    gemExp: (script.gemExp ?? 1) / pace ** gems,
  };
}

/** 只把頭目血量打折，其他不動。 */
export const softenBosses = (script, share) => ({ ...script, bossHp: Object.fromEntries(Object.entries(script.bossHp).map(([id, hp]) => [id, Math.round(hp * share)])) });
