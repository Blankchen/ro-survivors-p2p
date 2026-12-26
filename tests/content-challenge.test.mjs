// 每週挑戰的題目與紀錄。
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { KEEP_WEEKS, RULES, STAGES, battleChallenge, challengeOf, recordClear, toughen, weekEnds, weekOf } from "../ro-survivors-frontend-2026-12-02/extensions/content/challenge/weekly.js";

const now = weekOf(Date.UTC(2026, 11, 24)), weeks = Array.from({ length: 600 }, (_, i) => now + i);

test("台灣時間星期一 00:00 換週", () => {
  const monday = Date.UTC(2026, 11, 20, 16);
  assert.equal(weekOf(monday), weekOf(monday - 1) + 1);
  assert.equal(weekOf(monday + 7 * 864e5 - 1), weekOf(monday));
  assert.equal(weekEnds(weekOf(monday)), monday + 7 * 864e5);
});

test("同一週各裝置題目相同：不受時區與亂數影響", () => {
  const url = new URL("../ro-survivors-frontend-2026-12-02/extensions/content/challenge/weekly.js", import.meta.url).href;
  const code = `import(${JSON.stringify(url)}).then(m => { const t = Date.UTC(2026, 11, 24, 3); console.log(JSON.stringify([0, 1, 2, 60].map(n => m.challengeOf(m.weekOf(t) + n)))); })`;
  const run = TZ => execFileSync(process.execPath, ["-e", code], { env: { ...process.env, TZ }, encoding: "utf8" });
  assert.equal(run("Asia/Taipei"), run("America/Los_Angeles"));
  assert.deepEqual(JSON.parse(run("UTC")), [0, 1, 2, 60].map(n => challengeOf(now + n)));
});

test("換週一定換地圖，一輪之內每張圖各一次", () => {
  for (const week of weeks) assert.notEqual(challengeOf(week).stage, challengeOf(week + 1).stage, `${week}`);
  const start = Math.ceil(now / STAGES.length) * STAGES.length;
  assert.deepEqual(Array.from(STAGES, (_, i) => challengeOf(start + i).stage).sort(), [...STAGES].sort());
});

test("條件 2～3 個、不重複、不互斥，每種都會出現", () => {
  const seen = new Set(), counts = new Set();
  for (const week of weeks) {
    const { rules } = challengeOf(week), groups = rules.map(id => RULES[id].group);
    assert.ok(rules.length === 2 || rules.length === 3, `${week}: ${rules}`);
    assert.equal(new Set(groups).size, groups.length, `${week}: ${rules}`);
    rules.forEach(id => seen.add(id)); counts.add(rules.length);
  }
  assert.deepEqual([...seen].sort(), Object.keys(RULES).sort());
  assert.equal(counts.size, 2);
  for (const rule of Object.values(RULES)) { assert.equal(rule.text.length, 5); assert.equal(rule.note.length, 5); }
});

test("出題關卡都存在，且不含節慶、劇情與王座", async () => {
  const root = new URL("../ro-survivors-frontend-2026-12-02/", import.meta.url);
  const main = await readFile(new URL("build/main-B5fPZH1M.js", root), "utf8");
  const data = execFileSync("git", ["ls-files", "extensions/content/stages", "extensions/content/data"], { cwd: root, encoding: "utf8" }).split("\n").filter(f => f.endsWith(".js"));
  const all = main + (await Promise.all(data.map(f => readFile(new URL(f, root), "utf8")))).join("\n");
  for (const id of STAGES) assert.ok(all.includes(`"${id}"`), id);
  for (const id of ["louyang", "xmas", "prt_castle", "goblin_throne", "glast_heim", "biolab_b1", "c2_glast", "bd1_phant_b", "c5f_frost", "c5f_lunar", "endless"]) assert.ok(!STAGES.includes(id), id);
  assert.equal(new Set(STAGES).size, STAGES.length);
});

test("關卡對不上或沒有週次就是一般遠征", () => {
  const { stage } = challengeOf(now);
  assert.equal(battleChallenge(undefined, stage), null);
  assert.equal(battleChallenge("1", stage), null);
  assert.equal(battleChallenge(now, "prontera"), null);
  assert.equal(battleChallenge(now, stage).week, now);
});

test("條件換成倍率，並套用到首領與小怪", () => {
  const find = id => battleChallenge(weeks.find(w => challengeOf(w).rules.includes(id)), challengeOf(weeks.find(w => challengeOf(w).rules.includes(id))).stage);
  assert.equal(find("noHeal").noHeal, true);
  assert.equal(find("timed").time, .6);
  assert.equal(find("fragile").hurt, 1.3);
  assert.equal(find("horde").hordes, 2);
  const boss = { def: { boss: "mvp" }, maxHp: 1000, hp: 1000, damage: 100, speedMult: 1 }, mob = { ...boss, def: {} };
  toughen(boss, { bossHp: 1.4, bossDamage: 1.25, bossSpeed: 1.2, mobSpeed: 1.25 });
  toughen(mob, { bossHp: 1.4, bossDamage: 1.25, bossSpeed: 1.2, mobSpeed: 1.25 });
  assert.deepEqual([boss.maxHp, boss.hp, boss.damage, boss.speedMult], [1400, 1400, 125, 1.2]);
  assert.deepEqual([mob.maxHp, mob.damage, mob.speedMult], [1000, 100, 1.25]);
});

test("個人最佳只留較快的，只保留最近幾週", () => {
  const a = recordClear(undefined, 10, 700.9, "甲");
  assert.deepEqual([a.records, a.improved, a.first], [{ 10: { time: 700, clears: 1, name: "甲" } }, true, true]);
  const slow = recordClear(a.records, 10, 720, "乙");
  assert.deepEqual([slow.records[10], slow.best, slow.improved], [{ time: 700, clears: 2, name: "甲" }, 700, false]);
  const fast = recordClear({ 10: { ...slow.records[10], claimed: 1 } }, 10, 650, "乙");
  assert.deepEqual(fast.records[10], { time: 650, clears: 3, name: "乙", claimed: 1 }, "其他欄位保留");
  let records; for (let w = 1; w <= KEEP_WEEKS + 3; w++) records = recordClear(records, w, 600, "甲").records;
  assert.equal(Object.keys(records).length, KEEP_WEEKS);
  assert.ok(!records[3] && records[4]);
});
