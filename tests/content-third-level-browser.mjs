// 三轉後打完一場就要升級、拿到點數並點得下去，原職業 Job 還沒滿級也一樣。
//   node tests/content-third-level-browser.mjs
import { strict as assert } from "node:assert";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { openStageLab } from "./helpers/stage-lab.mjs";

await mkdir(new URL("../test-results/", import.meta.url), { recursive: true });
const lab = await openStageLab({ viewport: { width: 1280, height: 720 }, hook: `
window.third={make(jobLevel,third=true){return lab.hero("t"+jobLevel+third,[],{job:"wizard",promotion:undefined,advancedJob:"high_wizard",jobLevel,...third?{thirdJob:{id:"warlock",level:1,exp:0,talents:{"warlock.2.s1":1}}}:{}}).id},
 settle(id,jobExp){const h=st(id),r=Rw(h,{kills:1,time:700,level:30,win:false,baseExp:0,jobExp,mvps:[],loot:[],cards:[],stage:"c2_glast",jewels:[],balls:[]});return{job:h.jobLevel,gained:r.thirdGained,third:st(id).thirdJob?.level}},
 async over(id){await Zi(st(id),undefined,{...An,pace:1},"prontera");Es.ticker.stop();const h=st(id),r=Rw(h,{kills:1,time:700,level:30,win:false,baseExp:0,jobExp:213446,mvps:[],loot:[],cards:[],stage:"c2_glast",jewels:[],balls:[]});DC(W,false,r,st(id),()=>{});ve("gameover");},
 open(id){const host=document.createElement("div");host.id="third-host";host.style.cssText="position:fixed;inset:0;z-index:99999;background:#f4f7ff;overflow:auto";
  host.innerHTML='<div id="tb" class="cp-trees"></div><div class="cp-reset-row"><button id="tr"></button></div><div id="tt" class="hidden"></div>';document.body.append(host);
  const el=id=>document.getElementById(id),draw=()=>thirdJobs.render({job:thirdJobs.TAB,board:el("tb"),tooltip:el("tt"),hero:()=>this.hero,branch:2,reset:el("tr"),tabs:"",onChange:draw,onJob(){},onBranch(){},close(){}});this.hero=st(id);draw();}};` });
try {
  const { page } = lab;
  const run = (level, exp, third) => page.evaluate(([l, e, t]) => window.third.settle(window.third.make(l, t), e), [level, exp, third]);
  const early = await run(50, 213446), full = await run(100, 213446), plain = await run(50, 213446, false);
  assert.ok(early.job > 50 && early.third > 6 && early.gained <= 12, JSON.stringify(early));
  assert.equal(early.gained, early.third - 1);
  assert.equal(full.third, early.third);
  assert.deepEqual([plain.job, plain.gained, plain.third], [early.job, 0, undefined]);

  const hint = page.locator("#tb .third-mix b"), node = page.locator('#tb .talent[data-t="warlock.2.p0"]');
  await page.evaluate(() => window.third.open(window.third.make(51)));
  assert.match(await hint.innerText(), /打一場遠征就會升級/);
  await page.evaluate(() => { document.querySelector("#third-host").remove(); window.third.settle("t50true", 0); window.third.open("t50true"); });
  assert.equal(await hint.count(), 0);
  await node.click({ modifiers: ["Shift"] });
  assert.equal(await node.locator(".rank").innerText(), "1/5");
  await page.screenshot({ path: fileURLToPath(new URL("../test-results/third-level.png", import.meta.url)) });
  await page.evaluate(async () => { document.querySelector("#third-host").remove(); await window.third.over(window.third.make(52)); });
  assert.match(await page.locator("#go-stats").innerText(), /咒術士升到 Lv 10！\+9 點天賦/);
  await page.screenshot({ path: fileURLToPath(new URL("../test-results/third-over.png", import.meta.url)) });
  assert.deepEqual(lab.errors, []);
  console.log("PASS 三轉升級", JSON.stringify(early));
} finally { await lab.close(); }
