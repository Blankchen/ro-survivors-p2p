// 由規則直接產生說明文字，所以文字與實際行為不會對不上。
const pct = v => `${Math.round(Math.abs(v) * 1000) / 10}%`;
const sign = v => v < 0 ? "-" : "+";
const metres = r => `半徑 ${Math.round(r)}`;
const ELEMENTS = { fire: "火", water: "水", wind: "風", earth: "地", poison: "毒", holy: "聖", shadow: "暗", ghost: "念", undead: "不死", neutral: "無" };
const LINKS = { armor: "護甲", hp: "最大 HP 加成", crit: "暴擊率", flee: "迴避", haste: "冷卻縮減", speed: "移動速度加成", life: "目前 HP 比例", double: "雙重施放率", pierce: "穿透率", area: "範圍加成", dot: "持續傷害加成" };
const KINDS = { turret: "哨兵砲台", ghost: "亡魂", bee: "蜂衛", wolf: "沙狼", ant: "兵蟻", egg: "工蟻", bone: "骷髏", hound: "冥犬" };
const STATS = { hpMult: "最大 HP", damageMult: "傷害", damageReduction: "減傷", flee: "迴避", expMult: "經驗值", critChance: "暴擊率", critMult: "暴擊傷害", bossEliteMult: "對首領與菁英的傷害",
  haste: "冷卻縮減", speedMult: "移動速度", doubleChance: "雙重施放率", lifesteal: "吸血", regenMult: "自然回復", discovery: "尋寶率" };

const amount = act => act.p ? `ATK 或 MATK 較高者 ×${act.p} 的傷害` : act.pct ? `該次傷害 ${pct(act.pct)} 的傷害` : `最大 HP ${pct(act.hp)} 的傷害`;
const linked = act => act.link ? `（隨${LINKS[act.link.s]}提高，最多 +${pct(act.link.max)}）` : "";
const states = act => [act.slow && `減速 ${act.slow} 秒`, act.stun && `暈眩 ${act.stun} 秒`, act.freeze && `凍結 ${act.freeze} 秒`].filter(Boolean).map(text => `，並使一般及菁英怪物${text}`).join("");

export function statText(stat) {
  return Object.entries(stat).map(([key, value]) => STATS[key] ? `${STATS[key]} ${sign(value)}${pct(value)}` : `${key.toUpperCase()} +${value}`);
}

function where(act) {
  if (act.at === "self") return `身旁${metres(act.r)}`;
  if (act.at === "strong") return `最強的敵人${metres(act.r)}`;
  return `目標${metres(act.r)}`;
}
export function actText(act) {
  const wait = act.delay ? `${act.delay} 秒後` : "";
  switch (act.a) {
    case "blast": return `${wait}對${where(act)}內的${act.others ? "其他" : ""}敵人${act.n ? `（最多 ${act.n} 隻）` : ""}${act.hits ? `連續 ${act.hits} 次` : ""}造成${amount(act)}${linked(act)}${act.focus ? `，目標以外的敵人受到 ${pct(act.focus)}` : ""}${states(act)}`;
    case "line": return `向前貫穿 ${act.len} 距離，對${act.n ? `最多 ${act.n} 個` : "直線上的"}敵人造成${amount(act)}`;
    case "cone": return `向前方 ${act.deg} 度扇形（距離 ${act.len}）${act.n ? `最多 ${act.n} 個敵人` : ""}造成${amount(act)}`;
    case "chain": return `${act.hits ? `每 ${act.gap} 秒一次，共 ${act.hits} 次，` : ""}在 ${act.n} 個敵人之間彈跳，各造成${amount(act)}${linked(act)}${act.grow ? `；每擊殺一隻多彈一次（最多 ${act.grow} 次）` : ""}`;
    case "strike": return `對${{ strong: "最強的敵人", near: "最近的敵人" }[act.at] ?? "目標"}${act.hits ? `連續 ${act.hits} 次` : ""}造成${amount(act)}${linked(act)}`;
    case "dot": return `${act.at === "strong" ? "使最強的敵人" : "使目標"}在 ${act.secs} 秒內共受到${amount(act)}${linked(act)}`;
    case "venom": return `使目標中毒 ${act.secs} 秒，每層每秒受到 ATK 或 MATK 較高者 ×${act.p} 的傷害（最多 ${act.max} 層）`;
    case "next": return `下一擊傷害 +${pct(act.x)}${linked(act)}${act.splash ? `，並對${metres(act.r)}內的其他敵人濺射 ${pct(act.splash)}` : ""}`;
    case "ward": return `獲得一次性護盾：完全擋下下一次傷害，並反擊${amount(act)}`;
    case "shield": return `獲得最大 HP ${pct(act.v)} 的護盾 ${act.secs} 秒${act.then ? `；護盾破掉時${act.then.map(actText).join("，")}` : ""}`;
    case "heal": return `回復最大 HP 的 ${pct(act.v)}`;
    case "hurtSelf": return `損失目前 HP 的 ${pct(act.v)}`;
    case "cdr": return `所有技能的剩餘冷卻減少 ${act.s} 秒（菁英與首領 ${act.big} 秒）`;
    case "refresh": return act.self ? "剛施放的技能冷卻立即結束（最多縮短 15 秒）" : "剩餘冷卻最長的技能立即可用（最多縮短 15 秒）";
    case "cdcut": return `剛施放的技能冷卻縮短 ${pct(act.v)}`;
    case "echo": return `留下殘影 ${act.secs} 秒，重複你命中傷害的 ${pct(act.pct)}${linked(act)}`;
    case "tether": return `連起 ${act.n} 個敵人 ${act.secs} 秒，打中其中一個時，其他的受到該次傷害的 ${pct(act.pct)}`;
    case "mark": {
      const who = act.big ? "使最近的菁英或首領" : act.r ? `使${metres(act.r)}內的敵人` : "使目標";
      if (act.need) return `${who}累積 1 層標記，滿 ${act.need} 層後 ${act.secs} 秒內受到你的傷害 +${pct(act.amp)}`;
      return `${who} ${act.secs} 秒內受到你的傷害${act.max ? `每層 +${pct(act.amp)}（最多 ${act.max} 層）` : ` +${pct(act.amp)}`}${states(act)}`;
    }
    case "summon": return `召喚 ${act.boom ? act.n ?? 1 : 1} 隻${KINDS[act.kind]} ${act.life} 秒（最多 ${act.max} 隻），每 ${act.every} 秒造成${amount(act)}${linked(act)}${act.boom ? "，結束時自爆" : ""}`;
    case "zone": return `在${act.follow ? "身旁" : "原地"}留下${metres(act.r)}的區域 ${act.secs} 秒${act.max > 1 ? `（最多 ${act.max} 處）` : ""}，每 ${act.every} 秒造成${amount(act)}${linked(act)}${act.slow ? "，並使其中的怪物減速" : ""}`;
    case "stun": case "sleep": case "freeze": {
      const word = { stun: "暈眩", sleep: "沉睡", freeze: "凍結" }[act.a];
      return `使${act.r ? `${metres(act.r)}內的` : ""}一般及菁英怪物${word} ${act.secs} 秒`;
    }
    case "immune": return `${act.secs} 秒內不受傷害`;
    case "guard": return `${act.secs} 秒內不會倒下`;
    case "overclock": return `超頻 ${act.secs} 秒：特殊能力的冷卻與所需次數減半`;
    case "reflect": return `反彈受到傷害的 ${pct(act.k)}`;
    case "offering": return `掉落供品 ${act.life} 秒，撿到後${act.then.map(actText).join("，")}`;
    case "levelup": return "立即提升 1 級，多選一次技能";
    case "pick": return `隨機一種：${act.of.map(list => list.map(actText).join("，")).join("／")}`;
    case "buff": {
      const list = [act.dmg && `傷害 ${sign(act.dmg)}${pct(act.dmg)}`, act.taken && `受到的傷害 ${sign(act.taken)}${pct(act.taken)}`, act.speed && `移動速度 ${sign(act.speed)}${pct(act.speed)}`,
        act.haste && `技能冷卻速度 +${pct(act.haste)}`, act.splash && `普攻濺射 ${pct(act.splash)}`, act.leech && `吸血 ${pct(act.leech)}`,
        act.regen && `每秒回復最大 HP 的 ${pct(act.regen)}`, act.regenFlat && `每秒回復 ${act.regenFlat} HP`].filter(Boolean).join("、");
      return `${act.delay ? `結束後 ${act.secs} 秒` : `${act.secs} 秒內`}${act.max ? "每層" : ""}${list}${act.max ? `（最多 ${act.max} 層）` : ""}`;
    }
    default: throw Error(`未知的效果：${act.a}`);
  }
}

const EVENTS = { hit: "命中", basic: "普攻命中", crit: "暴擊", cast: "施放技能", kill: "擊殺", hurt: "受到傷害", dodge: "迴避", quake: "成員卡在身旁引發震擊" };
const WHEN = { burning: "燃燒中的敵人", bossUndead: "首領或不死系" };
export function whenText(on) {
  const events = [on.e].flat(), name = events.map(e => EVENTS[e]).join("或");
  switch (events[0]) {
    case "start": return "每場開始時，";
    case "tick": return `每 ${on.every} 秒，`;
    case "still": return `站定 ${on.secs} 秒時，`;
    case "unhurt": return `${on.secs} 秒沒有受到傷害時，`;
    case "move": return `連續移動 ${on.secs} 秒時，`;
    case "step": return `每移動 ${on.dist} 距離，`;
    case "low": return `HP 低於 ${pct(on.hp)} 時，`;
    case "fatal": return "受到致命傷害時保留 1 HP，並";
    case "store": return `受到傷害的 ${pct(on.absorb)} 會存起來，存滿最大 HP 的 ${pct(on.cap)} 時，`;
  }
  let text = name;
  if (on.when === "lowHp") text = `HP 低於 ${pct(on.hp)} 時${name}`;
  else if (on.when) text = `${name}${WHEN[on.when]}`;
  if (on.elite) text = `${name}菁英或首領`;
  if (on.points) return `擊殺累積狂氣（菁英與首領 ${on.eliteWorth} 點、其他 1 點），滿 ${on.points} 點時，`;
  if (on.full) return `疊滿 ${on.full} 層後${text}時，`;
  if (on.dodgeNow) return `迴避時，或每命中 ${on.n} 次，`;
  if (on.stack) return `對同一個敵人${text} ${on.stack} 次時，`;
  if (on.n) return `每${text} ${on.n} 次，`;
  if (on.chance) return `${text}時有 ${pct(on.chance)} 機率`;
  return `${text}時，`;
}

export function partText(part) {
  if (part.stat) return statText(part.stat).join("、");
  if (part.exec) return `擊中 HP 低於 ${pct(part.exec)} 的一般及菁英怪物時直接擊倒`;
  if (part.echo) return `每次命中追加該次傷害的 ${pct(part.echo)}${linked(part)}`;
  if (part.if) {
    const gain = [part.dmg && `傷害 ${sign(part.dmg)}${pct(part.dmg)}`, part.taken && `受到的傷害 ${sign(part.taken)}${pct(part.taken)}`].filter(Boolean).join("、");
    switch (part.if) {
      case "always": return gain;
      case "low": return `HP 低於 ${pct(part.hp)} 時${gain}`;
      case "high": return `HP 高於 ${pct(part.hp)} 時${gain}`;
      case "missing": return `HP 每少 10%，${gain}（最多 +${pct(part.max)}）`;
      case "far": return `與敵人的距離每 45，${gain}（最多 +${pct(part.max)}）`;
      case "time": return `戰鬥每經過 ${part.every} 秒，${gain}（最多 +${pct(part.max)}）`;
      case "burning": return `對燃燒中的敵人${gain}`;
      case "still": return `${part.secs ? `站定 ${part.secs} 秒後` : "站定時"}${gain}`;
      case "reap": return `對 HP 低於 ${pct(part.hp)} 的敵人傷害 +${pct(part.dmg)}（首領 +${pct(part.boss)}）`;
      case "element": return part.of === "pair" ? `受到這兩區對應屬性怪物的傷害 -${pct(part.taken)}` : `受到${part.of.map(e => ELEMENTS[e]).join("、")}屬性怪物的傷害 -${pct(part.taken)}`;
      case "ground": return `受到地面與陷阱的傷害 -${pct(part.taken)}`;
      case "bigHit": return `單次傷害達最大 HP ${pct(part.hp)} 時，該次傷害 -${pct(part.taken)}`;
    }
  }
  if (part.mod) switch (part.mod) {
    case "power": return `${part.pairs ? "湊齊的強化版卡片" : "成員卡"}的特殊能力傷害 ×${part.x}`;
    case "again": return `成員卡的特殊能力有 ${pct(part.chance)} 機率再打一次${part.x < 1 ? `（${pct(part.x)} 傷害）` : ""}`;
    case "chance": return `蟻群與兵蟻隊的觸發機率 ×${part.x}`;
    case "count": return "【化身】累積速度 +50%";
    case "cost": return part.x ? "成員卡的代價減半" : "成員卡的代價全部取消";
    case "summon": return `特殊能力的召喚物與區域上限 +${part.add}`;
    case "upgrade": return part.parts.map(partText).join("；");
  }
  if (part.on) {
    const cd = part.on.cd ? `（冷卻 ${part.on.cd} 秒）` : "";
    return `${whenText(part.on)}${part.do.map(actText).join("，並")}${cd}`;
  }
  throw Error(`未知的規則：${JSON.stringify(part)}`);
}
// 代價用「代價：」開頭；沒有代價的規則直接描述。
export const partsText = parts => parts.map(part => ((part.cost ? "代價：" : "") + partText(part))
  .replace(/(\p{Script=Han})(?=[A-Z0-9])/gu, "$1 ").replace(/(\d)(?=內)/g, "$1 "));
