// 第四章與兩張節慶關卡：用章節檔真正的招式跑完整張，頭目每一招在三種血量各放一次。
//   node tests/content-chapter4-browser.mjs [關卡ID…]
//   node tests/content-chapter4-browser.mjs --balance [關卡ID…]   滿裝二轉角色自動打一場，印出頭目倒下時間與受傷量（不設斷言）
import { strict as assert } from "node:assert";
import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { openStageLab, runStage } from "./helpers/stage-lab.mjs";
import chapter4 from "../ro-survivors-frontend-2026-12-02/extensions/content/stages/chapter4.js";

const out = new URL("../test-results/", import.meta.url), root = new URL("../ro-survivors-frontend-2026-12-02/extensions/content/", import.meta.url);
await mkdir(out, { recursive: true });
const args = process.argv.slice(2), balance = args.includes("--balance"), picked = args.filter(a => !a.startsWith("--"));
const ids = picked.length ? picked : chapter4.stages;
const { stages } = JSON.parse(await readFile(new URL("data/stages-maps.json", root), "utf8"));
// 前一章可能還沒開放，測試時補上，前置關卡才接得起來。
const source = await readFile(new URL("stages/chapter3.js", root), "utf8");
const modules = { "extensions/content/stages/chapter3.js": source.replace("export default {", "const chapter = {") +
  `\nexport default { ...chapter, stages: ${JSON.stringify(stages.filter(s => s.chapter === 3).map(s => s.id))} };` };
const lab = await openStageLab({ modules, hook: "\nObject.assign(window.lab, { Lh, Ae, Xo, ig, Is, _t, ua, K5 });\n" });
let failed = 0;

async function phases(page, bosses) {
  return page.evaluate(async bosses => {
    const w = lab.world(), wait = ms => new Promise(r => setTimeout(r, ms)), errors = [];
    for (const { id } of bosses) {
      const p = w.spawnPoint(), b = p && w.spawnBoss(id, p.x, p.y, false);
      if (!b) { errors.push(id + ": 無法生成"); continue; }
      for (const part of [.6, .3]) for (const skill of lab.Ec[id]) {
        b.hp = b.maxHp * part; b.hiddenUntil = 0;
        try {
          const secs = skill.run(w, b, { aim: () => ({ x: w.player.x, y: w.player.y }), rnd: Math.random });
          if (!(secs > 0 && secs < 12)) errors.push(`${id} ${skill.name}: ${secs} 秒`);
        } catch (error) { errors.push(`${id} ${skill.name}: ${error.stack}`); }
        await wait(120);
      }
      await wait(1500);
      w.vanishEnemy(b);
    }
    return errors;
  }, bosses);
}

// 角色：等級 99、同階（含以下）評分最高的裝備各一件，升級隨機選，簡單的繞圈走位。
async function fight(page, id, job, advancedJob) {
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.lab && document.querySelector("#sp-play")?.disabled === false, null, { timeout: 120000 });
  return page.evaluate(async ({ id, job, advancedJob }) => {
    lab.hide();
    const stage = lab.We.find(s => s.id === id), hero = lab.hero("bal-" + job, [lab.We.find(s => s.id === stage.after).mvp.id], { job, promotion: job, advancedJob });
    const used = new Set();
    for (const { id: slot, gear } of lab.ua) {
      let best = null;
      for (const [itemId, def] of Object.entries(lab.Ae)) {
        if (def.slot !== gear || used.has(itemId)) continue;
        if (def.jobs && !def.jobs.includes(job) && !def.jobs.includes(hero.job)) continue;
        const inst = { ...lab.Lh(Number(itemId), lab.ig(Number(itemId), 4)), quality: 4, tier: stage.tier, refine: 10, affixes: [] };
        let score; try { score = lab.Xo(inst, job, hero); } catch { continue; }
        if (Number.isFinite(score) && (!best || score > best.score)) best = { inst, score, itemId };
      }
      if (best) { used.add(best.itemId); hero.inventory.push(best.inst); hero.equipped[slot] = best.inst.uid; }
    }
    lab.io(hero);
    const gs = lab.hl(lab.st(hero.id));
    await lab.Zi(lab.st(hero.id), undefined, { ...lab.An, bank: 1 }, id);
    const w = lab.world(); await w.world3d.whenReady();
    w.autoPick = true;
    let hurt = 0, downs = [], low = 1, seen = new Set(), deaths = 0;
    const died = new Map(), begun = performance.now();
    const max = () => w.stats.maxHp;
    let last = w.hp;
    while (w.time < 715 && performance.now() - begun < 200000) {
      for (let i = 0; i < 60 && w.time < 715; i++) {
        if (w.state === "levelup" && w.pendingLevelUps <= 0) w.state = "playing";
        if (w.state !== "playing") break;
        const a = w.time * .55; lab._t.move.x = Math.cos(a); lab._t.move.y = Math.sin(a);
        w.tick(lab.Is.STEP);
        if (w.hp < last) hurt += last - w.hp;
        last = w.hp; low = Math.min(low, w.hp / max());
        for (const b of w.bosses) if (!seen.has(b)) seen.add(b), died.set(b, { id: b.def.id, up: w.time });
        for (const [b, d] of died) if (b.dead && !d.down) d.down = w.time;
        if (w.player.dead) { deaths++; break; }
      }
      if (w.player.dead || w.closeAt >= 0) break;
      await new Promise(r => setTimeout(r, 0));
    }
    return { gs, time: Math.round(w.time), dead: w.player.dead, state: w.state, maxHp: Math.round(max()), hurt: Math.round(hurt), low: +low.toFixed(2), level: w.level, weapons: w.weapons.map(x => x.id + x.rank), alive: w.enemies.filter(e => !e.dead).length,
      bosses: [...died.values()].map(d => `${d.id} ${Math.round(d.up)}→${d.down ? Math.round(d.down) : "未倒"}`) };
  }, { id, job, advancedJob });
}

try {
  const { page, errors } = lab;
  for (const id of ids) {
    const seen = errors.length;
    try {
      if (balance) {
        for (const [job, advanced] of [["knight", "lord_knight"], ["wizard", "high_wizard"]]) console.log(id, job, JSON.stringify(await fight(page, id, job, advanced)));
        continue;
      }
      let broken = null;
      const r = await runStage(page, id, { shot: async name => {
        if (name === "boss") { // 第一隻頭目還在場時順便試全部頭目的低血量招式
          const bosses = await page.evaluate(id => lab.pt[id].bosses, id);
          broken = await phases(page, bosses);
        }
        await page.screenshot({ path: fileURLToPath(new URL(`stage-${id}-${name}.png`, out)) });
      } });
      assert.deepEqual(broken, [], "低血量招式");
      assert.deepEqual(r.gates, { withoutPrevious: false, lowGear: false, open: true, nextBefore: false }, "解鎖條件");
      assert.ok(r.start.walkable && r.start.room >= 2, "起點要能走動");
      for (const [mob, m] of Object.entries(r.mobs.list)) assert.ok(m.spawned && m.loaded && !m.inWall && m.hp > 0 && m.drops && m.name !== mob, mob + " " + JSON.stringify(m));
      assert.ok(r.mobs.stuck.length <= r.mobs.alive * .03, "怪物卡在牆裡：" + r.mobs.stuck);
      const plans = chapter4.skills(new Proxy({}, { get: () => () => 0 }));
      const names = new Set(Object.values(plans).flat().map(s => s[0]));
      for (const b of r.bosses) {
        assert.deepEqual(b.errors, [], b.id);
        assert.ok(b.skills.length >= (b.boss === "mvp" ? 4 : 3) && b.brain && b.drops, JSON.stringify(b));
        for (const name of b.skills) assert.ok(names.has(name), `${b.id} 沒有用到章節檔的招式：${name}`);
      }
      assert.ok(r.after.defeated && r.after.cleared, "過關紀錄");
      assert.ok(r.after.next.every(n => n.open), "解鎖下一張");
      assert.deepEqual(errors.slice(seen), []);
      console.log(`ok  ${id}  頭目 ${r.bosses.map(b => `${b.name}(${b.skills.length}招)`).join("、")}`);
    } catch (error) {
      failed++;
      console.error(`FAIL ${id}: ${error.stack}\n${errors.slice(seen).join("\n").slice(0, 2500)}`);
      console.error(await page.evaluate(() => { const w = lab.world(); return w && JSON.stringify({ time: w.time, state: w.state, closeAt: w.closeAt, mvpUntil: w.mvpUntil, nextBoss: w.nextBoss, dead: w.player.dead, bosses: w.bosses.map(b => [b.def.id, b.hp, b.dead]) }); }));
      await page.screenshot({ path: fileURLToPath(new URL(`stage-${id}-fail.png`, out)) });
      await page.reload(); await page.waitForFunction(() => window.lab && document.querySelector("#sp-play")?.disabled === false, null, { timeout: 120000 }); await page.evaluate(() => lab.hide());
    }
  }
} finally { await lab.close(); }
assert.equal(failed, 0, `${failed} 張關卡沒過`);
console.log("DONE");
