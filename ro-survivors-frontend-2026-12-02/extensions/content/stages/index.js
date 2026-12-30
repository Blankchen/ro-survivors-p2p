// 新關卡與新怪物的共用安裝程式。說明見 README.md。
// 章節檔只描述內容；這裡把 data/ 的數值、外觀、地圖接到遊戲既有的資料表。
import { createKit, defaultSkills } from "./kit.js";
import { MOODS } from "./moods.js";
import { announceMonster, defaultDrops } from "./drops.js";
import chapter1 from "./chapter1.js";
import chapter2 from "./chapter2.js";
import chapter3 from "./chapter3.js";
import chapter4 from "./chapter4.js";
import chapter5 from "./chapter5.js";
import endless from "./endless.js";
import { CHAPTERS as LADDER, chapterIndex, powerOf } from "./chapters.js";
import { RETIRED } from "./editions.js";
import { bossForms } from "./boss-forms.js";

const CHAPTERS = [chapter1, chapter2, chapter3, chapter4, chapter5, endless];
// 室內窄道地圖要用逐格掃掠的移動，否則會斜切牆角。
const NARROW = new Set(["pyramid", "c_tower2", "gef_dun01", "lhz_dun01", "lhz_dun01_arena", "gl_knt01", "gl_prison1"]);
const REFERENCE = { hp: 4200, damage: 43, exp: 23 };

const load = async name => {
  const response = await fetch(new URL(`../data/${name}.json`, import.meta.url));
  if (!response.ok) throw Error(`${name}: HTTP ${response.status}`);
  return response.json();
};

// 與深淵之湖、古城監獄相同的節奏；強度差異全部來自 mult／hpMult。
export function stageScript(stage, pool, bosses) {
  const start = Math.max(2, Math.ceil(pool.length / 2)), late = pool.slice(-Math.max(3, Math.ceil(pool.length * .6)));
  const wave = (from, to, list, perSecond, maxAlive) => ({ from, to, pool: list, perSecond, maxAlive });
  return {
    map: stage.map, bgm: stage.bgm, runLength: 720, mvpTime: 180, jobCap: 100, jobExp: 4, mobExp: stage.mobExp, syncWaveStats: true,
    start: stage.start,
    waves: [
      wave(0, 90, pool.slice(0, start), 1.5, 66), wave(90, 180, pool.slice(0, start + 1), 2.2, 104),
      wave(180, 360, pool, 3, 150), wave(360, 480, late, 3.9, 205), wave(480, 720, [...late, pool.at(-1)], 4.5, 230),
    ],
    bosses,
    mobCurve: { like: "payon_cave", mult: stage.mult, hpMult: stage.hpMult * (powerOf(stage.id)?.mob ?? 1) },
    ramp: { hp: .104, damage: .3, gems: .25, full: 450, early: { hp: .24, until: 60 } },
    climb: 2.059, hpClimb: 2.091, mobHp: .791, mobAtk: .857, mobDmg: .75, gemExp: 1.38,
    ...(stage.mood && MOODS[stage.mood] ? { mood: MOODS[stage.mood] } : {}), ...(NARROW.has(stage.map) ? { swept: true } : {}),
  };
}

// 純資料組裝，不動遊戲資料表；全部成功才由 install 一次寫入。
export function buildContent({ monsters, maps, aliases, chapters = CHAPTERS, engine }) {
  const text = engine.text, wiki = new Map(monsters.map(m => [m.id, m])), kit = createKit(engine, text);
  const plan = { monsters: {}, traits: {}, skills: {}, scripts: {}, entries: [], variants: {}, drops: {}, patches: [], notes: [] };
  const known = id => plan.monsters[id] ?? engine.monsters[id];
  const named = (target, en, zh, key = "name") => Object.defineProperty(target, key, { get: () => text(en, zh), enumerable: true, configurable: true });
  const authored = {}, sources = new Map(maps.stages.map(s => [s.id, s]));

  function newMonster(m) {
    if (plan.monsters[m.id]) return m.id;
    const { tint, scale, boss, undead, ranged, sprite, level, hp, damage, exp, speed, radius } = m;
    plan.monsters[m.id] = named({ id: m.id, sprite, level, hp, damage, exp, speed, radius,
      ...(tint !== undefined ? { tint } : {}), ...(scale ? { scale } : {}), ...(boss ? { boss } : {}), ...(undead ? { undead } : {}),
      ...(ranged ? { ranged } : {}), ...(boss === "mvp" ? { lootRolls: 2 } : {}),
      ...(boss && !ranged ? { bossMelee: { reach: 40, interval: 1.4, multiplier: .3, impact: .4 } } : {}) }, m.nameEn, m.name);
    plan.traits[m.id] = [m.race, m.element, m.size];
    plan.variants[m.id] = m.id;
    return m.id;
  }
  // 既有怪物放進強度不同的關卡時，用同一張圖另立一個分身，掉落與卡片沿用原怪物。
  function variant(stage, m, base, stats) {
    const id = `${stage}_${m.id}`;
    if (plan.monsters[id]) return id;
    const { name, boss, lootRolls, gearRollChance, labHealTarget, group, aura, phaseSprite, summons, flee, hatch, sprout, ...look } = known(base);
    const grown = stats.boss && !boss ? { scale: (look.scale ?? 1) * 1.6, radius: Math.round(look.radius * 1.6) } : {};
    plan.monsters[id] = named({ ...look, ...grown, ...(m.tint !== undefined ? { tint: m.tint } : {}), id, sprite: look.sprite ?? base, speed: stats.boss ? Math.min(132, Math.max(95, look.speed)) : look.speed,
      ...stats, ...(stats.boss === "mvp" ? { lootRolls: 2 } : {}),
      ...(stats.boss && !look.ranged && !look.bossMelee ? { bossMelee: { reach: 40, interval: 1.4, multiplier: .3, impact: .4 } } : {}) }, m.nameEn, m.name);
    plan.variants[id] = m.id;
    plan.traits[id] = { copy: base };
    return id;
  }
  const own = id => aliases.monsters[id] ?? id;
  const find = id => { const m = wiki.get(id); if (!m) throw Error(`沒有怪物資料：${id}`); return m; };
  function mob(stage, id, stats = REFERENCE) {
    const m = find(id), def = engine.monsters[own(id)];
    if (!def) return m.boss ? variant(stage, m, newMonster(m), stats) : newMonster(m);
    // 新關卡容許差距；補進既有關卡的必須貼著該關平均，才不會改變原本的強度。
    const fresh = stats === REFERENCE, [low, high] = fresh ? [.4, 2.2] : [.95, 1.05];
    // 世界王房間的小怪原本沒有掉落，放進新關卡要另立分身才會有。
    const lootless = fresh && engine.drops && !engine.drops[own(id)]?.length;
    return !lootless && !def.boss && def.hp > stats.hp * low && def.hp < stats.hp * high && !def.hatch ? own(id) : variant(stage, m, own(id), { level: m.level, ...stats });
  }
  function boss(stage, id, stats) {
    const m = find(id), def = engine.monsters[own(id)];
    if (def) return variant(stage, m, own(id), stats);
    return newMonster(m) && plan.monsters[id].hp === stats.hp && plan.monsters[id].boss === stats.boss ? id : variant(stage, m, id, stats);
  }

  for (const chapter of chapters) {
    const lists = chapter.skills?.(kit) ?? {};
    for (const [id, list] of Object.entries(lists)) {
      find(id);
      if (authored[id]) throw Error(`招式重複：${id}`);
      authored[id] = list;
    }
  }
  function giveSkills(id, order, resolve) {
    if (plan.skills[id]) return;
    const m = find(plan.variants[id] ?? id), native = engine.skillsOf[own(m.id)];
    const list = authored[m.id] ?? authored[m.variantOf];
    plan.skills[id] = list ? list.map(([zh, en, cooldown, range, run]) => kit.skill([zh, en, cooldown, range,
      run?.summon ? engine.skills.summon(resolve(run.summon), run.count) : run]))
      : native && !engine.monsters[own(m.id)]?.phaseSprite ? native
      : defaultSkills(kit, { ...m, ...plan.monsters[id] , race: m.race, element: m.element }, order);
  }
  // 招式會叫出來的怪物，圖要先載入。
  function summonsOf(skills) {
    return [...new Set(skills.flatMap(id => plan.skills[id] ?? []).map(skill => engine.summoned(skill.run)).filter(Boolean))];
  }

  for (const chapter of chapters) for (const id of chapter.stages ?? []) {
    const source = sources.get(id);
    if (!source) throw Error(`沒有關卡資料：${id}`);
    const stage = { ...source, ...chapter.tune?.[id] };
    const pool = stage.monsters.map(m => mob(id, m));
    const last = stage.bosses.length - 1, level = Number(stage.levels.split("–").at(-1));
    const bosses = stage.bosses.map((b, i) => ({ t: b.t, id: boss(id, b.id, { level, hp: b.hp, damage: b.damage,
      exp: i === last ? 5200 + 60 * (stage.n - 10) : 1900 + 25 * (stage.n - 10), boss: i === last ? "mvp" : "mini" }) }));
    const summons = (stage.summons ?? []).map(m => mob(id, m));
    bosses.forEach((b, i) => giveSkills(b.id, i, other => mob(id, other)));
    const script = { ...stageScript(stage, pool, bosses), ...stage.script };
    script.areas ??= [named({ x0: 0, y0: 0, x1: stage.size[0], y1: stage.size[1] }, stage.nameEn, stage.name)];
    const extra = [...new Set([...summons, ...summonsOf(bosses.map(b => b.id))])].filter(s => !pool.includes(s));
    if (extra.length) script.summons = extra;
    plan.scripts[id] = script;
    const entry = { id, chapter: stage.chapter, levels: stage.levels, tier: stage.tier, gsMin: stage.gsMin, after: stage.after, banner: stage.banner };
    named(entry, stage.nameEn, stage.name);
    const step = LADDER[chapterIndex(id)];
    named(entry, step?.en ?? "Expedition", step?.zh ?? "遠征", "place");
    plan.entries.push(entry);
  }

  // 補進既有關卡：小怪用該關平均數值（不影響平均強度），頭目以客串小頭目在空檔登場。
  for (const chapter of chapters) for (const id of chapter.additions ?? []) {
    const extra = maps.additions[id], script = engine.scripts[id];
    if (!extra || !script) throw Error(`沒有補充資料：${id}`);
    const peers = [...new Set(script.waves.flatMap(w => w.pool))], defs = peers.map(p => engine.monsters[p]).filter(p => !p.boss);
    const mean = key => Math.max(1, Math.round(defs.reduce((n, d) => n + d[key], 0) / defs.length));
    const stats = { hp: mean("hp"), damage: mean("damage"), exp: mean("exp") };
    const mobs = extra.monsters.map(m => mob(id, m, stats));
    const raid = !!script.raidLevels;
    const guests = extra.bosses.map(({ id: guest, t, ...own }) => raid
      ? { t, id: variant(id, find(guest), newMonster({ ...find(guest), boss: undefined }), stats), elite: 45 }
      : { t, id: boss(id, guest, { ...own, boss: "mini" }) });
    if (!raid) guests.forEach((g, i) => giveSkills(g.id, i, other => mob(id, other, stats)));
    plan.patches.push({ id, mobs, guests, summons: summonsOf(guests.map(g => g.id)), peers, minis: script.bosses.map(b => b.id) });
    mobs.forEach((m, i) => { if (!engine.monsters[m]) plan.drops[m] = peers[i % peers.length]; });
    guests.forEach((g, i) => { plan.drops[g.id] = script.bosses[i % Math.max(1, script.bosses.length - 1)].id; });
  }
  return plan;
}

function commit(plan, engine) {
  const { monsters, traits, skillsOf, scripts, drops, stages, menu, stageInfo, cards, sprites } = engine;
  for (const [id, def] of Object.entries(plan.monsters)) {
    if (monsters[id]) throw Error(`怪物重複：${id}`);
    if (!Object.hasOwn(sprites, def.sprite)) throw Error(`缺圖集：${def.sprite}`);
  }
  for (const { id } of plan.entries) if (scripts[id] || stages.some(s => s.id === id)) throw Error(`關卡重複：${id}`);
  Object.assign(monsters, plan.monsters);
  for (const [id, trait] of Object.entries(plan.traits)) traits[id] = Array.isArray(trait) ? engine.trait(...trait) : traits[trait.copy];
  Object.assign(skillsOf, plan.skills);
  let index = 0;
  for (const [id, def] of Object.entries(plan.monsters)) {
    const from = plan.drops[id];
    drops[id] = from && drops[from]?.length ? drops[from].map(row => ({ ...row })) : defaultDrops(drops, def, index++);
    const base = plan.variants[id], original = cards[base] ?? cards[engine.aliases[base]];
    if (original !== undefined && cards[id] === undefined) cards[id] = original;
    announceMonster({ id, wikiId: base, boss: def.boss, level: def.level, rows: drops[id] });
  }
  for (const [id, script] of Object.entries(plan.scripts)) scripts[id] = script;
  for (const entry of plan.entries) {
    Object.defineProperties(entry, Object.getOwnPropertyDescriptors(stageInfo(entry.id)));
    stages.push(entry); // 存檔記的是索引，只能接在最後
    let at = menu.findIndex(s => s.id === entry.after);
    while (menu[at + 1]?.after === entry.after) at++; // 同一個前置的節慶關卡排在後面
    menu.splice(at < 0 ? menu.length : at + 1, 0, entry);
  }
  // 併掉的關卡不再列出；資料留著，名稱改用併入的那一關，舊存檔與掉落來源才找得到。
  for (const [id, { into, same }] of Object.entries(RETIRED)) {
    if (same && scripts[id] && scripts[into]) { // 同一隻主王：把那一關獨有的掉落併過來
      const [from, to] = [id, into].map(key => scripts[key].bosses.at(-1).id);
      drops[to] = [...drops[to] ?? [], ...(drops[from] ?? []).filter(row => !drops[to]?.some(own => own.id === row.id))];
      cards[to] ??= cards[from];
    }
    const old = stages.find(s => s.id === id), host = stages.find(s => s.id === into), at = menu.indexOf(old);
    if (at >= 0) menu.splice(at, 1);
    if (old && host) for (const key of ["name", "place"]) Object.defineProperty(old, key, { get: () => host[key], enumerable: true, configurable: true });
  }
  for (const patch of plan.patches) {
    const script = scripts[patch.id], entry = stages.find(s => s.id === patch.id);
    script.waves = script.waves.map((wave, i, all) => {
      // 怪物種類慢慢變多：每波多放幾種，最後一波全部登場。
      const count = Math.ceil(patch.mobs.length * (i + 1) / all.length);
      return { ...wave, pool: [...wave.pool, ...patch.mobs.slice(0, count)] };
    });
    if (patch.guests.length) script.guests = patch.guests;
    if (patch.summons.length) script.summons = [...(script.summons ?? []), ...patch.summons];
    if (!entry) continue;
    const raid = !!script.raidLevels, shown = raid ? patch.guests.map(g => g.id) : [];
    entry.monsters = [...new Set([...entry.monsters, ...patch.mobs, ...shown])];
    if (!raid) entry.minis = [...entry.minis, ...patch.guests].sort((a, b) => a.t - b.t);
  }
}

/** 精簡圖集還原成遊戲格式：八個方向由「朝下、朝上」兩組與左右鏡像組成。 */
export function expandSheet({ f, a, s = {}, z = 1 }) {
  const flipped = f.map(([x, y, w, h, ox, oy]) => [x, y, w, h, w - ox - 1, oy, z, 1]), mirror = row => row.map(i => i + f.length);
  return { frames: [...f.map(frame => [...frame, z]), ...flipped], actions: Object.fromEntries(Object.entries(a).map(([name, [delay, down, up]]) =>
    [name, { delay, dirs: [down, down, mirror(up), mirror(up), up, up, mirror(down), mirror(down)], sounds: s[name] ?? {} }])) };
}

// boss-sheets.json 裡有的編號；測試會核對。
export const BOSS_SHEETS = Object.freeze("1040 1059 1098 1106 1119 1148 1157 1159 1165 1198 1203 1204 1205 1243 1259 1262 1268 1278 1283 1295 1306 1312 1315 1319 1320 1365 1366 1370 1372 1373 1374 1376 1388 1389 1405 1412 1416 1492 1504 1505 1507 1511 1513 1583 1585 1618 1623 1674 1681 1685 1688 1700 1703 1704 1705 1706 1707 1708 1734 1735 1736 1737 1751 1752 1754 1768 1778 1779 1815 1831 1832 1833 1839 1870 1871 1874 1916 1918 1919 1920 1921 1931 1956 1990 1991 1992 1993 2018 2022 2024 2068 2071 2131 2156 2194 2309 2310 2311 2312 2313 2315 2317 2319 2320 2476 2529 2959 2996 3029".split(" "));
/** 標題的「開始」能按了才做，不和開站搶網路。 */
function afterTitle(run) {
  if (!globalThis.document?.getElementById) return;
  const timer = setInterval(() => { if (document.getElementById("sp-play")?.disabled === false) { clearInterval(timer); run(); } }, 250);
}
// 官方外型的頭目圖集：先登記編號，格子資料等標題能按了才下載，圖檔等到真的要顯示才下載。
// 出場前遊戲會先等 load()，所以資料一定比頭目早到；提早問到的是一格空白，不會出錯。
const BLANK = { f: [[0, 0, 1, 1, 0, 0]], a: { idle: [100, [0], [0]] } };
export function installSheets(ids, { sprites, sheets }, read = () => load("boss-sheets")) {
  const Sheet = sheets.get("baphomet").constructor, made = [];
  let wait = null;
  const fill = () => wait ??= read().then(data => {
    for (const { sheet, job } of made) {
      const { frames, actions } = new Sheet(sheet.id, sheet.url, expandSheet(data[job]));
      Object.assign(sheet, { frames, actions });
    }
  }).catch(error => { wait = null; throw error; });
  for (const job of ids) {
    const id = `boss_${job}`, file = `sprites/bosses/${job}`;
    const sheet = new Sheet(id, new URL(`../../../assets/${file}.png`, import.meta.url).href, expandSheet(BLANK));
    sheet.load = () => fill().then(() => Sheet.prototype.load.call(sheet), error => console.warn(error));
    sprites[id] = `${file}.json`;
    made.push({ sheet, job });
    sheets.set(id, sheet);
  }
  return fill;
}

export async function installStages(engine) {
  const [monsters, maps, aliases] = await Promise.all(["stages-monsters", "stages-maps", "aliases-stages"].map(load));
  const fillSheets = installSheets(BOSS_SHEETS, engine);
  afterTitle(() => fillSheets().catch(() => {}));
  engine.aliases = aliases.monsters;
  const plan = buildContent({ monsters, maps, aliases, engine });
  commit(plan, engine);
  // 每隻頭目都有困難的那一招與惡夢的第二套打法；已經有專屬那一招的不換。
  const kit = createKit(engine, engine.text);
  for (const [id, def] of Object.entries(engine.monsters)) if (def.boss) {
    const { extra, form } = bossForms(kit, id, engine.traits[id]);
    engine.extraOf[id] ??= extra;
    engine.formOf[id] = form;
  }
  engine.allowParty(plan.entries.map(entry => entry.id));
  const visits = new WeakMap();
  return {
    plan,
    // 進入戰鬥：套用色調。
    enter(game) {
      if (game.script?.guests) game.stageTick = () => this.tick(game); // 主程式每次更新波次時呼叫
      const mood = game.script?.mood;
      if (!mood || typeof mood !== "object" || game.gloom || game.endless) return;
      game.gloom = new engine.Gloom(game.world3d, mood, game.map.fires);
      const stage = game.app.stage;
      stage.addChildAt(game.gloom.view, stage.getChildIndex(game.world) + 1);
    },
    // 每次更新波次時：客串小頭目。讀檔或接手主機時，已過時間的視為出現過。
    tick(game) {
      const guests = game.script.guests;
      if (!guests || game.isStory || game.endless || game.closeAt >= 0) return;
      const time = game.time - game.hostLag;
      if (!visits.has(game)) visits.set(game, time > 5 ? guests.filter(g => g.t <= time).length : 0);
      const guest = guests[visits.get(game)];
      if (!guest || time < guest.t) return;
      if (guest.elite) {
        const growth = (1 + game.waveTime / (game.script.hpGrowth ?? 240)) * game.mobHp;
        if (!game.spawnEnemy(guest.id, growth * guest.elite, false)) return;
      } else {
        const point = game.spawnPoint();
        if (!point || !game.spawnBoss(guest.id, point.x, point.y)) return;
      }
      visits.set(game, visits.get(game) + 1);
    },
  };
}
