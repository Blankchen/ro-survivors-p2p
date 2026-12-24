// 首領必掉裝備，以及無限塔的首領裝備。
//
// 一般關卡：首領照原本的機率判定，一件都沒掉時補一件；同一組的首領算一隻，最後倒下的那隻負責掉。
// 無限塔：過層入帳時，這一層每隻首領給一件，直接進背包（塔的同一層只會入帳一次，續玩不會重複拿）。
export const TIERS_FROM = 3;

/** 從掉落表挑一件必掉的裝備；自己沒有掉落表時用 fallback（同一關其他首領的表）。 */
export function pickBossGear(table, fallback, random, chance) {
  const rows = table?.length ? table : fallback ?? [];
  if (!rows.length) return null;
  const weights = rows.map(row => chance(row.id, row.rate, true));
  let at = random() * weights.reduce((sum, w) => sum + w, 0);
  for (let i = 0; i < rows.length; i++) if ((at -= weights[i]) < 0) return rows[i].id;
  return rows.at(-1).id;
}

/** 首領的高品質加成：第 3 階關卡為 1，之後每階多 4%。 */
export const bossTilt = tier => 1 + .04 * Math.max(0, tier - TIERS_FROM);

/** 無限塔的裝備階級：每 25 層高一階，且不低於這一層所屬關卡的階級。 */
export const towerTier = (floor, stageTier = 1) => Math.max(stageTier, 1 + Math.floor(Math.max(0, floor) / 25));

/** 無限塔的裝備品質（0 普通～4 傳說）。小頭目至少 1、MVP 至少 2；樓層越高、探索越高，越容易出好的。 */
export function towerQuality(minimum, floor, discovery, random) {
  const tilt = (1 + Math.max(0, floor) / 60) * (1 + Math.max(0, discovery) / (1 + Math.max(0, discovery)));
  const weights = [55, 25, 13, 6.6, 1.5].map((w, q) => q < minimum ? 0 : w * tilt ** (q - minimum));
  let at = random() * weights.reduce((sum, w) => sum + w, 0);
  for (let q = 0; q < weights.length; q++) if ((at -= weights[q]) < 0) return q;
  return minimum;
}

/** 一層的首領裝備：[{ id, quality, tier, src }]。bosses 是這一層的 [{ id, mvp }]，table(id) 回傳掉落表。 */
export function towerLoot({ floor, stageTier, bosses, table, discovery = 0, random = Math.random, chance }) {
  const fallback = bosses.flatMap(boss => table(boss.id) ?? []), tier = towerTier(floor, stageTier);
  return bosses.flatMap(boss => {
    const id = pickBossGear(table(boss.id), fallback, random, chance);
    return id == null ? [] : [{ id, quality: towerQuality(boss.mvp ? 2 : 1, floor, discovery, random), tier, src: boss.id }];
  });
}
