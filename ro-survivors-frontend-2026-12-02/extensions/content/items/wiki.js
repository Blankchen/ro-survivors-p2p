// 百科「更多裝備與卡片」：列出原本兩頁（各部位裝備、各部位卡片）還沒列到的 wiki 項目。
// 來源怪物在關卡登場後，項目會自動改列在原本的頁面。
import { contentItems } from "./index.js";

const SLOTS = ["weapon", "shield", "head_top", "head_mid", "head_low", "armor", "garment", "shoes", "acc"];
const CARD_SLOTS = ["weapon", "shield", "headgear", "armor", "garment", "shoes", "accessory"];
const escape = text => String(text).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export function createItemsWikiSection({ t, listedGear, listedCards, image, icon, itemName, cardIcon, cardName, stars, cardEffects, slotName, cardSlotName, box, paragraph, tabs, bindTabs, pane, monsterName }) {
  let tab = "weapon";
  const source = id => {
    const { tables, data } = contentItems();
    const [name, boss] = data.sources[id] ?? [id];
    return (boss ? "👑 " : "") + escape(tables.monsters[id] ? monsterName(id) : t(id.replaceAll("_", " "), name));
  };
  const sources = ids => `<ul><li>${ids.slice(0, 6).map(source).join("、")}${ids.length > 6 ? " …" : ""}</li></ul>`;
  const row = (id, picture, name, effect, from) =>
    `<div class="wk-gear" data-wk-key="${id}">${image(picture)}<div><b>${escape(name)}</b><span class="wk-star">${effect}</span>${sources(from)}</div></div>`;
  return {
    id: "moregear",
    name: () => t("More gear and cards", "更多裝備與卡片"),
    sub: () => t("Waiting for their monsters", "來源怪物尚未登場的項目"),
    face: () => image(icon(2302)),
    render() {
      const items = contentItems();
      if (!items) return paragraph(t("Unavailable.", "資料載入失敗。"));
      const gearDone = listedGear(), cardsDone = listedCards();
      const gear = items.data.gear.filter(item => !gearDone.has(item.id));
      const cards = items.data.cards.filter(card => !cardsDone.has(card.id));
      const pages = [
        ...SLOTS.map(slot => [slot, slotName(slot), gear.filter(item => item.slot === slot).map(item =>
          row(item.id, icon(item.id), itemName(item.id), stars(item.id).join(" · "), item.sources.map(s => s.monsterId)))]),
        ...CARD_SLOTS.map(slot => ["card-" + slot, t("Cards", "卡片") + "：" + cardSlotName(slot), cards.filter(card => card.slot === slot).map(card =>
          row(card.id, cardIcon(card.id), cardName(card.id), cardEffects(card.id).join(" · "), [card.monsterId]))]),
      ].filter(page => page[2].length);
      if (!pages.some(page => page[0] === tab)) tab = pages[0]?.[0];
      return box(t("What is this?", "這是什麼？"), paragraph(t(
        "These pieces exist in the game, but none of their listed stages has the monster yet, or the card shares its monster with another one.",
        "這些裝備與卡片已經在遊戲裡，只是來源怪物還沒有在關卡登場，或是和另一張卡共用同一隻怪物。★ 以第 4 階級顯示。")))
        + tabs(pages.map(([id, name, list]) => [id, `${name} <small>${list.length}</small>`]), tab)
        + pages.map(([id, , list]) => pane(id, tab, box("", `<div class="wk-gears">${list.join("")}</div>`))).join("");
    },
    bind: root => bindTabs(root, id => { tab = id; }),
  };
}
