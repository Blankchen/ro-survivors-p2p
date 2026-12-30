// 自由練習：帶著一整條流派（或自己挑的招式）打不會死的目標，沒有時間限制，隨時看每秒傷害與各技能占比。
// 建立在 standalone-skill-test.js 的測試場上：同一套「不存檔、不給經驗與掉落」的戰鬥，只改技能、目標與計時。
import { openBoard } from "./jobs/state.js";
import { button, element, panel, practiceChoices } from "../../standalone-skill-test.js";

export const COUNTS = [1, 12, 40], CARDS = [0, 5, 15], WINDOW = 10;
export const DEFAULTS = Object.freeze({ free: true, count: 1, cards: 5, elite: true });
const LONG = 1e7;

/** 先拿掉哪一種搭配再打，用來看它出了多少力。 */
export const WITHOUT = ["", "cards", "affixes", "tree"];
/** 角色副本：拿掉卡片、裝備詞條或星盤的星星（帶的招式不變）。不碰存檔。 */
export function stripped(hero, what) {
  if (what === "cards") return { ...hero, cards: {}, inventory: hero.inventory.map(item => ({ ...item, cards: (item.cards ?? []).map(() => null) })) };
  if (what === "affixes") return { ...hero, inventory: hero.inventory.map(item => ({ ...item, affixes: [] })) };
  if (what === "tree") {
    const copy = { ...hero };
    openBoard(copy, false); // 剛建立的角色存檔裡還沒有 board
    return copy.board ? { ...copy, board: { ...copy.board, nodes: [] } } : hero;
  }
  return hero;
}
/** 全部帶著時的平均每秒傷害，招式、目標與升級卡都一樣才比。 */
const full = new Map(), setupKey = config => JSON.stringify([config.path, config.skills, config.count, config.elite, config.cards]);
/** 拿掉搭配後差多少（例 -.32）；還沒打過完整的那一場就是 null。 */
export function compared(config, average) {
  if (!config.without) { full.set(setupKey(config), average); return null; }
  const base = full.get(setupKey(config));
  return base ? average / base - 1 : null;
}

/** 設定值只收清單裡的，其他一律改回預設。 */
export function freeConfig(skills, choice = {}) {
  return { free: true, items: {}, skills: [...skills], path: typeof choice.path === "string" ? choice.path : "",
    count: COUNTS.includes(choice.count) ? choice.count : DEFAULTS.count,
    cards: CARDS.includes(choice.cards) ? choice.cards : DEFAULTS.cards,
    without: WITHOUT.includes(choice.without) ? choice.without : "",
    elite: typeof choice.elite === "boolean" ? choice.elite : DEFAULTS.elite };
}

/** 傷害計數：總量、平均、最近幾秒。時間都用戰鬥時間，暫停不算。 */
export function createMeter(window = WINDOW) {
  let begun = 0, total = 0, buckets = new Map();
  return {
    reset(now) { begun = now; total = 0; buckets = new Map(); },
    add(now, amount) {
      if (!(amount > 0)) return;
      total += amount;
      const second = Math.floor(now);
      buckets.set(second, (buckets.get(second) ?? 0) + amount);
      for (const key of buckets.keys()) if (key < second - window) buckets.delete(key);
    },
    read(now) {
      const secs = Math.max(0, now - begun), last = Math.floor(now);
      // 只算已經過完的整秒，數字才不會一直跳。
      let recent = 0;
      const span = Math.min(window, last - Math.floor(begun));
      for (const [second, amount] of buckets) if (second < last && second >= last - span) recent += amount;
      return { secs, total, average: total / Math.max(1, secs), recent: span > 0 ? recent / span : total };
    },
  };
}

export function freeBattle(PracticeBattle) {
  return class FreeBattle extends PracticeBattle {
    get limit() { return LONG; }

    prepare(config, items) {
      // 普通攻擊的武器在建立戰鬥時就調整過，留著原本那一把。
      this.basic = { id: this.basicAttack, weapons: this.weapons.filter(weapon => weapon.id === this.basicAttack) };
      this.meter = createMeter();
      super.prepare(config, items);
    }

    resetSkill() {
      this.basicAttack = this.basic.id;
      this.weapons = [...this.basic.weapons];
      this.slots = [];
      this.passives.clear();
      this.passiveRank.clear();
      this.grantSkills(this.config.skills);
      for (const weapon of this.weapons) if (weapon.id !== this.basicAttack) for (let i = 0; i < this.config.cards; i++) {
        const choices = practiceChoices(this, weapon);
        if (!choices.length) break;
        weapon.applyUpgrade(choices[i % choices.length].upgrade);
      }
      this.recomputeStats();
    }

    spawn() {
      super.spawn();
      if (this.config.elite) for (const enemy of this.enemies) enemy.elite = true;
    }

    // 目標不會死：血量歸零就補滿，所以「低血量時」的效果也測得到。擊殺類效果不會觸發。
    killEnemy(enemy) { enemy.hp = enemy.maxHp; }
    recordHit() {}
    logDamage(src, part, amount, ...rest) {
      super.logDamage(src, part, amount, ...rest);
      if (this.state === "playing") this.meter.add(this.time, amount);
    }

    clearDamage() {
      this.meter.reset(this.time);
      for (const log of [this.dmgLog, this.dmgSince, this.dmgMax]) log.clear();
    }
  };
}

const group = (label, options, value, pick) => {
  const row = element("div", "free-row"), box = element("div", "free-options");
  row.append(element("b", null, label), box);
  for (const [id, text] of options) {
    const one = button(text, () => { for (const el of box.children) el.setAttribute("aria-pressed", String(el === one)); pick(id); }, "ro-btn small");
    one.dataset.value = String(id);
    one.setAttribute("aria-pressed", String(id === value));
    box.append(one);
  }
  return row;
};

function settings(t, choice, paths, changed, wheel) {
  const box = element("div", "free-settings");
  if (paths) {
    const row = group(t("Build", "流派", "Build"), paths, choice.path || paths[0][0], key => { choice.path = key; changed?.(); });
    row.dataset.free = "path";
    box.append(row);
  }
  const targets = group(t("Targets", "目標數量", "Alvos"), COUNTS.map(n => [n, String(n)]), choice.count, n => { choice.count = n; });
  const kind = group(t("Target type", "目標類型", "Tipo"), [[true, t("Elite", "菁英", "Elite")], [false, t("Normal", "一般", "Normal")]], choice.elite, on => { choice.elite = on; });
  const cards = group(t("Upgrade cards per skill", "每招升級卡", "Cartas por habilidade"), CARDS.map(n => [n, String(n)]), choice.cards, n => { choice.cards = n; });
  targets.dataset.free = "count"; kind.dataset.free = "elite"; cards.dataset.free = "cards";
  const names = { "": t("Nothing", "都帶著", "Nada"), cards: t("Cards", "卡片", "Cartas"), affixes: t("Gear affixes", "裝備詞條", "Afixos"), tree: t("Star chart", "星盤", "Mapa estelar") };
  const without = group(t("Take off to compare", "拿掉什麼比比看", "Remover para comparar"), WITHOUT.filter(key => wheel || key !== "tree").map(key => [key, names[key]]), choice.without ?? "", key => { choice.without = key; });
  without.dataset.free = "without";
  box.append(targets, kind, cards, without);
  return box;
}

/** 測試場視窗最上面的自由練習區塊。
 * free：{ t, paths 可選的流派或 null, skills(path, picked) 會帶的招式, name(id), icon(id), pick(root, picked, change) 自己挑招式的畫面, launch(config) } */
export function freeSetup(free, close) {
  const { t, paths } = free, choice = { ...DEFAULTS, path: paths?.[0][0] ?? "" }, box = element("section", "free-setup");
  let picked;
  box.append(element("h3", null, t("Free practice", "自由練習", "Treino livre")),
    element("p", "practice-note", t("Bring every skill of a build. Targets never die and there is no time limit.", "招式一次帶齊，目標打不死、沒有時間限制。", "Leve todas as habilidades da build. Os alvos não morrem e não há limite de tempo.")));
  const icons = element("div", "free-skills"), picker = element("div", "free-picker");
  const skills = () => free.skills(choice.path, picked);
  function draw() {
    icons.replaceChildren();
    for (const id of skills()) { const icon = element("img"); icon.src = free.icon(id); icon.alt = icon.title = free.name(id); icons.append(icon); }
    if (!icons.children.length) icons.append(element("span", "practice-note", t("No skills chosen: only your basic attack is tested.", "還沒選招式，只會測到普通攻擊。", "Nenhuma habilidade: só o ataque básico será testado.")));
    if (free.pick) icons.append(button(picker.hidden ? t("Choose skills", "選招式", "Escolher") : t("Done", "選好了", "Pronto"), () => { picker.hidden = !picker.hidden; draw(); }, "ro-btn small free-pick"));
    if (free.pick && !picker.hidden) free.pick(picker, picked, next => { picked = next; draw(); });
  }
  picker.hidden = true;
  const start = button(t("Start practice", "開始練習", "Começar treino"), () => { const list = skills(); close(); free.launch(freeConfig(list, choice)); }, "ro-btn primary free-start");
  box.append(icons, picker, settings(t, choice, paths, draw, free.wheel), start);
  draw();
  return box;
}

/** 戰鬥中的面板。kit：{ t, short(n) 數字縮寫, shares(元素) 放上「本局傷害」的列表，傳回有 render() 的物件, paths 可選的流派或 null } */
export function mountFree(game, kit, exit) {
  const { t, short } = kit, bar = element("div", "practice-readout free-bar"), text = element("span"), list = element("div", "free-shares"), note = element("div", "free-gap"), shares = kit.shares(list);
  let modal, open = true;
  const toggle = button("", () => { open = !open; draw(); }, "ro-btn small free-toggle");
  const setup = button(t("Settings", "設定", "Ajustes"), () => change(), "ro-btn small free-change");
  const clear = button(t("Reset", "重新計算", "Zerar"), () => { game.clearDamage(); draw(); }, "ro-btn small free-reset");
  const row = element("div", "free-buttons");
  row.append(toggle, clear, setup);
  bar.append(text, note, row, list);
  game.cleanup.push(() => { modal?.close(); bar.remove(); });

  function draw() {
    const now = game.meter.read(game.time), clock = `${Math.floor(now.secs / 60)}:${String(Math.floor(now.secs % 60)).padStart(2, "0")}`;
    text.textContent = `DPS ${short(now.recent)}　${t("Average", "平均", "Média")} ${short(now.average)}　${t("Total", "總傷害", "Total")} ${short(now.total)}　${clock}`;
    // 打滿 WINDOW 秒才記下來比，剛開打的數字不準。
    const gap = now.secs >= WINDOW ? compared(game.config, now.average) : null, off = { cards: t("cards", "卡片", "cartas"), affixes: t("gear affixes", "裝備詞條", "afixos"), tree: t("star chart", "星盤", "mapa estelar") }[game.config.without];
    note.hidden = !off;
    if (off) note.textContent = gap === null ? t(`Without ${off}. Practice once with everything on to compare.`, `已拿掉${off}。用同樣設定先打一場「都帶著」滿 ${WINDOW} 秒，就會顯示差多少。`, `Sem ${off}. Treine uma vez com tudo para comparar.`)
      : t(`Without ${off}: ${gap < 0 ? "−" : "+"}${Math.round(Math.abs(gap) * 100)}% damage`, `拿掉${off}後，傷害 ${gap < 0 ? "−" : "+"}${Math.round(Math.abs(gap) * 100)}%`, `Sem ${off}: ${gap < 0 ? "−" : "+"}${Math.round(Math.abs(gap) * 100)}% de dano`);
    text.title = t(`DPS covers the last ${WINDOW} seconds.`, `DPS 是最近 ${WINDOW} 秒。`, `DPS dos últimos ${WINDOW} segundos.`);
    toggle.textContent = open ? t("Hide shares", "收起占比", "Ocultar") : t("Skill shares", "技能占比", "Participação");
    toggle.setAttribute("aria-expanded", String(open));
    list.hidden = !open;
    if (open) shares.render();
  }
  function resume() { modal?.close(); modal = undefined; game.releaseKeys(); game.state = "playing"; }
  function change() {
    if (modal || game.state !== "playing") return;
    game.releaseKeys();
    game.state = "levelup";
    const choice = { ...game.config };
    modal = panel(t("Practice settings", "練習設定", "Ajustes do treino"), resume);
    modal.body.append(settings(t, choice, kit.paths, undefined, kit.wheel));
    modal.footer.append(button(t("Leave", "離開練習", "Sair"), () => exit()), button(t("Back", "繼續", "Continuar"), resume),
      button(t("Apply and restart", "套用並重新開始", "Aplicar e reiniciar"), () => { Object.assign(game.config, freeConfig(game.config.skills, choice)); exit(true); }, "ro-btn primary"));
  }
  game.updateReadout = draw;
  game.nextReadout = 0;
  document.body.append(bar);
  game.clearDamage();
  resume();
  draw();
}
