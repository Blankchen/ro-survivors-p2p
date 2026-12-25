// 第一章原本有幾關要打 12～17 分鐘，其他關卡最後的主王都在第 9 分鐘出場、12 分鐘結束。
// 這裡把整場等比例壓短：出怪順序、頭目強度和升級進度都照原本的比例走，只是比較快。
export const MVP_AT = 540, RUN_LENGTH = 720;
export const LONG_STAGES = Object.freeze(["prontera", "sunken", "byalan", "payon", "payon_cave", "louyang", "xmas"]);

/** 回傳縮短後的新關卡設定，不改原本的物件（故事版與其他關卡會共用其中的資料）。 */
export function shortenRun(script) {
  const pace = MVP_AT / script.bosses.at(-1).t, at = t => Math.round(t * pace), { ramp } = script;
  if (!(pace < 1)) return script;
  return {
    ...script,
    runLength: RUN_LENGTH,
    waves: script.waves.map((wave, i, all) => ({ ...wave, from: at(wave.from), to: i === all.length - 1 ? RUN_LENGTH : at(wave.to) })),
    bosses: script.bosses.map(boss => ({ ...boss, t: at(boss.t) })),
    ...(script.rare ? { rare: { ...script.rare, t: at(script.rare.t) } } : {}),
    ...(ramp ? { ramp: { ...ramp, full: ramp.full * pace, ...(ramp.early ? { early: { ...ramp.early, until: ramp.early.until * pace } } : {}) } } : {}),
    hpGrowth: (script.hpGrowth ?? 240) * pace,
    // 時間短、頭目又佔掉一段，打的怪少得比時間還多；經驗寶石多給一些，見到主王時的等級才會和原本差不多。
    gemExp: (script.gemExp ?? 1) / pace ** 2,
  };
}
