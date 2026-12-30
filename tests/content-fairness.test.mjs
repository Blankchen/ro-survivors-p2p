import { strict as assert } from "node:assert";
import test from "node:test";
import { SWING, GRACE, TURN, swing, afterGrace, waitsTurn, tookTurn, damageEase, jobPace, STARTER, bossHpEase, bossTime, runPace, levelPace, jobRate, followPace, FOLLOW_PACE, FULL_LEVELS, EARLY_LEVELS, TOUGH, stageRank, installToughness, PRESSURE, GATE, pressureAt, pressureOf, pressureOn, pressureVs } from "../ro-survivors-frontend-2026-12-02/extensions/content/fairness.js";
import { CHAPTERS, ORDER } from "../ro-survivors-frontend-2026-12-02/extensions/content/stages/chapters.js";

function arena() {
  const game = { time: 10, player: { x: 0, y: 0, dead: false }, hiddenUntil: 0, hits: [], jobs: [],
    schedule(wait, run) { this.jobs.push([wait, run]); }, hurtPlayer(damage, from) { this.hits.push([damage, from]); } };
  const enemy = { x: 20, y: 0, def: { radius: 16 }, damage: 30, blindUntil: 0, stopped: () => false };
  const land = () => { for (const [wait, run] of game.jobs.splice(0)) { game.time += wait; run(); } };
  return { game, enemy, land };
}

test("a monster's swing takes time and only lands on someone who stayed", () => {
  const { game, enemy, land } = arena();
  swing(game, enemy);
  assert.deepEqual(game.hits, [], "touching a monster does not hurt at once");
  land();
  assert.deepEqual(game.hits, [[30, enemy]]);
  swing(game, enemy);
  game.player.x = 20 + 16 + SWING.reach; // 走開
  land();
  assert.equal(game.hits.length, 1);
});

test("a dead, stopped or blinded monster does not finish its swing", () => {
  for (const change of [{ dead: true }, { removed: true }, { stopped: () => true }, { blindUntil: 99 }]) {
    const { game, enemy, land } = arena();
    swing(game, enemy);
    Object.assign(enemy, change);
    land();
    assert.deepEqual(game.hits, []);
  }
});

test("hits do not stack for a moment, but a small hit is no shield against a big one", () => {
  const game = { time: 1 };
  assert.equal(afterGrace(game, 10), 10);
  assert.equal(afterGrace(game, 10), 0);
  assert.equal(afterGrace(game, 50), 40);
  assert.equal(afterGrace(game, 50), 0);
  game.time += GRACE.seconds;
  assert.equal(afterGrace(game, 10), 10);
  for (const mode of ["pvp", "raid"]) {
    const other = { time: 1, [mode]: {} };
    assert.deepEqual([afterGrace(other, 10), afterGrace(other, 10)], [10, 10], mode);
  }
});

test("bosses take turns, and one boss alone keeps its own pace", () => {
  const game = { time: 1 }, a = {}, b = {};
  assert.equal(waitsTurn(game, a), false);
  tookTurn(game, a);
  assert.equal(waitsTurn(game, a), false);
  assert.equal(waitsTurn(game, b), true);
  a.dead = true;
  assert.equal(waitsTurn(game, b), false, "a dead boss does not hold the turn");
  a.dead = false;
  game.time += TURN;
  assert.equal(waitsTurn(game, b), false);
});

test("only later stages are eased", () => {
  assert.deepEqual([0, 460, 490, 970, 1000, 1540].map(damageEase), [1, 1, .65, .65, .55, .55]);
});

test("the starter stretch softens every boss of chapters 1 and 2, less and less, and eases small monsters only on the maps that need it", () => {
  assert.deepEqual(Object.keys(STARTER).sort(), CHAPTERS.slice(0, 2).flatMap(c => c.stages).filter(id => id !== "prt_castle").sort()); // 城堡是劇情關
  for (const [stage, { hp, dmg, mob = 1 }] of Object.entries(STARTER)) {
    assert.ok(hp > 0 && hp < 1 && dmg > 0 && dmg < 1 && mob > dmg && mob <= 1, stage);
    assert.deepEqual([bossHpEase(0, stage), bossHpEase(0, stage, true), damageEase(0, stage, true), damageEase(0, stage)], [hp, hp, dmg, mob], stage);
  }
  const average = c => { const list = c.stages.filter(id => STARTER[id]).map(id => STARTER[id].dmg); return list.reduce((a, b) => a + b) / list.length; };
  assert.ok(average(CHAPTERS[0]) < average(CHAPTERS[1]));
});

test("bosses past the first maps have less HP, and every last boss allows two more minutes", () => {
  assert.deepEqual([0, 135, 165, 280, 760, 1540].map(gs => bossHpEase(gs)), [1, 1, .9, .9, .9, .9]);
  for (const [stage, gs] of [["sunken", 40], ["byalan", 110], ["payon_cave", 165]]) assert.ok(bossHpEase(gs, stage) < bossHpEase(gs), stage);
  assert.deepEqual([120, 180].map(bossTime), [240, 300]);
});

test("only chapter 3 teaches the job faster, so the third job opens for chapter 4", () => {
  assert.deepEqual(CHAPTERS.map(c => [...new Set(c.stages.map(jobPace))]).slice(0, 5), [[1], [1], [3], [1], [1]]);
});

test("levels come fast early and slow late, and one run can only pay so many in full", () => {
  const pace = [1, 29, 30, 60, 90, 95, 98].map(levelPace); assert.deepEqual(pace, [...pace].sort((a, b) => b - a)); assert.ok(pace[0] === 1 && pace.at(-1) <= .2);
  assert.ok(jobRate(10) > jobRate(60)); assert.deepEqual([FULL_LEVELS, EARLY_LEVELS], [6, 10]); assert.deepEqual([runPace(9, 1), runPace(9, 60) < 1], [1, true]);
  assert.deepEqual([0, 5].map(runPace), [1, 1]);
  assert.ok(runPace(6) < 1 && runPace(7) < runPace(6) && runPace(30) < .001);
});

test("a third job hero speeds up the others until they get theirs", () => {
  const first = { id: "a", thirdJob: { id: "rune_knight" } }, second = { id: "b" };
  assert.equal(followPace(second, [first, second]), FOLLOW_PACE); assert.equal(followPace(first, [first, second]), 1);
  assert.equal(followPace(second, [second, { id: "c" }]), 1); assert.equal(followPace(second, [{ ...first, id: "dev" }, second]), 1);
  assert.equal(followPace({ ...second, thirdJob: { id: "warlock" } }, [first]), 1);
});

test("bosses harden while they are losing HP too fast, and only expedition bosses do", () => {
  const listeners = { hit: [], damageMult: [] }; installToughness(listeners);
  const fight = (dps, { stageId = "c3_thor", boss = "mvp", ...rest } = {}) => {
    const game = { time: 0, stageId, ...rest }, enemy = { def: { boss }, hp: 1e6, maxHp: 1e6 };
    while (enemy.hp > 0 && game.time < 2000) { const dealt = dps * .1 * listeners.damageMult[0](game, enemy); enemy.hp -= dealt; listeners.hit[0](game, enemy, dealt); game.time += .1; }
    return game.time;
  };
  const own = fight(1e6 / 5), slow = fight(1e6 / 200);
  assert.ok(own > 20 && own < 40, `${own}`); assert.ok(Math.abs(slow - 200) < 2, "weak builds are not slowed");
  assert.ok(fight(1e6 / 10) > own, "more damage still wins sooner");
  for (const free of [{ boss: null }, { pvp: true }, { raid: {} }, { endless: {} }, { challenge: { abyss: 3 } }]) assert.ok(fight(1e6 / 5, free) < 6);
  assert.deepEqual(["prontera", "geffen", "c2_nif", "c3_thor", "louyang"].map(stageRank), [1, 2, 2, 3, 3]);
});

const run = (stageId, level, more = {}) => ({ stageId, time: 0, difficulty: { level }, ...more });
test("第三章起敵人依難度與關卡順序平順變強，第一、二章不動", () => {
  const late = ORDER.slice(ORDER.indexOf(CHAPTERS[2].stages[0]));
  for (const stage of ORDER.slice(0, -late.length)) for (const level of [0, 1, 2, 3]) assert.equal(pressureOf(run(stage, level)), null, stage);
  assert.deepEqual([pressureAt(late[0]), pressureAt(late.at(-1)), pressureAt("louyang"), pressureAt(undefined)], [0, 1, null, null]);
  assert.equal(pressureAt("c5f_frost"), pressureAt("c5_rift"), "支線和那一章最後一關一樣");
  const all = game => ["mvp", "mini", null].flatMap(boss => [0, 270, 540].flatMap(time => Object.values(pressureOn({ ...game, time }, boss))));
  for (const level of [0, 1, 2, 3]) late.forEach((stage, i) => {
    const now = all(run(stage, level));
    if (i) all(run(late[i - 1], level)).forEach((before, k) => k < 6 && k % 2 === 0 && !level && (stage in GATE || late[i - 1] in GATE) || assert.ok(now[k] >= before - 1e-9 && now[k] / before < 1.15, `${stage} 難度 ${level} 一次只多一點`));
    if (level) all(run(stage, level - 1)).forEach((easier, k) => assert.ok(now[k] >= easier - 1e-9, `${stage} 難度 ${level} 不比前一級弱`));
  });
  for (let i = 1; i < PRESSURE.length; i++) for (const k of [0, 1]) assert.ok(PRESSURE[i].tough[k] < PRESSURE[i - 1].tough[k], "越高級減傷越少");
});
test("第三章起過關主王的血量；天津維持原樣，生體研究所六隻一起所以少加，之後的波次不打折", () => {
  const hp = (stage, level = 0) => pressureOn(run(stage, level), "mvp").hp, near = (a, b) => assert.ok(Math.abs(a - b) < .05, `${a} ${b}`);
  near(hp("geffen_dungeon"), 3.7); near(hp("c3_thanatos"), 7); near(hp("bd1_relic_b"), 7);
  near(hp("c3_amatsu"), 1.96); near(hp("biolab_b1"), 2.56);
  // 第 7 章這三關降 15%：難度一不打折，所以差距比照表的 9／7 再除以 .85。
  const eased = ["bd1_ma_lake", "bd1_marsh_f1", "bd1_marsh_b"]; for (const stage of eased) { near(hp(stage), 7 * .85); assert.ok(hp(stage, 1) > hp(stage) * 1.45, stage); }
  for (const stage of Object.keys(GATE).filter(stage => !eased.includes(stage))) assert.ok(hp(stage, 1) > hp(stage) * 1.9, stage);
});
test("小怪在一場裡越後面越強，第 9 分鐘後不再加", () => {
  const at = time => pressureOn(run("bd1_relic_b", 3, { time }), null);
  assert.ok(at(0).hp < at(270).hp && at(270).hp < at(540).hp && at(0).damage < at(540).damage);
  assert.deepEqual(at(540), at(900));
});
test("簡單、組隊、每週挑戰、深淵、無限塔、劇情、舊對局都照原本的數值", () => {
  const one = { hp: 1, damage: 1 };
  assert.notDeepEqual(pressureOn(run("c3_thor", 3), "mvp"), one);
  for (const other of [{ difficulty: { level: 0, easy: 1 } }, { difficulty: {} }, { difficulty: undefined }, { coop: {} }, { challenge: { abyss: 3 } }, { challenge: { rules: [] } }, { endless: {} }, { isStory: true }, { glastStory: {} }, { raid: {} }, { pvp: true }, { script: { arena: {} } }])
    for (const boss of ["mvp", "mini", null]) assert.deepEqual(pressureOn(run("c3_thor", 3, other), boss), one, JSON.stringify(other));
});
test("難度視窗寫的倍率和實際出場的一致", () => {
  for (const stage of ["clock_tower", "c4_kiel", "bd1_relic_b"]) for (const level of [1, 2, 3]) {
    const vs = pressureVs(stage, level), [now, base] = [level, 0].map(level => run(stage, level, { time: 540 }));
    for (const [key, boss, field] of [["mvp", "mvp", "hp"], ["mini", "mini", "hp"], ["hp", null, "hp"], ["damage", null, "damage"]]) assert.ok(Math.abs(vs[key] - pressureOn(now, boss)[field] / pressureOn(base, boss)[field]) < 1e-9, `${stage} ${key}`);
  }
  assert.deepEqual(pressureVs("payon", 3), { mvp: 1, mini: 1, hp: 1, damage: 1 });
});
test("韌性：有分級的單人遠征看難度，其他維持原本的秒數", () => {
  const listeners = { hit: [], damageMult: [] }; installToughness(listeners);
  const fight = more => {
    const game = { stageId: "c3_thor", ...more, time: 0 }, enemy = { def: { boss: "mvp" }, hp: 1e6, maxHp: 1e6 };
    while (enemy.hp > 0) { const dealt = 2e4 * listeners.damageMult[0](game, enemy); enemy.hp -= dealt; listeners.hit[0](game, enemy, dealt); game.time += .1; }
    return game.time;
  };
  const times = [0, 1, 2, 3].map(level => fight({ difficulty: { level } })), old = fight({});
  for (let i = 1; i < 4; i++) assert.ok(times[i] < times[i - 1]);
  assert.ok(times[0] < old);
  for (const same of [{ difficulty: { level: 3 }, coop: {} }, { difficulty: { level: 0, easy: 1 } }, { difficulty: { level: 0 }, challenge: { rules: [] } }]) assert.equal(fight(same), old);
});
