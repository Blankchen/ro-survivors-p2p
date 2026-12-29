// 頭目越晚越難纏：多一招、半血後換一套、第 3 波起多一隻主王。何時用上見 waves.js。招式沿用 kit.js 的元件，都有預警、都躲得開。
// 用頭目 ID 決定拿到哪一組，所以同一隻頭目每次都一樣，可以記住打法。
const hash = id => { let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return (h ^ h >>> 13) >>> 0; };
const IMPACT = { fire: "fire", water: "water", wind: "thunder", holy: "holy", shadow: "dark", ghost: "dark", undead: "dark", poison: "jelly" };
const SHARE = .3; // 固定比例傷害：最大生命的比例

/** 多一招。主程式已經替原版頭目準備了專屬的那一招，這裡補其他頭目。 */
function extras(kit, fx) {
  const rush = fx === "fire" || fx === "dark" ? fx : "dust";
  return [
    ["裂地三環", "Triple Quake", 13, 620, kit.rings([170, 320, 470], 1.2, 2000, 1.8)],
    ["十字風車", "Cross Mill", 13, 620, kit.spokes(4, 580, 2, 1450, 1.8)],
    ["追身連擊", "Hunting Barrage", 13, 690, kit.barrage(8, 82, 1200, .24, 230, 1.7, fx)],
    ["背後突襲", "Ambush", 12, 650, kit.blink(150, 1150, 2, fx === "fire" ? "blaze" : "dark")],
    ["二連衝撞", "Double Charge", 13, 560, kit.repeat(2, 1.7, kit.charge(540, 96, 1200, 1.8, rush))],
    ["留一線", "One Way Out", 14, 650, kit.gap(620, 46, 1500, SHARE)],
  ];
}
/** 半血後的四套打法，換上後原本的招只留第一招。 */
function forms(kit, fx, element) {
  const rush = fx === "fire" || fx === "dark" ? fx : "dust";
  return [
    [ // 封鎖：一直切割場地，要找縫站
      ["牢籠", "Cage", 9, 900, kit.lanes(5, 120, 1500, 1300, SHARE)],
      ["留一線", "One Way Out", 9, 900, kit.gap(640, 44, 1450, SHARE)],
      ["裂地四環", "Fourfold Quake", 10, 900, kit.rings([150, 280, 410, 540], 1.1, 1900, 1.8)],
    ],
    [ // 獵殺：貼著人打，要一直換方向
      ["三連衝撞", "Triple Charge", 9, 900, kit.repeat(3, 1.6, kit.charge(560, 96, 1150, 1.8, rush))],
      ["背後突襲", "Ambush", 7, 900, kit.blink(155, 1100, 2, fx === "fire" ? "blaze" : "dark")],
      ["二連躍擊", "Double Leap", 9, 900, kit.repeat(2, 1.6, kit.leap(125, 1200, 2))],
    ],
    [ // 風暴：遠距離範圍，站著不動一定中
      ["暴雨", "Downpour", 9, 900, kit.barrage(12, 82, 1200, .2, 300, 1.6, fx)],
      ["連鎖落雷", "Chain Strike", 9, 900, kit.chain(5, 240, 90, 54, 1250, SHARE)],
      ["六向風車", "Sixfold Mill", 10, 900, kit.spokes(6, 640, 2, 1550, 1.7)],
    ],
    [ // 領域：地上留下東西，能站的地方越來越少
      element === "fire" ? ["火海", "Sea of Fire", 9, 900, kit.fire(6, 88, 1250, .3, 230, 1.5, 3)] : ["毒沼", "Mire", 9, 900, kit.poison(5, 86, 1150, .3, 220, 1.4, 5, .3)],
      ["威壓", "Overbear", 8, 900, kit.burst(290, 1400, 2)],
      ["審判光柱", "Judgment Pillars", 9, 900, kit.pillars(7, 92, 1150, .28, 250, SHARE)],
    ],
  ];
}
/** 給一隻頭目排好招式。trait 是 { element }；回傳 { extra: [一招], form: [三招] }。 */
export function bossForms(kit, id, trait) {
  const fx = IMPACT[trait?.element] ?? "dust", seed = hash(id), more = extras(kit, fx), sets = forms(kit, fx, trait?.element);
  const form = sets[seed % sets.length], used = new Set(form.map(([zh]) => zh)), rest = more.filter(([zh]) => !used.has(zh));
  return { extra: [kit.skill(rest[(seed >>> 4) % rest.length])], form: form.map(kit.skill) };
}

/**
 * 第 3 波的第二隻主王：前一關的主王，沒有合適的就再往前找，都沒有才往後找。
 * order 是關卡順序，scripts、monsters 是主程式的資料；換場景才能打的、本來就是多隻一起的不找。
 */
const ALONE = new Set(["dark_lord", "timeholder"]);
export function twinOf(stage, script, { order, scripts, monsters, scripted }) {
  const at = order.indexOf(stage), last = script.bosses.at(-1);
  if (at < 0 || script.throne || script.arena || script.season || script.bosses.at(-2)?.t === last.t) return null;
  const fits = id => {
    const boss = scripts[id]?.bosses?.at(-1), def = boss && monsters[boss.id];
    return def?.boss === "mvp" && !def.group && !def.phaseSprite && !scripts[id].throne && !ALONE.has(boss.id) && !scripted(boss.id) && !script.bosses.some(own => own.id === boss.id) ? boss.id : null;
  };
  for (const id of [...order.slice(0, at).reverse(), ...order.slice(at + 1)]) { const boss = fits(id); if (boss) return boss; }
  return null;
}
/** 把第二隻主王排進腳本：和主王同時出場，數值照這一關的主王。 */
export function twinScript(script, twin, monsters) {
  const last = script.bosses.at(-1), { level, hp, damage, exp } = { ...monsters[last.id], ...script.bossStats?.[last.id] };
  const stats = { level, damage, exp, hp: script.bossStats?.[last.id] ? hp : Math.round((script.bossHp?.[last.id] ?? hp) * .95) };
  const out = { ...script, twin, bossStats: { ...script.bossStats, [twin]: stats }, bosses: [...script.bosses.slice(0, -1), { id: twin, t: last.t }, last] };
  return Object.defineProperty(out, "base", { value: script.base ?? script });
}
/** 過關後才會來的第二隻主王：數值先算好，圖跟著關卡一起載入，但不排進出場表。 */
export function waveTwinScript(script, twin, monsters) {
  const out = { ...script, waveTwin: twin, bossStats: twinScript(script, twin, monsters).bossStats };
  return Object.defineProperty(out, "base", { value: script.base ?? script });
}
