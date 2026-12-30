// Shared browser harness for expeditions: real page, real battle, no other server.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { CHROME_PATH, PYTHON, PYTHON_ENV } from "./environment.mjs";

export const LAB_HOOK = `
window.lab = { We, stageMenu, stagePrerequisite, pt, Xe, qi, Ae, Ec, re, H, EG, Ff, YG, PARTY_STAGES, d, uu, Tt, st, io, Zi, An, hl,
  hide: () => Gt.hide(), world: () => W, plaza: () => ce,
  // A character that has cleared everything named in \`mvps\`.
  hero(id, mvps = [], extra = {}) {
    const hero = { ...OI("knight"), id, slot: 0, name: "Lab", job: "knight", level: 99, jobLevel: 70, glastRescued: true,
      promotion: "knight", advancedJob: "lord_knight", look: { gender: "m", hair: 1, hairColor: 0, cloth: 0 },
      record: II(), createdAt: Date.now(), mvpsDefeated: mvps, ...extra };
    io(hero); return st(id);
  } };
`;

export async function serve() {
  const server = spawn(PYTHON, ["serve_local.py", "--no-browser", "--port", "0"], {
    cwd: new URL("../../", import.meta.url), env: PYTHON_ENV, stdio: ["ignore", "pipe", "ignore"],
  });
  const [line] = await once(server.stdout, "data", { signal: AbortSignal.timeout(15000) });
  return { url: String(line).match(/http:\/\/127\.0\.0\.1:\d+\//)[0], close: () => server.kill() };
}

/** One server and one Chrome for many games. Close it when the last lab is done. */
export async function openStageHost() {
  const server = await serve();
  try {
    const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"], executablePath: CHROME_PATH });
    return { browser, url: server.url, async close() { await browser.close(); server.close(); } };
  } catch (error) { server.close(); throw error; }
}

/**
 * A page with the game loaded. Each lab has its own browser context, so saves (localStorage, IndexedDB), caches and
 * anything a hook changed never reach another lab, even on a shared `host`. Without a host it starts and closes its own.
 */
export async function openStageLab({ viewport = { width: 1280, height: 860 }, mobile = false, hook = "", content = true, modules = {}, host } = {}) {
  const server = host ?? await openStageHost(), errors = [];
  let context;
  const close = () => host ? context?.close() : server.close();
  try {
    context = await server.browser.newContext({ viewport, locale: "zh-TW", serviceWorkers: "block", isMobile: mobile, hasTouch: mobile });
    const page = await context.newPage();
    page.setDefaultTimeout(60000);
    page.on("pageerror", error => errors.push(error.stack ?? error.message));
    page.on("console", message => {
      if (message.type() === "error" && /shader|program_link|\[stages\]|\[extensions\]/i.test(message.text())) errors.push(message.text());
    });
    page.on("response", response => {
      if (response.status() >= 400 && response.url().startsWith(server.url)) errors.push(`${response.status()} ${new URL(response.url()).pathname}`);
    });
    const main = await readFile(new URL("../../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", import.meta.url), "utf8");
    await page.route(/^https:/, route => route.abort());
    await page.route("**/build/main-B5fPZH1M.js", route => route.fulfill({ contentType: "text/javascript", body: main + "\nprogress.skipStory = progress.openAll = false; progress.gates = true;\n" + LAB_HOOK + hook }));
    for (const [path, body] of Object.entries(modules)) await page.route(`**/${path}`, route => route.fulfill({ contentType: "text/javascript", body }));
    await page.goto(server.url + (content ? "" : "?nomod=stages"), { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => window.lab && document.querySelector("#sp-play")?.disabled === false, null, { timeout: 120000 });
    await page.evaluate(() => lab.hide());
    return { page, errors, url: server.url, close };
  } catch (error) {
    await close(); throw error;
  }
}

// Back to a clean title screen. The local save stays.
export async function freshPage(page) {
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.lab && document.querySelector("#sp-play")?.disabled === false, null, { timeout: 120000 });
  await page.evaluate(() => lab.hide());
}

// Play one expedition from the front door to the result screen, quickly:
// every pool monster, every boss (and guest boss), every skill, then the win.
// Returns plain data; the caller decides what to assert. `shot(name)` may take screenshots.
export async function runStage(page, stageId, { shot, bossUp = 0, edition } = {}) {
  await freshPage(page);
  const before = await page.evaluate(async ({ stageId, bossUp, edition }) => {
    globalThis.forceEdition = edition;
    const { We, pt } = lab, index = We.findIndex(s => s.id === stageId), stage = We[index];
    const need = lab.stagePrerequisite(stage);
    const hero = lab.hero("lab-" + stageId, need ? [need.mvp.id] : [], { stagesCleared: stage.story ? [stage.story] : [] });
    const next = We.findIndex(s => lab.stageMenu.includes(s) && lab.stagePrerequisite(s)?.id === stageId);
    const gates = { withoutPrevious: !!need && lab.Ff({ ...hero, mvpsDefeated: [] }, 9999).includes(index), lowGear: lab.Ff(hero, stage.gsMin - 1).includes(index),
      open: lab.Ff(hero, stage.gsMin).includes(index), nextBefore: next >= 0 && lab.Ff(hero, 9999).includes(next) };
    await lab.Zi(lab.st(hero.id), undefined, { ...lab.An, bank: 1, bossUp }, stageId);
    const w = lab.world();
    await w.world3d.whenReady();
    Object.assign(w, { god: true });
    w.events.onDrop = () => { w.state = "playing"; };
    lab.issues = [];
    const p = w.player, inWall = e => w.walk && !w.walk.walkable(e.x, e.y);
    lab.walls = () => w.enemies.filter(e => !e.dead && inWall(e)).map(e => e.def.id);
    return { gates, map: w.map.name, mood: !!w.gloom, start: { walkable: !inWall(p), room: [[0, 1], [0, -1], [1, 0], [-1, 0]].filter(([x, y]) => w.walk.walkable(p.x + x * 96, p.y + y * 96)).length },
      edition: w.script.edition, script: { pool: [...new Set((edition ? w.script : pt[stageId]).waves.flatMap(v => v.pool))], bosses: (edition ? w.script : pt[stageId]).bosses, guests: w.script.guests ?? [] } };
  }, { stageId, bossUp, edition });
  // 滿級角色在前面的關卡一出現就打掉，所以連打倒的一起算。
  // 開場選卡（或升級）會暫停戰鬥；不略過的話怪物不再出現，就一直等不到。
  await page.waitForFunction(() => { const w = lab.world(); if (w.state === "levelup") w.state = "playing"; return w.enemies.filter(e => !e.dead).length + w.kills >= 8; }, null, { timeout: 30000 });
  await shot?.("start");
  // Natural waves for a moment, then one of every kind.
  const mobs = await page.evaluate(async pool => {
    const w = lab.world(), wait = ms => new Promise(r => setTimeout(r, ms)), out = {};
    w.time = 200;
    for (const id of pool) {
      const e = w.spawnEnemy(id, 1, false);
      const sheet = lab.re.sheetInfo(lab.Xe[id].sprite ?? id);
      out[id] = { spawned: !!e, loaded: !!sheet?.loaded, inWall: !!e && !w.walk.walkable(e.x, e.y), hp: e?.maxHp, damage: e?.damage, drops: lab.qi[id]?.length ?? 0, name: lab.uu(id) };
    }
    await wait(2500);
    return { list: out, stuck: lab.walls(), alive: w.enemies.filter(e => !e.dead).length };
  }, before.script.pool);
  await shot?.("mobs");
  // Bosses in order of appearance, exactly as the clock brings them.
  const schedule = [...before.script.bosses, ...before.script.guests.filter(g => !g.elite)].sort((a, b) => a.t - b.t);
  const bosses = [];
  for (const [at, entry] of schedule.entries()) {
    await page.evaluate(t => { const w = lab.world(); if (w.time < t - .3) w.time = t - .3; }, entry.t);
    await page.waitForFunction(id => { const w = lab.world(); if (w.state === "levelup") w.state = "playing"; return w.bosses.some(b => b.def.id === id && !b.dead); }, entry.id, { timeout: 20000 });
    const inWall = await page.evaluate(id => { const w = lab.world(), b = w.bosses.find(b => b.def.id === id); return !w.walk.walkable(b.x, b.y); }, entry.id);
    const result = await page.evaluate(async id => {
      const w = lab.world(), wait = ms => new Promise(r => setTimeout(r, ms)), b = w.bosses.find(b => b.def.id === id), errors = [], names = [];
      for (const skill of lab.Ec[id] ?? []) {
        names.push(skill.name);
        try {
          const secs = skill.run(w, b, { aim: () => ({ x: w.player.x, y: w.player.y }), rnd: Math.random });
          if (!Number.isFinite(secs)) errors.push(skill.name + ": " + secs);
        } catch (error) { errors.push(skill.name + ": " + error.stack); }
        await wait(350);
      }
      return { id, name: lab.uu(id), boss: b.def.boss, hp: b.maxHp, damage: b.damage, skills: names, errors, drops: lab.qi[id]?.length ?? 0, brain: w.bossBrains.has(b) };
    }, entry.id);
    bosses.push({ ...result, inWall });
    if (at === schedule.length - 1 || at === 0) await shot?.(at ? "mvp" : "boss");
    await page.waitForTimeout(900);
    await page.evaluate(id => {
      const w = lab.world(), b = w.bosses.find(b => b.def.id === id);
      if (b && !b.dead) { b.hiddenUntil = 0; w.killEnemy(b); }
      if (w.state === "levelup") w.state = "playing";
    }, entry.id);
  }
  await page.waitForFunction(() => { const w = lab.world(); for (const b of w?.bosses ?? []) if (!b.dead) { b.hiddenUntil = 0; w.killEnemy(b); } /* 機率出現的稀有頭目 */ if (w?.state === "levelup") w.state = "playing"; if (w && w.closeAt > w.time + 1) w.closeAt = w.time + 1; return document.querySelector("#gameover:not(.hidden)"); }, null, { timeout: 30000 });
  await shot?.("win");
  const after = await page.evaluate(id => {
    const hero = lab.st("lab-" + id), stage = lab.We.find(s => s.id === id);
    const next = lab.We.map((s, i) => [s, i]).filter(([s]) => lab.stageMenu.includes(s) && lab.stagePrerequisite(s)?.id === id);
    return { mvps: hero.mvpsDefeated, stages: hero.stagesCleared, defeated: hero.mvpsDefeated.includes(stage.mvp.id), cleared: (hero.stagesCleared ?? []).includes(id),
      next: next.map(([s, i]) => ({ id: s.id, open: lab.Ff(hero, s.gsMin).includes(i) })) };
  }, stageId);
  return { ...before, mobs, bosses, after };
}
