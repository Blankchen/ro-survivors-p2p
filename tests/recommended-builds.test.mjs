import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const base = new URL("../ro-survivors-frontend-2026-12-02/extensions/content/", import.meta.url), at = path => import(new URL(path, base));
const { BUILDS, applyRecommended, recommendedBuilds } = await at("star/recommended.js");
const { JOB_POWER, jobPower } = await at("jobs/balance.js");
const chart = await at("star/chart.js"), { supportOf } = await at("star/supports.js"), { ASCENDANCIES } = await at("jobs/ascend.js");
const state = await at("jobs/state.js"), { bossHpEase } = await at("fairness.js");
const data = JSON.parse(await readFile(new URL("data/jobs.json", base), "utf8"));
for (const [id, job] of Object.entries(data.jobs)) state.registerJob(state.defineJob(id, job, data.layout, (await at(`jobs/${id}.js`)).default));
const ROOT = { knight: "swordsman", super_novice: "novice" };
chart.configure({ chain: job => ROOT[job] ? [ROOT[job], job] : ["swordsman", job], rank: () => 2, materials: () => ({}), bosses: [], advanced: () => true, awakens: () => false, openAll: () => true });
const hero = (job, third, talents = {}) => ({ id: "t", job, level: 99, jobLevel: 100, ...third && { thirdJob: { id: third, level: 70, exp: 0, talents } } });

test("每個三轉職業都有 2～3 套，還沒三轉也有打王與清怪", () => {
  assert.deepEqual(Object.keys(BUILDS).sort(), [...state.thirdDefs.keys()].sort());
  assert.deepEqual(Object.keys(JOB_POWER).sort(), Object.keys(BUILDS).sort());
  for (const [id, list] of Object.entries(BUILDS)) {
    const def = state.thirdDefs.get(id), third = list.filter(b => b.branch >= 0);
    assert.deepEqual(list.filter(b => b.branch < 0).map(b => b.use), id === "super_novice" ? [] : ["boss", "clear"], id);
    assert.ok(third.length >= 2 && third.length <= 3, id);
    assert.equal(JOB_POWER[id].length, 1 + def.branches.length, id);
    for (const b of list) {
      assert.ok(b.skills.includes(b.main), `${id} 要帶著主修 ${b.main}`);
      assert.equal(new Set(b.skills).size, b.skills.length);
      assert.ok(chart.NODES.get(b.plan)?.type === "keystone", `${id} ${b.plan}`);
      assert.ok(b.supports.length && b.supports.length <= (b.branch < 0 ? 2 : 3) && b.supports.every(supportOf), id);
      for (const s of b.supports.map(supportOf)) assert.ok(!b.supports.includes(s.not), `${id} ${s.id} 與 ${s.not} 互斥`);
      const keys = ASCENDANCIES[id].map(row => row[0]);
      assert.equal(b.ascend.length, b.branch < 0 ? 0 : 2, id);
      assert.ok(b.ascend.every(key => keys.includes(key)), id);
      // 三轉技能一定要是這個分支學得到的。
      if (b.branch >= 0) for (const skill of b.skills.filter(state.isThirdSkill)) assert.ok([...def.skills.values()].some(s => s.id === skill), `${id} ${skill}`);
    }
  }
});

test("套用後三轉天賦、昇華、星盤、主修、輔助與開場技能都照推薦，放逐的同一招會取消", () => {
  const c = hero("knight", "rune_knight"); c.runBans = ["bash", "endure"]; c.equipped = { weapon: "x" };
  const list = recommendedBuilds(c);
  assert.ok(list.length >= 2 && list.every(b => b.branch >= 0));
  for (const b of list) {
    assert.ok(applyRecommended(c, b, () => b.skills.slice(2)));
    const third = state.thirdState(c), spent = i => third.def.branches[i].nodes.reduce((n, node) => n + (third.talents[node.id] ?? 0), 0);
    assert.equal(third.points, 0); assert.ok(spent(b.branch) >= 45);
    assert.deepEqual(c.thirdJob.ascend, b.ascend);
    assert.equal(c.starChart.main, b.main); assert.deepEqual(c.starChart.supports, b.supports); assert.equal(c.runSkills[0], b.main); assert.deepEqual([...c.runSkills].sort(), [...b.skills].sort()); assert.deepEqual(c.starChart.skills, b.skills.slice(0, 2));
    assert.equal(chart.starState(c).left, 0); assert.ok(chart.starState(c).owned.has(b.plan));
    assert.ok(!c.runBans.some(id => b.skills.includes(id)));
    assert.equal(jobPower(c), JOB_POWER.rune_knight[1 + b.branch]);
  }
  assert.deepEqual(c.equipped, { weapon: "x" });
});

test("還沒三轉只列二轉的；一轉沒有推薦也沒有調整；對戰配置不受影響", () => {
  assert.ok(recommendedBuilds(hero("knight")).every(b => b.branch < 0) && recommendedBuilds(hero("knight")).length === 2);
  assert.equal(jobPower(hero("knight")), JOB_POWER.rune_knight[0]);
  assert.equal(jobPower(hero("knight", "rune_knight")), JOB_POWER.rune_knight[0]);
  assert.deepEqual(recommendedBuilds(hero("swordsman")), []); assert.equal(jobPower(hero("swordsman")), 1);
  assert.equal(jobPower({ ...hero("knight"), level: 0 }) > .99, true);
  assert.equal(jobPower({ ...hero("knight"), pvpWeapon: 1 }), 1);
});

test("深淵之湖的三隻頭目血量減半", () => { assert.equal(bossHpEase(0, "abyss_03"), .5); assert.equal(bossHpEase(0, "abyss_03", true), .5); });
