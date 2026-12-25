// 天賦樹：全部職業的技能與被動天賦連成一張圖，各職業從自己的起點沿路點出去；三轉職業另有專屬的昇華。
// 不碰畫面、不匯入主程式，單元測試可以直接載入。
//
// 存在角色的 skillTree = { v, nodes: [節點 id…], paths: { 技能: "a" | "b" }, asc: [每條昇華路點到第幾格], main, cards: { 星位 id: 卡片 }, start }。
// 沒有 nodes 表示還沒自己點過，照推薦路線自動配點。每次讀取都重新檢查點數與連線，舊存檔、竄改或改版刪掉的節點會自動退點。
// 舊制的 talents、thirdJob.talents、starChart 都留在存檔裡不動，PVP 配置與公會戰仍照舊制。
export const LEVEL_POINTS = 45, BOSS_POINTS = 15, MAX_POINTS = LEVEL_POINTS + BOSS_POINTS, ASCEND_POINTS = 8, ARM_STEPS = 4, KEYSTONE_LIMIT = 2, SOCKET_LIMIT = 2;
export const THIRD_CAP = 70;

/** 依戰鬥風格排一圈，相鄰的職業路線最近；超級初心者在正中央。region 是沒有專屬小點的職業借用哪一系。 */
export const LINES = Object.freeze([
  { id: "swordsman", zh: "劍士", en: "Swordsman", color: "#e0654c", region: "swordsman" },
  { id: "taekwon", zh: "跆拳", en: "Taekwon", color: "#e08a4c", region: "swordsman" },
  { id: "acolyte", zh: "服事", en: "Acolyte", color: "#e8c25a", region: "acolyte" },
  { id: "mage", zh: "魔法師", en: "Mage", color: "#6b98f5", region: "mage" },
  { id: "ninja", zh: "忍者", en: "Ninja", color: "#8484ee", region: "thief" },
  { id: "thief", zh: "盜賊", en: "Thief", color: "#b37dea", region: "thief" },
  { id: "archer", zh: "弓箭手", en: "Archer", color: "#58b574", region: "archer" },
  { id: "gunslinger", zh: "神槍手", en: "Gunslinger", color: "#8fbe5e", region: "archer" },
  { id: "merchant", zh: "商人", en: "Merchant", color: "#c98a4a", region: "merchant" },
]);
export const CENTRE = Object.freeze({ id: "novice", zh: "超級初心者", en: "Super Novice", color: "#e6e9f5", region: "acolyte" });
export const lineOf = id => LINES.find(line => line.id === id) ?? CENTRE;

/** 小點：[來源, 作用, 每單位, 最多幾單位]。a1～a5 往第一個基石，b1～b5 往第二個。 */
const SMALL = {
  swordsman: { a: [["refine", "hp", .005, 10], ["armorRefine", "guard", .0005, 40], ["refine", "mainDmg", .004, 10], ["level", "hp", .005, 9], ["stars", "mainDmg", .0005, 60]],
    b: [["armorRefine", "armor", .05, 40], ["cards", "hp", .003, 20], ["armorRefine", "mainDmg", .0008, 40], ["sets", "guard", .005, 4], ["armorRefine", "dmg", .0005, 40]] },
  acolyte: { a: [["level", "heal", .01, 9], ["cards", "hp", .003, 20], ["armorRefine", "mainDmg", .0008, 40], ["stars", "heal", .001, 60], ["sets", "dmg", .005, 4]],
    b: [["armorRefine", "guard", .0005, 40], ["level", "mainDmg", .003, 9], ["cards", "mainArea", .002, 20], ["stars", "hp", .001, 60], ["skill", "mainDmg", .005, 8]] },
  mage: { a: [["refine", "mainArea", .004, 10], ["skill", "mainDmg", .005, 8], ["cards", "mainDmg", .0015, 20], ["level", "mainCd", .003, 9], ["refine", "mainDmg", .004, 10]],
    b: [["level", "cast", .01, 9], ["bans", "mainDmg", .004, 10], ["stars", "mainCd", .0005, 60], ["sets", "mainArea", .01, 4], ["skill", "mainDmg", .005, 8]] },
  thief: { a: [["refine", "critDmg", .008, 10], ["level", "crit", .002, 9], ["cards", "mainDmg", .0015, 20], ["stars", "critDmg", .0015, 60], ["rare", "crit", .005, 5]],
    b: [["level", "flee", .002, 9], ["refine", "dot", .008, 10], ["bans", "mainDmg", .004, 10], ["cards", "dot", .004, 20], ["stars", "mainDmg", .0005, 60]] },
  archer: { a: [["refine", "mainDmg", .004, 10], ["level", "speed", .003, 9], ["stars", "mainArea", .0007, 60], ["cards", "crit", .001, 20], ["skill", "mainDmg", .005, 8]],
    b: [["level", "mainCd", .003, 9], ["sets", "speed", .01, 4], ["bans", "mainCd", .004, 10], ["cards", "mainDmg", .0015, 20], ["stars", "flee", .0003, 60]] },
  merchant: { a: [["refine", "mainDmg", .004, 10], ["armorRefine", "hp", .001, 40], ["stars", "mainDmg", .0005, 60], ["rare", "dmg", .006, 5], ["refine", "mainArea", .004, 10]],
    b: [["cards", "discovery", .004, 20], ["sets", "mainCd", .01, 4], ["bans", "mainDmg", .004, 10], ["level", "hp", .005, 9], ["rare", "mainDmg", .008, 5]] },
};
/** 起點：自己的免費，走到別的起點要花 1 點。 */
const STARTS = { swordsman: ["hp", .05], acolyte: ["heal", .08], mage: ["cast", .06], thief: ["crit", .02], archer: ["speed", .03], merchant: ["discovery", .05],
  taekwon: ["speed", .03], ninja: ["flee", .02], gunslinger: ["crit", .02], novice: ["dmg", .03] };

/** 大點放在二轉與進階之間的路上（job）、相鄰兩系之間的環上（ring），以及只有一條路的忍者與神槍手（fork）。內容在 effects.js。 */
const JOB_BIG = {
  knight: ["sweep", "橫掃千軍", "Sweeping Force"], crusader: ["unbent", "不屈", "Unbent"], priest: ["grace", "祝禱", "Grace"], monk: ["leech", "恩惠", "Mercy"],
  wizard: ["resonance", "共鳴", "Resonance"], sage: ["chain", "連鎖", "Chain Reaction"], assassin: ["bleed", "放血", "Bloodletting"], rogue: ["weakness", "看破弱點", "Weak Point"],
  hunter: ["piercing", "貫通", "Piercing"], bard: ["mark", "獵人印記", "Hunter's Mark"], blacksmith: ["craft", "精工", "Craftsmanship"], alchemist: ["ally", "得力夥伴", "Good Company"],
  star_gladiator: ["revenge", "以牙還牙", "Retaliation"], soul_linker: ["healthy", "充盈", "Fullness"], ninja: ["execute", "處決", "Execution"], gunslinger: ["auto", "順手一擊", "Free Shot"],
};
const RING_BIG = [["refresh", "乘勝追擊", "Momentum"], ["field", "聖域", "Hallowed Ground"], ["empower", "蓄能", "Charge"], ["quicken", "速詠", "Quickened Chant"], ["ambush", "致命一刺", "Deadly Thrust"],
  null, ["farShot", "遠射", "Long Shot"], ["focus", "專精一業", "Specialist"], ["fortune", "生財有道", "Fortune"]];
/** 最外圈的基石：強，但有代價。 */
const KEYSTONES = {
  knight: ["lastStand", "背水一戰", "Last Stand"], crusader: ["bulwark", "以守為攻", "Bulwark"], priest: ["overflow", "聖光滿溢", "Overflowing Light"], monk: ["trance", "入定", "Trance"],
  wizard: ["attuned", "專一元素", "Single Element"], sage: ["twin", "雙重詠唱", "Twin Cast"], assassin: ["allIn", "一擊必殺", "One Shot"], rogue: ["venom", "劇毒之身", "Venomous Body"],
  hunter: ["sniper", "狙擊距離", "Sniper"], bard: ["encore", "安可", "Encore"], blacksmith: ["masterpiece", "神兵", "Masterpiece"], alchemist: ["handOver", "交給夥伴", "Hand Over"],
  star_gladiator: ["heavens", "日月星辰", "Sun, Moon and Stars"], soul_linker: ["unbound", "靈魂出竅", "Unbound Soul"], ninja: ["shadow", "如影隨形", "Living Shadow"], gunslinger: ["barrage", "火力全開", "Full Barrage"],
};

// ───── 圖 ─────
const at = (r, degrees) => { const a = (degrees - 90) * Math.PI / 180; return [Math.cos(a) * r, Math.sin(a) * r]; };
const isBasic = id => id === "basic" || id.startsWith("elem:");
/** 會讓角色變弱或改掉招數打法的被動不放進小點，免得順路點到（代價換威力交給基石）。 */
export const COSTLY = new Set(["swordsman.1.berserk", "mage.1.slow", "merchant.0.zeny_self"]);
/** 技能專屬的天賦跟著技能走；其餘（含普通攻擊與屬性）是路上的被動。 */
export const isPassive = talent => !COSTLY.has(talent.id) && !talent.path && !talent.learn && !talent.advanced && (!talent.mod || isBasic(talent.mod.skill));

/** rows：[{ line, job, tier, name, skills }]；talents：一、二轉的天賦節點。回傳 { nodes, edges, links, labels, byTalent }。 */
export function buildTree(rows, talents) {
  const nodes = new Map(), edges = [], links = new Map(), labels = [], used = {}, open = new Map();
  const add = (id, type, [x, y], more = {}) => { nodes.set(id, { id, type, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, ...more }); links.set(id, []); return id; };
  const join = (a, b) => { edges.push([a, b]); links.get(a).push(b); links.get(b).push(a); };
  const place = id => { const n = nodes.get(id); return [n.x, n.y]; };
  const generic = region => {
    const list = [...SMALL[region].a, ...SMALL[region].b], i = used[region] = (used[region] ?? -1) + 1, [src, to, per, cap] = list[i % list.length];
    return { src, to, per, cap };
  };
  /** 小點先佔位，key 是哪個職業的被動要放進來；沒有被動可放的補一般小點。 */
  const small = (id, spot, line, key, leaf = false) => { add(id, "small", spot, { line: line.id, leaf }); if (key) { if (!open.has(key)) open.set(key, []); open.get(key).push(id); } else Object.assign(nodes.get(id), generic(line.region)); return id; };
  const road = (a, b, n, line, key) => {
    let last = a; const [p, q] = [place(a), place(b)];
    for (let i = 1; i <= n; i++) { const t = i / (n + 1); const id = small(`${a}>${b}.${i}`, [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], line, key); join(last, id); last = id; }
    join(last, b);
  };
  /** 一圈技能：入口朝中心、出口朝外，每招內側再掛一個小點。 */
  const wheel = (key, r, degrees, row, line, passives) => {
    const m = row.skills.length + 2, R = m > 9 ? 138 : m > 8 ? 122 : 108, c = at(r, degrees), half = Math.floor(m / 2), ring = [];
    for (let i = 0; i < m; i++) {
      const [ux, uy] = at(1, degrees + 180 + i / m * 360), spot = [c[0] + ux * R, c[1] + uy * R], skill = i === 0 || i === half ? null : row.skills[i < half ? i - 1 : i - 2];
      if (!skill) { ring.push(small(`${key}.${i ? "out" : "in"}`, spot, line, passives)); continue; }
      ring.push(add(skill, "skill", spot, { skill, line: line.id, job: row.job, tier: row.tier }));
      join(skill, small(`${skill}+`, [c[0] + ux * (R - 50), c[1] + uy * (R - 50)], line, passives, true));
    }
    ring.forEach((id, i) => join(id, ring[(i + 1) % m]));
    labels.push({ x: c[0], y: c[1], name: row.name.split("／")[0], color: line.color, job: row.job, tier: row.tier });
    return [`${key}.in`, `${key}.out`];
  };
  const big = (id, spot, [effect, zh, en], line, type = "big") => add(id, type, spot, { effect, zh, en, line: line.id });
  const row = (job, tier) => rows.find(r => r.job === job && r.tier === tier), start = (line, spot) => add(`${line.id}.s`, "start", spot, { line: line.id, zh: line.zh, en: line.en, to: STARTS[line.id][0], value: STARTS[line.id][1] });

  start(CENTRE, [0, 0]);
  (row("novice", 4)?.skills ?? []).forEach((id, i) => { add(id, "skill", at(150, 100 + i * 160), { skill: id, line: "novice", job: "novice", tier: 4 }); join("novice.s", id); });
  LINES.forEach((line, i) => {
    const degrees = i * 40, base = row(line.id, 1), jobs = [...new Set(rows.filter(r => r.line === line.id && r.tier === 2).map(r => r.job))];
    start(line, at(330, degrees)); road("novice.s", `${line.id}.s`, 2, line);
    if (!base) return;
    const [a, b] = wheel(`${line.id}.1`, 545, degrees, base, line, line.id);
    join(`${line.id}.s`, a); small(`${line.id}.x`, at(740, degrees), line, line.id); join(b, `${line.id}.x`);
    if (jobs.length) jobs.forEach((job, j) => {
      const side = degrees + (j ? 10 : -10); let last = `${line.id}.x`;
      for (const [tier, r] of [[2, 965], [3, 1300], [4, 1620]]) {
        const own = row(job, tier); if (!own) continue;
        const [p, q] = wheel(`${job}.${tier}`, r, side, own, line, tier < 4 ? job : null);
        if (tier === 2) road(last, p, 1, line, job); else if (tier === 3 || !row(job, 3)) { big(`${job}.n`, at(tier === 3 ? 1132 : 1200, side), JOB_BIG[job], line); join(last, `${job}.n`); road(`${job}.n`, p, tier === 3 ? 0 : 2, line); } else road(last, p, 0, line);
        last = q;
      }
      big(`${job}.k`, at(1805, side), KEYSTONES[job], line, "keystone"); join(last, `${job}.k`);
    }); else {
      const own = row(line.id, 4); if (!own) return;
      big(`${line.id}.n`, at(905, degrees - 6), JOB_BIG[line.id], line); small(`${line.id}.m`, at(905, degrees + 6), line, line.id); small(`${line.id}.y`, at(1040, degrees), line, line.id);
      for (const via of ["n", "m"]) { join(`${line.id}.x`, `${line.id}.${via}`); join(`${line.id}.${via}`, `${line.id}.y`); }
      const [p, q] = wheel(`${line.id}.4`, 1230, degrees, own, line, null);
      join(`${line.id}.y`, p); big(`${line.id}.k`, at(1420, degrees), KEYSTONES[line.id], line, "keystone"); join(q, `${line.id}.k`);
    }
  });
  LINES.forEach((line, i) => {
    const next = LINES[(i + 1) % LINES.length], degrees = i * 40, a = `${line.id}.x`, b = `${next.id}.x`;
    if (!nodes.has(a) || !nodes.has(b)) return;
    const mid = `ring${i}`, spot = at(740, degrees + 20), arc = (from, to, d0, name, owner) => { let last = from; for (const n of [1, 2]) { const id = small(`${name}.${n}`, at(740, d0 + 20 * n / 3), owner); join(last, id); last = id; } join(last, to); };
    if (RING_BIG[i]) big(mid, spot, RING_BIG[i], line); else small(mid, spot, line);
    arc(a, mid, degrees, `${mid}a`, line); arc(mid, b, degrees + 20, `${mid}b`, next);
    add(`card${i}`, "socket", at(835, degrees + 20), { line: line.id }); join(mid, `card${i}`);
  });

  // 被動天賦分到自己職業的小點：不挑武器的放主幹，挑武器的放內側；位置不夠就幾個併成一點。
  for (const [job, spots] of open) {
    const list = talents.filter(t => t.job === job && isPassive(t)).sort((a, b) => (a.weapons || a.needsShield ? 1 : 0) - (b.weapons || b.needsShield ? 1 : 0) || a.row - b.row || a.branch - b.branch);
    const order = [...spots].sort((a, b) => nodes.get(a).leaf - nodes.get(b).leaf), size = list.length / order.length;
    order.forEach((id, i) => {
      const own = size <= 1 ? list.slice(i, i + 1) : list.slice(Math.round(i * size), Math.round((i + 1) * size));
      Object.assign(nodes.get(id), own.length ? { talents: own.map(t => t.id) } : generic(lineOf(nodes.get(id).line).region));
    });
  }
  for (const node of nodes.values()) Object.freeze(node);
  // 技能專屬天賦：{ 技能: { all: [一轉的強化與進階精通], a: [...], b: [...] } }
  const mastery = {};
  for (const t of talents) {
    const id = t.path ? t.path.slice(0, -2) : t.mod && !isBasic(t.mod.skill) ? t.mod.skill : null;
    if (id) (mastery[id] ??= { all: [], a: [], b: [] })[t.path ? t.path.at(-1) : "all"].push(t.id);
  }
  return { nodes, edges, links, labels, mastery };
}

// ───── 角色狀態 ─────

/** 主程式提供的規則：chain(job) 是一轉到目前職業；bosses 是給點數的主王；source() 是 { rows, talents, thirds, ready }；allowed(character, 技能) 是能不能點這一階。 */
const rules = { chain: job => [job], rank: () => 1, bosses: [], advanced: () => false, awakens: () => false, openAll: () => false, enabled: () => true, source: () => ({ rows: [], talents: [], thirds: new Map(), ready: false }), talent: () => null, allowed: () => true };
let tree = null, thirds = new Map(), plansMade = new Map(), seen = new WeakMap();
export const configure = own => { Object.assign(rules, own); tree = null; plansMade = new Map(); seen = new WeakMap(); };
/** 三轉資料載入完才有完整的樹；之前先用暫時的，不快取。 */
export function graph() {
  if (tree) return tree;
  const source = rules.source(), made = buildTree(source.rows, source.talents);
  thirds = source.thirds;
  if (source.ready) tree = made;
  return made;
}
export const nodeOf = id => graph().nodes.get(id);
export const neighbours = id => graph().links.get(id) ?? [];

export const picksStart = character => character.thirdJob?.id === "super_novice";
/** 起點：免費擁有。超級初心者從正中央出發，也可以改選一系。 */
export function startOf(character) {
  const root = rules.chain(character.job)[0], chosen = character.skillTree?.start;
  if (picksStart(character)) return `${LINES.some(l => l.id === chosen) ? chosen : "novice"}.s`;
  return LINES.some(l => l.id === root) ? `${root}.s` : null;
}

const whole = value => Math.max(0, Math.floor(Number(value)) || 0);
/** 職業等級照「目前累積／這條職業路線的總等級」換算；主王每兩種給 1 點。 */
export function earnedPoints(character) {
  const chain = rules.chain(character.job), second = chain.length > 1 || rules.rank(character.job) > 1, standard = !["taekwon", "ninja", "gunslinger"].includes(chain[0]);
  const top = standard || rules.advanced(character) || rules.awakens(character) ? 100 : 50, before = standard || second ? 50 : 0;
  const done = (second ? Math.min(50, whole(character.standalonePromotion?.baseJobLevel ?? 50)) : 0)
    + Math.min(second || !standard ? top : 50, whole(character.jobLevel)) + Math.min(THIRD_CAP, whole(character.thirdJob?.level));
  const fromLevel = Math.min(LEVEL_POINTS, Math.floor(LEVEL_POINTS * done / (before + top + THIRD_CAP) + 1e-9));
  const beaten = new Set(character.mvpsDefeated ?? []), met = rules.bosses.filter(id => beaten.has(id)).length;
  const fromBoss = rules.bosses.length ? Math.min(BOSS_POINTS, Math.floor(BOSS_POINTS * met / rules.bosses.length + 1e-9)) : 0;
  return { fromLevel, fromBoss, total: rules.openAll() ? MAX_POINTS : fromLevel + fromBoss };
}

const isType = (id, type) => nodeOf(id).type === type;
const count = (nodes, type) => [...nodes].filter(id => isType(id, type)).length;
const room = (owned, id) => !(isType(id, "keystone") && count(owned, "keystone") >= KEYSTONE_LIMIT) && !(isType(id, "socket") && count(owned, "socket") >= SOCKET_LIMIT);
const passable = (character, id) => { const { skill } = nodeOf(id); return !skill || rules.allowed(character, skill); };

/** 只留下從起點連得到、點數夠、沒超過上限的節點。 */
function clean(character, start, saved, points) {
  const owned = new Set([start]), want = [...new Set(Array.isArray(saved) ? saved : [])].filter(id => typeof id === "string" && nodeOf(id) && id !== start && passable(character, id));
  for (let moved = true; moved && owned.size - 1 < points;) {
    moved = false;
    for (const id of want) {
      if (owned.size - 1 >= points) break;
      if (owned.has(id) || !neighbours(id).some(n => owned.has(n)) || !room(owned, id)) continue;
      owned.add(id);
      moved = true;
    }
  }
  return owned;
}

/** 昇華：每條路四格，小點、學會兩招、小點、兩招的另一種精通也生效（終極天賦除外）。沒有三轉回傳 null。 */
export function ascendancy(character) {
  graph();
  const third = character.thirdJob, def = third && thirds.get(third.id);
  if (!def || character.pvpWeapon || character.warTalentIds) return null;
  const earned = rules.openAll() ? ASCEND_POINTS : Math.min(ASCEND_POINTS, Math.floor(ASCEND_POINTS * whole(third.level) / THIRD_CAP + 1e-9));
  const total = Math.min(earned, def.branches.length * ARM_STEPS), saved = character.skillTree?.asc, arms = def.branches.map(() => 0);
  let left = total;
  const wish = Array.isArray(saved) ? saved : def.branches.map((_, i) => i < 2 ? ARM_STEPS : 0);
  arms.forEach((_, i) => { arms[i] = Math.min(left, ARM_STEPS, whole(wish[i])); left -= arms[i]; });
  return { def, arms, total, left };
}
const PASSIVE_STEPS = [["p0", "p1", "p2"], ["p3", "p4", "p5"], ["p6", "p7", "p8"], []];
/** 某條路第 step 格（0 起算）給什麼。 */
export function armStep(def, arm, step) {
  const { nodes, skills } = def.branches[arm];
  return { passives: nodes.filter(n => PASSIVE_STEPS[step].includes(n.key)), skills: step % 2 ? skills : [], notable: step % 2 === 1, both: step === 3 };
}
export function setArm(character, arm, level) {
  const state = ascendancy(character);
  if (!state || !(arm in state.arms) || level < 0 || level > ARM_STEPS || level - state.arms[arm] > state.left) return false;
  const arms = [...state.arms]; arms[arm] = level;
  return edit(character, { asc: arms });
}

/** 目前的天賦樹；公會戰、對戰配置與查看別人不使用，回傳 null。 */
export function starState(character) {
  if (!rules.enabled() || !character || character.pvpWeapon || character.warTalentIds || character.id === "inspect") return null;
  const start = startOf(character);
  if (!start || !nodeOf(start)) return null;
  const saved = character.skillTree && typeof character.skillTree === "object" ? character.skillTree : {};
  const points = earnedPoints(character), key = JSON.stringify([saved, start, points, character.job, character.advancedJob, character.thirdJob?.id, character.thirdJob?.level, !!tree]);
  const known = seen.get(character);
  if (known?.key === key) return known.state;
  const auto = !Array.isArray(saved.nodes), owned = clean(character, start, auto ? autoNodes(character, start, points.total) : saved.nodes, points.total), spent = owned.size - 1;
  const cards = Object.fromEntries(Object.entries(saved.cards && typeof saved.cards === "object" ? saved.cards : {})
    .filter(([id, card]) => owned.has(id) && isType(id, "socket") && Number.isFinite(card)));
  const paths = Object.fromEntries(Object.entries(saved.paths && typeof saved.paths === "object" ? saved.paths : {}).filter(([, side]) => side === "a" || side === "b"));
  const main = typeof saved.main === "string" ? saved.main : typeof character.starChart?.main === "string" ? character.starChart.main : null;
  const state = { start, owned, spent, points, left: points.total - spent, cards, paths, auto, main };
  if (tree) seen.set(character, { key, state });
  return state;
}

function edit(character, change) {
  const state = starState(character);
  if (!state) return false;
  const nodes = [...state.owned].filter(id => id !== state.start), asc = ascendancy(character)?.arms ?? character.skillTree?.asc;
  character.skillTree = { ...character.skillTree, v: 1, nodes, ...(asc ? { asc } : {}), ...change };
  return true;
}

/** 走到這一點還要經過哪些點（含自己），走不到回傳 null。基石與星位只當終點。 */
export function route(character, state, target) {
  if (!nodeOf(target) || state.owned.has(target) || !passable(character, target)) return null;
  const from = new Map([...state.owned].map(id => [id, null])), queue = [...state.owned];
  for (const id of queue) for (const next of neighbours(id)) {
    if (from.has(next) || next !== target && (isType(next, "socket") || isType(next, "keystone") || !passable(character, next))) continue;
    from.set(next, id);
    if (next === target) {
      const path = [];
      for (let step = target; !state.owned.has(step); step = from.get(step)) path.unshift(step);
      return path;
    }
    queue.push(next);
  }
  return null;
}
/** 不能點的原因：null 表示可以。 */
export function blocked(character, state, target) {
  if (state.owned.has(target)) return "owned";
  const path = route(character, state, target);
  if (!path) return "tier";
  if (!room(state.owned, target)) return isType(target, "keystone") ? "keystones" : "sockets";
  return path.length > state.left ? "points" : null;
}
export function take(character, target) {
  const state = starState(character);
  if (!state || blocked(character, state, target)) return false;
  return edit(character, { nodes: [...state.owned, ...route(character, state, target)].filter(id => id !== state.start) });
}
/** 退掉這一點時會一起退掉的節點（含自己）。起點不能退。 */
export function dropped(state, target) {
  if (!state.owned.has(target) || target === state.start) return [];
  const kept = new Set([state.start]), queue = [state.start];
  for (const id of queue) for (const next of neighbours(id)) if (next !== target && state.owned.has(next) && !kept.has(next)) { kept.add(next); queue.push(next); }
  return [...state.owned].filter(id => !kept.has(id));
}
export function drop(character, target) {
  const state = starState(character), gone = state ? dropped(state, target) : [];
  return !!gone.length && edit(character, { nodes: [...state.owned].filter(id => id !== state.start && !gone.includes(id)) });
}
export const reset = character => edit(character, { nodes: [] });
export const restore = (character, nodes) => edit(character, { nodes });
export const setMain = (character, main) => edit(character, { main });
export const setPath = (character, skill, side) => edit(character, { paths: { ...starState(character)?.paths, [skill]: side } });
export function setStart(character, line) {
  if (!picksStart(character) || line !== "novice" && !LINES.some(l => l.id === line)) return false;
  character.skillTree = { ...character.skillTree, v: 1, start: line, nodes: [] };
  return true;
}
export function setCard(character, node, card) {
  const state = starState(character);
  if (!state?.owned.has(node) || !isType(node, "socket")) return false;
  const cards = { ...state.cards };
  if (card == null) delete cards[node]; else cards[node] = card;
  return edit(character, { cards });
}

// ───── 給戰鬥用 ─────

/** 點亮的技能（含昇華教的）。 */
export function litSkills(character) {
  const state = starState(character);
  if (!state) return [];
  const asc = ascendancy(character), own = asc ? asc.arms.flatMap((n, i) => n >= 2 ? asc.def.branches[i].skills.map(s => s.id) : []) : [];
  return [...new Set([...[...state.owned].map(id => nodeOf(id).skill).filter(Boolean), ...own])];
}
/** 一點就拿到整個被動，所以等級比舊制慢慢點滿的低；昇華是自己職業專屬，給得多一點。 */
export const isInfusion = id => /_infusion$/.test(id);
export const passiveRank = talent => Math.max(1, Math.round(talent.maxRank * .2));
export const ascendRank = node => Math.max(1, Math.round(node.maxRank * .4));
/** 換成原本的天賦表：{ talents, third }，數值是等級；天賦樹沒開回傳 null。 */
export function talentsOf(character) {
  const state = starState(character);
  if (!state) return null;
  const { mastery } = graph(), talents = {}, third = {}, full = id => rules.talent(id)?.maxRank ?? 0;
  const asc = ascendancy(character), both = new Set();
  if (asc) asc.arms.forEach((n, arm) => { for (let step = 0; step < n; step++) { const row = armStep(asc.def, arm, step); for (const p of row.passives) third[p.id] = ascendRank(p); if (row.both) for (const s of row.skills) both.add(s.id); } });
  // 三種附加疊在一起時普通攻擊會多出十倍傷害，所以同時只有一種生效：最後點的那一種。
  const infusion = [...state.owned].flatMap(id => nodeOf(id).talents ?? []).filter(isInfusion).pop();
  for (const id of state.owned) for (const t of nodeOf(id).talents ?? []) { const talent = rules.talent(t); if (talent && (!isInfusion(t) || t === infusion)) talents[t] = passiveRank(talent); }
  for (const skill of litSkills(character)) {
    const side = state.paths[skill] ?? "b", own = mastery[skill];
    if (own) for (const t of [...own.all, ...own[side]]) talents[t] = full(t);
    for (const def of thirds.values()) for (const n of def.nodes) if (n.skill?.id === skill && n.path && (n.path[2] === side || both.has(skill) && !n.key.endsWith("f"))) third[n.id] = n.maxRank;
  }
  return { talents, third };
}

// ───── 推薦路線 ─────
const spare = (character, id) => { const n = nodeOf(id); return n.type === "socket" || n.type === "keystone" || !passable(character, id); };
/** 依目標順序走，剩下的點先補身邊的大點與被動，再補技能。 */
function follow(character, start, targets, total, keystone = null) {
  const state = { start, owned: new Set([start]), left: total };
  const walk = path => { if (!path || path.length > state.left) return false; for (const id of path) state.owned.add(id); state.left -= path.length; return true; };
  for (const target of targets) {
    const path = route(character, state, target);
    if (path && !walk(path)) { walk(path.slice(0, state.left)); break; }
  }
  const lines = new Set([...state.owned].map(id => nodeOf(id).line)), worth = id => { const n = nodeOf(id); return (n.type === "big" ? 6 : n.talents ? 2 + n.talents.length : n.type === "skill" ? 2 : 1) + (lines.has(n.line) ? 1 : 0); };
  while (state.left > 0) {
    let best = null, score = -1;
    for (const id of state.owned) for (const next of neighbours(id)) if (!state.owned.has(next) && (next === keystone || !spare(character, next)) && worth(next) > score) { best = next; score = worth(next); }
    if (!best) break;
    state.owned.add(best); state.left--;
  }
  return [...state.owned].filter(id => id !== start);
}
/** 推薦路線：深入本職到基石、本職與隔壁分支並重、往左右兩系拿大點。 */
export function plans(character) {
  const start = startOf(character);
  if (!start) return [];
  const { nodes } = graph(), root = nodeOf(start).line, chain = rules.chain(character.job), i = Math.max(0, LINES.findIndex(l => l.id === root)), n = LINES.length;
  const jobs = [...nodes.values()].filter(x => x.type === "keystone" && x.line === LINES[i].id).map(x => x.id.slice(0, -2)), own = jobs.includes(chain.at(-1)) ? chain.at(-1) : jobs[0], other = jobs.find(j => j !== own);
  const spine = [`${LINES[i].id}.x`, `${own}.2.out`, `${own}.n`, `${own}.3.out`].filter(id => nodes.has(id)), left = `ring${(i + n - 1) % n}`, right = `ring${i}`;
  return [
    { id: "steady", zh: "本職穩定", en: "Steady", noteZh: "本職技能與被動為主，沒有代價", noteEn: "Your own class, no drawbacks", targets: [...spine, right, left] },
    { id: "deep", zh: "深入基石", en: "Keystone", noteZh: "走到本職最外圈的基石，威力高但有代價", noteEn: "All the way to your keystone: strong, with a cost", targets: [...spine, `${own}.k`], keystone: `${own}.k` },
    { id: "wide", zh: "左右逢源", en: "Neighbours", noteZh: "拿兩側環上的大點，再補另一條分支", noteEn: "Both ring majors, then your other branch", targets: [`${LINES[i].id}.x`, right, left, ...(other ? [`${other}.2.out`] : []), ...spine.slice(1)] },
  ];
}
const planNodes = (character, plan, start, total) => follow(character, start, plan.targets, total, plan.keystone);
function autoNodes(character, start, total) {
  const reach = [...graph().nodes.values()].filter(n => n.type === "skill" && passable(character, n.id)).length, key = [start, character.job, total, reach].join("|");
  if (!plansMade.has(key) || !tree) plansMade.set(key, planNodes(character, plans(character)[0], start, total));
  return plansMade.get(key);
}
export function applyPlan(character, id) {
  const state = starState(character), plan = state && plans(character).find(p => p.id === id);
  return !!plan && edit(character, { nodes: planNodes(character, plan, state.start, state.points.total) });
}
