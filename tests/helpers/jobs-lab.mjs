// 三轉職業的共用測試環境：開本機伺服器與真的 Chrome，把角色、施放、傷害試算的工具掛到 window.jobsLab。
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const GAME = "ro-survivors-frontend-2026-12-02/", repo = new URL("../../", import.meta.url);
export const out = new URL("test-results/", repo);

// 這個函式會轉成字串附加在主程式後面執行，所以可以直接用主程式裡的名稱。
function lab() {
  // 起始裝備與戰鬥都用固定亂數，兩次試算才能比較。
  function seeded(run) {
    const native = Math.random;
    let n = 7;
    Math.random = () => { n = n + 0x6D2B79F5 | 0; let t = Math.imul(n ^ n >>> 15, 1 | n); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    sw(12345);
    try { return run(); } finally { Math.random = native; }
  }
  /** 滿級角色。third：分支 0～2 時為三轉滿配點，false 時停在進階二轉。spec：二轉的兩個專精。 */
  function hero(jobId, { third = false, spec = [0, 1], name = "Lab", gender = "m", picks, mix, stats } = {}) {
    const def = thirdJobs.thirdDefs.get(jobId);
    if (!def) throw Error(`${jobId} is not ready`);
    const job = def.from[0], c = { ...seeded(() => OI(job, true)), id: "jobs-lab", slot: 0, name, job, look: { gender, hair: 1, hairColor: 0, cloth: 0 },
      record: II(), createdAt: Date.now(), level: 99, jobLevel: 100, stats: { str: 60, agi: 50, vit: 40, int: 60, dex: 50, luk: 30 },
      stagesCleared: Object.keys(pt) };
    const step = glastAdvancement(c);
    if (step) c.advancedJob = step.id;
    c.jobLevel = Wi(job, c);
    c.stats = { ...zi(), str: 70, agi: 40, vit: 30, int: 70, dex: 40, luk: 20 };
    if ((_e(job).rank ?? 1) >= 2) { c.spec = spec[0]; if (spec[1] !== undefined) c.secondarySpec = spec[1]; }
    const allowed = Mv(c), advanced = activeAdvancedTalents(c), chosen = [].concat(allowed ?? []);
    c.talents = PE(Object.values(It).filter(t => ao(job).includes(t.job) && (!t.advanced || advanced.has(t))).map(t => [t.id, t.maxRank]), job, c.jobLevel, allowed);
    if (third !== false || mix) {
      if (!thirdJobs.changeToThird(c, def, { cap: h => Wi(h), stageName: Th })) throw Error(`${jobId}: requirements not met`);
      // 一般試算用舊的天賦；要用職業星盤的測試自己打開。
      thirdJobs.switchTree(c, false);
      c.thirdJob.level = thirdJobs.LEVEL_CAP;
      if (mix) def.branches.forEach((branch, i) => fill(c, branch.nodes, picks, mix[i], stats)); else fill(c, def.branches[third].nodes, picks);
    }
    return c;
  }
  /** 依優先順序把 70 點花完；picks 是兩招各走 a 或 b，例如 ["a", "b"]。points 是這個分支最多花幾點，stats 為 true 時先點共用的輸出天賦。 */
  function fill(c, nodes, picks = ["b", "b"], points = Infinity, stats = false) {
    const open = nodes.filter(n => !n.path || n.path[2] === picks[n.path[1] - 1]);
    const weight = n => n.kind === "learn" ? 0 : n.key.endsWith("f") ? 1 : n.path ? 2 : /^(dmg|haste|crit|critDmg|boss|double)$/.test(n.kind) ? stats ? 0 : 3 : 4;
    const spent = () => nodes.reduce((sum, n) => sum + (c.thirdJob.talents[n.id] ?? 0), 0);
    const order = open.sort((a, b) => weight(a) - weight(b) || a.row - b.row);
    for (let moved = true; moved && spent() < points;) {
      moved = false;
      for (const n of order) if (thirdJobs.addTalent(c, n, 1)) { moved = true; break; }
    }
  }

  async function battle(c, count = 1, view = false) {
    if (W) cl();
    Gt.hide();
    document.getElementById("splash").classList.add("hidden");
    if (ce) Ws();
    await Zi(c, undefined, An, "prontera");
    await W.world3d.whenReady();
    const game = W;
    game.labBasic = game.basicAttack;
    if (!view) Es.ticker.stop();
    game.spawn = () => {};
    game.hurtPlayer = () => {};
    game.gainExp = () => {};
    game.nextEnvCheck = game.mvpUntil = 1e9;
    game.walk = null;
    game.bounds = { x0: game.player.x - 3000, x1: game.player.x + 3000, y0: game.player.y - 3000, y1: game.player.y + 3000 };
    game.origin = { x: game.player.x, y: game.player.y };
    dummies(game, count);
    return game;
  }
  function dummies(game, count) {
    for (const e of game.enemies) { e.setState("dead"); e.removed = true; }
    game.updateEnemies(0, 0);
    const { x, y } = game.origin;
    game.labMobs = Array.from({ length: count }, (_, i) => {
      const a = i * 2.4, d = 70 + 22 * Math.sqrt(i), mob = game.spawnEnemy("poring", 1, false, { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d });
      mob.def = { ...mob.def, damage: 0, speed: 0, exp: 0 };
      mob.damage = 0;
      mob.maxHp = mob.hp = 1e9;
      mob.home = { x: mob.x, y: mob.y };
      return mob;
    });
    game.rebuildGrid();
  }
  function reset(game, skills, cards = 5) {
    for (const w of game.weapons) w.destroy(game);
    game.weapons = []; game.slots = [];
    game.passives.clear(); game.passiveRank.clear();
    game.buffs.clear(); game.scheduled.length = 0; game.dueNow.length = 0;
    game.time = 100; game.state = "playing";
    dummies(game, game.labMobs.length);
    game.basicAttack = game.labBasic;
    if (game.labBasic) game.addWeapon(game.labBasic);
    game.slots = [];
    for (const id of skills) if (we[id].kind === "weapon") game.addWeapon(id);
    // 每招拿同樣張數的升級卡：有傷害的拿傷害，其餘拿冷卻。
    for (const w of game.weapons) for (let i = 0; i < cards; i++) {
      const aspects = w.upgradeAspects?.() ?? [], aspect = aspects.includes("dmg") ? "dmg" : aspects.includes("cd") ? "cd" : null;
      if (aspect) w.applyUpgrade({ aspect, amount: aspect === "dmg" ? 0.25 : 0.1, rarity: 1 });
    }
    game.recomputeStats();
    game.hp = game.stats.maxHp;
  }
  function run(game, seconds, hold = true) {
    for (let t = 0; t < seconds; t += 0.05) {
      game.pendingLevelUps = 0;
      if (hold) {
        game.player.x = game.origin.x; game.player.y = game.origin.y;
        game.hp = game.stats.maxHp;
        for (const e of game.labMobs) { e.x = e.home.x; e.y = e.home.y; e.kx = e.ky = 0; e.hp = e.maxHp; }
      }
      game.state = "playing";
      game.step(0.05);
    }
  }
  function measure(game, skills, seconds) {
    reset(game, skills);
    let total = 0;
    const native = game.damageEnemy;
    game.damageEnemy = function (e, ...rest) { const hp = e.hp; const result = native.call(this, e, ...rest); total += Math.max(0, hp - e.hp); return result; };
    try { seeded(() => run(game, seconds)); } finally { delete game.damageEnemy; }
    return total / seconds;
  }

  /** 每招單獨施放一次：命中數、傷害、增益、異常狀態。 */
  async function castAll(jobId, third, count = 6) {
    const c = hero(jobId, { third }), game = await battle(c, count), rows = [];
    for (const skill of thirdJobs.thirdDefs.get(jobId).branches[third].skills) {
      reset(game, [skill.id], 0);
      if (skill.heals) game.hp = game.stats.maxHp * 0.5;
      const before = { hp: game.hp }, hits = [], native = game.damageEnemy, status = game.applyStatus, applied = new Set();
      const cast = game.weapons.find(w => w.id === skill.id);
      if (!cast || !game.loadout.learned.includes(skill.id)) throw Error(`${skill.id} was not granted`);
      game.damageEnemy = function (e, d, o) { const hp = e.hp, r = native.call(this, e, d, o); if (o.src === skill.id) { hits.push(hp - e.hp); for (const k in o) if (o[k] && !["src", "src", "power", "fromX", "fromY", "part", "final", "markTime", "weakenTime", "stunChance"].includes(k)) applied.add(k); } return r; };
      game.applyStatus = function (e, o) { if (o.src === skill.id) for (const k in o) if (o[k] && !["src", "fromX", "fromY"].includes(k)) applied.add(k); return status.call(this, e, o); };
      const buffs = new Set(), wait = 1 + (skill.castTime ?? 0) + Math.min(6, skill.duration ?? 0);
      try {
        cast.timer = 0;
        for (let t = 0; t < wait; t += 0.05) {
          run(game, 0.05, !skill.heals);
          for (const [key, b] of game.buffs) if (b.skill === skill.id) buffs.add(`${key}=${Math.round(b.value * 100) / 100}`);
        }
      } finally { delete game.damageEnemy; delete game.applyStatus; }
      rows.push({ skill: skill.key, zh: skill.zh, casts: cast.casts, hits: hits.length, damage: Math.round(hits.reduce((a, b) => a + b, 0)),
        buffs: [...buffs], status: [...applied], healed: Math.round(Math.max(0, game.hp - before.hp)), cooldown: Math.round(cast.finalCooldown(game) * 100) / 100 });
    }
    return rows;
  }

  /** 從可學技能中挑出整體傷害最高的一組；only 限定候選技能，三轉技能一定會試（單獨 DPS 排序後，再試著換進輔助技能）。 */
  async function bestSet(c, count, seconds, only) {
    const game = await battle(c, count), slots = game.maxSkills;
    const pool = [...new Set([...VE(game.classDef.id, game.loadout.learned).map(s => s.id), ...(game.loadout.advancedCatalog ?? [])])]
      .filter(id => (!only || only.includes(id) || jobsLab.jobs.isThirdSkill(id)) && we[id]?.create && we[id].kind === "weapon" && !(we[id].weapons && !we[id].weapons.includes(game.loadout.weapon?.wtype)) && !(we[id].needsShield && !game.loadout.shield));
    const base = measure(game, [], seconds), solo = {};
    for (const id of pool) try { solo[id] = Math.round(measure(game, [id], seconds) - base); } catch (error) { solo[id] = 0; console.warn("[lab]", id, error.message); }
    const ranked = pool.sort((a, b) => solo[b] - solo[a]);
    let set = ranked.slice(0, slots), dps = measure(game, set, seconds);
    for (const id of ranked.slice(slots).filter(id => we[id].type === "buff" || solo[id] > base * 0.02).slice(0, 12)) {
      const next = [...set.slice(0, -1), id], value = measure(game, next, seconds);
      if (value > dps) { dps = value; set = next.sort((a, b) => solo[b] - solo[a]); }
    }
    dps = measure(game, set, seconds * 4);
    return { dps: Math.round(dps), base: Math.round(base), set, solo };
  }

  Object.assign(window, { jobsLab: { gear: { items: Ae, cards: Zt, bossOf: zU, cardName: jt, worn: wornCards, make: (id, quality = 0) => ({ ...Lh(Number(id), ig(Number(id), quality)), quality, affixes: [], ilvl: 1, tier: 0 }), cardType: LE, score: hl, usable: Ao, twoHanded: Vo }, hero, battle, reset, run, measure, castAll, bestSet, skills: we, jobs: thirdJobs, world: () => W, plaza: () => ce,
    all: () => js(), starters: () => (Mt() ? za : Wt).map(j => j.id), promote: (c, job) => Aw(c, job), cap: c => Wi(c),
    /** 照正式結算流程把這場的經驗記到角色上。 */
    settle(id, { charExp = {}, kills = 0 } = {}, stage = "prontera") {
      Rw(st(id), { time: 60, level: 1, kills, bossKills: 0, mvps: [], stage, win: false, loot: [], cards: [], eggs: [], baseExp: charExp.base ?? 0, jobExp: charExp.job ?? 0, killsBy: {} });
      return st(id);
    },
    statsLeft: c => c.level && _r(c.level, c.stats),
    read: () => st("jobs-lab"), name: Ju, label: Wm, loadout: yg, stats: K5, sky: skillSky, pool: c => nativeTowerSkills(c, []).pool, tree: thirdJobs, native: c => { const l = yg(c); return nativeTowerSkills(c, []).pool.filter(id => !l.starSkills.includes(id)); }, icon: id => re.icons.get(id), save: io, awaitsPromotion: castleAwaitsPromotion, profile: WA, inspect: QG, closeInspect: Ru,
    async enter(c) { Gt.hide(); io(c); await os(c.id); }, openCharacter: () => document.querySelector("#lobby-char").click(), lobby: () => ce, southGate: id => enterStandaloneSouthGate(id, () => {}), stash: Pt, saveStash: Yo, menuList: () => stageMenu.map(s => [s.id, s.name, s.place, s.page ?? s.chapter ?? "", s.levels, "T" + s.tier, "gs" + s.gsMin, s.after ?? "", s.season ? "節慶" : "", s.mvp.id, Xe[s.mvp.id]?.hp]),
    mvps: () => Ps.map(s => s.mvp.id),
    cleared: () => We.map(s => s.mvp.id),
    async tower(id) { Gt.hide(); document.getElementById("splash").classList.add("hidden"); if (ce) Ws(); await Zi(st(id), undefined, { ...An }, "endless", null, 1, null, null, null); await W.world3d.whenReady(); Es.ticker.stop(); return W; },
    captain: (id = "jobs-lab") => OV(id),
    presets: id => { Gt.hide(); document.getElementById("splash").classList.add("hidden"); k9(id, () => {}); }, find: id => st(id), tip: (item, c) => gl(item, "", c),
    /** 直接從選關流程用的 Zi 進場，回傳是否跑成劇情。 */
    async launch(id, stage) {
      if (W) cl();
      if (ce) Ws();
      await Zi(st(id), undefined, An, stage);
      return { stage: W.stageId, story: [!!W.story, !!W.glastStory] };
    }, play() { Es.ticker.start(); } } });
}

/** rules：覆寫 extensions/content/progress.js。這裡預設不看等級，只測功能本身；要測線上的轉職條件就傳 { openAll: false }。 */
/** 天賦頁的「進階設定」預設收合；要按裡面的東西先打開。 */
export const openMore = async page => { await page.locator("#cp-trees .sk-more").waitFor({ state: "attached" }); await page.evaluate(() => { const more = document.querySelector("#cp-trees .sk-more:not([open])"); if (more) more.open = true; }); await page.waitForTimeout(80); };

export async function openLab({ rules, route, viewport = { width: 1180, height: 800 }, locale = "zh-TW", mobile = false, patch = source => source } = {}) {
  await mkdir(out, { recursive: true });
  const server = spawn(process.env.PYTHON ?? "python3", ["serve_local.py", "--no-browser", "--port", "0"], { cwd: fileURLToPath(repo), stdio: ["ignore", "pipe", "ignore"] });
  const browsers = [], pages = [], errors = [];
  const close = async () => { await Promise.all(browsers.map(b => b.close())); server.kill(); };
  try {
    const [line] = await once(server.stdout, "data", { signal: AbortSignal.timeout(15000) });
    const url = line.toString().match(/http:\/\/127\.0\.0\.1:\d+\//)[0];
    const main = patch(await readFile(new URL(GAME + "build/main-B5fPZH1M.js", repo), "utf8"));
    const person = async (name = "Lab") => {
      const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"], executablePath: process.env.CHROME_PATH });
      browsers.push(browser);
      const page = await (await browser.newContext({ serviceWorkers: "block", locale, bypassCSP: true, viewport, ...mobile ? { isMobile: true, hasTouch: true, screen: viewport } : {} })).newPage();
      page.name = name;
      pages.push(page);
      page.setDefaultTimeout(60000);
      page.on("pageerror", e => { errors.push(`${name}: ${e.message}`); console.error(name, e.stack); });
      page.on("console", m => { if (/\[(jobs|lab|extensions)\]/.test(m.text())) { console.warn(name, m.text().slice(0, 300)); if (/\[jobs\]/.test(m.text())) errors.push(m.text()); } });
      await page.route("https://**", r => r.abort());
      {
        const source = await readFile(new URL(GAME + "extensions/content/progress.js", repo), "utf8");
        await page.route("**/extensions/content/progress.js", r => r.fulfill({ contentType: "text/javascript", body: `${source}\nObject.assign(progress, ${JSON.stringify({ openAll: true, ...rules })});\n` }));
      }
      if (route) await route(page);
      await page.route("**/build/main-B5fPZH1M.js", r => r.fulfill({ contentType: "text/javascript", body: `${main}\n;(${lab})();\n` }));
      await page.goto(url);
      await page.waitForFunction(() => window.jobsLab && !document.querySelector("#sp-play")?.disabled, null, { timeout: 120000 });
      return page;
    };
    return { person, pages, errors, close, url, shot: (page, name) => page.screenshot({ path: fileURLToPath(new URL(`${name}.png`, out)) }) };
  } catch (error) { await close(); throw error; }
}
