// 頭目招式工具箱。把主程式既有的招式元件包成具名、好讀的函式，章節檔只寫「哪隻頭目用哪些招」。
// 傷害 dmg 是頭目攻擊力的倍數；時間 ms 是警示時間（毫秒），越長越好躲。
// 每一招：[招式名稱中文, 英文, 冷卻秒數, 觸發距離, 元件]
export function createKit(engine, text) {
  const p = engine.skills;
  const kit = {
    skill([zh, en, cooldown, range, run]) {
      const skill = p.K(en, cooldown, range, run);
      Object.defineProperty(skill, "name", { get: () => text(en, zh), enumerable: true });
      return skill;
    },
    // 直線衝撞。fx: dust fire dark blaze；extra: {streak, trailFire:{secs,mult}, darkTrail:{secs,mult}}
    charge: (length, width, ms, dmg, fx = "dust", extra) => p.charge(length, width, ms, dmg, fx, extra),
    // 面向目標的扇形。half 為半角（弧度）；fx: slash gold blaze water sound dark venom
    cone: (reach, half, ms, dmg, fx = "slash") => p.cone(reach, half, ms, dmg, fx),
    // 以自己為中心的圓
    burst: (radius, ms, dmg, fx = "dust") => p.burst(radius, ms, dmg, fx),
    // 跳到目標位置砸下
    leap: (radius, ms, dmg, fx = "dust") => p.leap(radius, ms, dmg, fx),
    // 目標附近連續落點。fx: fire holy dark dust water thunder slash gold jelly
    barrage: (count, radius, ms, gap, spread, dmg, fx = "dust") => p.barrage(count, radius, ms, gap, spread, dmg, fx),
    // 消失後出現在目標身邊
    blink: (radius, ms, dmg, fx = "dark") => p.blink(radius, ms, dmg, fx),
    // 由內往外一圈一圈
    rings: (radii, gap, ms, dmg) => p.rings(radii, gap, ms, dmg),
    // 放射狀扇形，左右交替 turns 次
    spokes: (arms, length, turns, ms, dmg) => p.spokes(arms, length, turns, ms, dmg),
    // 留在地上的毒池／火池
    poison: (count, radius, ms, gap, spread, dmg, secs, tick) => p.poison(count, radius, ms, gap, spread, dmg, secs, tick),
    fire: (count, radius, ms, gap, spread, dmg, burn) => p.fire(count, radius, ms, gap, spread, dmg, burn),
    // 噴吐水柱
    spray: (length, half, ms, dmg) => p.spray(length, half, ms, dmg),
    // 鑽地後從腳下竄出 times 次
    burrow: (times, radius, ms, dmg) => p.burrow(times, radius, ms, dmg),
    // 固定比例傷害（share 為最大生命的比例）：柵欄、留一個缺口的大扇形、連鎖落雷、連續光柱
    lanes: (count, width, length, ms, share) => p.lanes(count, width, length, ms, .12, 1100, share),
    gap: (reach, degrees, ms, share) => p.gap(reach, degrees, ms, share),
    chain: (count, step, radius, width, ms, share) => p.chain(count, step, radius, width, ms, .4, share),
    pillars: (count, radius, ms, gap, spread, share) => p.pillars(count, radius, ms, gap, spread, share),
    meteor: () => p.meteor,
    repeat: (times, gap, run) => p.repeat(times, gap, run),
    // 召喚。id 用 wiki ID，安裝時換成符合該關強度的怪物，圖集會自動預先載入。只能直接當一招，不能包在 repeat 裡。
    summon: (id, count) => ({ summon: id, count }),
  };
  return kit;
}

// 章節檔沒寫招式的頭目，依種族、屬性、體型給一組，確保任何頭目都不只是大隻小怪。
export function defaultSkills(kit, monster, order = 0) {
  const fx = { fire: "fire", water: "water", wind: "thunder", holy: "holy", shadow: "dark", ghost: "dark", undead: "dark", poison: "jelly" }[monster.element] ?? "dust";
  const breath = { fire: "blaze", water: "water", poison: "venom", shadow: "dark", ghost: "dark", undead: "dark", holy: "gold", wind: "sound" }[monster.element] ?? "slash";
  const strong = monster.boss === "mvp" ? 1.15 : 1, d = value => Number((value * strong).toFixed(2));
  const area = {
    fire: ["餘燼領域", "Ember Field", 10, 700, kit.fire(5, 84, 1250, .3, 190, d(1.5), 2.5)],
    poison: ["毒霧", "Toxic Pools", 11, 680, kit.poison(4, 82, 1100, .35, 180, d(1.4), 5, .3)],
  }[monster.element] ?? ["元素落擊", "Elemental Barrage", 9, 690, kit.barrage(6, 78, 1200, .28, 200, d(1.6), fx)];
  const move = [
    ["猛衝", "Rush", 8, 520, kit.charge(520, 92, 1250, d(1.9), fx === "fire" ? "fire" : fx === "dark" ? "dark" : "dust")],
    ["躍擊", "Leap", 8, 480, kit.leap(115, 1200, d(2.1))],
    ["瞬身", "Blink Strike", 9, 650, kit.blink(145, 1150, d(2.1), fx === "fire" ? "blaze" : "dark")],
  ][({ brute: 0, dragon: 0, insect: 1, plant: 1, fish: 1, formless: 1 }[monster.race] ?? 2)];
  const near = ["橫掃", "Sweep", 6, 270, kit.cone(255, .85, 1050, d(1.9), breath)];
  const extra = [
    ["震盪波", "Shockwave", 13, 600, kit.rings([170, 340, 510], 1.3, 2200, d(1.9))],
    ["風車斬", "Pinwheel", 13, 620, kit.spokes(4, 600, 2, 1450, d(1.9))],
    ["威壓", "Overbear", 10, 320, kit.burst(250, 1350, d(2))],
  ][order % 3];
  return [near, move, area, ...(monster.boss === "mvp" ? [extra] : [])].map(kit.skill);
}
