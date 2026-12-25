// 帶進場的技能：名額、階級限制、樹上技能的傷害算法。
import test from "node:test";
import assert from "node:assert/strict";
import { allowed, carry, configureSky, freePower, leave } from "../ro-survivors-frontend-2026-12-02/extensions/content/star/sky.js";

const tiers = { bash: 1, meteor: 2, gravity: 3, comet: 4 };
let open = true, reached = 1;
configureSky({ tier: id => tiers[id] ?? 0, reached: () => reached, openAll: () => open });
const plan = (c, more) => ({ pool: ["bash", "meteor"], equipped: c.runSkills ?? [], max: 7, ...more });

test("點亮的技能帶上、拿下；重複、帶滿、沒點亮的都帶不了", () => {
  const c = {};
  assert.ok(carry(c, "meteor", plan(c))); assert.ok(carry(c, "bash", plan(c)));
  assert.equal(carry(c, "bash", plan(c)), false);
  assert.equal(carry(c, "comet", plan(c)), false);
  leave(c, "meteor", plan(c));
  assert.deepEqual(c.runSkills, ["bash"]);
  assert.equal(carry(c, "meteor", plan(c, { max: 1 })), false);
});
test("正式玩時要自己也轉到那一階；測試期全開", () => {
  open = false;
  assert.deepEqual(Object.keys(tiers).map(id => allowed({}, id)), [true, false, false, false]);
  reached = 4; assert.ok(allowed({}, "comet"));
  open = true; reached = 1;
  assert.ok(allowed({}, "comet")); assert.equal(allowed({}, "atk_bow"), false);
});
test("樹上的技能用最高的一種攻擊力；沒有傷害的技能不變", () => {
  const stats = { powerMelee: 1, powerRanged: 2, powerMagic: 5, skillMelee: 1, skillRanged: 1, skillMagic: 1.2, areaSkillDmg: .5 }, weapon = (...tags) => ({ has: tag => tags.includes(tag) });
  assert.deepEqual([freePower(weapon("physical", "melee"), stats, true), freePower(weapon("physical", "area"), stats, false), freePower(weapon("buff"), stats, true)], [6, 7.5, 1]);
});
