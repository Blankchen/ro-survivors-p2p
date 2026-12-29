// 配裝建議：照帶的招式挑套卡、聖物，列出去哪打，並挑一個下一個目標。
import test from "node:test";
import assert from "node:assert/strict";
const at = "../ro-survivors-frontend-2026-12-02/extensions/content/";
const { adviseKit, kitAffixes, kitRelics, kitTags, nextGoal, AFFIX_NAMES } = await import(`${at}tree/advice.js`), { pathKit, WHEELS } = await import(`${at}tree/wheel.js`), { TREES } = await import(`${at}tree/data.js`), { routeTags } = await import(`${at}tree/card-panel.js`), { taggedCards, tagsOf } = await import(`${at}data/card-tags.js`), { bondOf } = await import(`${at}tree/bonds.js`);
const top = (job, kit, path) => kitTags(job, kit, path).slice(0, 2).map(([tag]) => tag);
const gear = more => ({ worn: [], album: {}, holes: { armor: 9 }, compound: () => "armor", spots: () => [], relic: item => ({ name: `r${item}`, worn: false, owned: false, spots: [], from: [] }), affixes: [], next: undefined, harder: undefined, ...more });

test("沒改過招式時，和流派推薦的套卡、核心聖物一致", () => {
  for (const job of Object.keys(WHEELS)) for (const { key } of TREES[job].routes) {
    assert.deepEqual(top(job, pathKit(job, key), key), routeTags(job, key), `${job} ${key}`);
    const bond = bondOf(job, key);
    if (bond) assert.equal(kitRelics(job, pathKit(job, key), key)[0], bond, `${job} ${key}`);
  }
});
test("換掉一招還是照原本的流派走；任何組合都算得出兩種風格，而且是這個職業的分支", () => {
  let kept = 0, all = 0;
  for (const job of Object.keys(WHEELS)) {
    const { routes, skills } = TREES[job];
    for (const { key } of routes) { const kit = pathKit(job, key), other = skills.find(s => !kit.some(([id]) => id === s[2])); kit[kit.length - 1] = [other[2], "a"]; all++; if (top(job, kit, key).includes(routeTags(job, key)[0])) kept++; }
    for (const row of skills) for (const end of ["a", "b"]) for (const [tag] of kitTags(job, [[row[2], end]], "")) assert.ok(WHEELS[job].arms.includes(tag));
    for (let i = 0; i + 6 <= skills.length; i++) { const tags = top(job, skills.slice(i, i + 6).map(s => [s[2], "a"]), routes[0].key); assert.equal(tags.length, 2); for (const stat of kitAffixes(tags)) assert.ok(AFFIX_NAMES[stat]); }
  }
  assert.ok(kept / all > .9, `${kept}/${all}`);
});
test("去哪打：只列插得進去的卡，缺的卡越多、越好掉的關卡越前面", () => {
  const kit = pathKit("guillotine_cross", "execute"), tag = routeTags("guillotine_cross", "execute")[0], cards = taggedCards(tag), [a, b, c] = cards;
  const spots = id => id === a ? [{ stage: "x", name: "X", gain: .2 }] : id === b ? [{ stage: "x", name: "X", gain: .3 }, { stage: "y", name: "Y", gain: .4 }] : id === c ? [{ stage: "z", name: "Z", gain: 1 }] : [];
  const run = more => adviseKit({ job: "guillotine_cross", kit, path: "execute" }, gear({ spots, ...more })).sets[0];
  let set = run({ compound: id => id === c ? "shoes" : "armor" });
  assert.deepEqual(set.where.map(w => w.stage), ["x", "y"]); assert.deepEqual(set.where[0].cards.map(k => k.id), [b, a]); assert.equal(set.need, 2);
  set = run({ holes: { armor: 1 }, compound: () => "armor", album: { [a]: 1 } }); assert.equal(set.can, 1); assert.ok(set.full); assert.equal(set.where.length, 2);
  set = run({ worn: cards.slice(0, 6) }); assert.deepEqual([set.have, set.next, set.need, set.where.length], [6, 0, 0, 0]);
});
test("下一個目標：先用手上的，再補套卡與聖物，最後推關卡與難度", () => {
  const job = "guillotine_cross", kit = pathKit(job, "execute"), [main] = routeTags(job, "execute"), cards = taggedCards(main), item = bondOf(job, "execute").item;
  const relic = (worn, owned) => id => ({ name: "R", worn: worn && id === item, owned: owned && id === item, spots: [{ stage: "boss", name: "B" }], from: ["B"] }), next = { stage: "n", name: "N" }, spots = () => [{ stage: "x", name: "X", gain: .1 }];
  const goal = more => { const g = gear({ next, spots, relic: relic(false, false), ...more }); return nextGoal(adviseKit({ job, kit, path: "execute" }, g), g); };
  assert.equal(goal({ relic: relic(false, true) }).kind, "relic-wear");
  assert.deepEqual(goal({ album: { [cards[0]]: 1, [cards[1]]: 1 } }), { kind: "wear", tag: main, count: 2 });
  assert.deepEqual(goal({}), { kind: "card", tag: main, count: 2, step: 2, stage: "x", name: "X" });
  assert.deepEqual(goal({ worn: cards.slice(0, 2) }), { kind: "stage", ...next }, "還有關卡沒打贏就先推關卡");
  assert.equal(goal({ next: undefined, worn: cards.slice(0, 2) }).stage, "boss");
  assert.deepEqual(goal({ next: undefined, worn: cards.slice(0, 3), relic: relic(true, true) }), { kind: "card", tag: main, count: 1, step: 4, stage: "x", name: "X" });
  assert.deepEqual(goal({ spots: () => [], relic: () => ({ spots: [], from: [] }) }), { kind: "stage", ...next });
  assert.equal(goal({ holes: {}, relic: relic(true, true) }).kind, "stage", "沒有孔可以放就先推關卡");
  assert.equal(nextGoal(null, gear({ harder: { stage: "h", name: "H", level: 1 } })).kind, "level"); assert.equal(nextGoal(null, gear()), null);
  assert.ok(tagsOf(cards[0]).includes(main));
});
