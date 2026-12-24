// 第五章：每張關卡用章節檔真正的招式跑完，並檢查本章自製的招式。
//   node tests/content-stages5-browser.mjs [關卡ID…]      （不給就全部）
//   node tests/content-stages5-browser.mjs --looks [關卡ID] 每種怪物與頭目排成一排截圖（test-results/looks-<關卡>.png），不做斷言
//   node tests/content-stages5-browser.mjs --mechanics    雙王、反射、引力、流沙、產卵、回血
import { strict as assert } from "node:assert";
import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { openStageLab, runStage } from "./helpers/stage-lab.mjs";
import { chapterModules } from "./helpers/stages5-lab.mjs";

const out = new URL("../test-results/", import.meta.url);
await mkdir(out, { recursive: true });
const args = process.argv.slice(2), mechanics = args.includes("--mechanics"), looks = args.includes("--looks");
const ALL = ["c5_sograt", "c5_anthell", "c5_sphinx", "c5_rift", "c5f_frost", "c5f_lunar"];
const ids = args.filter(a => !a.startsWith("--")), list = ids.length ? ids : ALL;
const lab = await openStageLab({ modules: await chapterModules(), hook: "lab.stop = () => Es.ticker.stop(); lab.go = () => Es.ticker.start();" });
const { page, errors } = lab;
let failed = 0;
async function check(name, fn) {
  const seen = errors.length;
  try { console.log("ok ", name, await fn() ?? ""); assert.deepEqual(errors.slice(seen), []); }
  catch (error) { failed++; console.error("FAIL", name, error.stack, errors.slice(seen).join("\n").slice(0, 2000)); }
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.lab && document.querySelector("#sp-play")?.disabled === false, null, { timeout: 120000 });
  await page.evaluate(() => lab.hide());
}

if (!mechanics && !looks) for (const id of list) await check(id, async () => {
  const r = await runStage(page, id, { shot: name => page.screenshot({ path: fileURLToPath(new URL(`stage-${id}-${name}.png`, out)) }) });
  assert.deepEqual(r.gates, { withoutPrevious: false, lowGear: false, open: true, nextBefore: false }, "解鎖條件");
  assert.ok(r.after.next.every(n => n.open), "解鎖下一張");
  assert.ok(r.start.walkable && r.start.room >= 2, JSON.stringify(r.start));
  for (const [mob, m] of Object.entries(r.mobs.list)) assert.ok(m.spawned && m.loaded && !m.inWall && m.hp > 0 && m.drops && m.name !== mob, mob + JSON.stringify(m));
  assert.ok(r.mobs.stuck.length <= r.mobs.alive * .03, "卡牆：" + r.mobs.stuck);
  const mvp = r.bosses.at(-1);
  for (const b of r.bosses) {
    assert.deepEqual(b.errors, [], b.id);
    assert.ok(b.skills.length >= (b === mvp ? 4 : 3) && b.brain && b.drops && b.name !== b.id, JSON.stringify(b));
    assert.ok(b.skills.every(name => /[\u4e00-\u9fff]/.test(name)), b.skills.join());
  }
  assert.equal(new Set(r.bosses.map(b => b.skills.join())).size, r.bosses.length, "頭目招式不可相同");
  assert.ok(r.after.defeated && r.after.cleared, "過關紀錄");
  return r.bosses.map(b => `${b.name}(${b.skills.length})`).join("、");
});

// 進場後停掉時鐘，由測試逐步推進，結果不受電腦快慢影響。
const enter = (id, bosses) => page.evaluate(async ({ id, bosses }) => {
  const need = lab.We.find(s => s.id === id).after, hero = lab.hero("mech", [lab.We.find(s => s.id === need).mvp.id]);
  await lab.Zi(lab.st(hero.id), undefined, { ...lab.An, bank: 1 }, id);
  const w = lab.world();
  await w.world3d.whenReady();
  lab.stop();
  w.spawn = () => {}; w.weapons.length = 0;
  window.step = secs => { for (let t = 0; t < secs - 1e-6; t += .05) { w.pendingLevelUps = 0; if (w.state === "levelup") w.state = "playing"; w.step(.05); w.hp = w.stats.maxHp; } };
  window.hurt = []; const native = w.hurtPlayer;
  w.hurtPlayer = function (amount, ...rest) { hurt.push({ amount, time: this.time }); return native.call(this, 0, ...rest); };
  window.b = {};
  for (const [i, wiki] of bosses.entries()) {
    const boss = b[wiki] = w.spawnBoss(lab.pt[id].bosses.find(x => x.id === wiki || x.id.endsWith("_" + wiki)).id, w.player.x + 160 + i * 220, w.player.y);
    w.bossBrains.delete(boss); // 招式由測試指定
  }
  window.ctx = { aim: () => ({ x: w.player.x, y: w.player.y }), rnd: () => .5 };
  window.cast = (boss, name) => { const s = lab.Ec[boss.def.id].find(s => s.name === name); if (!s) throw Error("沒有這招：" + name); hurt.length = 0; boss.busyUntil = 0; return s.run(w, boss, ctx); };
}, { id, bosses });

if (looks) for (const id of list) await check("外觀 " + id, async () => {
  await enter(id, []);
  const names = await page.evaluate(id => {
    const w = lab.world(), p = w.player, script = lab.pt[id], pool = [...new Set(script.waves.flatMap(v => v.pool))], names = [];
    const place = (mob, x, y) => { const e = w.spawnEnemy(mob, 1, false, { x, y }); if (!e) return; e.def = { ...e.def, speed: 0, damage: 0, ranged: undefined, bossMelee: undefined }; w.bossBrains.delete(e); Object.assign(e, { x, y }); names.push(lab.uu(mob)); };
    for (const e of w.enemies) { e.setState("dead"); e.removed = true; }
    pool.forEach((mob, i) => place(mob, p.x + (i - (pool.length - 1) / 2) * 110, p.y + 120));
    script.bosses.forEach((b, i, all) => place(b.id, p.x + (i % 4 - (Math.min(4, all.length) - 1) / 2) * 250, p.y - 60 - Math.floor(i / 4) * 200));
    step(.3);
    return names;
  }, id);
  await page.evaluate(() => { document.querySelector("#announce")?.remove(); lab.go(); });
  await page.waitForTimeout(4500);
  await page.screenshot({ path: fileURLToPath(new URL(`looks-${id}.png`, out)) });
  return names.join("、");
});

if (mechanics) {
  await check("雙王：減傷、共鳴、暴怒", async () => {
    await enter("c5_rift", ["wounded_morocc", "morocc_incarnation_true"]);
    const r = await page.evaluate(() => {
      const w = lab.world(), wounded = b.wounded_morocc, real = b.morocc_incarnation_true, notes = [], say = w.events.onAnnounce;
      w.events.onAnnounce = t => { notes.push(t); say(t); };
      for (const x of [wounded, real]) x.def = { ...x.def, speed: 0, bossMelee: undefined };
      cast(real, "魔王隕星");
      const guarded = real.guardUntil > w.time && real.guard, base = real.damage;
      step(3);
      // 站在兩王中間會被共鳴打中，站到旁邊不會。
      const mid = { x: (wounded.x + real.x) / 2, y: (wounded.y + real.y) / 2 };
      Object.assign(w.player, mid); cast(real, "雙王共鳴"); step(2); const between = hurt.length;
      Object.assign(w.player, { x: mid.x, y: mid.y + 260 }); cast(real, "雙王共鳴"); step(2); const beside = hurt.length;
      const calm = real.damage;
      w.killEnemy(wounded);
      cast(real, "雙王共鳴"); const after = real.damage; cast(real, "魔王隕星"); const twice = real.damage;
      return { guarded, between, beside, base, calm, after, twice, unguarded: !(real.guardUntil > w.time), notes };
    });
    assert.equal(r.guarded, .3); assert.ok(r.between > 0 && r.beside === 0, JSON.stringify(r));
    assert.equal(r.calm, r.base); assert.equal(r.after, Math.round(r.base * 1.25)); assert.equal(r.twice, r.after, "只暴怒一次");
    assert.ok(r.unguarded && r.notes.filter(n => n.includes("暴怒")).length === 1, JSON.stringify(r));
  });
  await check("雙王：真身先倒，受傷的莫洛克暴怒", async () => {
    await enter("c5_rift", ["wounded_morocc", "morocc_incarnation_true"]);
    const r = await page.evaluate(() => { const w = lab.world(), x = b.wounded_morocc, base = x.damage; cast(x, "雙王共鳴"); const calm = x.damage; w.killEnemy(b.morocc_incarnation_true); cast(x, "雙王共鳴"); return [x.damage, calm, base]; });
    assert.equal(r[1], r[2]); assert.equal(r[0], Math.round(r[2] * 1.25));
  });
  await check("蟻后：反射有上限、蟻卵會孵化、打破就不孵", async () => {
    await enter("c5_anthell", ["maya"]);
    const r = await page.evaluate(() => {
      const w = lab.world(), q = b.maya; q.def = { ...q.def, speed: 0, bossMelee: undefined };
      const own = id => w.enemies.filter(e => !e.dead && e.def.id.endsWith(id));
      cast(q, "女王鎧甲"); step(.6);
      for (let i = 0; i < 40; i++) w.damageEnemy(q, 100, { src: "test" });
      const burst = hurt.length; step(4); hurt.length = 0; w.damageEnemy(q, 100, { src: "test" }); const ended = hurt.length;
      cast(q, "產下新軍"); const eggs = own("ant_egg").length; own("ant_egg").slice(0, 2).forEach(e => w.killEnemy(e));
      step(7.2);
      return { burst, ended, eggs, left: own("ant_egg").length, soldiers: own("soldier_andre").length };
    });
    assert.deepEqual(r, { burst: 1, ended: 0, eggs: 5, left: 0, soldiers: 3 });
  });
  await check("皮里恩：流沙漩渦拉近；巨像：流沙減速", async () => {
    await enter("c5_sograt", ["phreeoni", "sandman_colossus"]);
    const r = await page.evaluate(() => {
      const w = lab.world(), p = b.phreeoni, s = b.sandman_colossus;
      for (const x of [p, s]) x.def = { ...x.def, speed: 0, bossMelee: undefined };
      Object.assign(w.player, { x: p.x - 300, y: p.y }); const far = () => Math.hypot(w.player.x - p.x, w.player.y - p.y), before = far();
      cast(p, "流沙漩渦"); step(1.6); const pulled = before - far(); step(1);
      cast(s, "流沙陷阱"); step(1.3);
      return { pulled, slow: w.buffValue("slow"), hits: hurt.length };
    });
    assert.ok(r.pulled > 80 && r.pulled < 200, JSON.stringify(r)); assert.equal(r.slow, .45); assert.ok(r.hits > 0);
  });
  await check("柯謝伊：半血後才回血；血量階段換招", async () => {
    await enter("c5f_frost", ["c5f_koshei"]);
    const r = await page.evaluate(() => {
      const x = b.c5f_koshei; x.hp = x.maxHp * .9; cast(x, "針中之死"); const high = x.hp / x.maxHp;
      x.hp = x.maxHp * .3; cast(x, "針中之死"); return [high, x.hp / x.maxHp];
    });
    assert.ok(Math.abs(r[0] - .9) < 1e-6 && Math.abs(r[1] - .35) < 1e-6, r.join());
  });
}
await lab.close();
assert.equal(failed, 0, `${failed} 項沒過`);
console.log("PASS");
