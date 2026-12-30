// 真瀏覽器：燈籠節的限定品在一般關卡真的拿得到。在真的戰鬥裡擊殺接手的怪物，看掉落物裡有沒有每一件；
// 造型、染色、圖鑑來源、舊存檔也一起檢查。加 --table 會印出「物品 → 地點與機率」對照表。
import assert from "node:assert/strict";
import { openStageHost, openStageLab } from "./helpers/stage-lab.mjs";
import { BOSS_CARDS, EGG_HOSTS, HATS, HOSTS, LATE } from "../ro-survivors-frontend-2026-12-02/extensions/content/lantern-end.js";

const HOOK = `\nlab.L = { _a, dg, $n, bi, wikiPets, Ga, Zt, jt, kt, oC, Jv, jE, wa, ad, Pt, Yo, rates: mobDropRates, xn, un, eK, sK, sources: wikiSources, e3, MI, sC, Xn, js, Lv, $h, fI, gy, ticks: gI, isRetired, extra: contentItems, S, best: _1, targets: exchangeTargets, stageOpen: Ff, oR };`;
const STAGES = ["byalan", "payon", "payon_cave", "labyrinth"], host = await openStageHost(), labs = [];
const open = async () => { const lab = await openStageLab({ hook: HOOK, host }); labs.push(lab); return lab; };
try {
  const { page, errors } = await open();
  // 每一件該在哪裡
  const plan = await page.evaluate(({ HOSTS, BOSS_CARDS, LATE, EGG_HOSTS }) => {
    const { L, We, qi, Ae, Xe } = lab, out = [];
    const where = mob => We.filter(s => s.map && !s.season && !s.storyOnly && !L.isRetired(s.id) && [...s.monsters, ...s.minis.map(m => m.id), s.mvp.id].includes(mob)).map(s => s.id);
    for (const [from, mob] of Object.entries(HOSTS)) {
      const rates = L.rates(mob, lab.pt[where(mob)[0]]);
      for (const row of qi[from]) if (!row.extra && !LATE[row.id]) out.push({ kind: "gear", id: row.id, name: L.kt(row.id), from, mob, stages: where(mob), rate: rates.gear.get(row.id) });
      const card = BOSS_CARDS[from] ?? L.dg[from];
      if (card) out.push({ kind: "card", id: card, name: L.jt(card), from, mob, stages: where(mob), rate: rates.cards.get(card) });
    }
    for (const [id, { host: mob }] of Object.entries(LATE)) out.push({ kind: "gear", id: Number(id), name: L.kt(id), from: "wanderer", mob, stages: where(mob), rate: L.rates(mob, lab.pt[where(mob)[0]]).gear.get(Number(id)), peer: L.rates(mob, lab.pt[where(mob)[0]]).gear.get(2507) });
    for (const [pet, mob] of Object.entries(EGG_HOSTS)) out.push({ kind: "egg", id: L.$n[pet].egg, name: L.$n[pet].petName ?? lab.uu(pet), from: pet, mob, stages: where(mob), rate: L.un(!!Xe[mob].boss) * (pet === "dark_snake_lord" ? 1 : .3), hint: L.$n[pet].hint(L.S), secret: L.$n[pet].secret, listed: L.wikiPets.includes(L.$n[pet]) && L.bi.includes(L.$n[pet]) });
    return out.map(row => ({ ...row, mobName: lab.uu(row.mob), place: row.stages.map(id => We.find(s => s.id === id).name) }));
  }, { HOSTS, BOSS_CARDS, LATE, EGG_HOSTS });
  assert.equal(plan.filter(r => r.kind === "gear").length, 33); assert.equal(plan.filter(r => r.kind === "card").length, 11); assert.equal(plan.filter(r => r.kind === "egg").length, 3);
  for (const row of plan.filter(r => r.peer)) { assert.equal(row.rate, row.peer, "和同一隻小王的伯爵斗篷一樣"); assert.deepEqual(row.stages, ["labyrinth"]); }
  for (const row of plan) { assert.ok(row.rate > 0, `${row.name} 沒有機率`); assert.ok(row.stages.some(s => STAGES.includes(s)), `${row.name} 不在一般關卡`); }
  for (const egg of plan.filter(r => r.kind === "egg")) { assert.equal(egg.secret, false); assert.ok(egg.listed); assert.match(egg.hint, /掉落寵物蛋（.*斐揚森林/); assert.doesNotMatch(egg.hint, /燈籠節|Ms008/); }

  // 真的打：三個關卡各開一頁，用遊戲自己的擊殺流程，直到每一件都掉出來。
  const kill = async stage => {
    const lab = await open(), want = plan.filter(r => r.stages.includes(stage)).map(r => ({ kind: r.kind, id: r.id, mob: r.mob }));
    const result = await lab.page.evaluate(async ({ stage, want }) => {
      const hero = lab.hero("d-" + stage, lab.We.map(s => s.mvp?.id).filter(Boolean));
      await lab.Zi(lab.st(hero.id), undefined, { ...lab.An, bank: 1 }, stage);
      const w = lab.world(); await w.world3d.whenReady(); w.god = true;
      const found = {}, kills = {}, end = performance.now() + 60000, pick = w.dropPickup;
      let mob;
      w.dropPickup = (kind, x, y, value, ref) => { const k = { loot: "gear", card: "card", egg: "egg" }[kind]; if (k) (found[`${k}/${ref}/${mob}`] ??= kills[mob]); };
      w.dropJewel = () => {}; /* 第 3 階小王另外掉的寶石，和這裡無關 */ w.world3d.addFx = () => {}; w.addFx = () => {}; w.events.onBosses = w.events.onAnnounce = w.events.onLoot = () => {};
      const left = () => want.filter(r => !found[`${r.kind}/${r.id}/${r.mob}`]);
      while (left().length && performance.now() < end) {
        for (const name of new Set(left().map(r => r.mob))) for (let i = 0; i < 40; i++) {
          mob = name; kills[mob] = (kills[mob] ?? 0) + 1; w.mobLoot = 0; w.noEgg?.clear?.();
          let e = w.spawnEnemy(name, 1, false); for (let n = 0; !e && n < 100; n++) { await new Promise(r => setTimeout(r, 100)); e = w.spawnEnemy(name, 1, false); /* 圖還在下載 */ } if (!e) throw Error("沒生出 " + name);
          e.hiddenUntil = 0; w.killEnemy(e); w.state = "playing"; w.closeAt = undefined;
          w.enemies = w.enemies.filter(x => x !== e); w.bosses = w.bosses.filter(x => x !== e); e.destroy?.();
        }
        w.runCards.length = 0; await new Promise(r => setTimeout(r));
      }
      w.dropPickup = pick; return { missing: left(), kills, found };
    }, { stage, want });
    assert.deepEqual(result.missing, [], `${stage} 還沒掉：${JSON.stringify(result.missing)}／擊殺 ${JSON.stringify(result.kills)}`);
    await lab.close(); return [stage, result];
  };
  const seen = await Promise.all(STAGES.map(kill));

  // 造型：小王 200 次、主王 30 次就到手，少一次不行；頭目都在現有關卡。
  const hats = await page.evaluate(HATS => {
    const { L } = lab, open = new Set(lab.We.filter(s => s.map && !s.season && !s.storyOnly && !L.isRetired(s.id)).flatMap(s => [...s.minis.map(m => m.id), s.mvp.id]));
    const balls = Object.values(L._a).filter(c => [0, 1, 2].includes(c.ball)), rows = [];
    for (const [id, boss] of Object.entries(HATS)) {
      const at = n => { const s = L.wa(); s.kills = { [boss]: n }; L.ad(s); L.oC(); return L.Jv().has(Number(id)); };
      rows.push({ id: Number(id), name: L.kt(id), boss: lab.uu(boss), stage: lab.We.find(s => s.map && !s.season && !s.storyOnly && !L.isRetired(s.id) && [...s.minis.map(m => m.id), s.mvp.id].includes(boss))?.name, live: open.has(boss), ball: L._a[id].ball, goal: L._a[id].killGoal ?? 200, early: at((L._a[id].killGoal ?? 200) - 1), got: at(L._a[id].killGoal ?? 200), achievements: L.Ga.filter(a => a.reward === Number(id) && a.goal === (L._a[id].killGoal ?? 200) && a.vars.n === a.goal).length });
    }
    return { rows, uncovered: balls.filter(c => !c.kills).map(c => c.id), total: balls.length, snake: L._a[5464].kills, snakeGoal: L._a[5464].killGoal, ids: L.Ga.length - new Set(L.Ga.map(a => a.id)).size };
  }, HATS);
  assert.equal(hats.total, 49); assert.deepEqual(hats.uncovered, []); assert.equal(hats.ids, 0, "成就編號重複");
  assert.ok(hats.snake.includes("c4f_white_lady")); assert.equal(new Set(Object.values(HATS)).size, 48);
  assert.equal(hats.rows.filter(r => r.goal === 30).length, 17); assert.equal(hats.rows.filter(r => r.goal === 200).length, 31); assert.equal(hats.snakeGoal, undefined, "素貞娃娃頭飾照舊 200 次");
  for (const row of hats.rows) assert.equal(row.goal, row.ball === 0 ? 200 : 30, JSON.stringify(row));
  for (const row of hats.rows) assert.deepEqual([row.live, row.early, row.got, row.achievements], [true, false, true, 1], JSON.stringify(row));

  // 圖鑑、階級、入口、兌換
  const misc = await page.evaluate(({ ids, LATE }) => {
    const { L, We, qi, Ae } = lab, lou = We.findIndex(s => s.id === "louyang"), src = (map, id) => L.sources(map.get(id) ?? []);
    const bad = ids.filter(r => r.kind !== "egg").filter(r => { const rows = src(r.kind === "gear" ? L.eK() : L.sK(), r.id); return !rows.some(x => x.mob === r.mob) || rows.some(x => x.stage === lou); });
    // 這次加的列拿掉之後，每件裝備的等級階級都要一樣（舊裝備靠它推算階級）。
    const tier = () => { L.gy.clear(); return Object.fromEntries(Object.keys(Ae).map(id => [id, We.find(s => !s.season && Number(s.levels.match(/\d+/g).pop()) >= L.fI({ itemId: Number(id) }))?.tier])); };
    const now = tier(), saved = {}; for (const r of ids) if (r.kind === "gear") { saved[r.mob] ??= qi[r.mob]; qi[r.mob] = qi[r.mob].filter(x => x.id !== r.id); }
    const old = tier(); Object.assign(qi, saved); L.gy.clear();
    return { bad, tiers: Object.keys(now).filter(id => now[id] !== old[id]).map(id => [id, old[id], now[id], lab.qi && We.filter(s => [...s.monsters, ...s.minis.map(m => m.id), s.mvp.id].some(m => qi[m]?.some(r => r.id == id))).map(s => s.id + s.levels).join()]), late: Object.keys(LATE).map(id => Object.entries(qi).filter(([, l]) => l.some(r => r.id === Number(id))).map(e => e[0])),
      open: L.stageOpen(lab.hero("all", We.map(s => s.mvp?.id).filter(Boolean)), 99999).includes(lou) };
  }, { ids: plan, LATE });
  assert.deepEqual(misc.bad, []); assert.deepEqual(misc.tiers, []); assert.deepEqual(misc.late.map(l => l.sort()), [["sasquatch", "wanderer"]]); assert.equal(misc.open, false, "燈籠節入口要關著");

  // 舊存檔：已有的造型、染色、寵物、裝備、卡片、扭蛋重新整理後都還在，也不會被改動。
  const before = await page.evaluate(() => {
    const { L } = lab, s = L.Pt(), hero = lab.hero("old");
    s.inventory.push({ uid: "old-1", itemId: 20813, quality: 4, affixes: [], cards: [], tier: 2, ilvl: 30 }, { uid: "old-2", itemId: 1218, quality: 2, affixes: [], cards: [], tier: 2, ilvl: 26 });
    s.cards = { 4330: 2, 4195: 1 }; s.materials = { 25761: 3, 22682: 45, 7555: 1 }; L.Yo(s); L.jE([5364, 2206]); L.MI("Shadow");
    return { inv: L.Pt().inventory.map(i => [i.uid, i.itemId, i.tier]), cards: L.Pt().cards, materials: L.Pt().materials, dye: L.e3("Shadow") };
  });
  await page.evaluate(async () => { await (await import("./save-storage.js")).progressStorage.flush(); });
  await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForFunction(() => window.lab && document.querySelector("#sp-play")?.disabled === false, null, { timeout: 60000 });
  const after = await page.evaluate(() => { const { L } = lab; return { inv: L.Pt().inventory.map(i => [i.uid, i.itemId, i.tier]), cards: L.Pt().cards, materials: L.Pt().materials, dye: L.e3("Shadow"), hats: [5364, 2206].map(id => L.Jv().has(id)) }; });
  assert.deepEqual(after, { ...before, hats: [true, true] }); assert.equal(before.dye, true);
  assert.deepEqual(errors, []);

  if (process.argv.includes("--table")) {
    for (const r of plan) console.log([r.kind, r.id, r.name, r.place.join("、"), r.mobName, (r.rate * 100).toFixed(3) + "%", "實打第 " + seen.map(([, x]) => x.found[`${r.kind}/${r.id}/${r.mob}`]).find(Boolean) + " 隻掉出"].join("｜"));
    for (const r of hats.rows) console.log(["hat", r.id, r.name, r.stage, r.boss, `${r.goal} 次`].join("｜"));
  }
  console.log(`PASS 燈籠節限定品：裝備 33、卡片 11、寵物 3 都真的掉出來，造型 49、舊存檔正常`);
} finally { for (const lab of labs) await lab.close().catch(() => {}); await host.close(); }
