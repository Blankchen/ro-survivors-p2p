// 星盤珠寶：打贏關卡頭目會掉，嵌在星盤的珠寶插槽上，改變同一區、同一圈的星。每一種的作用寫在 ../board/jewels.js。
// 數量記在共用倉庫的 materials 裡（和通貨石一樣），全部角色共用；嵌著不會消耗，隨時免費更換。
// 一種只能嵌一個，拿到越多顆階級越高。

/** 各階需要的顆數。 */
export const RANKS = Object.freeze([1, 3, 6]);

export const JEWELS = Object.freeze([
  { id: "bright", color: "#f2c94c", zh: "倍輝珠寶", en: "Brilliant Jewel" },
  { id: "moon", color: "#cfd8ea", zh: "滿月珠寶", en: "Full Moon Jewel" },
  { id: "focus", color: "#ff7a59", zh: "聚芒珠寶", en: "Focus Jewel" },
  { id: "stone", color: "#7fb77e", zh: "磐石珠寶", en: "Bedrock Jewel" },
  { id: "swift", color: "#5ec8d8", zh: "疾星珠寶", en: "Swift Star Jewel" },
  { id: "prism", color: "#d58cf0", zh: "稜鏡珠寶", en: "Prism Jewel" },
  { id: "void", color: "#6b63c9", zh: "虛空珠寶", en: "Void Jewel" },
  { id: "leap", color: "#4f9dff", zh: "躍星珠寶", en: "Leaping Star Jewel" },
].map(Object.freeze));

const byId = new Map(JEWELS.map(jewel => [jewel.id, jewel]));
export const jewelOf = id => byId.get(id) ?? null;
const key = id => `star_jewel_${id}`;
export const jewelCount = (materials, id) => Math.max(0, Math.floor(Number(materials?.[key(id)])) || 0);
/** 目前幾階；一顆都沒有是 0。 */
export const jewelRank = count => RANKS.filter(need => count >= need).length;
let materials = () => ({});
/** 珠寶數量從哪裡讀（共用倉庫的材料）。 */
export const configureJewels = read => { materials = read; };
export const ownedJewels = () => { const own = materials(); return JEWELS.map(jewel => ({ jewel, count: jewelCount(own, jewel.id) })); };
export const nextRank = count => RANKS.find(need => count < need) ?? null;

/** 圖示：切面寶石，顏色跟著種類。 */
export const jewelIcon = jewel => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M7 3h10l5 7-10 12L2 10z" fill="${jewel.color}" stroke="#1a1430" stroke-width="1.4" stroke-linejoin="round"/><path d="M7 3l5 7 5-7zM2 10h10v12z" fill="#fff" fill-opacity=".32"/><path d="M12 10h10L12 22z" fill="#000" fill-opacity=".18"/><path d="M2 10h20M7 3l5 7 5-7M12 10v12" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width=".7"/></svg>`)}`;

/** 打贏一場掉珠寶的機率：第 1 章 20%，每後一章 +7%，難度越高越多，最多 80%。沒有章節的關卡（祭典、討伐）算第 1 章。 */
export const jewelChance = ({ win, chapter = 0, loot = 1 }) => win ? Math.min(.8, (.2 + .07 * Math.max(0, chapter)) * loot) : 0;
/** 這一場掉哪一種，沒掉是 null。第一次打贏一定掉；已經滿階的不再掉。 */
export function rollJewel(materials, run, random = Math.random) {
  const chance = jewelChance(run), left = JEWELS.filter(jewel => jewelCount(materials, jewel.id) < RANKS.at(-1));
  if (!chance || !left.length || JEWELS.some(jewel => jewelCount(materials, jewel.id)) && random() >= chance) return null;
  return left[Math.min(left.length - 1, Math.floor(random() * left.length))].id;
}
export const addJewel = (stash, id) => { stash.materials = { ...stash.materials, [key(id)]: jewelCount(stash.materials, id) + 1 }; };
