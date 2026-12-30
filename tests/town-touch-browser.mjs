// 真瀏覽器：手機上城裡每一頁與角色頁的按鈕，可按範圍至少 36px，而且頁面不會橫向超出。
//   --list 只列出太小的，不中斷；--shots 每頁截圖
import { strict as assert } from "node:assert";
import { openLab } from "./helpers/jobs-lab.mjs";
const LIST = process.argv.includes("--list"), SHOTS = process.argv.includes("--shots"), sizes = { land: { width: 844, height: 390 }, phone: { width: 390, height: 844 } };
const only = process.argv.find(a => a.startsWith("--size="))?.slice(7), bad = [];
const TALKS = ["presets", "vendor", "smith", "jeweler", "petkeeper", "chronicle", "event", "stylist", "librarian", "captain", "festival", "tower", "xmas", "skilltest"], TABS = ["equip", "inv", "cards", "pets", "cos", "stats", "talents"];
for (const [size, viewport] of Object.entries(sizes)) {
  if (only && only !== size) continue;
  const lab = await openLab({ viewport, mobile: true, patch: source => source + "\nwindow.oneCapsule = () => { const s = Pt(); s.materials = { ...s.materials, 25761: 1, 22682: 40 }; Yo(s); };" });
  try {
    const page = await lab.person("touch"); page.setDefaultTimeout(15000);
    await page.evaluate(async () => { oneCapsule(); const c = jobsLab.hero("rune_knight", { third: 0 }); jobsLab.tree.switchTree(c, true); await jobsLab.enter(c); });
    await page.waitForFunction(() => jobsLab.plaza() && document.querySelector("#loading").classList.contains("hidden"));
    const small = async where => {
      await page.waitForTimeout(350);
      const found = await page.evaluate(() => {
        const seen = new Map(), top = [...document.querySelectorAll(".screen:not(.hidden), .overlay:not(.hidden), #npc-dialog:not(.hidden), #charpanel:not(.hidden)")];
        for (const el of document.querySelectorAll("button, select, input, summary, label:has(input), [role=button]")) {
          if (el.matches("input[type=range], input[type=file]") || el.closest("#lobby-ui, #hud, .lobby, #lobby-hud, #chat, #town-chat") || el.disabled) continue;
          const hold = el.matches("input[type=checkbox], input[type=radio]") ? el.closest("label") ?? el : el, r = hold.getBoundingClientRect(), s = getComputedStyle(hold);
          if (!r.width || !r.height || s.visibility === "hidden" || !hold.checkVisibility?.({ opacityProperty: true })) continue;
          if (r.height >= 35.5) continue;
          const x = r.x + r.width / 2, y = r.y + r.height / 2, hit = x > 0 && y > 0 && x < innerWidth && y < innerHeight ? document.elementFromPoint(x, y) : null;
          if (hit && !hold.contains(hit) && !hit.contains(hold)) continue;
          const key = (hold.id ? "#" + hold.id : hold.tagName.toLowerCase() + "." + [...hold.classList].join(".")) + " < " + (hold.parentElement.id || hold.parentElement.className);
          const old = seen.get(key); seen.set(key, { n: (old?.n ?? 0) + 1, size: `${Math.round(r.width)}×${Math.round(r.height)}`, text: hold.textContent.trim().slice(0, 12) });
        }
        return { list: [...seen].map(([k, v]) => `${k} ${v.size} ×${v.n} 「${v.text}」`), wide: document.documentElement.scrollWidth - innerWidth };
      });
      for (const line of found.list) bad.push(`${size} ${where}: ${line}`);
      if (found.wide > 1) bad.push(`${size} ${where}: 橫向超出 ${found.wide}`);
      if (SHOTS) await lab.shot(page, `touch-${size}-${where}`);
    };
    // 直接叫出 NPC 的對話，不用走過去；關掉時一層一層退。
    const close = async () => { for (let i = 0; i < 6 && await page.evaluate(() => !!document.querySelector(".overlay:not(.hidden), .screen:not(.hidden):not(#loading), #npc-dialog:not(.hidden)")); i++) { await page.keyboard.press("Escape"); await page.waitForTimeout(150); await page.evaluate(() => { const box = document.querySelector("#npc-dialog:not(.hidden)"); box?.querySelector("#npc-options button:last-child")?.click(); }); } };
    const tabs = () => page.evaluate(() => { window.touchTabs = [...document.querySelectorAll(".tabs .tab-btn, .tabs [role=tab]")].filter(b => b.checkVisibility?.() && b.getBoundingClientRect().width && !b.closest("#npc-dialog")); return touchTabs.length; });
    await page.evaluate(() => jobsLab.openCharacter()); await page.locator("#charpanel").waitFor();
    for (const tab of TABS) { const b = page.locator(`#charpanel [data-tab="${tab}"]`); if (await b.count()) { await b.first().evaluate(el => el.click()); await small("角色-" + tab); } }
    await close();
    for (const id of TALKS) {
      if (!await page.evaluate(id => { const npc = jobsLab.lobby().npcs.find(n => n.id === id); npc?.onTalk(); return !!npc; }, id)) { console.log("沒有", id); continue; }
      await small(id);
      for (let i = 1, n = await tabs(); i < n; i++) { await page.evaluate(i => touchTabs[i]?.click(), i); await small(`${id}-${i}`); await tabs(); }
      if (id === "vendor") for (const i of [1, 2]) { await page.evaluate(i => document.querySelectorAll(".cu-modes .inv-chip")[i]?.click(), i); await small(`vendor-卡片用途-${i}`); }
      await close();
    }
    assert.deepEqual(lab.errors ?? [], []);
  } finally { await lab.close(); }
}
console.log(bad.join("\n") || "PASS 按鈕都夠大");
if (!LIST) assert.equal(bad.length, 0);
