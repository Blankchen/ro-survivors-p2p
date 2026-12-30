// 公會戰配點頁：不連帳號與公會伺服器，直接用測試角色打開，跑一次加點、復原、重置、儲存、關掉重開再載入。電腦與手機寬度都測。
import { strict as assert } from "node:assert";
import { fileURLToPath } from "node:url";
import { openLab, out } from "./helpers/jobs-lab.mjs";
const patch = source => { const at = "        war: {\n          appearance(character)"; assert.equal(source.split(at).length, 2); return source.replace(at, "        war: window.warNative = {\n          appearance(character)"); };
const HEROES = {
  one: { job: "archer", talents: { "archer.0.owls_eye": 5, "archer.0.ds_dmg": 4 }, tab: "archer", node: "archer.0.ds_dmg" },
  two: { job: "hunter", spec: 0, talents: { "archer.0.owls_eye": 5, "archer.0.ds_dmg": 5, "hunter.0.blitz": 1, "hunter.0.hawk_eye": 5, "hunter.0.blitz_cd": 2, "hunter.0.plumage": 5, "hunter.0.keen_eye": 5 }, tab: "hunter", node: "hunter.0.blitz_cd" },
};
for (const [size, [viewport, mobile]] of Object.entries({ pc: [{ width: 1280, height: 800 }], phone: [{ width: 390, height: 844 }, true], land: [{ width: 844, height: 390 }, true] })) {
  const lab = await openLab({ viewport, mobile, patch });
  try {
    const page = await lab.person("war"); page.setDefaultTimeout(15000);
    for (const [stage, hero] of Object.entries(HEROES)) {
      const name = `${size} ${stage}`, war = page.locator("#guild-war"), rank = async () => (await war.locator(`[data-t="${hero.node}"] .rank`).textContent()).trim();
      const shot = label => page.screenshot({ path: fileURLToPath(new URL(`guild-war-${size}-${stage}-${label}.png`, out)) });
      const open = () => page.evaluate(async hero => {
        const { openGuildWar } = await import(new URL("./standalone-guild-war.js", document.baseURI).href);
        window.warHero ??= {}; const c = window.warHero[hero.job] ??= structuredClone(hero);
        openGuildWar({ profile: { name: "測試", look: { job: "archer", promotion: c.job === "archer" ? undefined : c.job, gender: "m", hair: 1, hairColor: 0, cloth: 0, equip: {} } }, guild: "測試公會", member: "test-member",
          native: window.warNative, current: c, getParty: () => null, takeParty() {}, ticket: async () => null, suspend() {}, resume: () => true, onClose() {}, getMerit: () => 0 });
      }, hero);
      const tab = async () => { await war.locator('[data-war-tab="talents"]').click(); await war.locator(`[data-job="${hero.tab}"]`).click(); };
      await open(); await war.waitFor(); await tab();
      const [now, max] = (await rank()).split("/").map(Number); assert.equal(now, max - 1, `${name} 帶入角色配點`);
      const box = await page.evaluate(() => { const root = document.querySelector("#guild-war"), r = s => root.querySelector(s).getBoundingClientRect();
        return { bar: r(".sk-bar").top, tree: r(".tree-col").top, text: root.querySelector(".sk-bar").innerText, wide: root.scrollWidth <= root.clientWidth + 1, small: [...root.querySelectorAll(".sk-bar button")].filter(b => b.offsetParent).map(b => [b.innerText, b.getBoundingClientRect().height]).filter(b => b[1] < 39.5) }; });
      assert.ok(box.bar < box.tree, `${name} 點數列在樹上方`); assert.match(box.text, /剩餘天賦點數 \d+/); assert.ok(box.wide, `${name} 不可左右捲動`); assert.deepEqual(box.small, [], `${name} 按鈕太小`);
      await shot("open");
      // 加點：先看說明再按＋；復原退回原樣。
      const node = war.locator(`[data-t="${hero.node}"]`), pop = war.locator(".talent-pop"), undo = war.locator("#cp-tree-undo");
      assert.ok(await undo.isDisabled()); await node.click(); await pop.waitFor(); assert.equal(await rank(), `${now}/${max}`, "只看說明不加點"); await shot("pop");
      await pop.locator('[data-d="1"]').click(); assert.equal(await rank(), `${max}/${max}`); await page.keyboard.press("Escape"); assert.ok(await war.isVisible(), "Esc 只關說明");
      await undo.click(); assert.equal(await rank(), `${now}/${max}`, `${name} 復原加點`);
      // 重置：先確認；取消不動，確認後歸零，還能復原。
      const reset = war.locator("[data-war-reset]"), dialog = war.locator(".npc-window");
      await reset.click(); await dialog.getByRole("button", { name: "取消" }).click(); assert.equal(await rank(), `${now}/${max}`);
      await reset.click(); await dialog.locator("button.primary").click(); assert.equal(await rank(), `0/${max}`); assert.ok(await war.locator("[data-war-import]").isVisible()); await shot("reset");
      await undo.click(); assert.equal(await rank(), `${now}/${max}`, `${name} 復原重置`);
      // 加滿後存到第 1 格，關掉重開：先是角色配點，載入後變回存的配點。
      await node.click(); await pop.locator('[data-d="1"]').click(); await page.keyboard.press("Escape"); assert.equal(await rank(), `${max}/${max}`);
      await war.locator('[data-war-tab="records"]').click(); const slot = war.locator('[data-war-record="1"]');
      await slot.getByRole("button", { name: "儲存目前配置" }).click(); await slot.getByLabel("配置名稱").fill("測試配置"); await slot.getByRole("button", { name: "確認儲存" }).click(); await slot.getByText("測試配置").waitFor();
      await war.locator(".ro-title button").click(); await war.waitFor({ state: "detached" });
      await open(); await war.waitFor(); await war.locator('[data-war-tab="records"]').click();
      await slot.getByRole("button", { name: "載入", exact: true }).click(); await slot.getByRole("button", { name: "確認載入" }).click(); await tab();
      assert.equal(await rank(), `${max}/${max}`, `${name} 重開後載入存檔`); await shot("reopen");
      assert.deepEqual(await page.evaluate(job => window.warHero[job], hero.job), JSON.parse(JSON.stringify(hero)), "角色本身的配點不變");
      await war.locator(".ro-title button").click(); await war.waitFor({ state: "detached" }); console.log(`PASS ${name}`);
    }
    assert.deepEqual(lab.errors, []);
  } finally { await lab.close(); }
}
