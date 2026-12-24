// 不開瀏覽器的技能模擬：真的 skills.js 配上最小的假遊戲，用來檢查一招做了什麼。
import { readFile } from "node:fs/promises";
import { defineJob } from "../../ro-survivors-frontend-2026-12-02/extensions/content/jobs/state.js";
import { createThirdSkills } from "../../ro-survivors-frontend-2026-12-02/extensions/content/jobs/skills.js";

const content = new URL("../../ro-survivors-frontend-2026-12-02/extensions/content/", import.meta.url);

export async function simulate(job) {
  const data = JSON.parse(await readFile(new URL("data/jobs.json", content), "utf8"));
  const module = (await import(new URL(`jobs/${job}.js`, content))).default;
  const def = defineJob(job, data.jobs[job], data.layout, module), registry = {};
  class Weapon {
    constructor(id) { this.id = id; this.level = 1; }
    mod() { return { cd: 0, dmg: 0, area: 0, count: 0, duration: 0, hit: {}, ...this.given }; }
    power() { return 1; }
  }
  const sheets = [], nothing = () => ({}), fx = Object.fromEntries(["str", "sparks", "impact", "beam", "slash", "tex"].map(k => [k, nothing]));
  fx.sheet = name => { sheets.push(name); return {}; };
  const kit = { Weapon, text: (en, zh) => zh, sound() {}, random: () => 0.5, ring() {}, decal() {}, fx };
  const register = createThirdSkills(kit);
  for (const skill of def.skills.values()) register(registry, skill);

  /** 敵人用 [x, y] 或 { x, y, … } 表示；玩家在原點。 */
  function game(...enemies) {
    const g = {
      time: 10, hp: 1000, fx: [], hits: [], buffs: new Map(), queue: [], cleared: [], shared: [], healed: 0,
      stats: { areaMult: 1, maxHp: 1000, pierceChance: 0, ext: {} }, loadout: { mods: {} },
      player: { x: 0, y: 0, facingX: 1, facingY: 0, cast() {}, attack() {} },
      enemies: enemies.map((e, i) => ({ name: i, dead: false, hiddenUntil: 0, freezeUntil: 0, chillUntil: 0, maxHp: 100, statuses: [],
        def: { radius: 10 }, ...Array.isArray(e) ? { x: e[0], y: e[1] } : e })),
      fxRoom: () => true, addFx(f) { g.fx.push(f); }, shake() {},
      enemiesInRadius: (x, y, r) => g.enemies.filter(e => !e.dead && Math.hypot(e.x - x, e.y - y) <= r),
      damageEnemy(e, damage, o) { g.hits.push({ e, damage, at: g.time, ...o }); e.statuses.push(o); },
      applyStatus(e, o) { e.statuses.push(o); },
      addBuff(key, value, seconds) { g.buffs.set(key, { value, seconds }); }, clearBuff(key) { g.cleared.push(key); },
      healPlayer(n) { g.healed += n; }, shareParty(e) { g.shared.push(e); },
      schedule(s, run) { g.queue.push({ at: g.time + s, run }); },
      /** 往後推 seconds 秒；each 在每 0.05 秒後呼叫。 */
      wait(seconds, each) {
        for (const end = g.time + seconds; g.time < end - 1e-9;) {
          g.time += 0.05;
          for (;;) {
            const i = g.queue.findIndex(q => q.at <= g.time + 1e-9);
            if (i < 0) break;
            g.queue.splice(i, 1)[0].run();
          }
          each?.();
        }
        return g;
      },
    };
    return g;
  }
  /** 施放一招；given 是天賦加成，例如 { count: 1 }。 */
  function cast(g, key, given, visualOnly = false) {
    const weapon = g.weapons?.[key] ?? registry[`third_${key}`].create();
    (g.weapons ??= {})[key] = weapon;
    weapon.given = given;
    const aim = weapon.aim(g);
    if (!aim) return false;
    return weapon.fire(g, aim, visualOnly);
  }
  const total = (g, e) => g.hits.filter(h => !e || h.e === e).reduce((sum, h) => sum + h.damage, 0);
  return { def, game, cast, total, sheets };
}

/** 三個職業共同的要求：重播隊友的施放只有畫面，不得改動戰鬥。 */
export function replayIsHarmless({ def, game, cast }, assert) {
  for (const key of def.skills.keys()) {
    const g = game([60, 0], [90, 20]);
    assert.equal(cast(g, key, undefined, true), true, key);
    g.wait(8);
    assert.deepEqual([g.hits.length, g.buffs.size, g.shared.length, g.cleared.length, g.healed], [0, 0, 0, 0, 0], key);
    assert.ok(g.enemies.every(e => !e.statuses.length), key);
  }
}
