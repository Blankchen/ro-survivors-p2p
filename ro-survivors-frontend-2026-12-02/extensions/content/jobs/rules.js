// 改變打法的規則：昇華（ascend.js）與職業星盤（../tree/data.js）共用。招式一律寫完整代號。
//   ["after", 招式, 追加招式, 威力]              施放後免費追加
//   ["nth", 招式, 次數, 追加招式, 威力]          每放幾次就免費追加
//   ["every", 秒, 招式, 威力]                    每隔幾秒自動施放
//   ["hurt", 秒, 招式, 威力]                     受到傷害時反擊，秒是最短間隔
//   ["kill", 秒, 招式 | null, 追加招式, 威力]     擊倒敵人時追加；null 表示任何攻擊
//   ["basic", 機率, 招式, 威力]                  普通攻擊命中時追加
//   ["walk", 距離, 招式, 威力, 增益招式?]         每走一段路就免費施放；有寫增益招式時，只在那個增益還在時有效
//   ["spread", 招式, 數量, 比例]                 命中後彈向其他敵人
//   ["multi", 招式, 數量, 威力]                  同時對其他敵人各放一次
//   ["echo", 招式, 秒, 威力]                     過一下在同一個目標再放一次
//   ["blink", 招式]                              施放時瞬移到敵人身邊
//   ["pull", 招式, 半徑]                         把周圍的敵人拉過來
//   ["still", 招式, 每秒, 上限]                  站著不動越久傷害越高
//   ["expose", 招式, 比例, 秒]                   命中的敵人受到你的傷害提高
//   ["leech", 招式, 比例]                        造成傷害的一部分轉為 HP
//   ["cull", 招式, HP 比例, 加成]                對殘血敵人傷害提高
//   ["burst", 招式, 比例]                        擊倒的敵人爆炸
//   ["field", 招式, 比例]                        命中處留下持續傷害
//   ["refresh", 招式]                            擊倒敵人立刻冷卻完成
//   ["sustain", 招式, 秒]                        擊倒敵人延長這招的增益
//   ["buffs", 招式, { 增益: 值 }, 秒]            施放後得到增益
//   ["tally", 數量, 招式, 威力]                  每擊倒幾隻就免費施放（戰場卡）
//   ["roulette", 秒, 威力]                       每隔幾秒隨機放一招攻擊技能（戰場卡）
//   ["chain", 機率, 威力]                        施放攻擊技能時有機率再放另一招（戰場卡）
//   ["skill", 招式, { 技能欄位 }]、["stats", { 角色欄位 }]、["form", 招式, 型態, 中文, 英文] 由讀取的一方套用
import { separateBuffs } from "../../../standalone-stealth.js";

const SKILL = { count: ["攻擊次數", "hits", v => sign(v)], dmg: ["傷害", "damage", v => pct(v)], cd: ["冷卻加速", "haste", v => pct(v)], area: ["範圍", "area", v => pct(v)], double: ["連續施放兩次的機率", "chance to cast twice", v => pct(v)], duration: ["持續時間", "duration", v => pct(v)] };
const STAT = { damageReduction: ["減傷", "damage reduction"], maxHpPct: ["最大 HP", "max HP"], speedMult: ["移動速度", "movement speed"], critChance: ["暴擊率", "critical chance"], damageMult: ["所有傷害", "damage"], haste: ["冷卻加速", "haste"] };
const BUFF = { damage: ["傷害", "damage"], crit: ["暴擊率", "critical chance"], speed: ["移動速度", "movement speed"], reduction: ["減傷", "damage reduction"] };
const sign = v => `${v < 0 ? "−" : "+"}${Math.abs(v)}`, pct = v => `${v < 0 ? "−" : "+"}${Math.round(Math.abs(v) * 100)}%`, part = v => `${Math.round(v * 100)}%`;

/** name(招式代號) 回傳招式名稱。 */
export function describeRule([kind, ...a], text, name) {
  const at = power => power === 1 ? text("", "") : text(` at ${part(power)} power`, `，威力 ${part(power)}`), list = (rows, table) => Object.entries(rows).map(([k, v]) => text(`${pct(v)} ${table[k][1]}`, `${table[k][0]} ${pct(v)}`)).join(text(", ", "、"));
  switch (kind) {
    case "after": return text(`Casting ${name(a[0])} also casts ${name(a[1])} free${at(a[2])}.`, `施放「${name(a[0])}」後，免費追加「${name(a[1])}」${at(a[2])}。`);
    case "nth": return text(`Every ${a[1]} casts of ${name(a[0])} also cast ${name(a[2])} free${at(a[3])}.`, `每施放 ${a[1]} 次「${name(a[0])}」，免費追加「${name(a[2])}」${at(a[3])}。`);
    case "every": return text(`Casts ${name(a[1])} by itself every ${a[0]} s${at(a[2])}.`, `每 ${a[0]} 秒自動施放「${name(a[1])}」${at(a[2])}${a[2] === 1 ? "；增益還在時不重複" : ""}。`);
    case "hurt": return text(`Being hit casts ${name(a[1])} free${at(a[2])} (every ${a[0]} s at most).`, `受到傷害時免費施放「${name(a[1])}」${at(a[2])}（每 ${a[0]} 秒最多一次）。`);
    case "kill": return text(`Kills${a[1] ? ` with ${name(a[1])}` : ""} cast ${name(a[2])} free${at(a[3])} (every ${a[0]} s at most).`, `${a[1] ? `用「${name(a[1])}」` : ""}擊倒敵人時免費施放「${name(a[2])}」${at(a[3])}（每 ${a[0]} 秒最多一次）。`);
    case "basic": return text(`Basic hits have a ${part(a[0])} chance to cast ${name(a[1])} free${at(a[2])}.`, `普通攻擊命中時有 ${part(a[0])} 機率免費施放「${name(a[1])}」${at(a[2])}。`);
    case "walk": return text(`${a[3] ? `While ${name(a[3])} lasts, walking` : "Walking"} casts ${name(a[1])} free every few steps${at(a[2])}.`, `${a[3] ? `「${name(a[3])}」期間，` : ""}每走幾步就免費施放「${name(a[1])}」${at(a[2])}。`);
    case "spread": return text(`${name(a[0])} hits bounce to ${a[1]} more enemies for ${part(a[2])}.`, `「${name(a[0])}」命中後彈向另外 ${a[1]} 名敵人，造成 ${part(a[2])} 傷害。`);
    case "multi": return text(`${name(a[0])} also strikes ${a[1]} more enemies at once${at(a[2])}.`, `「${name(a[0])}」同時再對 ${a[1]} 名敵人各放一次${at(a[2])}。`);
    case "echo": return text(`${name(a[0])} strikes the same spot again a moment later${at(a[2])}.`, `「${name(a[0])}」過一下在原處再來一次${at(a[2])}。`);
    case "blink": return text(`${name(a[0])} teleports you to an enemy first, from further away.`, `施放「${name(a[0])}」時先瞬移到敵人身邊，遠一點也追得到。`);
    case "pull": return text(`${name(a[0])} drags nearby enemies together (bosses excepted).`, `「${name(a[0])}」把附近的敵人拉成一團（首領除外）。`);
    case "still": return text(`${name(a[0])}: ${pct(a[1])} damage for every second you stand still, up to ${pct(a[2])}.`, `站著不動，每秒讓「${name(a[0])}」傷害 ${pct(a[1])}，最多 ${pct(a[2])}。`);
    case "expose": return text(`Enemies hit by ${name(a[0])} take ${part(a[1])} more damage from you for ${a[2]} s.`, `被「${name(a[0])}」命中的敵人，${a[2]} 秒內受到你的傷害 +${part(a[1])}。`);
    case "leech": return text(`${name(a[0])} heals you for ${part(a[1])} of its damage (shares the lifesteal cap).`, `「${name(a[0])}」造成傷害的 ${part(a[1])} 轉為 HP（與吸血共用每秒上限）。`);
    case "cull": return text(`${name(a[0])} deals ${part(a[2])} more damage below ${part(a[1])} HP.`, `「${name(a[0])}」對 HP 低於 ${part(a[1])} 的敵人傷害 +${part(a[2])}。`);
    case "burst": return text(`Enemies killed by ${name(a[0])} explode for ${part(a[1])} of their max HP.`, `被「${name(a[0])}」擊倒的敵人會爆炸，對周圍造成牠最大 HP ${part(a[1])} 的傷害。`);
    case "field": return text(`${name(a[0])} leaves a 4 s zone dealing ${part(a[1])} of the hit each second.`, `「${name(a[0])}」命中處留下 4 秒的餘波，每秒造成該次傷害的 ${part(a[1])}。`);
    case "refresh": return text(`A kill recharges ${name(a[0])} at once.`, `用「${name(a[0])}」擊倒敵人就立刻冷卻完成。`);
    case "sustain": return text(`Every kill extends ${name(a[0])} by ${a[1]} s.`, `每擊倒一名敵人，「${name(a[0])}」延長 ${a[1]} 秒。`);
    case "buffs": return text(`Casting ${name(a[0])} grants ${list(a[1], BUFF)} for ${a[2]} s.`, `施放「${name(a[0])}」後 ${a[2]} 秒內${list(a[1], BUFF)}。`);
    case "tally": return text(`Every ${a[0]} kills cast ${name(a[1])} free${at(a[2])}.`, `每擊倒 ${a[0]} 隻，免費施放一次「${name(a[1])}」${at(a[2])}。`);
    case "roulette": return text(`Casts one of your attack skills at random every ${a[0]} s${at(a[1])}.`, `每 ${a[0]} 秒隨機免費放一招自己的攻擊技能${at(a[1])}。`);
    case "chain": return text(`Attack skills have a ${part(a[0])} chance to also cast another one free${at(a[1])}.`, `施放攻擊技能時有 ${part(a[0])} 機率再免費放另一招${at(a[1])}。`);
    case "form": return text(`${name(a[0])} ${a[3]}`, `「${name(a[0])}」${a[2]}`);
    case "skill": return `${text(`${name(a[0])}: `, `「${name(a[0])}」`)}${Object.entries(a[1]).map(([k, v]) => text(`${SKILL[k][2](v)} ${SKILL[k][1]}`, `${SKILL[k][0]} ${SKILL[k][2](v)}`)).join(text(", ", "、"))}${text(".", "。")}`;
    case "stats": return `${Object.entries(a[0]).map(([k, v]) => k === "damageReduction" && v < 0 ? text(`${pct(-v)} damage taken`, `受到的傷害 ${pct(-v)}`) : text(`${pct(v)} ${STAT[k][1]}`, `${STAT[k][0]} ${pct(v)}`)).join(text(", ", "、"))}${text(".", "。")}`;
  }
}
/** 一條規則提到的招式。 */
export const skillsInRule = rule => rule[0] === "form" ? [rule[1]] : rule.filter(x => typeof x === "string").slice(1);

/** 瞬移到目標身邊，不會穿牆；fx 是畫圈用的函式。 */
export function leap(game, target, gap = 60, ring) {
  const p = game.player, dx = target.x - p.x, dy = target.y - p.y, far = Math.hypot(dx, dy);
  if (far <= gap + 20) return;
  const x = p.x + dx * (1 - gap / far), y = p.y + dy * (1 - gap / far), spot = game.walk ? game.walk.resolveSwept(p.x, p.y, x, y) : [x, y];
  ring?.(game, { x: p.x, y: p.y }, 46, 0xb98cff, 260);
  [p.x, p.y] = spot;
  ring?.(game, { x: p.x, y: p.y }, 60, 0xe3d2ff, 300);
}

// ───── 戰鬥中 ─────
const BLINK_RANGE = 380;
const memory = new WeakMap();
const recall = game => { if (!memory.has(game)) memory.set(game, { at: new Map(), casts: new Map(), loose: new Map(), marks: new WeakMap(), steps: new Map(), from: null }); return memory.get(game); };
const rulesOf = game => game.pvp || game.guildWar ? null : game.stats?.ext.rules;
function ready(game, rule, seconds) {
  const { at } = recall(game);
  if (game.time - (at.get(rule) ?? -99) < seconds) return false;
  at.set(rule, game.time);
  return true;
}

/** trees：會用到「施放前後」規則的招式代號，它們的武器會多包一層。 */
export function installRules(listeners, { skills, basic, random = Math.random, ring, decal }, trees = []) {
  /** 一律用另外一把不佔格子的，沒帶著也放得出來，也不會打斷自己帶著的那招；等級跟著那招，沒帶就跟著身上最高的技能。 */
  function weaponFor(game, id) {
    const own = game.weapons.find(w => w.id === id);
    const { loose } = recall(game);
    if (!loose.has(id)) {
      const made = skills[id].create();
      if (!game.hitElem.has(id)) game.hitElem.set(id, made.element);
      loose.set(id, made);
    }
    const made = loose.get(id);
    made.level = own?.level ?? Math.max(1, ...game.weapons.filter(w => !basic(w.id)).map(w => w.level));
    return made;
  }
  /** 錯開到下一刻，讓目前的命中或受傷先結算完。 */
  const lasting = (game, id) => skills[id].type === "buff" && [...game.buffs.values()].some(b => b.skill === id && b.until > game.time + .5);
  /** 同一把武器再放一次，倍率疊在目前的倍率上。 */
  const again = (game, weapon, aim, power) => {
    const kept = weapon.mirrorMult, extra = weapon.extraCast;
    weapon.extraCast = true;
    try { weapon.fireBoosted(game, aim, power * kept); } finally { weapon.mirrorMult = kept; weapon.extraCast = extra; }
  };
  const free = (game, rule, id, power) => game.schedule(.05, () => {
    // 自己放的增益帶有天賦加成，還在的時候不蓋掉。
    if (lasting(game, id)) return;
    const weapon = weaponFor(game, id), aim = weapon.isCasting() ? null : weapon.aim(game), more = game.stats.ext.styleMore;
    // 舊的職業星盤：追加的招式自己沒點滿時，威力補到和出招的那一招一樣。天賦星盤沒帶的招式也有自己的倍率，不用補。
    if (aim) again(game, weapon, aim, game.stats.ext.arms ? power : power * Math.max(1, (more?.get(rule.owner) ?? 1) / (more?.get(id) ?? 1)));
  });

  /** 帶著的攻擊招式裡隨機一招。 */
  const another = (game, except) => { const list = game.weapons.map(w => w.id).filter(id => id !== except && !basic(id) && skills[id]?.create && !["buff", "orbit"].includes(skills[id].type)); return list[Math.floor(random() * list.length)]; };
  const nearest = (game, range) => { const p = game.player; let best = null, far = range; for (const e of game.enemiesInRadius(p.x, p.y, range)) { const d = Math.hypot(e.x - p.x, e.y - p.y); if (!e.dead && d < far) { far = d; best = e; } } return best; };
  for (const id of trees) {
    const native = skills[id]?.create;
    if (!native) throw Error(`星盤用到不存在的招式 ${id}`);
    skills[id].create = (...args) => {
      const made = native(...args), fire = made.fire;
      made.fire = function (game, aim = null, visualOnly = false) {
        const rules = visualOnly || this.extraCast ? null : rulesOf(game)?.filter(r => r[1] === id && (r[0] === "blink" || r[0] === "multi" || r[0] === "echo" || r[0] === "pull"));
        if (!rules?.length) return fire.call(this, game, aim, visualOnly);
        if (rules.some(r => r[0] === "blink")) {
          const target = aim?.kind === "enemy" && !aim.e.dead ? aim.e : nearest(game, BLINK_RANGE);
          if (target) { leap(game, target, 60, ring); if (aim?.kind === "self") aim = null; }
        }
        aim ??= this.aim(game);
        if (!aim || fire.call(this, game, aim, visualOnly) === false) return false;
        const at = aim.kind === "enemy" ? { x: aim.e.x, y: aim.e.y } : aim.kind === "ground" ? { x: aim.x, y: aim.y } : { x: game.player.x, y: game.player.y };
        for (const r of rules) {
          if (r[0] === "pull") { game.vortexPull(at.x, at.y, r[2], .8); ring(game, at, r[2] * .7, 0xc9b6ff, 420); }
          if (r[0] === "echo") game.schedule(r[2], () => { if (!game.player.dead && !(aim.kind === "enemy" && aim.e.dead)) again(game, this, aim, r[3]); });
          if (r[0] === "multi") for (const e of game.enemiesInRadius(at.x, at.y, 420).filter(e => !e.dead && e !== aim.e && Math.hypot(e.x - at.x, e.y - at.y) > 30).slice(0, r[2]))
            again(game, this, aim.kind === "ground" ? { ...aim, x: e.x, y: e.y } : { kind: "enemy", e, all: [e], only: true }, r[3]);
        }
        return true;
      };
      return made;
    };
  }

  listeners.cast.push((game, weapon) => { for (const r of rulesOf(game) ?? []) {
    if (r[0] === "chain" && !basic(weapon.id) && !["buff", "orbit"].includes(skills[weapon.id]?.type) && random() < r[1]) { const next = another(game, weapon.id); if (next) free(game, r, next, r[2]); }
    if (r[1] !== weapon.id) continue;
    if (r[0] === "after") free(game, r, r[2], r[3]);
    if (r[0] === "buffs") for (const [key, value] of Object.entries(r[2])) game.addBuff(key, value, r[3], weapon.id);
    if (r[0] !== "nth") continue;
    const { casts } = recall(game), n = (casts.get(r) ?? 0) + 1;
    casts.set(r, n % r[2]);
    if (n >= r[2]) free(game, r, r[3], r[4]);
  } });
  listeners.tick.push(game => {
    const rules = rulesOf(game);
    if (!rules?.length) return;
    const mind = recall(game), { x, y } = game.player, moved = mind.from ? Math.hypot(x - mind.from.x, y - mind.from.y) : 0;
    mind.from = { x, y };
    for (const r of rules) {
      if (r[0] === "every" && !lasting(game, r[2]) && ready(game, r, r[1])) free(game, r, r[2], r[3]);
      if (r[0] === "roulette" && ready(game, r, r[1])) { const next = another(game); if (next) free(game, r, next, r[2]); }
      // 一下子移動很遠是瞬移，不算走路。
      if (r[0] !== "walk" || moved > 60 || r[4] && ![...game.buffs.values()].some(b => b.skill === r[4]) && !(r[4] === "cloaking" && game.hiddenUntil > game.time)) continue;
      const steps = (mind.steps.get(r) ?? 0) + moved;
      mind.steps.set(r, steps % r[1]);
      if (steps >= r[1]) free(game, r, r[2], r[3]);
    }
  });
  listeners.hurt.push((game, damage) => {
    if (damage > 0) for (const r of rulesOf(game) ?? []) if (r[0] === "hurt" && ready(game, r, r[1])) free(game, r, r[2], r[3]);
    return damage;
  });
  listeners.kill.push(game => { for (const r of rulesOf(game) ?? []) {
    if (r[0] !== "tally") continue;
    const { casts } = recall(game), n = (casts.get(r) ?? 0) + 1;
    casts.set(r, n % r[1]);
    if (n >= r[1]) free(game, r, r[2], r[3]);
  } });
  listeners.damageMult.push((game, enemy, hit) => {
    const rules = rulesOf(game);
    if (!rules || hit.final) return 1;
    const mark = recall(game).marks.get(enemy);
    let x = game.stats.ext.styleMore?.get(hit.src) ?? 1;
    if (mark && mark.until > game.time) x *= 1 + mark.value;
    for (const r of rules) {
      if (hit.src !== r[1]) continue;
      if (r[0] === "cull" && enemy.hp < enemy.maxHp * r[2]) x *= 1 + r[3];
      if (r[0] === "still") x *= 1 + Math.min(r[3], r[2] * game.stillTime);
    }
    return x;
  });
  listeners.hit.push((game, enemy, dealt, hit) => {
    const rules = rulesOf(game);
    if (!rules || !(dealt > 0)) return;
    const killed = enemy.hp <= 0;
    for (const r of rules) {
      if (r[0] === "kill" && killed && (!r[2] || hit.src === r[2]) && ready(game, r, r[1])) free(game, r, r[3], r[4]);
      if (r[0] === "sustain" && killed) for (const b of game.buffs.values()) if (b.skill === r[1] && Number.isFinite(b.until)) b.until = Math.min(b.until + r[2], game.time + b.total);
      if (hit.part) continue;
      if (r[0] === "basic" && hit.src && basic(hit.src) && random() < r[1] && ready(game, r, .4)) free(game, r, r[2], r[3]);
      if (hit.src !== r[1]) continue;
      if (r[0] === "leech") game.stealLife(dealt * r[2]);
      if (r[0] === "refresh" && killed && ready(game, r, 1)) {
        const weapon = game.weapons.find(w => w.id === r[1]);
        // 施放當下就命中時，主程式接著才會設定冷卻，所以等這次施放結束再縮短。
        if (weapon) game.schedule(.02, () => { weapon.timer = Math.min(weapon.timer, .3); });
      }
      if (r[0] === "burst" && killed) {
        const blast = enemy.maxHp * r[2], near = game.enemiesInRadius(enemy.x, enemy.y, 130).filter(e => e !== enemy && !e.dead);
        ring?.(game, { x: enemy.x, y: enemy.y }, 130, 0xffb070, 320);
        if (near.length) game.schedule(.08, () => { for (const e of near) if (!e.dead) game.damageEnemy(e, blast, { src: hit.src, part: "Estallido", final: true }); });
      }
      if (r[0] === "expose") recall(game).marks.set(enemy, { value: r[2], until: game.time + r[3] });
      if (r[0] === "field" && ready(game, r, .6)) {
        const spot = { x: enemy.x, y: enemy.y }, size = 85 * game.stats.areaMult;
        decal?.(game, { kind: "circle", ...spot, r: size }, 0xd9a86a, 4);
        for (let second = 1; second <= 4; second++) game.schedule(second, () => { for (const e of game.enemiesInRadius(spot.x, spot.y, size)) if (!e.dead) game.damageEnemy(e, dealt * r[2], { src: hit.src, part: "Zona", final: true }); });
      }
      if (r[0] === "spread") {
        const next = game.enemiesInRadius(enemy.x, enemy.y, 240).filter(e => e !== enemy && !e.dead).slice(0, r[2]);
        if (next.length) game.schedule(.12, () => { for (const e of next) if (!e.dead) game.damageEnemy(e, dealt * r[3], { src: hit.src, part: "Rebote", final: true }); });
      }
    }
  });
}
export { separateBuffs };
