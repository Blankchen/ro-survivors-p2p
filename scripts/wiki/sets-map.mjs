// 卡片特殊能力與套裝在本遊戲的行為定義。數字來自 wiki 的原始版本（第 0 級），這裡只決定「什麼時候、做什麼」與換算。
//
// 換算公式（wiki 的「平均單次傷害 ×N」→ 本遊戲的「ATK 與 MATK 較高者 ×P」）：
//   威力   P  = min(10, 1.5 × √N)                      ← 既有特殊卡落在 3～10 倍
//   冷卻   CD = max(wiki 冷卻, P ÷ 0.6)   範圍攻擊       ← 比照既有暴風雪卡：3 倍 ÷ 8 秒再乘上觸發機率
//               max(wiki 冷卻, P ÷ 0.9)   單體攻擊
//             英雄版的分母 ×1.25（同樣的能力，出手更密）
//   複製   比例不變（上限 100%），冷卻至少「比例 × 3 秒」  ← 比照既有南瓜卡：100%、3 秒
//   召喚物 每次攻擊 P = min(0.8, 0.5 × N)，至少 0.2
//   增傷   常駐或條件式上限 25%；減傷上限 35%；護盾上限最大 HP 20%
//   距離   1 公尺 = 45 px                               ← 3 公尺 = 135 px，與暴風雪卡的 140 相同
const M = 45;
const r2 = v => Math.round(v * 100) / 100;
const r3 = v => Math.round(v * 1000) / 1000;
const half = v => Math.ceil(v * 2) / 2;
export const power = n => r2(Math.min(10, 1.5 * Math.sqrt(n)));
export const minion = n => r2(Math.max(.2, Math.min(.8, .5 * n)));
export const px = m => Math.round(m * M);
const dmg = v => r3(Math.min(.25, v));
const cut = v => r3(-Math.min(.35, v));
const guard = v => r3(Math.min(.2, v));

const AREA = new Set(["blast", "line", "cone", "chain"]);
function cost(act, budget) {
  if (act.a === "pick") return Math.max(...act.of.flat().map(x => cost(x, budget)));
  const hits = act.hits ?? 1;
  if (act.p && AREA.has(act.a)) return act.p * hits / (.6 * budget);
  if (act.p && (act.a === "strike" || act.a === "dot")) return act.p * hits / (.9 * budget);
  if (act.pct && (AREA.has(act.a) || act.a === "dot")) return act.pct * 3;
  if (act.a === "next") return act.x * 2;
  if (act.a === "zone") return 0;
  return 0;
}
// 觸發：套上最低冷卻；每 N 秒的觸發則把間隔拉長到同一條線。
const rule = budget => (on, ...acts) => {
  const need = half(Math.max(0, ...acts.map(x => cost(x, budget))));
  const trigger = { ...on };
  if (on.every) trigger.every = Math.max(on.every, need);
  else if (need || on.cd) trigger.cd = Math.max(on.cd ?? 0, need);
  return { on: trigger, do: acts };
};
const on = (e, extra = {}) => ({ e, ...extra });
const blast = (n, r, extra) => ({ a: "blast", p: power(n), r: px(r), ...extra });
const copyBlast = (pct, r, extra) => ({ a: "blast", pct: r3(Math.min(1, pct)), r: Math.max(60, px(r)), ...extra });
const chain = (n, count, len, extra) => ({ a: "chain", p: power(n), n: count, len: px(len), ...extra });
const copyChain = (pct, count, len, extra) => ({ a: "chain", pct: r3(Math.min(1, pct)), n: count, len: px(len), ...extra });
const strike = (n, extra) => ({ a: "strike", p: power(n), ...extra });
const buff = (secs, extra) => ({ a: "buff", secs, ...extra });
const summon = (kind, n, extra) => ({ a: "summon", kind, p: minion(n), len: px(8), ...extra });
const link = (s, k, max = .5) => ({ link: { s, k: r3(k), max } });

// 每張卡：wiki 參數 p、規則建構器 R（已帶入冷卻預算）。
export const CARDS = {
  4001: { name: "開場祝福", parts: () => [{ on: on("start"), do: [{ a: "levelup" }] }] },
  4121: { name: "鑽地突刺", parts: (p, R) => [R(on("hit", { n: p.n }), { a: "line", p: power(p.mult), len: px(p.len), w: px(p.w) })] },
  4123: { name: "猛虎撲擊", parts: (p, R) => [R(on("move", { secs: p.move, cd: p.cd }), { a: "next", x: p.mult - 1, splash: p.splash, r: px(p.r) })] },
  4128: { name: "金甲", parts: (p, R) => [R(on("tick", { every: p.cd * 2 }), { a: "ward", p: power(p.refl) })] },
  4131: { name: "九命", parts: (p, R) => [R(on("cast", { n: p.n }), { a: "refresh", self: true })] },
  4134: { name: "蝙蝠群", parts: (p, R) => [{ stat: { lifesteal: p.ls } }, R(on("basic", { chance: p.chance, cd: p.cd }), copyChain(p.pct, p.n, p.range), { a: "heal", v: r3(p.heal * p.n) })] },
  4137: { name: "掠奪", parts: (p, R) => [R(on("kill", { elite: true }), buff(p.secs, { dmg: dmg(p.dmg) }))] },
  4143: { name: "英雄的意志", parts: (p, R) => [R(on("low", { hp: p.hp, cd: p.cd }), buff(p.secs, { taken: cut(p.red), regen: .02 }))] },
  4145: { name: "蠅王之觸", parts: (p, R) => [R(on("cast", { cd: p.every }), { a: "cdcut", v: p.cut })] },
  4146: { name: "蟻群", parts: (p, R) => [R(on("kill", { chance: p.chance, cd: p.cd }), chain(p.mult, p.bounce, p.range))] },
  4147: { name: "惡魔之鐮", parts: (p, R) => [R(on("crit"), copyBlast(p.pct, p.r, { others: true, ...link("crit", .5) }))] },
  4148: { name: "法老詛咒", parts: (p, R) => [R(on("hit", { stack: p.stacks, win: p.secs }), blast(p.mult, p.r))] },
  4197: { name: "果凍彈跳", parts: (p) => [{ on: on("fatal", { cd: p.cd }), do: [{ a: "immune", secs: p.inv }] }] },
  4236: { name: "太陽審判", parts: (p, R) => [R(on("tick", { every: p.every }), blast(p.mult, p.r, { at: "strong", len: px(p.range) }))] },
  4238: { name: "雷鳴", parts: (p, R) => [R(on("hit", { stack: p.n, win: 6 }), copyChain(p.pct, p.bounce, p.range))] },
  4242: { name: "機甲反震", parts: (p, R) => [R(on("hurt", { n: p.n }), blast(p.mult, p.r, { at: "self", ...link("armor", p.armK) }))] },
  4263: { name: "無念無想", parts: (p) => [{ if: "missing", dmg: p.per, max: dmg(p.max) }] },
  4276: { name: "死之烙印", parts: (p, R) => [{ if: "burning", dmg: p.burn }, R(on("crit", { when: "burning", cd: 1 }), { a: "dot", pct: .3, secs: 3 })] },
  4305: { name: "怒爆", parts: (p, R) => [R(on("hit", { chance: p.chance, cd: p.cd }), blast(p.mult, p.r))] },
  4330: { name: "蛇咒", parts: (p, R) => [R(on("hit", { cd: p.cd }), { a: "dot", pct: r3(p.pct * 3), secs: 3 })] },
  4342: { name: "裝甲蓄能", parts: (p) => [{ on: on("store", { absorb: p.absorb, cap: p.cap }), do: [{ a: "blast", hp: r3(p.cap * p.mult), r: px(p.r), at: "self" }] }] },
  4352: { name: "變異之軀", parts: (p, R) => [R(on("hit", { n: p.n }), blast(p.mult, p.r, { at: "self", ...link("hp", p.hpMul) }))] },
  4354: { name: "雙子同步", parts: (p, R) => [R(on(["dodge", "hit"], { n: p.n, dodgeNow: true, cd: p.cd }), { a: "echo", pct: p.copy, secs: p.secs, ...link("flee", p.fleeK, p.fleeMax) })] },
  4357: { name: "斬殺", parts: (p, R) => [{ exec: p.hp }, R(on("kill"), buff(p.secs, { dmg: p.per, max: Math.min(p.stacks, Math.floor(.25 / p.per)) }))] },
  4359: { name: "幻影分身", parts: (p, R) => [R(on("tick", { every: p.every }), { a: "echo", pct: Math.min(.75, r3(p.pct)), secs: p.secs, ...link("flee", p.fleeK, p.fleeMax) })] },
  4363: { name: "聖母之祈", parts: (p, R) => [R(on("hurt", { cd: p.cd }), buff(p.secs, { taken: cut(p.red), regen: r3(Math.min(.02, p.heal)) }))] },
  4365: { name: "魔力過載", parts: (p, R) => [R(on("cast"), buff(p.secs, { dmg: r3(p.per), max: Math.min(p.stacks, Math.floor(.25 / p.per)) })), R(on("cast", { n: p.stacks }), blast(p.mult, p.r, { at: "self" }))] },
  4367: { name: "鷹眼", parts: (p, R) => [{ if: "far", dmg: p.per, max: p.pair ? .3 : dmg(p.max) }, R(on("hit", { n: p.n, cd: p.cd }), strike(p.mult))] },
  4372: { name: "水漫金山", parts: (p, R) => [R(on("low", { hp: p.hp, cd: p.cd }), { a: "shield", v: guard(p.shield), secs: p.secs }, blast(p.mult, p.r, { at: "self", slow: 2 }))] },
  4374: { name: "能量線", parts: (p, R) => [R(on("tick", { every: p.every }), { a: "tether", n: p.n, len: px(p.range), secs: p.secs, pct: Math.min(.75, r3(p.pct)) })] },
  4376: { name: "豐收供品", parts: (p, R) => [R(on("kill", { elite: true }), { a: "offering", r: px(p.pick), life: p.life, then: [buff(p.secs, { dmg: r3(Math.min(.08, p.dmg)), max: p.stacks })] })] },
  4392: { name: "監視哨", parts: (p, R) => [R(on("still", { secs: p.still, cd: p.life }), summon("turret", p.mult, { every: p.every, life: p.life, max: p.maxN, len: px(p.range), r: 60, ...link("haste", p.hK) }))] },
  4399: { name: "亡魂共鳴", parts: (p, R) => [R(on("kill"), chain(p.mult, p.bounce, p.range))] },
  4403: { name: "超頻", parts: (p, R) => [R(on("kill", { cd: p.cd }), { a: "cdr", s: r2(p.per), big: r2(p.big) })] },
  4407: { name: "英靈審判", parts: (p, R) => [R(on("kill", { n: p.kills }), blast(p.mult, p.r, { at: "strong", len: px(8) }), buff(p.secs, { dmg: p.dmg }))] },
  4419: { name: "冰晶護甲", parts: (p, R) => [R(on("tick", { every: p.every }), { a: "shield", v: guard(p.shield), secs: 20, then: [blast(p.mult, p.r, { at: "self", slow: 2 })] })] },
  4430: { name: "烈焰之魂", parts: (p, R) => [R(on("crit"), { a: "dot", pct: r3(p.pct * 3), secs: 3, ...link("crit", .5) })] },
  4441: { name: "墮落祈禱", parts: (p) => [{ if: "low", hp: .4, dmg: dmg(p.low) }] },
  4456: { name: "龍鱗", parts: (p) => [{ if: "high", hp: p.hp, dmg: p.dmg, taken: -p.red }] },
  4457: { name: "月蝕夢魘", parts: (p, R) => [R(on("hurt", { cd: 3 }), { a: "mark", r: px(p.r), n: p.max, need: p.stacks / 2, amp: .15, secs: p.secs }, blast(.4, p.r, { at: "self", n: p.max, ...link("dot", .5) }))] },
  4458: { name: "岩甲猛擊", parts: (p, R) => [R(on("hit", { n: p.n }), { a: "next", x: p.mult - 1, ...link("armor", p.armK, p.armMax) })] },
  4462: { name: "冰原踐踏", parts: (p, R) => [R(on("hit", { n: p.n }), blast(p.mult, p.r, { at: "self", slow: p.secs, ...link("hp", p.hpMul) }))] },
  4472: { name: "鈽鐳震擊", parts: (p, R) => [R(on("hit", { n: p.n }), blast(p.mult, p.r, { stun: p.stun }))] },
  4485: { name: "永夜", parts: (p, R) => [R(on("tick", { every: p.every }), { a: "mark", r: px(p.range), n: 1, big: true, amp: p.pair ? .3 : dmg(p.dmg), secs: p.secs }), R(on("crit", { cd: p.cd }), copyChain(p.pct, p.bounce, 4, link("crit", .5)))] },
  4487: { name: "地獄火柱", parts: (p, R) => [R(on("crit", { cd: p.cd }), copyBlast(p.pct, p.r, link("crit", .5)), { a: "dot", pct: p.burn, secs: 3 })] },
  4488: { name: "冥王的僕從", parts: (p, R) => [R(on("tick", { every: p.every }), summon("ghost", p.pct, { every: 1, life: 24, max: p.max, len: px(p.range * 2) }))] },
  4490: { name: "九尾解放", parts: (p, R) => [R(on("dodge", { cd: p.cd }), buff(p.secs, { dmg: p.dmg }), chain(p.pct * p.shots, p.bounce, p.range))] },
  4508: { name: "金甲蜂衛", parts: (p, R) => [R(on("tick", { every: p.every }), summon("bee", p.mult, { every: p.iv, life: p.life, max: p.maxN }))] },
  4509: { name: "蜂群", parts: (p, R) => [R(on("dodge", { cd: p.every }), summon("bee", .6, { every: 1, life: p.life, max: p.maxN, ...link("flee", 1) }))] },
  4510: { name: "獅鷲俯衝", parts: (p, R) => [R(on("dodge", { cd: p.cd }), buff(p.secs, { speed: p.spd }), { a: "next", x: r2(p.mult - 1) })] },
  4516: { name: "香蕉雨", parts: (p, R) => [R(on("dodge", { chance: p.chance, cd: p.cd }), blast(p.mult, p.r, { at: "self" }))] },
  4525: { name: "墨汁", parts: (p, R) => [R(on("hurt", { chance: p.chance, cd: p.cd }), { a: "stun", r: px(p.r), secs: p.secs })] },
  4526: { name: "深淵潮湧", parts: (p, R) => [R(on("hit", { n: p.n }), blast(p.mult, p.r))] },
  4529: { name: "蠻牛衝撞", parts: (p, R) => [R(on("hit", { chance: p.chance, cd: p.cd }), blast(p.mult, p.r))] },
  4534: { name: "八爪纏繞", parts: (p, R) => [R(on("hurt", { chance: p.chance, cd: p.cd }), blast(p.mult, p.r, { at: "self", stun: p.stun }))] },
  4582: { name: "狂笑震地", parts: (p, R) => [R(on("hit", { n: p.n }), blast(p.mult, p.r, { at: "self", stun: p.stun }), buff(p.secs, { haste: .15 }))] },
  4590: { name: "夢魘標記", parts: (p, R) => [R(on("hit", { stack: p.stacks, win: p.secs, cd: 2 }), { a: "sleep", secs: p.sleep }, { a: "mark", amp: .2, secs: p.ampSecs })] },
  4591: { name: "吞月", parts: (p, R) => [R(on("tick", { every: p.every }), { a: "cone", p: power(p.mult), len: px(p.range), deg: p.angle })] },
  4592: { name: "死亡翻滾", parts: (p, R) => [R(on("hit", { n: p.n, cd: p.cd }), strike(p.mult / 4, { hits: p.bites, gap: p.gap }))] },
  4601: { name: "詛咒刻印", parts: (p, R) => [R(on("hit", { when: "bossUndead" }), { a: "mark", amp: p.per, max: p.max, secs: p.secs })] },
  4607: { name: "屍爆", parts: (p, R) => [R(on("kill", { cd: p.cd }), blast(p.mult, p.r), { a: "heal", v: p.heal })] },
  4638: { name: "願望迴響", parts: (p, R) => [R(on("cast", { chance: p.chance, cd: 2 }), { a: "refresh", self: true })] },
  4669: { name: "熔岩地面", parts: (p, R) => [R(on("kill", { chance: p.chance }), { a: "zone", p: minion(p.mult), r: px(p.r), secs: p.secs, every: p.tick, max: p.maxN })] },
  4672: { name: "原型殘影", parts: (p, R) => [R(on("dodge", { cd: p.cd }), { a: "echo", pct: p.copy, secs: p.secs }, blast(p.mult, p.r, { at: "self", delay: p.secs, ...link("flee", p.fleeK, p.fleeMax) }))] },
  4673: { name: "守衛反擊", parts: (p, R) => [R(on("hurt", { cd: 1 }), { a: "reflect", k: p.refl }, { a: "shield", v: p.shield, secs: 4 })] },
  4674: { name: "女僕長的命令", parts: (p, R) => [R(on("hit", { chance: p.chance, cd: 1 }), { a: "sleep", secs: p.secs })] },
  4675: { name: "變異連射", parts: (p, R) => [R(on("hit", { n: p.n }), chain(p.mult, p.bounce, p.range, { grow: p.maxB, ...link("crit", p.xK) }))] },
  4676: { name: "變異祝福", parts: (p) => [{ on: on("store", { absorb: p.absorb, cap: p.cap }), do: [{ a: "shield", v: guard(p.cap), secs: 8 }, { a: "blast", hp: r3(p.cap * p.mult), r: px(p.r), at: "self" }] }] },
  4677: { name: "狼群", parts: (p, R) => [R(on("tick", { every: p.every }), summon("wolf", p.mult, { every: p.bite, life: 30, max: p.maxN, ...link("crit", p.xK) }))] },
  4678: { name: "伏擊", parts: (p, R) => [R(on("unhurt", { secs: p.still }), { a: "next", x: r2(p.mult - 1), splash: p.splash, r: Math.max(60, px(p.r)) })] },
  4679: { name: "巨像踐踏", parts: (p, R) => [R(on("hit", { n: p.n }), blast(p.mult, p.r, { at: "self", ...link("hp", p.hpMul) }))] },
  4681: { name: "兵蟻隊", parts: (p, R) => [R(on("kill", { chance: p.chance }), summon("ant", p.mult, { every: p.bite, life: p.secs, max: p.maxN }))] },
  4682: { name: "孵化", parts: (p, R) => [R(on(["hurt", "dodge"], { n: p.n, cd: 6 }), summon("egg", p.mult, { every: 1, life: 8, n: p.spawn, max: 6, boom: Math.max(60, px(p.r)), ...link("hp", p.hpMul) }))] },
  4683: { name: "蛇髮反噬", parts: (p, R) => [R(on("hurt", { cd: .5 }), { a: "reflect", k: p.refl }), { if: "always", taken: p.cHurt, cost: true }] },
  4684: { name: "狂牛化", parts: (p, R) => [R(on("kill", { n: p.kills }), buff(p.secs, { dmg: dmg(p.dmg), splash: p.splash }), buff(p.secs, { speed: -p.cSpd, cost: true }), buff(p.cAfter, { dmg: -p.cDmg, delay: p.secs, cost: true }))] },
  4685: { name: "亡者軍團", parts: (p, R) => [R(on("kill", { chance: p.chance }), summon("bone", p.mult, { every: p.every, life: p.secs, max: p.maxN }), { a: "hurtSelf", v: p.cSelf, cost: true })] },
  4686: { name: "假寶箱", parts: (p, R) => [R(on("kill", { elite: true }), blast(p.big, p.r, { delay: p.delay })), R(on("kill", { chance: p.chance }), blast(p.small, p.r, { delay: p.delay })), { stat: { haste: -p.cCd }, cost: true }] },
  4687: { name: "狐火足跡", parts: (p, R) => [R(on("step", { dist: Math.max(90, px(p.step)) }), { a: "zone", p: minion(p.mult), r: px(p.r), secs: p.secs, every: p.tick, max: p.maxN, ...link("speed", p.spdK, p.spdMax) }), { if: "still", dmg: -p.cStill, cost: true }] },
  4688: { name: "繃帶汲取", parts: (p, R) => [R(on("hit", { n: p.stacks, cd: 4 }), { a: "heal", v: p.heal }, { a: "shield", v: p.shield, secs: 4 }), { stat: { regenMult: -p.cRegen }, cost: true }] },
  4689: { name: "冥犬", parts: (p, R) => [R(on("tick", { every: p.every }), summon("hound", p.mult, { every: p.bite, life: 30, max: p.maxN })), { stat: { hpMult: -p.cHp }, cost: true }] },
  4690: { name: "憤怒化身", parts: (p, R) => [R(on("hurt", { n: p.n, cd: p.cd }), buff(p.secs, { dmg: dmg(p.dmg), splash: p.splash }))] },
  4691: { name: "暗影領域", parts: (p, R) => [R(on("tick", { every: p.every }), { a: "freeze", r: px(p.r), secs: p.secs }, blast(1.5, p.r, { at: "self", delay: p.secs }))] },
  4692: { name: "不死之身", parts: (p) => [{ on: on("fatal", { cd: p.cd }), do: [{ a: "immune", secs: Math.min(3, p.secs) }, buff(p.secs, { leech: p.ls })] }] },
  4698: { name: "鑽頭", parts: (p, R) => [R(on("hit", { n: p.n }), { a: "line", p: power(p.mult), len: px(p.range), w: 40, n: p.tg })] },
  4980: { name: "操線人偶", parts: (p, R) => [R(on("basic", { chance: p.chance, cd: Math.max(2, p.cd) }), { a: "refresh" })] },
  4983: { name: "蟲后", parts: (p, R) => [R(on("dodge", { cd: p.cd }), { a: "heal", v: p.heal })] },
  4985: { name: "收割", parts: (p) => [{ if: "reap", hp: p.hp, dmg: .5, boss: .25 }] },
  4988: { name: "開場庇護", parts: (p) => [{ on: on("start"), do: [{ a: "immune", secs: p.secs }] }] },
  4989: { name: "魔王之血", parts: (p, R) => [{ if: "low", hp: p.hp, dmg: Math.min(.3, r3(p.dmg)) }, R(on("hit", { when: "lowHp", hp: p.hp, cd: 1 }), { a: "heal", v: r3(p.heal) })] },
  4990: { name: "化身", parts: (p, R) => [R(on(["hurt", "dodge"], { n: p.stacks }), chain(p.mult, p.bounce, p.range))] },
  4991: { name: "魔王降臨", parts: (p, R) => [R(on("basic", { chance: p.pair ? p.setChance : p.chance, cd: p.cd }), chain(p.mult, p.bounce, p.range))] },
  4992: { name: "長夜狼嚎", parts: (p, R) => [R(on("hit"), { a: "mark", amp: Math.min(.03, p.per), max: p.stacks, secs: p.secs }), R(on("hit", { stack: p.stacks, win: p.secs, cd: p.cd }), copyBlast(p.pct, p.r))] },
  4993: { name: "冬至・晝長", parts: (p, R) => [{ if: "time", every: p.every, dmg: r3(p.per), max: p.pair ? .3 : dmg(p.max) }, R(on("crit", { cd: p.cd }), copyBlast(p.pct, p.r, link("crit", .5)))] },
  4994: { name: "爆竹驅年", parts: (p, R) => [R(on("kill", { chance: p.chance }), blast(p.mult, p.r)), R(on("kill", { elite: true }), blast(p.big, p.bigR), buff(p.secs, { dmg: r3(p.dmg) }))] },
  4995: { name: "賀歲紅包", parts: (p, R) => [R(on("tick", { every: p.every }), { a: "pick", of: [[buff(p.secs, { dmg: r3(p.dmg) })], [{ a: "heal", v: r3(p.heal) }], [{ a: "next", x: r2(p.crit - 1) }]] })] },
  4996: { name: "不死之心", parts: (p) => [{ on: on("fatal", { cd: p.cd }), do: [{ a: "immune", secs: 1 }, blast(p.mult, p.r, { at: "self", freeze: p.secs })] }] },
  4997: { name: "火山爆竹", parts: (p, R) => [R(on("crit", { cd: p.cd }), chain(p.mult, p.bounce, p.range, link("crit", p.xK)))] },
  27025: { name: "亡者召喚", parts: (p, R) => [R(on("kill", { chance: p.chance }), summon("bone", p.mult, { every: p.iv, life: p.life, max: p.maxN }))] },
  27125: { name: "無頭烈焰", parts: (p, R) => [R(on("hurt", { chance: p.chance, cd: p.cd }), { a: "blast", p: power(p.hpPct * 100), r: px(p.r), at: "self" })] },
  27209: { name: "女王之針", parts: (p, R) => [R(on("hit"), { a: "venom", p: r2(p.mult / 5), max: p.stacks, secs: p.secs })] },
  27224: { name: "卡德斯之盾", parts: (p, R) => [R(on("hurt", { cd: p.cd }), { a: "shield", v: guard(p.shield), secs: 6, then: [blast(p.mult, p.r, { at: "self" })] })] },
  27225: { name: "時之裂斬", parts: (p, R) => [R(on("tick", { every: p.every }), { a: "cone", p: power(p.mult), len: px(p.range), deg: p.angle })] },
  27298: { name: "岩甲重擊", parts: (p, R) => [R(on("hit", { n: p.n }), strike(3, link("armor", .01)))] },
  27304: { name: "守護者之鑰", parts: () => [{ echo: .1, ...link("pierce", 1) }] },
  27306: { name: "聖光", parts: (p, R) => [R(on("tick", { every: p.every }), strike(p.mult * p.every, { at: "strong", len: px(12) }))] },
  27308: { name: "最後的恩典", parts: (p) => [{ on: on("fatal", { cd: p.cd }), do: [{ a: "immune", secs: .5 }] }] },
  27310: { name: "祈願聖光", parts: (p, R) => [R(on("tick", { every: p.cd }), strike(2 * p.cd / 2, { at: "near", len: px(p.range), ...link("life", .5) }))] },
  27328: { name: "英靈交替", parts: (p, R) => [R(on("tick", { every: p.every }), buff(p.secs, { dmg: p.pair ? .3 : dmg(p.dmg), splash: r3(p.splash) }))] },
  27329: { name: "亡者軍勢", parts: (p, R) => [R(on("tick", { every: 2 }), strike(.16, { at: "near", len: px(p.range), ...link("haste", 1) }))] },
  27360: { name: "煉獄鐮刃", parts: (p, R) => [R(on("hit", { chance: p.chance, cd: p.cd }), blast(p.mult, p.r))] },
  300009: { name: "時間支配", parts: (p, R) => [R(on("cast", { cd: 1 }), strike(.4, { at: "near", len: px(p.range), ...link("double", 1) }))] },
  300019: { name: "龍息", parts: (p, R) => [R(on("tick", { every: p.every }), { a: "cone", p: power(p.mult), len: px(p.range), deg: 60, n: p.tg })] },
  300145: { name: "詛咒彈", parts: (p, R) => [R(on("tick", { every: p.every }), { a: "dot", p: power(p.mult * p.secs), secs: p.secs, at: "strong", len: px(8) })] },
  300148: { name: "潮汐召喚", parts: (p, R) => [R(on("hit", { n: p.n }), blast(2, p.r, { n: p.max, ...link("area", 1) }))] },
  300195: { name: "火蛇纏繞", parts: (p, R) => [R(on("tick", { every: p.every }), { a: "blast", p: r2(power(p.mult) / 2), r: px(p.r), at: "strong", len: px(8), hits: p.ticks, gap: p.tick })] },
  300199: { name: "蛛網纏縛", parts: (p, R) => [R(on("tick", { every: p.every }), { a: "mark", r: px(p.r), amp: dmg(p.amp), secs: p.secs, slow: p.secs })] },
  300244: { name: "蛛網陷阱", parts: (p, R) => [R(on("step", { dist: 120 }), { a: "zone", p: .2, r: px(p.r), secs: p.life, every: 1, max: p.maxN, slow: 1, ...link("speed", 1) })] },
  300249: { name: "熔岩外殼", parts: (p, R) => [R(on("hurt", { cd: p.cd }), blast(.6, p.r, { at: "self", n: p.max, ...link("life", .5) }))] },
  300272: { name: "墮天審判", parts: (p, R) => [R(on("hit", { n: p.n }), blast(p.mult, p.r, { focus: p.splash }))] },
};
// 沒有自己參數的能力（wiki 的 bsp 系列）把觸發條件放在 mechanic.trigger。
export const paramsOf = row => ({ ...row?.mechanic?.trigger, ...row?.levels?.[0] });

// 英雄版 → 原版：行為相同，數字用自己的，冷卻預算 ×1.25。同系列只計一張（取英雄版）。
export const HERO = { 4640: 4392, 4641: 4354, 4643: 4242, 4644: 4342, 4651: 4352, 4968: 4359, 4969: 4363, 4970: 4236, 4971: 4990, 4972: 4374, 4973: 4403, 4974: 4357, 4975: 4365, 4976: 4121, 4977: 4146, 4978: 4148, 4979: 4989 };

// 遊戲既有、而且已經有自己觸發效果的卡，不再疊上 wiki 的能力。
export const OWN_EFFECT = [4144, 4146, 4168, 4243, 4318, 4386];

export function cardParts(id, params, hero = !!HERO[id]) {
  return CARDS[HERO[id] ?? id].parts(params, rule(hero ? 1.25 : 1));
}

// 雙王套裝：封印卡改用 wiki 的 set* 參數重新產生規則。
export function pairParams(p) {
  const next = { ...p, pair: true };
  const set = { setBounce: "bounce", setDmg: "dmg", setSecs: "secs", setPct: "pct", setSoul: "burn", setMax: "max", setN: "n", setPer: "per", setR: "r", setEvery: "every" };
  for (const [from, to] of Object.entries(set)) if (p[from] != null) next[to] = from === "setR" ? Math.max(p[from], p.r + p[from] * .5) : p[from];
  if (p.setN != null) next.n = p.setN;
  if (p.setX) next.mult = p.mult * p.setX;
  if (p.setMult) next.mult = p.mult * (p.setMult > 2 ? 1.3 : p.setMult);
  return next;
}
export const PAIR_NAMES = {
  "4516+27209": "蜂后與香蕉", "4526+4591": "深淵吞月", "27328+300272": "墮天英靈", "27360+27225": "煉獄裂時", "300019+300195": "龍蛇烈焰",
};

const R = rule(1);
const S1_SKILLS = [
  [blast(2, 2)], [strike(3)], [blast(2.5, 2.5, { at: "self" })],
  [blast(2, 3, { slow: 2 })], [{ a: "shield", v: .06, secs: 6 }], [chain(1.5, 3, 4)],
];
// 卡片套裝：wiki 的階段、成員照舊；依賴本遊戲沒有的東西（熔岩池、毒瘴、審判、時停區、鑰匙）的部分改成同一主題的一般效果。
// mod 是加在成員卡能力上的修正；replaces 表示取代前一階而不是疊加。
export const CARD_SETS = {
  S1: { 3: [R(on("tick", { every: 20 }), { a: "pick", of: S1_SKILLS })],
    6: { replaces: true, parts: [R(on("tick", { every: 20 }), ...S1_SKILLS.flat(), buff(10, { dmg: .2, taken: -.15 }))] } },
  S2: { 3: [{ mod: "summon", add: 1 }], 5: [R(on("tick", { every: 60 }), { a: "overclock", secs: 10 })] },
  S3: { 3: [R(on("kill", { elite: true }), { a: "zone", p: .25, r: px(2), secs: 4, every: .5, max: 3, slow: 1 })],
    5: [R(on("tick", { every: 45 }), { a: "zone", p: .3, r: px(4), secs: 8, every: .5, max: 1, slow: 1, follow: true }, buff(8, { dmg: .15 }))] },
  S4: { 1: [{ mod: "power", pairs: true, x: 1.2 }], 3: [{ mod: "power", x: 1.3 }], 5: [{ mod: "again", chance: .2, x: 1 }] },
  S5: { 4: [R(on("tick", { every: 15 }), summon("ant", .5, { every: 1, life: 60, max: 4 }))],
    7: { replaces: true, parts: [R(on("tick", { every: 15 }), summon("ant", .5, { every: 1, life: 120, max: 8, boom: 60 })), { mod: "chance", ids: [4146, 4977, 4681], x: 2 }] } },
  S6: { 2: [{ mod: "count", ids: [4990, 4971], x: .67 }],
    4: [R(on("tick", { every: 90 }), buff(10, { dmg: .25 }), { ...chain(1.5, 5, 5), hits: 10, gap: 1 }, { a: "guard", secs: 10 })] },
  S7: { 3: [{ on: on("quake"), do: [buff(8, { taken: -.015, regenFlat: .3, max: 10 })] }],
    4: [{ on: on("quake", { full: 10, cd: 8 }), do: [{ ...blast(1, 5, { at: "self" }) }] }] },
  S8: { 3: [{ mod: "cost", x: .5 }], 5: [{ mod: "cost", x: 0 }, { stat: { hpMult: -.15 } }],
    7: [{ on: on("kill", { points: 100, eliteWorth: 10 }), do: [buff(8, { dmg: .3 }), { a: "overclock", secs: 8 }, buff(3, { dmg: -.3, speed: -.3, delay: 8 })] }] },
  S9: { 2: [{ if: "still", secs: 1, taken: -.08 }], 4: { replaces: true, parts: [{ if: "still", secs: 1, taken: -.12 }, R(on("hurt", { cd: 2 }), { a: "shield", v: .03, secs: 4 })] } },
  S10: { 4: [R(on("kill"), { a: "mark", r: px(3), need: 6, amp: .1, secs: 5 })] },
  S11: { 2: [{ mod: "again", chance: .25, x: .6 }], 3: { replaces: true, parts: [{ mod: "again", chance: .5, x: .6 }] } },
  S12: { 3: [{ if: "element", of: ["fire", "earth"], taken: -.08 }], 6: [{ if: "ground", taken: -.2 }, { if: "element", of: ["fire", "earth"], taken: -.05 }] },
  S13: { 3: [{ stat: { flee: .04 } }], 6: [{ if: "element", of: ["poison"], taken: -.1 }] },
  S14: { 3: [{ stat: { hpMult: .06 } }], 6: [{ stat: { hpMult: .04 } }, { if: "bigHit", hp: .2, taken: -.15 }] },
  S15: { 3: [{ stat: { haste: .04 } }], 6: [R(on("cast", { n: 12 }), { a: "refresh" })] },
  S16: { 3: [{ mod: "power", x: 1.2 }], 5: [{ stat: { str: 2, agi: 2, vit: 2, int: 2, dex: 2, luk: 2, discovery: .05 } }] },
  S17: { 2: [{ if: "element", of: "pair", taken: -.12 }] },
};

// 裝備套裝的附加效果（wiki 的 fx）。數值加成由轉換器解析，超過上限的壓回上限。
export const GEAR_CAPS = { damageMult: .1, bossEliteMult: .12, critMult: .15, damageReduction: .05 };
export const GEAR_FX = {
  b1_lava: { 3: [{ if: "element", of: ["fire", "earth"], taken: -.15 }], 4: [{ if: "ground", taken: -.3 }] },
  b1_marsh: { 3: [{ if: "element", of: ["poison"], taken: -.15 }, { stat: { speedMult: .1 } }], 4: [R(on("dodge", { cd: 1 }), buff(2, { dmg: .1 }))] },
  b1_relic: { 3: [{ if: "element", of: ["holy", "undead"], taken: -.15 }], 4: [{ on: on("fatal", { cd: 120 }), do: [{ a: "immune", secs: 1 }] }] },
  b1_phantom: { 2: [{ stat: { haste: .05 } }], 3: [{ if: "element", of: ["ghost"], taken: -.15 }, { stat: { doubleChance: .08 } }], 4: [R(on("cast", { cd: 30 }), { a: "refresh", self: true })] },
};
