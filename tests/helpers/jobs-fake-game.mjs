// 不開瀏覽器就能施放三轉技能的假戰場：只記錄傷害、狀態、增益與排程，用來測職業自己的機制。
import { readFile } from "node:fs/promises";
import { defineJob } from "../../ro-survivors-frontend-2026-12-02/extensions/content/jobs/state.js";
import { createThirdSkills } from "../../ro-survivors-frontend-2026-12-02/extensions/content/jobs/skills.js";

const content = new URL("../../ro-survivors-frontend-2026-12-02/extensions/content/", import.meta.url);
const noMod = () => ({ dmg: 0, area: 0, count: 0, duration: 0, cd: 0, hit: {} });
// 會畫圖的物件替身：任何方法都能呼叫並回傳自己，屬性可以寫入。
const stub = () => { const own = {}; const self = new Proxy(function () {}, {
  get: (_, key) => key in own ? own[key] : key === Symbol.toPrimitive ? () => 0 : self,
  set: (_, key, value) => { own[key] = value; return true; }, apply: () => self, construct: () => stub() }); return self; };
class Weapon {
  constructor(id) { this.id = id; this.level = 1; this.timer = 0; }
  mod(game) { return { ...noMod(), ...game.loadout.mods[this.id] }; }
  power() { return 1; }
}

export async function loadJob(id) {
  const data = JSON.parse(await readFile(new URL("data/jobs.json", content), "utf8"));
  const module = (await import(new URL(`jobs/${id}.js`, content))).default;
  const def = defineJob(id, data.jobs[id], data.layout, module), registry = {}, drawn = [];
  const fx = new Proxy({}, { get: (_, name) => (...args) => { drawn.push([name, ...args]); return null; } });
  const kit = { Weapon, text: (en, zh) => zh, sound: name => drawn.push(["sound", name]), random: () => kit.roll, roll: 0.5,
    ring: () => drawn.push(["ring"]), decal: () => drawn.push(["decal"]), fx };
  const register = createThirdSkills(kit);
  for (const skill of def.skills.values()) register(registry, skill);
  return { def, module, registry, drawn, kit };
}

/** spots：敵人相對玩家的位置 [x, y, 其他欄位]。 */
export function fakeGame(job, spots, skills = [...job.def.skills.keys()]) {
  const player = { x: 0, y: 0, facingX: 1, facingY: 0, attack() {}, cast() {}, shadow: { constructor: stub() }, sprite: stub(), constructor: stub(), def: stub() };
  const enemies = spots.map(([x, y, extra], i) => ({ name: `e${i}`, x, y, hp: 1e6, maxHp: 1e6, dead: false, removed: false, hiddenUntil: 0,
    slowUntil: 0, stunUntil: 0, blindUntil: 0, weakUntil: 0, poisonUntil: 0, ...extra, def: { radius: 20, boss: extra?.boss } }));
  const game = {
    player, enemies, hits: [], statuses: [], scheduled: [], pulled: [], hidden: 0, time: 100, hp: 1000, buffs: new Map(), passives: new Map(),
    stats: { maxHp: 1000, areaMult: 1, pierceChance: 0, ext: { thirdJob: job.def.id } }, loadout: { mods: {} }, weapons: [],
    enemiesInRadius: (x, y, r) => enemies.filter(e => !e.dead && Math.hypot(e.x - x, e.y - y) <= r + 12),
    fxRoom: () => true, screenPos: (x, y) => ({ x, y }), fx: [], fxLayer: { constructor: stub() }, entityLayer: stub(), addFx() {}, shake() {}, healPlayer() {}, shareParty() {},
    schedule(seconds, run) { game.scheduled.push([game.time + seconds, run]); },
    damageEnemy(enemy, amount, hit) { game.hits.push({ enemy, amount, hit }); for (const run of [job.module.hooks?.hit].filter(Boolean)) run(game, enemy, amount, hit); },
    applyStatus(enemy, effect) { game.statuses.push({ enemy, effect }); },
    addBuff(key, value, seconds, skill) { game.buffs.set(key, { value, until: game.time + seconds, skill }); },
    addChargeBuff(key, value, skill, total) { game.buffs.set(key, { value, until: Infinity, skill, total, charges: true }); },
    buffValue(key) { const b = game.buffs.get(key); return b && b.until > game.time ? b.value : 0; },
    hidePlayer(seconds) { game.hidden = seconds; }, vortexPull(...args) { game.pulled.push(args); },
    /** 推進時間並執行到期的排程與每格掛勾。 */
    pass(seconds) {
      const end = game.time + seconds;
      while (game.time < end - 1e-9) {
        game.time = Math.min(end, game.time + 0.05);
        job.module.hooks?.tick?.(game, 0.05);
        const due = game.scheduled.filter(([at]) => at <= game.time + 1e-9);
        game.scheduled = game.scheduled.filter(item => !due.includes(item));
        for (const [, run] of due) run();
      }
    },
    cast(key, visualOnly = false) { game.hits.length = 0; return game.weapon(key).fire(game, visualOnly ? game.weapon(key).aim(game) : null, visualOnly); },
    weapon: key => game.weapons.find(w => w.id === `third_${key}`),
    on: enemy => game.hits.filter(h => h.enemy === enemy).reduce((sum, h) => sum + h.amount, 0),
  };
  game.weapons = skills.map(key => job.registry[`third_${key}`].create());
  return game;
}

/** 播放隊友施放時只能有畫面，不能改到自己的戰鬥狀態。 */
export function visualIsHarmless(job, assert) {
  for (const key of job.def.skills.keys()) {
    const game = fakeGame(job, [[60, 0], [-60, 0], [0, 60], [0, -60], [80, 80]]), before = job.drawn.length;
    game.buffs.set("suraKi", { value: 3, until: Infinity }); game.buffs.set("gxSpin", { value: 3, until: Infinity });
    game.cast(key, true);
    // 後續段落也要播完，而且同樣只能有畫面。
    for (let left = 2000; game.scheduled.length; left--) {
      assert.ok(left, `${key} 的排程停不下來`);
      const next = game.scheduled.reduce((a, b) => b[0] < a[0] ? b : a);
      game.scheduled.splice(game.scheduled.indexOf(next), 1);
      game.time = next[0];
      next[1]();
    }
    assert.equal(game.hits.length + game.statuses.length + game.pulled.length + game.hidden, 0, key);
    assert.deepEqual([...game.buffs].map(([k, b]) => [k, b.value]), [["suraKi", 3], ["gxSpin", 3]], key);
    assert.deepEqual([game.player.x, game.player.y, game.hp], [0, 0, 1000], key);
    assert.ok(job.drawn.length > before + 1, `${key} draws something`);
  }
}
