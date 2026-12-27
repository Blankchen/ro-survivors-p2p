// 場內轉職：開場選一轉技能、二轉三轉時機、借用招式、獨奏換招、沒學到的連動先不發動、存讀檔。
import { strict as assert } from "node:assert";
import { test } from "node:test";
const at = path => new URL("../ro-survivors-frontend-2026-12-02/extensions/content/" + path, import.meta.url);
const J = await import(at("run-jobs.js")), C = await import(at("run-cards.js")), { TREES } = await import(at("tree/data.js")), { routeNodes, makeState, battleSkills, routeOf } = await import(at("tree/chart.js")), { coreRules } = await import(at("tree/cores.js"));

const isBuff = row => !/[da]/.test(row[3]), skills = {};
const weapon = id => ({ id, rank: 1, rollUpgrade: () => ({}), applyUpgrade() { this.rank++; }, destroy() { this.gone = true; } });
for (const tree of Object.values(TREES)) for (const row of tree.skills) skills[row[2]] ??= { name: row[2], icon: row[2], type: isBuff(row) ? "buff" : "nova", create: () => weapon(row[2]) };
C.installRunCards({ damageMult: [], hit: [], cast: [], kill: [], tick: [], hurt: [] }, { skills, text: (en, zh) => zh, icon: id => id });

function make(job, key, cores = [], extra = {}) {
  const state = makeState(job, 70, [...routeNodes(job, key, 70), ...cores.map(c => "core." + c)]), lit = battleSkills(state), said = [], worn = [], rules = extra.rules ?? [];
  const game = { loadout: { lit, weapon: { wtype: "katar" } }, basicAttack: "atk", weapons: [weapon("atk")], slots: [], level: 1, pendingLevelUps: 0, banished: new Set(), state: "playing", player: { x: 0, y: 0 }, stats: null, said, worn,
    events: { onAnnounce: t => said.push(t) }, dressStage: n => worn.push(n), schedule: (_, fn) => fn(), openLevelUp() { game.state = "levelup"; },
    addWeapon(id) { game.weapons.push(weapon(id)); game.slots.push(id); }, takeChoice: list => list.shift(), upgradeChoices: () => game.weapons.slice(1).map(w => ({ id: w.id, rarity: 0 })),
    applyCard(card) { if (C.isRunCard(card)) C.takeRunCard(game, card); else if (J.isPathCard(card)) J.takePath(game, card); else if (J.isSkillCard(game, card)) J.learnSkill(game, card.id); else game.weapons.find(w => w.id === card.id).rank++; },
    recomputeStats() { game.stats = { maxHp: 100, ext: { trait: job, cores: new Set(cores), rules: [...rules], styleMore: new Map() } }; C.applyRunCards(game, game.stats); } };
  game.recomputeStats();
  return game;
}
/** 主程式的 wardrobe 會掛上 game.paths；這裡用同樣的規則換掉點亮的招式。 */
function withPaths(job, key) {
  const game = make(job, key), own = routeOf(makeState(job, 70, routeNodes(job, key, 70)));
  game.paths = { own, list: J.otherPaths(TREES[job], game.loadout.lit, own?.key), take(next) { const nodes = routeNodes(job, next, 70); if (!nodes) return false; game.loadout = { ...game.loadout, lit: battleSkills(makeState(job, 70, nodes)) }; return true; } };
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
test("升級時選流派：第一張是自己的星盤，換到任何一條都學得齊，之後不再問", () => {
  for (const job in TREES) for (const { key } of TREES[job].routes) {
    const level = J.DIRECTION[TREES[job].tiers.length], probe = withPaths(job, key); assert.equal(probe.paths.list.length, TREES[job].routes.length - 1); assert.ok(!probe.paths.list.some(r => r.key === key));
    for (const pick of ["", ...probe.paths.list.map(r => r.key)]) {
      const game = withPaths(job, key), mine = game.loadout.lit, name = `${job}/${key}→${pick}`; let asked = 0; J.beginRun(game); settle(game);
      while (game.level < 45) {
        game.level++; game.pendingLevelUps++; C.growLevels(game, 1, () => 0);
        while (game.pendingLevelUps > 0) {
          let cards = C.rollRunCards(game);
          if (J.isPathCard(cards[0])) { asked++; assert.equal(game.level, level, name); assert.equal(cards[0].id, "path:"); assert.ok(cards.length >= 2 && cards.length <= 3 && cards.slice(1).every(c => c.rarity < cards[0].rarity)); cards = [{ id: "path:" + pick }]; }
          game.applyCard(cards[0]); game.pendingLevelUps--;
        }
        game.state = "playing";
      }
      assert.equal(asked, 1, name); assert.equal(game.pendingLevelUps, 0, name); assert.equal(J.owedSkills(game), 0, name);
      assert.ok(game.loadout.lit.every(id => have(game).includes(id)), `${name} ${have(game)}`); assert.equal(new Set(have(game)).size, have(game).length, name);
      if (!pick) assert.equal(game.loadout.lit, mine);
    }
  }
});
test("選流派：存讀檔記得選了哪條、還沒選也記得；卡片說明與標題", () => {
  const reach = () => { const g = withPaths("guillotine_cross", "blade"); J.beginRun(g); settle(g); while (g.level < 9) { g.level++; g.pendingLevelUps++; C.growLevels(g, 1, () => 0); if (g.level < 9) settle(g); } return g; }, save = g => JSON.parse(JSON.stringify(C.captureRunCards(g).battleCards));
  const game = reach(), cards = C.rollRunCards(game), head = J.skillPickHead(game, cards); assert.ok(J.isPathCard(cards[0])); assert.match(head.title, /刺客|十字/); assert.match(head.subtitle, /流派/);
  const view = J.pathCardView(game, cards[0]), other = J.pathCardView(game, cards[1]); assert.equal(view.badge, "你的星盤"); assert.ok(view.name && other.name && other.name !== view.name && other.lines.length === 2);
  const due = save(game); assert.equal(due.pathDue, true); const back = withPaths("guillotine_cross", "blade"); back.level = 9; back.pendingLevelUps = game.pendingLevelUps; J.restorePath(back, due); C.restoreRunCards(back, due); assert.ok(J.isPathCard(C.rollRunCards(back)[0]));
  game.applyCard({ id: "path:soul" }); game.pendingLevelUps--; settle(game); const kept = save(game); assert.equal(kept.path, "soul"); assert.equal(kept.pathDue, undefined);
  const next = withPaths("guillotine_cross", "blade"); J.restorePath(next, kept); assert.deepEqual(next.loadout.lit, game.loadout.lit); assert.ok(!J.isPathCard(C.rollRunCards(next)[0]));
  for (const bad of [null, {}, { path: 5 }, { path: "nope" }, { path: "__proto__" }]) { const g = withPaths("warlock", "comet"), lit = g.loadout.lit; J.restorePath(g, bad); assert.deepEqual(g.loadout.lit, lit); }
  assert.equal(J.fixedHand(withPaths("guillotine_cross", "blade"), cards), false);
});
