// The mercenary captain's window: hire, change kind, choose the stance, lend gear.
import { KINDS, SLOTS, HIRE_COST, SWAP_COST, mercenaryOf, gearOf, refusal, priceOf } from "./rules.js";
import { mercenaryLook, gearRules, loadStyle } from "./look.js";

const ABOUT = {
  warrior: ["輔助：你受到的傷害 -18%。近身戰鬥，用旋風斬清怪。", "Support: you take 18% less damage. Melee, with a whirlwind for crowds."],
  mage: ["輔助：你的傷害 +15%。遠距離範圍魔法，霜爆讓怪物變慢。", "Support: you deal 15% more damage. Ranged area magic; Frost Burst slows."],
  archer: ["輔助：你的暴擊率 +12%。射程最遠，落箭打一群怪物。", "Support: +12% critical chance. The longest range, and arrows for groups."],
  thief: ["輔助：你的移動速度與閃避 +12%。攻擊最快，疾刺適合打首領。", "Support: +12% speed and flee. The fastest attacks; Flurry for bosses."],
  priest: ["輔助：你的傷害 +12%，受傷時每 6 秒補 8% 生命。攻擊力較低。", "Support: you deal 12% more damage, and it heals 8% every 6 s when you are hurt. Weaker attacks."],
};
const SLOT_NAMES = { weapon: ["武器", "Weapon"], armor: ["身體", "Armor"], acc1: ["飾品", "Accessory"], head_top: ["頭上", "Headgear"] };
const element = (tag, className = "", text) => {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

export function openCaptain(heroId, kit, onClose = () => {}) {
  loadStyle();
  document.getElementById("merc-window")?.remove();
  const T = ([zh, en]) => kit.text(en, zh);
  const overlay = element("div", "overlay merc-overlay"), panel = element("div", "ro-window merc-window");
  overlay.id = "merc-window";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  panel.setAttribute("aria-label", T(["傭兵團長", "Mercenary Captain"]));
  const title = element("div", "ro-title", T(["傭兵團長", "Mercenary Captain"])), body = element("div", "merc-body"), actions = element("div", "ro-actions");
  const note = element("p", "merc-note");
  note.setAttribute("aria-live", "polite");
  let slot = "weapon", choosing = false, closed = false;

  const close = () => {
    if (closed) return;
    closed = true;
    document.removeEventListener("keydown", keys, true);
    overlay.remove();
    onClose();
  };
  const keys = event => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopImmediatePropagation();
    close();
  };
  const button = (label, run, className = "ro-btn") => {
    const node = element("button", className, label);
    node.type = "button";
    node.onclick = run;
    return node;
  };
  const say = text => { note.textContent = text; };
  // Every change starts from the saved character, never from what the window showed.
  const change = edit => {
    if (closed) return;
    const hero = kit.load(heroId);
    if (!hero) return close();
    const merc = mercenaryOf(hero), message = edit(hero, merc);
    if (message !== false) kit.save(hero);
    render();
    if (typeof message === "string") say(message);
  };
  const hire = kind => change((hero, merc) => {
    const cost = priceOf(hero, kind);
    if (merc?.kind === kind) { choosing = false; return false; }
    if (kit.points() < cost) { queueMicrotask(() => say(T([`需要 ${cost} 點卡普拉點數。`, `You need ${cost} Kafra Points.`]))); return false; }
    kit.pay(cost);
    const next = { ...merc ?? { v: 1, stance: "guard", active: true, equipped: {} }, kind };
    // What the new kind can't use simply stays in the bag.
    next.equipped = gearOf(hero, next, gearRules(hero, mercenaryLook(hero, kit, next), kit));
    hero.mercenary = next;
    choosing = false;
    return merc ? T(["已更換傭兵，穿不了的裝備留在背包。", "Changed. Gear it can't use stays in your bag."])
      : T(["雇用完成！它會跟著你，單人遠征和討伐都會同行。", "Hired! It follows you and joins solo expeditions and raids."]);
  });
  const lend = uid => change((hero, merc) => {
    const item = hero.inventory.find(entry => entry.uid === uid), person = mercenaryLook(hero, kit, merc);
    if (uid && refusal(hero, merc.kind, item, slot, gearRules(hero, person, kit))) return false;
    merc.equipped = { ...person.equipped };
    if (uid) merc.equipped[slot] = uid; else delete merc.equipped[slot];
    hero.mercenary = merc;
  });
  const set = values => change((hero, merc) => { hero.mercenary = { ...merc, ...values }; });

  function kinds(hero, merc) {
    const grid = element("div", "merc-kinds");
    for (const kind of Object.values(KINDS)) {
      const card = element("div", "merc-kind"), cost = priceOf(hero, kind.id), canvas = element("canvas");
      card.dataset.kind = kind.id;
      canvas.width = 80; canvas.height = 100;
      void kit.draw(canvas, { ...mercenaryLook(hero, kit, { v: 1, kind: kind.id, equipped: {} }), equipped: {} });
      const label = merc?.kind === kind.id ? T(["目前的傭兵", "Current"]) : merc ? T([`更換（${cost} 點）`, `Change (${cost})`]) : T([`雇用（${cost} 點）`, `Hire (${cost})`]);
      const go = button(label, () => hire(kind.id), "ro-btn small primary");
      go.disabled = merc?.kind === kind.id || kit.points() < cost;
      card.append(canvas, element("b", "", kit.kindName(kind.id)), element("small", "", T(ABOUT[kind.id])),
        element("small", "merc-weapons", `${T(["武器", "Weapons"])}：${kind.weapons.map(kit.weaponName).join("、")}`), go);
      grid.append(card);
    }
    return grid;
  }
  function details(hero, merc) {
    const person = mercenaryLook(hero, kit, merc), stats = kit.stats(person), rules = gearRules(hero, person, kit);
    const box = element("div", "merc-details"), side = element("div", "merc-side"), canvas = element("canvas");
    canvas.width = 120; canvas.height = 130;
    void kit.draw(canvas, person);
    side.append(canvas, element("b", "", kit.kindName(merc.kind)), element("small", "", `Lv ${hero.level}・${kit.jobName(person)}`));
    const sheet = element("dl", "merc-sheet");
    for (const [name, value] of [["STR", person.stats.str], ["AGI", person.stats.agi], ["VIT", person.stats.vit], ["INT", person.stats.int], ["DEX", person.stats.dex], ["LUK", person.stats.luk],
      [T(["暴擊", "Crit"]), `${Math.round(stats.critChance * 100)}%`]])
      sheet.append(element("dt", "", name), element("dd", "", String(value)));
    const group = (label, options, current, pick) => {
      const row = element("div", "merc-choice");
      row.setAttribute("role", "group");
      row.setAttribute("aria-label", label);
      for (const [value, text, tip] of options) {
        const one = button(text, () => pick(value), "ro-btn small");
        one.dataset.value = String(value);
        one.title = tip ?? "";
        one.setAttribute("aria-pressed", String(value === current));
        row.append(one);
      }
      return row;
    };
    side.append(sheet,
      group(T(["行動方式", "Stance"]), [["guard", T(["守護", "Guard"]), T(["留在你身邊，先打靠近你的怪物", "Stays close and fights what comes near you"])],
        ["hunt", T(["狩獵", "Hunt"]), T(["主動到附近找怪物", "Looks for monsters nearby"])]], merc.stance, stance => set({ stance })),
      group(T(["出戰", "Join"]), [[true, T(["同行", "Join"])], [false, T(["休息", "Rest"])]], merc.active, active => set({ active })));
    const gear = element("div", "merc-gear"), slots = element("div", "merc-slots");
    for (const id of SLOTS) {
      const item = hero.inventory.find(entry => entry.uid === person.equipped[id]);
      const cell = button("", () => { slot = id; render(); }, `merc-slot${id === slot ? " sel" : ""}`);
      cell.dataset.slot = id;
      cell.append(element("small", "", T(SLOT_NAMES[id])));
      if (item) {
        const icon = element("img");
        icon.src = kit.icon(item.itemId); icon.alt = "";
        cell.append(icon, element("span", "", kit.itemName(item)));
      } else cell.append(element("span", "merc-empty", T(["未裝備", "Empty"])));
      slots.append(cell);
    }
    const list = element("div", "merc-list"), wearing = person.equipped[slot];
    if (wearing) list.append(button(T(["卸下，放回背包", "Take off"]), () => lend(null), "ro-btn small merc-off"));
    const fits = hero.inventory.filter(item => item.uid !== wearing && !refusal(hero, merc.kind, item, slot, rules))
      .map(item => ({ item, score: kit.score(item, person) })).sort((a, b) => b.score - a.score).slice(0, 80);
    for (const { item, score } of fits) {
      const row = button("", () => lend(item.uid), "merc-item"), icon = element("img");
      row.dataset.uid = item.uid;
      icon.src = kit.icon(item.itemId); icon.alt = ""; icon.loading = "lazy";
      const cards = (item.cards ?? []).filter(Boolean).map(kit.cardName).join("、"), text = element("span");
      text.append(element("b", "", kit.itemName(item)), element("small", "", cards || " "));
      row.append(icon, text, element("em", "", `GS ${score}`));
      list.append(row);
    }
    if (!fits.length) list.append(element("p", "merc-empty", T(["背包裡沒有它能穿、又沒人穿著的裝備。", "Nothing in the bag fits this slot."])));
    gear.append(slots, list);
    box.append(side, gear);
    return box;
  }
  function render() {
    if (closed) return;
    const hero = kit.load(heroId);
    if (!hero) return close();
    const merc = mercenaryOf(hero), scroll = body.querySelector(".merc-list")?.scrollTop ?? 0;
    const intro = element("p", "merc-intro", T([
      `傭兵會在廣場跟著你，也會陪你單人遠征和單人討伐，自己找怪物打，等級跟你一樣。組隊、無限塔、塔防和 Ms008 的挑戰不帶傭兵。怪物不會攻擊傭兵，它會一直幫你打怪並定時施放輔助技能。`,
      `A mercenary follows you in the plaza, joins solo expeditions and solo raids, and fights on its own at your level. Not in parties, the Endless Tower, tower defense or Ms008's challenge. Monsters never attack it; it keeps fighting and casts its support skill on you.`]));
    const purse = element("p", "merc-purse", T([`卡普拉點數：${kit.points()}`, `Kafra Points: ${kit.points()}`]));
    body.replaceChildren(intro, purse, note, !merc || choosing ? kinds(hero, merc) : details(hero, merc));
    actions.replaceChildren(...merc ? [button(choosing ? T(["返回", "Back"]) : T([`更換職業（${SWAP_COST} 點）`, `Change kind (${SWAP_COST})`]), () => { choosing = !choosing; say(""); render(); })] : [],
      element("span", "spacer"), button(T(["關閉", "Close"]), close, "ro-btn merc-close"));
    say("");
    const list = body.querySelector(".merc-list");
    if (list) list.scrollTop = scroll;
  }
  overlay.onclick = event => { if (event.target === overlay) close(); };
  document.addEventListener("keydown", keys, true);
  panel.append(title, body, actions);
  overlay.append(panel);
  document.body.append(overlay);
  render();
  return close;
}
export { HIRE_COST };
