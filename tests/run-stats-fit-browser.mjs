// 真瀏覽器：本局素質面板在各種視窗與介面縮放下都完整留在畫面內、不蓋到招式列與聊天鈕；一轉和滿配（有溢出說明）都要看得完，放不下才捲。
import { strict as assert } from "node:assert";
import { openLab } from "./helpers/jobs-lab.mjs";
const SIZES = [[1920, 1080], [1920, 950], [1536, 730], [1366, 768], [1280, 650], [390, 844, 1], [844, 390, 1]].filter(([w, h]) => !process.argv[2] || process.argv[2] === `${w}x${h}`), rows = [];
const phoneSizes = SIZES.filter(s => s[2]), pcSizes = SIZES.filter(s => !s[2]);
for (const group of [pcSizes, ...phoneSizes.map(s => [s])]) {
  if (!group.length) continue;
  const phone = !!group[0][2], lab = await openLab({ viewport: { width: group[0][0], height: group[0][1] }, ...phone ? { mobile: true } : {} });
  try {
    const page = await lab.person("fit"); page.setDefaultTimeout(20000);
    for (const kind of ["一轉", "滿配"]) {
      await page.evaluate(async kind => { const c = kind === "滿配" ? jobsLab.hero("rune_knight", { third: 0 }) : { ...jobsLab.hero("rune_knight", { third: false }), job: "swordsman", level: 5, jobLevel: 5, talents: {}, equipped: {} }; if (kind === "一轉") { delete c.advancedJob; delete c.promotion; delete c.spec; delete c.secondarySpec; } await jobsLab.enter(c); }, kind);
      await page.waitForFunction(() => jobsLab.plaza() && document.querySelector("#loading").classList.contains("hidden"));
      // 組隊時聊天框會搬進戰鬥畫面：借大廳那一個，塞幾行訊息。
      await page.evaluate(() => { const chat = document.querySelector("#lobby-chat").cloneNode(true); chat.classList.remove("hidden", "collapsed"); chat.classList.add("on"); chat.querySelector("#chat-log").innerHTML = Array.from({ length: 12 }, (_, i) => `<div>隊友：第 ${i + 1} 句話，測試聊天框高度</div>`).join(""); window.teamChat = chat; });
      await page.evaluate(() => jobsLab.launch("jobs-lab", "payon")); await page.locator("#loading").waitFor({ state: "hidden" });
      await page.evaluate(kind => { const g = jobsLab.world(); g.hurtPlayer = () => {}; g.gainExp = () => {}; if (kind === "滿配") { const re = g.recomputeStats; g.recomputeStats = function (...a) { re.apply(this, a); Object.assign(this.stats, { critChance: 1.4, doubleChance: 1.3, armor: 12, lifesteal: .04, regen: 3, extraProjectiles: 2 }); }; g.recomputeStats(); } }, kind);
      for (let i = 0; i < 40 && await page.evaluate(() => jobsLab.world().time) < 5.5; i++) { if (await page.evaluate(() => jobsLab.world().state) !== "playing") await page.keyboard.press("1"); await page.waitForTimeout(300); }
      if (phone) await page.locator("#run-stats-btn").click(); else await page.keyboard.press("c");
      await page.locator("#run-stats").waitFor();
      for (const [width, height] of group) for (const party of [false, true]) {
        await page.setViewportSize({ width, height }); await page.evaluate(on => { document.body.classList.toggle("in-standalone-party-battle", on); if (on) document.querySelector("#hud").append(teamChat); else teamChat.remove(); }, party); await page.waitForTimeout(400);
        const r = await page.evaluate(() => { const q = s => { const e = document.querySelector(s), b = e?.getBoundingClientRect(); return e && b.width && getComputedStyle(e).visibility !== "hidden" ? [b.left, b.top, b.right, b.bottom].map(Math.round) : null; }, body = document.querySelector("#run-stats .rs-body"), p = q("#run-stats");
          const hit = s => { const o = q(s); return !!o && o[0] < p[2] - 1 && p[0] < o[2] - 1 && o[1] < p[3] - 1 && p[1] < o[3] - 1; };
          return { ui: getComputedStyle(document.documentElement).getPropertyValue("--ui"), panel: p, scroll: [body.scrollHeight, body.clientHeight], over: !!document.querySelector(".rs-over"), hits: ["#skillbar", "#runitems", "#battle-controls", "#world-button", "#timer-box", "#basic-info", "#lobby-chat", "#run-party"].filter(hit), chat: q("#lobby-chat"), top: [.1, .5, .9].every(k => document.elementFromPoint((p[0] + p[2]) / 2, p[1] + (p[3] - p[1]) * k)?.closest("#run-stats")) }; });
        const name = `${width}x${height} ${kind}${party ? " 組隊" : ""}`; rows.push([name, r]); console.log(name, JSON.stringify(r));
        await lab.shot(page, `fit-${width}x${height}-${kind === "滿配" ? "full" : "first"}${party ? "-party" : ""}`);
      }
      await page.evaluate(() => { document.body.classList.remove("in-standalone-party-battle"); teamChat.remove(); }); await page.setViewportSize({ width: group[0][0], height: group[0][1] });
    }
    assert.deepEqual(lab.errors ?? [], []);
  } finally { await lab.close(); }
}
for (const [name, r] of rows) { const [w, h] = name.split(" ")[0].split("x").map(Number); assert.ok(r.panel[0] >= 0 && r.panel[1] >= 0 && r.panel[2] <= w && r.panel[3] <= h, `${name} 超出畫面 ${r.panel}`); // 橫向手機放不下兩個，打開面板時面板在上面
  assert.ok(r.top, `${name} 面板被別的東西蓋住`); assert.deepEqual(r.hits.filter(id => !(h < 500 && id === "#lobby-chat")), [], `${name} 蓋到東西`); if (name.includes("組隊")) assert.ok(r.chat, `${name} 聊天框沒出現`); if (w > 900 && !(h < 700 && name.includes("組隊"))) assert.ok(r.scroll[0] <= r.scroll[1] + 1, `${name} 要捲才看得完 ${r.scroll}`); if (name.includes("滿配")) assert.ok(r.over, `${name} 沒有溢出說明`); }
console.log("PASS");
