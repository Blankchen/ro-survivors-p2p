import { test } from "node:test";
import { strict as assert } from "node:assert";
import { PERKS, STEPS, applyStatPerks, installStatPerks, perkCooldown, perkDodge, perkHtml, perkSpeed, purpleDodge, reached, starterHp, AGI_FLEE, STARTER_GUARD } from "../ro-survivors-frontend-2026-12-02/extensions/content/stat-perks.js";
const base = () => ({ maxHp: 1000, speedMult: 1, flee: 0, damageReduction: 0, reachMult: 1, areaMult: 1, projSpeedMult: 1, pierceChance: 0, doubleChance: 0, critMult: 1.6, discovery: 0, ext: {} });
const none = { str: 99, agi: 29, vit: 29, int: 99, dex: 29, luk: 29 };
const stand = (points, random = () => 1) => { const stats = base(), listeners = { hurt: [], tick: [] }; applyStatPerks(stats, { ...none, ...points }); installStatPerks(listeners, { random }); return { game: { time: 0, hp: 1000, stats, player: { x: 0, y: 0 } }, ...listeners }; };

test("30、60、90 各開一個，29 點什麼都沒有", () => {
  assert.deepEqual([1, 29, 30, 59, 60, 90, 99].map(reached), [0, 0, 1, 1, 2, 3, 3]);
  const stats = base(); applyStatPerks(stats, none); assert.deepEqual(stats, base());
  for (const list of Object.values(PERKS)) assert.equal(list.length, STEPS.length);
});
test("每個門檻都真的改變能力或給觸發效果", () => {
  for (const [id, list] of Object.entries(PERKS)) for (const [i, perk] of list.entries()) {
    const before = base(), after = base(); applyStatPerks(before, { ...none, [id]: STEPS[i] - 1 }); applyStatPerks(after, { ...none, [id]: STEPS[i] });
    assert.notDeepEqual(before, after, `${id} ${STEPS[i]}`); assert.equal(perk.text(perk.v).length, 2);
  }
});
test("AGI 60：迴避後 3 秒移動與冷卻變快", () => {
  const { game } = stand({ agi: 60 }); assert.equal(perkSpeed(game), 1);
  perkDodge(game); assert.ok(perkSpeed(game) > 1.2 && perkCooldown(game) < .8);
  game.time = 3.1; assert.equal(perkSpeed(game), 1); assert.equal(perkCooldown(game), 1);
});
test("VIT 60、90：低血量回復有間隔，單次受傷有上限", () => {
  const { game, hurt, tick } = stand({ vit: 90 }); assert.equal(hurt[0](game, 900), 400); assert.equal(hurt[0](game, 100), 100);
  const run = seconds => { for (let i = 0; i < seconds * 10; i++) { game.time += .1; tick[0](game, .1); } };
  game.hp = 300; run(6); assert.ok(Math.abs(game.hp - 550) < 10, `${game.hp}`);
  game.hp = 100; run(6); assert.equal(game.hp, 100, "30 秒內不會再回"); run(25); assert.ok(game.hp > 200);
});
test("LUK 90：有機率完全不受傷；對戰不生效", () => {
  const lucky = stand({ luk: 90 }, () => .05); assert.equal(lucky.hurt[0](lucky.game, 500), 0);
  const plain = stand({ luk: 90 }, () => .5); assert.equal(plain.hurt[0](plain.game, 500), 500);
  lucky.game.pvp = {}; assert.equal(lucky.hurt[0](lucky.game, 500), 500);
});
test("素質頁列出三個門檻，拿到的亮起來；STR、INT 沒有", () => {
  const html = perkHtml("vit", 60, (en, zh) => zh); assert.equal(html.match(/class="on"/g).length, 2); assert.match(html, /減傷 6%/);
  assert.equal(perkHtml("str", 99, (en, zh) => zh), "");
});
test("只有一轉盜賊與法師多一點開局血量、被小怪衝撞只受一半", () => {
  for (const job of ["swordsman", "archer", "merchant", "priest", "monk", "assassin", "rogue", "wizard", "sage"]) { const stats = base(); starterHp(stats, job); assert.deepEqual(stats, base()); }
  assert.deepEqual(Object.keys(STARTER_GUARD), ["thief", "mage", "acolyte"]);
  for (const [job, hp] of [["thief", 25], ["mage", 40]]) { const stats = base(); starterHp(stats, job); assert.equal(stats.maxHp, base().maxHp + hp); assert.equal(stats.ext.heavyTaken, .5); }
});
test("一轉服事的招式補血打五五折，血量與受傷照舊；原本的補血加成照乘", () => {
  const stats = base(); starterHp(stats, "acolyte"); assert.deepEqual(stats, { ...base(), skillHealMult: .55 });
  const more = { ...base(), skillHealMult: 1.2 }; starterHp(more, "acolyte"); assert.ok(Math.abs(more.skillHealMult - .66) < 1e-9);
});
test("AGI 每點 0.35% 迴避；紫色招式迴避成功減半，對戰、公會戰與即死招不算", () => {
  assert.equal(AGI_FLEE, .0035);
  const game = (more = {}) => ({ stats: { flee: .5 }, player: { dead: false }, buffValue: () => 0, ...more }), low = () => .49, high = () => .51;
  assert.equal(purpleDodge(game(), .3, low), true); assert.equal(purpleDodge(game(), .3, high), false);
  assert.equal(purpleDodge(game({ buffValue: () => .5 }), .3, high), true, "招式給的迴避也算");
  for (const more of [{ pvp: true }, { guildWar: {} }, { player: { dead: true } }, { stats: { flee: 0 } }]) assert.equal(purpleDodge(game(more), .3, () => 0), false);
  assert.equal(purpleDodge(game(), 1, () => 0), false);
});
test("一轉法師被小王與主王打到只受七成；小怪、即死招、對戰與其他職業照舊", () => {
  const stats = base(), listeners = { hurt: [], tick: [] }; starterHp(stats, "mage"); assert.equal(stats.ext.bossTaken, .7); installStatPerks(listeners);
  const hit = (damage, enemy, more = {}) => listeners.hurt[0]({ time: 0, hp: 1000, stats, player: {}, ...more }, damage, enemy), boss = { def: { boss: "mvp" } };
  assert.deepEqual([hit(100, boss), hit(100, { def: {} }), hit(100, undefined), hit(stats.maxHp, boss), hit(100, boss, { pvp: true })], [70, 100, 100, stats.maxHp, 100]);
  const thief = base(); starterHp(thief, "thief"); assert.equal(thief.ext.bossTaken, undefined);
});
