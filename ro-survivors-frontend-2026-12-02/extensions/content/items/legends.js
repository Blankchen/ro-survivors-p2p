// 聖物裝備：有自己的名字，詞條固定，不能洗。數值跟著裝備階級走，仍可強化、鑲卡。
//
// 聖物不另外記欄位，由「底材＋詞條組合」辨認，所以存檔、匯出、交易與查看裝備都不必改格式。
// 每件都含一般隨機詞條抽不到的「全部傷害」(dmg)，不會和洗出來的裝備混淆。
/** 每一階、每一倍率的數值。 */
export const UNIT = { str: 1, agi: 1, vit: 1, int: 1, dex: 1, luk: 1, crit: .01, pierce: .01, cd: .01, area: .01, hp: 5, armor: .4, spd: .01, flee: .01,
  discovery: .03, dmg: .01, cast: .01, regen: .1, basic: .05 };
export const LEGEND_QUALITY = 5;
/** 專屬色：避開綠藍紫橘紅五個可洗品質，樣式在 standalone-content.css 的 .is-relic。 */
export const RELIC_COLOR = "#0b948a";

// [底材, [英, 中, 葡], 詞條與倍率]。一般詞條的倍率是 1；交易會擋超過 3 倍的數值，這裡最高 2.5。
const row = (itemId, name, stats) => Object.freeze({ itemId, name, stats: Object.entries(stats) });
export const LEGENDS = Object.freeze([
  row(1139, ["Soul Eater", "噬魂", "Devora-Almas"], { dmg: 2, str: 2, cd: 2.5, crit: 2, hp: 2 }),
  row(1185, ["Dragonbane", "屠龍", "Mata-Dragões"], { dmg: 3, str: 2.5, area: 2, crit: 2, pierce: 2 }),
  row(1237, ["Lightless", "無光", "Sem Luz"], { dmg: 2, luk: 2.5, crit: 2.5, cd: 2, flee: 2 }),
  row(1291, ["Shadowless", "絕影", "Sem Sombra"], { dmg: 2.5, agi: 2.5, crit: 2.5, cd: 2, spd: 1.5 }),
  row(1308, ["Goldrush", "鎏金", "Febre do Ouro"], { dmg: 2, str: 2.5, area: 2, hp: 2.5, discovery: 2 }),
  row(1387, ["Earthshaker", "撼地", "Abala-Terra"], { dmg: 3, str: 2.5, area: 2.5, hp: 2, armor: 2 }),
  row(1411, ["Vanguard", "先鋒", "Vanguarda"], { dmg: 2, str: 2, pierce: 2.5, armor: 2.5, hp: 2 }),
  row(1471, ["Skyburner", "焚天", "Queima-Céus"], { dmg: 3, str: 2.5, area: 2.5, pierce: 2, cd: 1.5 }),
  row(1527, ["Verdict", "聖裁", "Veredito"], { dmg: 2, int: 2, vit: 2, area: 2.5, regen: 2 }),
  row(1551, ["Revelation", "天啟", "Revelação"], { dmg: 2.5, int: 2.5, cast: 2.5, area: 2, hp: 2 }),
  row(1614, ["Starfall", "星隕", "Queda Estelar"], { dmg: 3, int: 2.5, cast: 2.5, area: 2, cd: 2 }),
  row(1744, ["Cloudpiercer", "穿雲", "Fura-Nuvens"], { dmg: 2.5, dex: 2.5, pierce: 2.5, crit: 2, cd: 2 }),
  row(1846, ["Armybreaker", "破軍", "Rompe-Exércitos"], { dmg: 2.5, str: 2.5, cd: 2.5, crit: 2, armor: 2 }),
  row(1866, ["Warpath", "修羅", "Senda da Guerra"], { dmg: 2.5, str: 2, agi: 2, cd: 2.5, flee: 2 }),
  row(1912, ["Soulsong", "鎮魂", "Canto da Alma"], { dmg: 2.5, dex: 2.5, area: 2.5, cd: 2, spd: 1.5 }),
  row(1970, ["Nightshade", "夜棘", "Beladona"], { dmg: 2.5, dex: 2.5, crit: 2.5, area: 2, flee: 2 }),
  row(13109, ["Quickdraw", "疾電", "Saque Rápido"], { dmg: 2.5, dex: 2, agi: 2, cd: 2.5, crit: 2 }),
  row(13161, ["Thunderclap", "雷鳴", "Trovoada"], { dmg: 3, dex: 2.5, area: 2.5, crit: 2, hp: 2 }),
  row(13175, ["Deadeye", "死線", "Olho Mortal"], { dmg: 2.5, dex: 2.5, crit: 2.5, pierce: 2.5, cd: 1.5 }),
  row(13308, ["Windgod", "風神", "Deus do Vento"], { dmg: 2.5, dex: 2.5, area: 2, pierce: 2, spd: 2 }),
  row(5002, ["Sovereign", "王者", "Soberano"], { dmg: 2, cd: 2, crit: 2, hp: 2.5, armor: 2 }),
  row(5421, ["Burning Gaze", "灼視", "Olhar Ardente"], { dmg: 2, crit: 2.5, area: 2, luk: 2 }),
  row(5548, ["Bloodrose", "血薔薇", "Rosa de Sangue"], { dmg: 1.5, hp: 2.5, regen: 2.5, crit: 2 }),
  row(2375, ["Undying", "不滅", "Imortal"], { dmg: 1.5, hp: 2.5, armor: 2.5, vit: 2.5, regen: 2.5 }),
  row(2153, ["Sanctuary", "聖壁", "Santuário"], { dmg: 1, armor: 2.5, hp: 2.5, vit: 2, cd: 2 }),
  row(2524, ["Phantom", "幻影", "Fantasma"], { dmg: 1.5, flee: 2.5, agi: 2, cd: 2, spd: 2 }),
  row(2475, ["Galewalker", "疾風", "Anda-Vendaval"], { dmg: 1, spd: 2.5, flee: 2.5, hp: 2, cd: 2 }),
  row(2621, ["Titan", "巨力", "Titã"], { dmg: 2, str: 2.5, crit: 2, area: 2, hp: 2 }),
  row(2645, ["Moonlight", "月華", "Luar"], { dmg: 2, dex: 2.5, cd: 2.5, crit: 2, spd: 1.5 }),
  row(2648, ["Archmage", "大賢者", "Arquimago"], { dmg: 2, int: 2.5, cast: 2.5, cd: 2, regen: 2 }),
]);

const signature = stats => stats.join();
const byStats = new Map(LEGENDS.map(legend => [signature(legend.stats.map(([stat]) => stat)), legend]));

/** 從詞條組合認出聖物；名稱只看詞條，因為有些畫面只拿得到詞條。 */
export const byAffixes = affixes => affixes?.length ? byStats.get(signature(affixes.map(a => a.stat))) : undefined;
export function legendOf(item) {
  const legend = byAffixes(item?.affixes);
  return legend?.itemId === item?.itemId ? legend : undefined;
}
export const legendAffixes = (legend, tier) => legend.stats.map(([stat, times]) => ({ stat, value: Number((UNIT[stat] * times * Math.max(1, tier)).toFixed(3)) }));

/** 這個角色能穿的聖物。like 是要改造的底材：限同部位，武器還要同類型，才不會和副手衝突。 */
export function candidates(gear, wearable, like) {
  return LEGENDS.filter(({ itemId }) => {
    const def = gear[itemId];
    return def && wearable(def) && (!like || def.slot === like.slot && (def.slot !== "weapon" || def.wtype === like.wtype));
  });
}
export const pick = (list, random = Math.random) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];
