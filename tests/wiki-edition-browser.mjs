// 百科：每一頁打得開、連結不斷、手機不會左右捲，而且不再介紹這一版沒有的功能。
import { strict as assert } from "node:assert";
import { openLab } from "./helpers/jobs-lab.mjs";
const lab = await openLab({ viewport: { width: 390, height: 844 } });
try {
  const page = await lab.person("warlock"); page.setDefaultTimeout(20000);
  await page.evaluate(() => jobsLab.enter(jobsLab.read() ?? jobsLab.hero("warlock", { third: 0 }))); await page.waitForFunction(() => jobsLab.plaza());
  await page.evaluate(() => document.querySelector("#wiki-btn").click()); await page.waitForSelector("#wk-search:enabled"); await page.locator("#loading").waitFor({ state: "hidden" });
  const ids = await page.locator("#wk-select option:not([disabled])").evaluateAll(list => list.map(o => o.value)), keys = new Map(), links = [], text = {}, stale = [];
  for (const gone of ["pvp", "guild", "war", "friends"]) assert.ok(!ids.includes(gone), gone);
  for (const id of ids) {
    await page.selectOption("#wk-select", id); await page.waitForTimeout(80);
    if (["talents", "skills"].includes(id)) await page.locator("#wk-detail [data-pane-tab]").evaluateAll(tabs => tabs.forEach(tab => tab.click()));
    const at = await page.locator("#wk-detail").evaluate(el => ({ text: el.textContent, wide: el.scrollWidth - el.clientWidth, keys: [...el.querySelectorAll("[data-wk-key]")].flatMap(n => n.dataset.wkKey.split(" ")), links: [...el.querySelectorAll("[data-wk-go]")].map(n => [n.dataset.wkGo, n.dataset.target]) }));
    assert.ok(at.wide <= 1, `${id} 超出畫面 ${at.wide}`); assert.ok(at.text.length > 60, id); assert.doesNotMatch(at.text, /undefined|NaN|\[object Object\]|\$\{/, id);
    if (id !== "more") stale.push(...[...at.text.matchAll(/.{0,14}(南門|公會|世界王|副本王|快速組隊|官方帳號|密語|PVP|打洞|洗鍊石).{0,14}/g)].map(m => `${id}：${m[0]}`));
    text[id] = at.text; keys.set(id, new Set(at.keys)); links.push(...at.links.map(([to, key]) => [id, to, key]));
    if (["gear", "online", "jobs", "news"].includes(id)) await lab.shot(page, `wiki-${id}`);
  }
  assert.deepEqual(stale, []);
  const broken = [...new Set(links.filter(([, to, key]) => !keys.has(to) || key && !keys.get(to).has(key)).map(l => l.join(" ")))]; assert.equal(broken.join("\n"), "");
  for (const [id, words] of Object.entries({ gear: ["十字斬首者", "風刃步", "起始 13 點", "大主教", "破軍虎砲"], jobs: ["咒術士", "修羅"], stages: ["分成 7 章", "深淵"], online: ["房號", "世界頻道", "交易"], saves: ["Google"], run: ["重抽全部 3 次"], plaza: ["傭兵團長"], start: ["流派"] })) for (const word of words) assert.ok(text[id].includes(word), `${id} 少了 ${word}`);
  assert.deepEqual(lab.errors, []); console.log(`PASS wiki ${ids.length} 頁 ${links.length} 個連結`);
} finally { await lab.close(); }
