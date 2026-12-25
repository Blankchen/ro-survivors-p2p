// 技能星圖：點亮、拿下、名額、階級限制、PVP 不套用、外職傷害算法。
import test from "node:test";
import assert from "node:assert/strict";
import { SKILL_LIMIT, allowed, configureSky, freePower, light, starSkills, unlight } from "../ro-survivors-frontend-2026-12-02/extensions/content/star/sky.js";
import * as chart from "../ro-survivors-frontend-2026-12-02/extensions/content/star/chart.js";

const tiers = { bash: 1, meteor: 2, gravity: 3, comet: 4 };
let open = true, reached = 1;
configureSky({ tier: id => tiers[id] ?? (/^x\d+$/.test(id) ? 1 : 0), reached: () => reached, openAll: () => open });
const at = (c, more) => ({ native: ["bash"], carried: c.runSkills ?? [], max: 7, ...more });

test("外職技能點亮後存起來並帶上；本職技能只帶上", () => {
  const c = {};
  assert.ok(light(c, "meteor", at(c))); assert.ok(light(c, "bash", at(c)));
  assert.deepEqual([starSkills(c), c.runSkills], [["meteor"], ["meteor", "bash"]]);
  assert.equal(light(c, "bash", at(c)), false);
  unlight(c, "meteor");
  assert.deepEqual([starSkills(c), c.runSkills], [[], ["bash"]]);
});
test("帶滿、不存在的技能都點不了", () => {
  const c = { runSkills: ["bash"] };
  assert.equal(light(c, "meteor", at(c, { max: 1 })), false);
  assert.equal(light(c, "atk_bow", at(c)), false);
  assert.deepEqual(c, { runSkills: ["bash"] });
});
test("正式玩時要自己也轉到那一階；測試期全開", () => {
  open = false;
  assert.deepEqual(Object.keys(tiers).map(id => allowed({}, id)), [true, false, false, false]);
  reached = 4; assert.ok(allowed({}, "comet")); reached = 1;
  assert.deepEqual(starSkills({ starChart: { skills: ["comet", "bash"] } }), ["bash"]);
  open = true;
  assert.ok(allowed({}, "comet"));
});
test("存檔被改壞、超量時只留合法的；公會戰與 PVP 不套用", () => {
  const many = Array.from({ length: 30 }, (_, i) => `x${i}`);
  assert.equal(starSkills({ starChart: { skills: many } }).length, SKILL_LIMIT);
  for (const skills of [null, "bash", 3, [null, {}, "nope"]]) assert.deepEqual(starSkills({ starChart: { skills } }), []);
  assert.deepEqual(starSkills({ pvpWeapon: {}, starChart: { skills: ["bash"] } }), []);
  assert.deepEqual(starSkills({ warTalentIds: [], starChart: { skills: ["bash"] } }), []);
  const c = { starChart: { skills: many.slice(0, 12) }, runSkills: ["x1"] };
  assert.ok(light(c, "meteor", at(c, { carried: ["x1"] })));
  assert.deepEqual(starSkills(c), ["x1", "meteor"]);
});
test("能力星盤的配點、重置不會弄丟點亮的技能", () => {
  chart.configure({ chain: job => [job], openAll: () => true });
  const c = { job: "mage" }; light(c, "bash", at(c, { native: [] }));
  chart.take(c, "mage.a1"); chart.reset(c); chart.applyPlan(c, "mage.k1");
  assert.deepEqual(starSkills(c), ["bash"]);
});
test("外職技能用最高的一種攻擊力；沒有傷害的技能不變", () => {
  const stats = { powerMelee: 1, powerRanged: 2, powerMagic: 5, skillMelee: 1, skillRanged: 1, skillMagic: 1.2, areaSkillDmg: .5 }, weapon = (...tags) => ({ has: tag => tags.includes(tag) });
  assert.deepEqual([freePower(weapon("physical", "melee"), stats, true), freePower(weapon("physical", "area"), stats, false), freePower(weapon("buff"), stats, true)], [6, 7.5, 1]);
});
