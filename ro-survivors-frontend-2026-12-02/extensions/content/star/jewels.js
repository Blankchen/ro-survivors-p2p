// 星盤珠寶：打贏關卡頭目會掉，嵌在星位上，改變同一區附近星點的效果。
// 數量記在共用倉庫的 materials 裡（和通貨石一樣），全部角色共用；嵌著不會消耗，隨時免費更換。
// 一種只能嵌一個，拿到越多顆階級越高。

/** 影響範圍：同一區、沿著連線 4 步以內。 */
export const JEWEL_RANGE = 4;
/** 各階需要的顆數。 */
export const RANKS = Object.freeze([1, 3, 6]);

/** kind：boost 小點放大、full 小點以滿值計算、turn 小點改成別的作用、facet 大點加暴擊、empty 沒點亮的星點加傷害、leap 不用連線。v 是各階數值。 */
export const JEWELS = Object.freeze([
  { id: "bright", kind: "boost", v: [.8, 1.1, 1.5], color: "#f2c94c", zh: "倍輝珠寶", en: "Brilliant Jewel" },
  { id: "moon", kind: "full", v: [.7, .85, 1], color: "#cfd8ea", zh: "滿月珠寶", en: "Full Moon Jewel" },
  { id: "focus", kind: "turn", to: "mainDmg", v: [.05, .065, .08], color: "#ff7a59", zh: "聚芒珠寶", en: "Focus Jewel" },
  { id: "stone", kind: "turn", to: "hp", v: [.03, .04, .05], color: "#7fb77e", zh: "磐石珠寶", en: "Bedrock Jewel" },
  { id: "swift", kind: "turn", to: "mainCd", v: [.035, .045, .055], color: "#5ec8d8", zh: "疾星珠寶", en: "Swift Star Jewel" },
  { id: "prism", kind: "facet", v: [.008, .01, .012], crit: [.02, .03, .04], color: "#d58cf0", zh: "稜鏡珠寶", en: "Prism Jewel" },
  { id: "void", kind: "empty", v: [.008, .01, .012], color: "#6b63c9", zh: "虛空珠寶", en: "Void Jewel" },
  { id: "leap", kind: "leap", v: [.1, .07, .04], color: "#4f9dff", zh: "躍星珠寶", en: "Leaping Star Jewel" },
].map(Object.freeze));

const byId = new Map(JEWELS.map(jewel => [jewel.id, jewel]));
export const jewelOf = id => byId.get(id) ?? null;
const key = id => `star_jewel_${id}`;
export const jewelCount = (materials, id) => Math.max(0, Math.floor(Number(materials?.[key(id)])) || 0);
/** 目前幾階；一顆都沒有是 0。 */
export const jewelRank = count => RANKS.filter(need => count >= need).length;
export const nextRank = count => RANKS.find(need => count < need) ?? null;

const pct = v => `${Math.round(v * 1000) / 10}%`;
/** 說明：{ line, bad }。 */
export function describeJewel(jewel, rank, text) {
  const i = Math.max(1, rank) - 1, v = pct(jewel.v[i]);
  switch (jewel.kind) {
    case "boost": return { line: text(`Minor stars in range are ${v} stronger`, `範圍內的小點效果 +${v}`), bad: text("major stars in range do nothing", "範圍內的大點失效") };
    case "full": return { line: text(`Minor stars in range count as at least ${v} of their maximum, whatever your gear`, `範圍內的小點不看裝備，至少以上限的 ${v} 計算`) };
    case "turn": {
      const [zh, en] = { mainDmg: ["主修技能傷害", "main skill damage"], hp: ["最大 HP", "max HP"], mainCd: ["主修技能冷卻加速", "main skill haste"] }[jewel.to];
      return { line: text(`Each lit minor star in range gives +${v} ${en}`, `範圍內每個點亮的小點，改成${zh} +${v}`), bad: text("those stars lose their own effect", "這些小點原本的效果消失") };
    }
    case "facet": return { line: text(`Each lit major star in range also gives +${v} critical chance and +${pct(jewel.crit[i])} critical damage`, `範圍內每個點亮的大點，再給暴擊率 +${v}、暴擊傷害 +${pct(jewel.crit[i])}`) };
    case "empty": return { line: text(`+${v} damage for each unlit star in range`, `範圍內每個沒點亮的星點，所有傷害 +${v}`) };
    default: return { line: text("Stars in range can be lit without a path", "範圍內的星點不用連線就能直接點亮"), bad: text(`+${v} damage taken`, `受到的傷害 +${v}`) };
  }
}
/** 圖示：切面寶石，顏色跟著種類。 */
export const jewelIcon = jewel => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M7 3h10l5 7-10 12L2 10z" fill="${jewel.color}" stroke="#1a1430" stroke-width="1.4" stroke-linejoin="round"/><path d="M7 3l5 7 5-7zM2 10h10v12z" fill="#fff" fill-opacity=".32"/><path d="M12 10h10L12 22z" fill="#000" fill-opacity=".18"/><path d="M2 10h20M7 3l5 7 5-7M12 10v12" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width=".7"/></svg>`)}`;

/** 打贏一場掉珠寶的機率：第 1 章 20%，每後一章 +6%，難度越高越多，最多 80%。沒有章節的關卡（祭典、討伐）算第 1 章。 */
export const jewelChance = ({ win, chapter = 0, loot = 1 }) => win ? Math.min(.8, (.2 + .06 * Math.max(0, chapter)) * loot) : 0;
/** 這一場掉哪一種，沒掉是 null。第一次打贏一定掉；已經滿階的不再掉。 */
export function rollJewel(materials, run, random = Math.random) {
  const chance = jewelChance(run), left = JEWELS.filter(jewel => jewelCount(materials, jewel.id) < RANKS.at(-1));
  if (!chance || !left.length || JEWELS.some(jewel => jewelCount(materials, jewel.id)) && random() >= chance) return null;
  return left[Math.min(left.length - 1, Math.floor(random() * left.length))].id;
}
export const addJewel = (stash, id) => { stash.materials = { ...stash.materials, [key(id)]: jewelCount(stash.materials, id) + 1 }; };
