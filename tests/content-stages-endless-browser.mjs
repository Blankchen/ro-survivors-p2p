// 無際篇章：每張關卡用章節檔真正的招式跑完，另外把每隻頭目的招式在狂暴前後各放一次並等它演完。
//   node tests/content-stages-endless-browser.mjs [關卡ID…]
// 前面章節還沒合併時，測試只在瀏覽器裡把它們掛上，讓前置條件接得起來。
import { strict as assert } from "node:assert";
import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import endless from "../ro-survivors-frontend-2026-12-02/extensions/content/stages/endless.js";
import { openStageLab, runStage } from "./helpers/stage-lab.mjs";

const out = new URL("../test-results/", import.meta.url), root = new URL("../ro-survivors-frontend-2026-12-02/extensions/content/", import.meta.url);
await mkdir(out, { recursive: true });
const { stages } = JSON.parse(await readFile(new URL("data/stages-maps.json", root), "utf8"));
const modules = {};
for (const n of [3, 4, 5]) modules[`extensions/content/stages/chapter${n}.js`] =
  `export default ${JSON.stringify({ id: "chapter" + n, stages: stages.filter(s => s.chapter === n).map(s => s.id) })};`;
const ids = process.argv.slice(2).length ? process.argv.slice(2) : endless.stages;
const HEALS = ["以血養咒", "啃食", "果樹庇蔭", "大天使祝福", "不死王令", "願望成真", "時光倒流"];
const lab = await openStageLab({ modules });
let failed = 0;
try {
  const { page, errors } = lab;
  for (const id of ids) {
    const begun = Date.now(), seen = errors.length;
    try {
      const r = await runStage(page, id, { shot: name => page.screenshot({ path: fileURLToPath(new URL(`stage-${id}-${name}.png`, out)) }) });
      assert.deepEqual(r.gates, { withoutPrevious: false, lowGear: false, open: true, nextBefore: false }, "解鎖條件");
      assert.ok(r.after.defeated && r.after.cleared && r.after.next.every(n => n.open), "過關與解鎖：" + JSON.stringify(r.after));
      assert.ok(r.start.walkable && r.start.room >= 2, "起點：" + JSON.stringify(r.start));
      for (const [mob, m] of Object.entries(r.mobs.list)) assert.ok(m.spawned && m.loaded && !m.inWall && m.hp > 0 && m.drops && m.name !== mob, mob + " " + JSON.stringify(m));
      assert.ok(r.mobs.stuck.length <= r.mobs.alive * .03, "怪物卡在牆裡：" + r.mobs.stuck);
      r.bosses.forEach((b, i) => {
        assert.deepEqual(b.errors, [], b.id);
        assert.ok(b.skills.length >= (i === r.bosses.length - 1 ? 5 : 3) && b.brain && b.drops, JSON.stringify(b));
        assert.ok(b.skills.every(name => /[\u4e00-\u9fff]/.test(name)), b.skills.join());
      });
      // 第二輪：重新進場，逐隻頭目在平時與狂暴時把每招完整演完。
      const casts = await page.evaluate(async ({ id, bosses }) => {
        const wait = ms => new Promise(r => setTimeout(r, ms));
        await lab.Zi(lab.st("lab-" + id), undefined, { ...lab.An, bank: 1 }, id);
        const w = lab.world(), report = [], healed = new Set();
        await w.world3d.whenReady();
        Object.assign(w, { god: true, spawnHold: true }); w.events.onDrop = () => { w.state = "playing"; };
        const run = async secs => { const until = w.time + secs; for (let n = 0; n < 4000 && w.time < until; n++) { if (w.state === "levelup") w.state = "playing"; w.tick(1 / 60); if (n % 60 === 0) await wait(0); } };
        for (const bossId of bosses) {
          const p = w.player, home = [p.x, p.y], b = w.spawnBoss(bossId, ...w.walk.nearestWalkable(p.x + 150, p.y));
          w.bossBrains.delete(b);
          for (const fury of [false, true]) {
            if (fury) { b.hp = b.maxHp * .45; await run(1.2); if (!b.tierFury) report.push([bossId, "沒有進入狂暴"]); }
            for (const skill of lab.Ec[bossId]) {
              const hp = b.hp;
              try {
                const secs = skill.run(w, b, { aim: () => ({ x: p.x, y: p.y }), rnd: Math.random });
                if (!(secs > 0 && secs < 20)) report.push([bossId, skill.name, "時間 " + secs]);
                await run(9);
              } catch (e) { report.push([bossId, skill.name, e.stack]); }
              if (b.dead || b.removed) report.push([bossId, skill.name, "頭目不見了"]);
              if (b.sprite.alpha < .99 || b.view.alpha < .99 || b.hiddenUntil > w.time) report.push([bossId, skill.name, "沒有現形"]);
              if (b.guardUntil > w.time) report.push([bossId, skill.name, "護殼沒有解除"]);
              if (b.hp > b.maxHp) report.push([bossId, skill.name, "血量 " + hp + "→" + b.hp]);
              if (b.hp > hp + b.maxHp * .005) healed.add(skill.name);
              if (!w.walk.walkable(p.x, p.y)) report.push([bossId, skill.name, "玩家被推進牆裡"]);
              if (!w.walk.walkable(b.x, b.y)) [b.x, b.y] = w.walk.nearestWalkable(b.x, b.y);
              [p.x, p.y] = home;
            }
          }
          w.killEnemy(b); for (const e of w.enemies) if (!e.dead && !e.def.boss) w.killEnemy(e);
          await run(1);
        }
        return { report, healed: [...healed] };
      }, { id, bosses: r.script.bosses.map(b => b.id) });
      assert.deepEqual(casts.report, []);
      const heals = r.bosses.flatMap(b => b.skills).filter(name => HEALS.includes(name));
      assert.deepEqual(casts.healed.filter(name => HEALS.includes(name)).sort(), [...new Set(heals)].sort(), "補血招式要真的補到血");
      assert.deepEqual(errors.slice(seen), []);
      console.log(`ok  ${id}  ${((Date.now() - begun) / 1000).toFixed(0)}s  怪物 ${Object.keys(r.mobs.list).length}  頭目 ${r.bosses.map(b => `${b.name}(${b.skills.length}招)`).join("、")}  會補血：${casts.healed.join("、") || "無"}`);
    } catch (error) {
      failed++;
      console.error(`FAIL ${id}: ${error.stack.slice(0, 4000)}\n${errors.slice(seen).join("\n").slice(0, 3000)}`);
      await page.screenshot({ path: fileURLToPath(new URL(`stage-${id}-fail.png`, out)) });
    }
    await page.reload(); await page.waitForFunction(() => window.lab && document.querySelector("#sp-play")?.disabled === false, null, { timeout: 120000 }); await page.evaluate(() => lab.hide());
  }
} finally { await lab.close(); }
assert.equal(failed, 0, `${failed} 張關卡沒過`);
console.log("PASS");
