// 套裝總覽：每套穿了幾件、哪些效果生效、缺哪幾件。件數與生效規則和實戰共用 resolve.js。
import { countSet, fromAlbum, tiersOf } from "./resolve.js";
import { partsText } from "./describe.js";

const slotsOf = set => set.pairs ? set.pairs.map(ids => ({ ids, all: true }))
  : set.groups ? set.groups.flatMap((group, index) => [group.a, group.b].map(ids => ({ ids, group: index })))
  : set.pieces.map(ids => ({ ids }));

/**
 * worn、bag：{ gear: Set, cards: Set }，穿在身上的與收著的。
 * known(kind, id)：遊戲裡有沒有這一件；wiki 的別名沒有實物，不列出來（換成同一格的那一件）。
 * 每一格的 state：worn 生效中、bag 有但沒穿（插）、missing 還沒有。成對的格子兩張都要。
 */
export function overview(sets, worn, bag, known = () => true) {
  return sets.map((set, order) => {
    const body = set.kind === "gear" ? worn.gear : worn.cards, off = set.kind === "gear" ? bag.gear : bag.cards;
    // MVP 卡一人只能裝一張：身上有其中一張時，卡冊裡的也算進這一套。
    const on = fromAlbum(set) && set.pieces.flat().some(id => body.has(id)) ? new Set([...body, ...bag.album ?? []]) : body;
    const has = id => on.has(id) || off.has(id), { count, total } = countSet(set, on);
    const live = new Set(tiersOf(set, count, on));
    const slots = slotsOf(set).map(slot => {
      const real = slot.ids.filter(id => known(set.kind, id));
      if (!slot.all && real.length) slot = { ...slot, ids: real };
      const test = check => slot.all ? slot.ids.every(check) : slot.ids.some(check);
      const state = test(id => on.has(id)) ? "worn" : test(has) ? "bag" : "missing";
      return { ...slot, state, items: slot.ids.map(id => ({ id, state: body.has(id) ? "worn" : on.has(id) ? "album" : has(id) ? "bag" : "missing" })) };
    });
    // 全部穿上手邊的，最多能到幾件。只看整套的件數，不管 MVP 卡限裝一張（那幾套本來就算卡冊）。
    const ready = countSet(set, new Set([...on, ...off])).count;
    return { set, order, count, total, ready, slots, tiers: set.tiers.map(tier => ({ tier, live: live.has(tier), needs: set.need?.[tier.n] ?? null })) };
  }).sort((a, b) => b.tiers.some(t => t.live) - a.tiers.some(t => t.live) || b.count - a.count || b.ready / b.total - a.ready / a.total || a.order - b.order);
}

/** 已啟動至少一個效果的套裝數。 */
export const liveSets = rows => rows.filter(row => row.tiers.some(tier => tier.live)).length;

const TABS = [["mine", "Mine", "進行中", "Meus"], ["gear", "Gear", "裝備套裝", "Equipamento"], ["card", "Cards", "卡片套裝", "Cartas"]];
const inTab = (tab, row) => tab === "mine" ? row.ready > 0 : row.set.kind === tab;

/** view：{ t(en,zh,pt), esc, name(kind,id), icon(kind,id), where(kind,id) } */
export function overviewHtml(rows, tab, view, open = new Set()) {
  const { t, esc } = view, unit = set => set.pairs ? t("pairs", "對", "pares") : t("pcs", "件", "peças");
  const word = { worn: t("Worn", "已穿戴", "Em uso"), album: t("Counts from album", "卡冊計入", "Conta no álbum"), bag: t("In bag", "背包有", "Na bolsa"), missing: t("Missing", "還沒有", "Falta") };
  const member = (kind, item) => `<div class="so-item ${item.state}" data-so-item="${item.id}"><img src="${view.icon(kind, item.id)}" alt=""><div><b>${esc(view.name(kind, item.id))}</b>${item.state === "missing" ? `<small>${view.where(kind, item.id)}</small>` : ""}</div><i>${word[item.state]}</i></div>`;
  const row = ({ set, count, total, ready, slots, tiers }) => `<details class="so-set${tiers.some(x => x.live) ? " live" : ""}" data-so-set="${set.id}"${open.has(set.id) ? " open" : ""}>
    <summary><b>${esc(set.name)}</b><span class="so-count">${count}/${total}</span><small>${ready > count ? t(`up to ${ready} with your bag`, `背包湊得到 ${ready}`, `até ${ready} com a bolsa`) : ""}</small></summary>
    <div class="content-set">${tiers.map(({ tier, live, needs }) => `<div class="${live ? "on" : "off"}"><i>${live ? "✓ " : ""}${tier.n} ${unit(set)}</i> ${needs ? `${t("needs", "必須有", "requer")} ${esc(view.name(set.kind, needs))}：` : ""}${partsText(tier.parts).join("；")}</div>`).join("")}</div>
    ${set.groups ? `<p class="muted">${t("Complete any one pair.", "任一組湊齊兩張就生效。", "Complete qualquer um dos pares.")}</p>` : ""}
    <div class="so-items">${slots.map((slot, index) => {
      const title = set.groups ? `${t("Pair", "第", "Par")} ${slot.group + 1}${t("", " 組", "")}${index % 2 ? " B" : " A"}${slot.ids.length > 1 ? `：${t("any one", "任一張", "qualquer uma")}` : ""}` : slot.all ? t("Both cards", "兩張都要", "As duas cartas") : slot.ids.length > 1 ? t("Any one", "任一件", "Qualquer uma") : "";
      return `<div class="so-slot ${slot.state}">${title ? `<em>${title}</em>` : ""}${slot.items.map(item => member(set.kind, item)).join("")}</div>`;
    }).join("")}</div></details>`;
  const shown = rows.filter(r => inTab(tab, r));
  return `<div class="btn-row so-tabs">${TABS.map(([id, ...names]) => `<button type="button" class="ro-btn small${id === tab ? " active" : ""}" data-so-tab="${id}" aria-pressed="${id === tab}">${t(...names)} ${rows.filter(r => inTab(id, r)).length}</button>`).join("")}</div>
    ${shown.length ? shown.map(row).join("") : `<div class="empty-note">${t("You have no set pieces yet.", "還沒有任何套裝的裝備或卡片。", "Você ainda não tem peças de conjunto.")}</div>`}`;
}
