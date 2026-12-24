// MVP 掉的卡片會自己飛到玩家身上：站著不動也收得到；一般怪與小王的卡片照舊留在地上等人撿。
import { strict as assert } from "node:assert";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { openStageLab } from "./helpers/stage-lab.mjs";

const hook = `Object.assign(window.lab, { Pt, Yo, dg, monsterCards });`;
const lab = await openStageLab({ hook }), { page } = lab;
const out = new URL("../test-results/", import.meta.url);
await mkdir(out, { recursive: true });
try {
  const run = await page.evaluate(async () => {
    const hero = lab.hero("mvpcard");
    lab.Yo({ ...lab.Pt(), cards: {}, cardPity: {} });
    await lab.Zi(lab.st(hero.id), undefined, { ...lab.An }, "prontera");
    const w = lab.world(); await w.world3d.whenReady();
    w.god = true; w.events.onDrop = () => { w.state = "playing"; };
    const ids = Object.keys(lab.Xe), pick = boss => ids.find(id => lab.Xe[id].boss === boss && lab.dg[id] && w.cardOdds({ def: lab.Xe[id] }) > 0);
    const odds = w.cardOdds, cards = () => w.pickups.filter(p => p.kind === "card" && !p.dead);
    // 機率調成 1：一定掉卡。每種怪都在 600 像素外倒下，之後只推進掉落物。
    const kill = id => {
      const before = new Set(w.pickups), held = w.runCards.length;
      const e = w.spawnEnemy(id, 1, false, { x: w.player.x + 600, y: w.player.y });
      try { w.cardOdds = () => 1; w.killEnemy(e, true); } finally { w.cardOdds = odds; }
      const dropped = cards().filter(p => !before.has(p)).length;
      for (let i = 0; i < 120; i++) w.updatePickups(1 / 60);
      const left = cards().filter(p => !before.has(p)).length;
      return { id, dropped, left, got: w.runCards.length - held };
    };
    const at = [w.player.x, w.player.y];
    const mob = kill("poring"), mini = kill(pick("mini")), mvp = kill(pick("mvp"));
    // 保底掉的卡也一樣
    const id = pick("mvp"), held = w.runCards.length;
    const real = w.cardPity.kill; w.cardPity.kill = () => true;
    w.countCardPity({ def: lab.Xe[id], x: w.player.x + 600, y: w.player.y }, .1); w.cardPity.kill = real;
    const waiting = cards().length;
    for (let i = 0; i < 120; i++) w.updatePickups(1 / 60);
    return { mob, mini, mvp, pity: { got: w.runCards.length - held, gone: waiting - cards().length }, still: at[0] === w.player.x && at[1] === w.player.y };
  });
  console.log(JSON.stringify(run));
  assert.ok(run.still, "玩家沒有移動");
  for (const other of [run.mob, run.mini]) { assert.ok(other.dropped >= 1); assert.equal(other.left, other.dropped); assert.equal(other.got, 0); }
  assert.ok(run.mvp.dropped >= 1);
  assert.equal(run.mvp.left, 0);
  assert.equal(run.mvp.got, run.mvp.dropped, "不重複也不遺失");
  assert.deepEqual(run.pity, { got: 1, gone: 1 });
  await page.screenshot({ path: fileURLToPath(new URL("mvp-card.png", out)) });
  assert.deepEqual(lab.errors, []);
  console.log("PASS content-mvp-card");
} finally { await lab.close(); }
