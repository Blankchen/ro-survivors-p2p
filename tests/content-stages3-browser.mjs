// 第三章 MVP 的血量階段：真的把血壓到 40%、20%，每招都放一次，並確認半血後出現的預警比滿血多；反射會彈回傷害。
//   node tests/content-stages3-browser.mjs [--control]   --control 拿掉換招，預期失敗
import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { openStageLab } from "./helpers/stage-lab.mjs";

const path = "extensions/content/stages/chapter3.js", source = await readFile(new URL(`../ro-survivors-frontend-2026-12-02/${path}`, import.meta.url), "utf8");
const line = /export const byHealth = .*/, modules = {};
assert.match(source, line);
if (process.argv.includes("--control")) modules[path] = source.replace(line, "export const byHealth = (steps, usual) => usual;");
const lab = await openStageLab({ modules, hook: "lab.stop = () => Es.ticker.stop();" });
try {
  const { page, errors } = lab;
  for (const id of ["c3_amatsu", "c3_gefenia", "c3_thor", "c3_thanatos"]) {
    const r = await page.evaluate(async id => {
      if (lab.world()) lab.world().destroy?.();
      await lab.Zi(lab.hero("phase-" + id, lab.We.map(s => s.mvp.id)), undefined, { ...lab.An }, id);
      const g = lab.world(); await g.world3d.whenReady(); lab.stop();
      g.god = true; g.spawn = () => {}; g.noSummons = true;
      const boss = lab.pt[id].bosses.at(-1).id, b = g.spawnBoss(boss, g.player.x + 160, g.player.y);
      g.bossBrains.delete(b); b.speedMult = 0;
      let zones = 0; const native = g.zoneDecal; g.zoneDecal = function (...a) { zones++; return native.apply(this, a); };
      const run = secs => { for (let t = 0; t < secs; t += .05) { g.state = "playing"; g.god = true; g.step(.05); } };
      const out = { boss, casts: {} };
      for (const hp of [1, .4, .2]) {
        b.hp = Math.round(b.maxHp * hp); run(1.5); // 半血以下會先進入狂暴
        zones = 0;
        for (const s of lab.Ec[boss]) { b.hp = Math.round(b.maxHp * hp); s.run(g, b, { aim: () => ({ x: g.player.x, y: g.player.y }), rnd: Math.random }); run(6); }
        out.casts[hp] = zones;
      }
      out.fury = b.tierFury;
      const recoil = lab.Ec[boss].find(s => s.name === "魔劍反噬");
      if (recoil) {
        const hits = []; g.hurtPlayer = (n, from) => { if (from === b) hits.push(n); };
        b.hp = Math.round(b.maxHp * .4); b.x = g.player.x + 100; b.y = g.player.y;
        recoil.run(g, b, {}); for (let i = 0; i < 40; i++) { b.hp -= 10; run(.1); }
        out.reflected = hits.length;
      }
      return out;
    }, id);
    console.log(id, JSON.stringify(r));
    await page.screenshot({ path: fileURLToPath(new URL(`../test-results/stage-${id}-phase.png`, import.meta.url)) });
    assert.equal(r.fury, true);
    assert.ok(r.casts[.4] > r.casts[1], "半血後招式要變多");
    if (id === "c3_thanatos") { assert.ok(r.casts[.2] > r.casts[.4]); assert.ok(r.reflected >= 3, "反射"); }
    assert.deepEqual(errors, []);
    await page.reload(); await page.waitForFunction(() => window.lab && document.querySelector("#sp-play")?.disabled === false, null, { timeout: 120000 }); await page.evaluate(() => lab.hide());
  }
  console.log("PASS");
} finally { await lab.close(); }
