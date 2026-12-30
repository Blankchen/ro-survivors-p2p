// 溢出轉傷害：暴擊率、雙重施放、穿透、不用等冷卻超過上限的部分，以及已滿能力的場內選項與說明。
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import * as O from "../ro-survivors-frontend-2026-12-02/extensions/content/overflow.js";
import { part } from "../ro-survivors-frontend-2026-12-02/extensions/content/tree/styles.js";

const zh = (_en, tw) => tw, near = (a, b, why) => assert.ok(Math.abs(a - b) < 1e-9, `${why ?? ""} ${a} ≠ ${b}`);
const stats = (more = {}) => ({ critChance: .3, doubleChance: 0, pierceChance: 0, damageReduction: 0, flee: 0, ext: {}, ...more });
const game = (more = {}, extra = {}) => ({ time: 0, stats: stats(more), ...extra });
const weapon = (more = {}) => ({ mod: () => ({ double: 0, pierce: 0 }), ...more });

test("沒超過上限的角色完全不受影響", () => {
  for (const chance of [0, .3, .99, 1]) assert.equal(O.critExtra(game(), chance), 0);
  assert.equal(O.overflowMult(game({ doubleChance: 1, ext: { style: { castFree: .6 } } }), weapon({ pierceChance: () => .75 }), true), 1);
  assert.equal(O.overflowMult(game({ doubleChance: 3 }), undefined, true), 1);
});
test("暴擊率溢出的前 50% 換 3 倍暴擊傷害，再多的換 1 倍；對戰與公會戰減半", () => {
  near(O.critExtra(game(), 1.2), .6); near(O.critExtra(game(), 1.5), 1.5); near(O.critExtra(game(), 2.15), 2.15);
  near(O.critExtra(game({}, { pvp: {} }), 2.15), 1.075); near(O.critExtra(game({}, { guildWar: {} }), 2.15), 1.075);
  for (let c = 1; c < 4; c += .05) assert.ok(O.critExtra(game(), c + .05) > O.critExtra(game(), c), `暴擊率 ${c} 再加還是有好處`);
});
test("雙重施放、穿透、不用等冷卻各自換成傷害；一定連放兩次的效果不算溢出", () => {
  near(O.overflowMult(game({ doubleChance: 1.33 }), weapon(), true), 1.33);
  near(O.overflowMult(game({ doubleChance: .3 }), weapon({ mod: () => ({ double: 1 }) }), true), 1);
  near(O.overflowMult(game({ doubleChance: .9 }), weapon({ mod: () => ({ double: .2 }) }), true), 1.1);
  near(O.overflowMult(game({ doubleChance: 1.33 }), weapon({ noRepeat: true }), true), 1);
  near(O.overflowMult(game({ doubleChance: 1.33 }), weapon(), false), 1);
  near(O.overflowMult(game(), weapon({ pierceChance: () => .95 }), true), 1.1); near(O.overflowMult(game(), weapon({ pierceChance: () => .95, piercesAll: () => true }), true), 1);
  const free = { ext: { style: { castFree: .75 } } }; near(O.overflowMult(game(free), weapon(), true), 1.15); near(O.overflowMult(game(free, { pvp: {} }), weapon(), true), 1);
  near(O.overflowMult(game({ doubleChance: 1.4 }, { pvp: {} }), weapon(), true), 1.2);
  assert.equal(O.freeChance(.75), .6); assert.equal(O.freeChance(.25), .25); assert.equal(O.freeChance(undefined), 0);
});
test("能力變了就重算，同一刻只算一次", () => {
  let asked = 0; const g = game({ doubleChance: 1.2 }), w = weapon({ mod: () => (asked++, { double: 0 }) });
  near(O.overflowMult(g, w, true), 1.2); near(O.overflowMult(g, w, true), 1.2); assert.equal(asked, 1);
  g.stats = stats({ doubleChance: 1.5 }); near(O.overflowMult(g, w, true), 1.5); g.time = 1; O.overflowMult(g, w, true); assert.equal(asked, 3);
});
test("減傷 60%、閃避 50% 滿了才拿掉只給這兩項的寶箱與被動", () => {
  assert.deepEqual(O.deadItems(stats({ damageReduction: .59, flee: .49 })), []);
  assert.deepEqual(O.deadItems(stats({ damageReduction: .6, flee: .5 })), ["e_armor", "e_dodge"]);
  assert.equal(O.deadSkill(stats({ damageReduction: .6 }), "energy_coat"), true); assert.equal(O.deadSkill(stats({ damageReduction: .5 }), "energy_coat"), false);
  assert.equal(O.deadSkill(stats({ flee: .5 }), "cicada"), true);
  for (const id of ["divine_protection", "improve_dodge", "owls_eye"]) assert.equal(O.deadSkill(stats({ damageReduction: .6, flee: .5 }), id), false, id);
});
test("說明和實際換算用同一組數字，沒溢出就不寫", () => {
  assert.equal(O.overflowText("crit", 2.15, zh), "溢出 115% → 暴擊傷害 +215%"); assert.equal(O.overflowText("crit", 1, zh), ""); assert.equal(O.overflowText("free", undefined, zh), "");
  assert.deepEqual(O.overflowRows(stats({ critChance: 1.2, doubleChance: 1.33 }), {}, zh), ["暴擊率 120%（溢出 20% → 暴擊傷害 +60%）", "雙重施放 133%（溢出 33% → 傷害 +33%）"]);
  assert.deepEqual(O.overflowRows(stats({ critChance: 1.2 }), { noCrit: true }, zh), []);
  assert.equal(O.itemGainText(stats({ critChance: 1.1 }), "e_crit", .04, zh), "暴擊率已滿，轉成暴擊傷害 +12%。"); assert.equal(O.itemGainText(stats({ critChance: 1.6 }), "e_crit", .04, zh), "暴擊率已滿，轉成暴擊傷害 +4%。"); assert.equal(O.itemGainText(stats({ critChance: 1.48 }), "e_crit", .04, zh), "暴擊率已滿，轉成暴擊傷害 +8%。"); /* 跨過 50% 那一段：2%×3＋2%×1 */ assert.equal(O.itemGainText(stats(), "e_crit", .04, zh), ""); assert.equal(O.itemGainText(stats({ critChance: 2 }), "p_hp", .1, zh), "");
  assert.equal(O.itemGainText(stats({ critChance: .98 }), "e_crit", .04, zh), "暴擊率已滿，轉成暴擊傷害 +6%。"); // 只算超過 100% 的那 2%
  assert.equal(O.skillGainText(stats({ critChance: 1 }), "owls_eye", 2, zh), "暴擊率已滿，轉成暴擊傷害 +24%。");
  assert.deepEqual(O.partNotes(stats({ critChance: 1, damageReduction: .6 }), part({ critChance: .08, damageReduction: .04 }), zh), ["暴擊率已滿，轉成暴擊傷害 +24%。", "減傷已到上限，這部分不會再增加。"]);
  assert.deepEqual(O.partNotes(stats({ ext: { style: { castFree: .6 } } }), part({}, { castFree: .25 }), zh), ["不用等冷卻已滿，轉成傷害 +25%。"]); assert.deepEqual(O.partNotes(stats(), part({ critChance: .08 }), zh), []);
});
test("上限和主程式一致，被動招式的數值沒有寫錯", () => {
  const read = name => readFileSync(new URL(`../ro-survivors-frontend-2026-12-02/build/${name}`, import.meta.url), "utf8"), shared = read("soul_linker-JI7_ZzFw.js"), main = read("main-B5fPZH1M.js");
  assert.match(shared, /tk=\.75\b/); assert.match(main, /damageReduction=Math\.min\(\.6/); assert.match(main, /flee=Math\.min\(\.5/);
  for (const [id, key, v] of [["energy_coat", "damageReduction", ".06"], ["cicada", "flee", ".05"], ["owls_eye", "critChance", ".04"], ["mild_wind", "critChance", ".02"], ["single_action", "critChance", ".03"], ["double_attack", "doubleChance", ".05"], ["chain_action", "doubleChance", ".05"]]) { const at = shared.indexOf(`Ct("${id}"`); assert.ok(shared.slice(at, at + 260).includes(`t.${key}+=${v}*e`), id); }
  for (const id of ["e_armor", "e_dodge", "e_crit", "b_double"]) assert.ok(shared.includes(`mt({id:"${id}"`), id);
});
