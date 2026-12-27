// 場內轉職：開場選一轉技能、二轉三轉時機、借用招式、獨奏換招、沒學到的連動先不發動、存讀檔。
import { strict as assert } from "node:assert";
import { test } from "node:test";
const at = path => new URL("../ro-survivors-frontend-2026-12-02/extensions/content/" + path, import.meta.url);
const J = await import(at("run-jobs.js")), C = await import(at("run-cards.js")), { TREES } = await import(at("tree/data.js")), { routeNodes, makeState, battleSkills } = await import(at("tree/chart.js")), { coreRules } = await import(at("tree/cores.js"));

const isBuff = row => !/[da]/.test(row[3]), skills = {};
const weapon = id => ({ id, rank: 1, rollUpgrade: () => ({}), applyUpgrade() { this.rank++; }, destroy() { this.gone = true; } });
for (const tree of Object.values(TREES)) for (const row of tree.skills) skills[row[2]] ??= { name: row[2], icon: row[2], type: isBuff(row) ? "buff" : "nova", create: () => weapon(row[2]) };
C.installRunCards({ damageMult: [], hit: [], cast: [], kill: [], tick: [], hurt: [] }, { skills, text: (en, zh) => zh, icon: id => id });

function make(job, key, cores = [], extra = {}) {
  const state = makeState(job, 70, [...routeNodes(job, key, 70), ...cores.map(c => "core." + c)]), lit = battleSkills(state), said = [], worn = [], rules = extra.rules ?? [];
  const game = { loadout: { lit, weapon: { wtype: "katar" } }, basicAttack: "atk", weapons: [weapon("atk")], slots: [], level: 1, pendingLevelUps: 0, banished: new Set(), state: "playing", player: { x: 0, y: 0 }, stats: null, said, worn,
    events: { onAnnounce: t => said.push(t) }, dressStage: n => worn.push(n), schedule: (_, fn) => fn(), openLevelUp() { game.state = "levelup"; },
    addWeapon(id) { game.weapons.push(weapon(id)); game.slots.push(id); }, takeChoice: list => list.shift(), upgradeChoices: () => game.weapons.slice(1).map(w => ({ id: w.id, rarity: 0 })),
    applyCard(card) { if (C.isRunCard(card)) C.takeRunCard(game, card); else if (J.isSkillCard(game, card)) J.learnSkill(game, card.id); else game.weapons.find(w => w.id === card.id).rank++; },
    recomputeStats() { game.stats = { maxHp: 100, ext: { trait: job, cores: new Set(cores), rules: [...rules], styleMore: new Map() } }; C.applyRunCards(game, game.stats); } };
  game.recomputeStats();
  return game;
}
const settle = game => { while (game.pendingLevelUps > 0) { game.applyCard(C.rollRunCards(game)[0]); game.pendingLevelUps--; } game.state = "playing"; };
const climb = (game, to) => { while (game.level < to) { game.level++; game.pendingLevelUps++; C.growLevels(game, 1, () => 0); settle(game); } };
const have = game => game.weapons.slice(1).map(w => w.id), tier = (job, id) => TREES[job].skills.find(r => r[2] === id)[1];

test("每個職業每條路線：從一轉開始，招式不會提早出現，最後全部到齊", () => {
  for (const job in TREES) for (const { key } of TREES[job].routes) {
    const game = make(job, key), at = J.PROMOTE[TREES[job].tiers.length]; assert.equal(J.beginRun(game), true); assert.equal(game.state, "levelup");
    const cards = C.rollRunCards(game); assert.ok(cards.length >= 2 && cards.every(c => tier(job, c.id) === 1 && c.isNew), `${job}/${key}`);
    settle(game); assert.equal(have(game).length, 2, `${job}/${key}`);
    for (let level = 2; level <= 29; level++) { climb(game, level); assert.ok(have(game).every(id => at[tier(job, id) - 1] <= level), `${job}/${key} ${level}`); }
    assert.ok(game.loadout.lit.every(id => have(game).includes(id)), `${job}/${key} ${have(game)}`); assert.equal(new Set(have(game)).size, have(game).length);
    assert.equal(J.runSlots(game), have(game).length); assert.deepEqual(game.worn, at.map((_, i) => i + 1)); assert.equal(game.said.filter(t => t.startsWith("轉職")).length, at.length - 1);
    assert.ok(game.weapons.at(-1).rank > 1, `晚拿到的也有強化 ${job}/${key} ${game.weapons.map(w => w.id + w.rank)}`);
  }
});
test("戰場卡的節奏不變：3、7、11 級挑卡，選招落在別的等級", () => {
  const game = make("guillotine_cross", "blade"); J.beginRun(game); settle(game); const stops = [];
  for (let level = 2; level <= 25; level++) { game.level = level; game.pendingLevelUps++; C.growLevels(game, 1, () => 0); if (game.pendingLevelUps) stops.push([level, C.isRunCard(C.rollRunCards(game)[0])]); settle(game); }
  assert.deepEqual(stops.filter(s => s[1]).map(s => s[0]), [3, 7, 11, 15, 19, 23]); assert.deepEqual(stops.filter(s => !s[1]).map(s => s[0]), [9, 17]); // 剩最後一招時直接給
  const jump = make("guillotine_cross", "blade"); J.beginRun(jump); settle(jump); jump.level = 30; jump.pendingLevelUps = 29; C.growLevels(jump, 29, () => 0); settle(jump); climb(jump, 45); assert.ok(jump.loadout.lit.every(id => have(jump).includes(id)), "一次跳很多級也會補齊");
});
test("獨奏：每次轉職換一招，三轉換成主招", () => {
  const game = make("guillotine_cross", "blade", ["solo"]); J.beginRun(game); assert.equal(game.pendingLevelUps, 1); settle(game); assert.deepEqual(have(game).map(id => tier("guillotine_cross", id)), [1]);
  climb(game, 9); assert.deepEqual(have(game).map(id => tier("guillotine_cross", id)), [2]); climb(game, 29); assert.deepEqual(have(game), game.loadout.lit);
});
test("還沒學到的招式不發動連動；核心星改用目前的主招；借用的招式有點滿的威力", () => {
  const lit = battleSkills(makeState("guillotine_cross", 70, routeNodes("guillotine_cross", "blade", 70))), late = Object.assign(["every", 5, lit[0], 1], { owner: lit[0] }), thorns = coreRules(new Set(["thorns"]), lit[0])[0];
  const game = make("guillotine_cross", "blade", ["thorns"], { rules: [late, thorns] }); assert.deepEqual(game.stats.ext.rules, []);
  J.beginRun(game); settle(game); const [first] = have(game); assert.equal(game.stats.ext.rules.length, 1); assert.equal(game.stats.ext.rules[0][2], first); const kept = game.stats.ext.rules[0]; game.recomputeStats(); assert.equal(game.stats.ext.rules[0], kept, "同一條規則，冷卻才不會重算");
  assert.ok(game.stats.ext.styleMore.get(first) >= 1); climb(game, 25); assert.ok(game.stats.ext.rules.includes(late) && game.stats.ext.rules.includes(thorns));
});
test("別的模式照舊帶齊；存讀檔記得還欠幾次選招", () => {
  for (const mode of ["pvp", "guildWar", "endless", "wbRun", "raid", "isStory", "isSkillTest"]) { const game = make("warlock", "comet"); game[mode] = {}; assert.equal(J.beginRun(game), false, mode); assert.equal(game.pendingLevelUps, 0); }
  const game = make("warlock", "comet"); J.beginRun(game); const saved = JSON.parse(JSON.stringify(C.captureRunCards(game).battleCards)); assert.equal(saved.owed, 2);
  const next = make("warlock", "comet"); next.pendingLevelUps = 2; C.restoreRunCards(next, saved); assert.ok(J.isSkillCard(next, C.rollRunCards(next)[0])); settle(next); assert.equal(have(next).length, 2); assert.deepEqual(C.captureRunCards(next), {});
  const head = J.skillPickHead(game, C.rollRunCards(game)); assert.match(head.title, /一轉/); assert.match(head.gain, /9.*二轉/); assert.equal(J.skillPickHead(game, [{ id: "battle:tally" }]), null);
});
