import { settleWaves, waveRelic, waveShare } from "../ro-survivors-frontend-2026-12-02/extensions/content/stages/waves.js";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { fillBuild } from "../ro-survivors-frontend-2026-12-02/extensions/content/auto-build.js";
import { runPace } from "../ro-survivors-frontend-2026-12-02/extensions/content/fairness.js";
import { levelOf } from "../ro-survivors-frontend-2026-12-02/extensions/content/items/difficulty.js";
import * as medals from "../ro-survivors-frontend-2026-12-02/extensions/content/items/medals.js";
import * as orbs from "../ro-survivors-frontend-2026-12-02/extensions/content/items/orbs.js";
import { thirdJobs } from "../ro-survivors-frontend-2026-12-02/extensions/content/jobs/index.js";
import { creditedMvps, guestsBeaten } from "../ro-survivors-frontend-2026-12-02/extensions/content/stages/editions.js";

// Exercise the shipped functions, not a second implementation of migration.
// Explicit adjacent declarations bound extraction, so bundle changes fail loudly.
const bundle = readFileSync(process.env.RO_CLASSES_BUNDLE ?? new URL(
  "../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", import.meta.url,
), "utf8");
function extract(start, end) {
  assert.equal(bundle.split(start).length - 1, 1, `unique start: ${start}`);
  const from = bundle.indexOf(start), to = bundle.indexOf(end, from + start.length);
  assert.ok(to > from, `following boundary: ${end}`);
  return bundle.slice(from, to);
}
const implementations = [
  extract("function standaloneSecondJobCharacter(", "function BI("),
  extract("function RI(", "function standaloneSecondJobCharacter("),
  extract("function BI(", "function DI("),
  extract("function Aw(", "function Oc("),
  extract("function vg(", "function Wi("),
  extract("function Rw(", "function Lh("),
  extract("function Pc(", "async function sW("),
].join("\n");

const pairs = [
  ["swordsman", "knight"], ["swordsman", "crusader"],
  ["mage", "wizard"], ["mage", "sage"],
  ["archer", "hunter"], ["archer", "bard"],
  ["acolyte", "priest"], ["acolyte", "monk"],
  ["thief", "assassin"], ["thief", "rogue"],
  ["merchant", "blacksmith"], ["merchant", "alchemist"],
  ["taekwon", "star_gladiator"], ["taekwon", "soul_linker"],
];
const jobs = Object.fromEntries(pairs.flatMap(([base, id]) => [
  [base, { id: base, rank: 1 }], [id, { id, base, rank: 2 }],
]));
const talentDefinitions = Object.fromEntries(Object.keys(jobs).map((job) => [
  `${job}.fixture`, { job, maxRank: 5 },
]));

function fixture({ standalone = true } = {}) {
  const writes = [],
    chain = (id) => jobs[id]?.base ? [jobs[id].base, id] : [id];
  // Dependencies are deliberately small catalogs/curves/storage adapters.
  // BI/Aw/Rw/Pc themselves are always extracted verbatim from the real bundle.
  const context = {
    isStandaloneGame: () => standalone,
    _e: (id) => jobs[id] ?? jobs.swordsman,
    sr: (id) => pairs.filter(([base]) => base === id).map(([, job]) => jobs[job]),
    ao: chain, It: talentDefinitions,
    DI: (stats) => ({ ...stats }), HI() {},
    kh: 99, Wi: () => 50,
    Zg: (_level, rules) => rules * 100, Zr: () => 300,
    qL: (level) => Math.min(50, level), _L: () => 10,
    uk: () => 20, xh: () => 25,
    Qu(level, exp, gain, cost, maximum) {
      exp += gain;
      while (level < maximum && exp >= cost(level)) { exp -= cost(level); level++; }
      return [level, exp];
    },
    IL: () => false, RL: () => true,
    PE: () => assert.fail("valid fixture talents must not be reset"),
    _r: () => 1, zi: () => assert.fail("valid fixture stats must not be reset"),
    io: (character) => writes.push(structuredClone(character)), Ah: () => null,
    YI() {}, hB() {}, SI() {}, wa: () => ({}), z_() {}, $o: (n) => n, hk: (n) => n,
    pt: {},
    W: null, Ht: null, Js: false, Ot: null, We: [],
    td() {}, Wf() {}, Tw() {}, bT() {}, ID: () => null, DC() {},
    // These settle wins; the death-only Revive offer is covered in standalone-revive-perk.test.mjs.
    standaloneReviveOffer: () => false,
    currentWorldBossRun: () => null,
    // Settlement rules that do not touch the job: the shipped modules, with storage stubbed out.
    creditedMvps, guestsBeaten, thirdJobs, runPace, fillBuild, medals, orbs, levelOf, settleWaves, waveShare, waveRelic, gi: () => false, ve() {},
    creditRun() {}, creditMedals: (count) => count, creditOrbs: () => null,
    beatenOn: () => -1, settleLevel() {}, xn: () => 1, Dr: () => 1, Ko: null,
    Te: () => ({ insertAdjacentHTML() {} }), medalBox: () => "", orbBox: () => "",
  };
  vm.createContext(context);
  vm.runInContext(implementations, context);
  return { context, writes };
}
function hero(base = "swordsman", promotion) {
  return {
    id: "fixture", name: "Fixture", job: base,
    ...(promotion ? { promotion } : {}),
    level: 30, exp: 20, jobLevel: 50, jobExp: 17, levelRules: 5,
    talents: { [`${base}.fixture`]: 3 }, stats: { str: 8 },
    look: { gender: "m", cloth: 0 },
    equipped: { weapon: "owned" }, inventory: [{ uid: "owned" }], cards: {},
    record: { runs: 0, totalKills: 0, bestTime: 0, bestLevel: 0, bestKills: 0, wins: 0 },
  };
}
const plain = (value) => JSON.parse(JSON.stringify(value));

test("legacy level rules normalize before promotion resets the second-job level", () => {
  for (const levelRules of [1, 2, 3, 4, 5]) {
    const { context } = fixture(), original = hero("swordsman", "knight");
    original.levelRules = levelRules;
    const before = structuredClone(original), migrated = context.BI(original);
    assert.equal(migrated.job, "knight", `rules ${levelRules}`);
    assert.equal(migrated.jobLevel, 1, `rules ${levelRules}: no legacy level leaks`);
    assert.equal(migrated.jobExp, 0, `rules ${levelRules}: no legacy EXP leaks`);
    assert.equal(migrated.levelRules, 5);
    assert.deepEqual(plain(migrated.talents), before.talents);
    assert.deepEqual(original, before, "reading a save does not mutate its input");
  }
});

test("all 14 promotion paths preserve first-job talents, equipment and inventory", () => {
  for (const [base, job] of pairs) {
    const { context } = fixture(), original = hero(base, job);
    const migrated = context.BI(original);
    assert.equal(migrated.job, job);
    assert.equal(migrated.promotion, job);
    assert.equal(migrated.jobLevel, 1);
    assert.deepEqual(plain(migrated.talents), original.talents);
    assert.deepEqual(plain(migrated.equipped), original.equipped);
    assert.equal(migrated.inventory, original.inventory);
    assert.equal(migrated.standalonePromotion.baseJob, base);
    assert.equal(migrated.standalonePromotion.baseJobLevel, 50);
  }
});

test("loading a saved true second job preserves its later progression and branch", () => {
  const { context } = fixture();
  const migrated = context.BI(hero("mage", "wizard"));
  Object.assign(migrated, { jobLevel: 7, jobExp: 13, spec: 0 });
  migrated.talents["wizard.fixture"] = 2;
  const saved = plain(migrated), loaded = context.BI(saved);
  assert.equal(loaded.job, "wizard");
  assert.equal(loaded.promotion, "wizard");
  assert.equal(loaded.jobLevel, 7);
  assert.equal(loaded.jobExp, 13);
  assert.equal(loaded.spec, 0);
  assert.deepEqual(plain(loaded.talents), saved.talents);
  assert.deepEqual(plain(loaded.standalonePromotion), saved.standalonePromotion);
});

test("an old promoted character finishes its suspended run before migrating", () => {
  const { context } = fixture(), original = hero("swordsman", "knight");
  const suspended = { v: 1, charExp: { base: 50, job: 400 } };
  context.Ah = (id) => id === original.id ? suspended : null;
  const waiting = context.BI(original);
  assert.equal(waiting.job, "swordsman");
  assert.equal(waiting.promotion, "knight");
  assert.equal(waiting.jobLevel, 50);
  assert.equal(waiting.standalonePromotion, undefined);
  assert.deepEqual(plain(waiting.talents), original.talents);
  assert.equal(suspended.charExp.job, 400, "the pending run is not rewritten");
  context.Ah = () => null;
  const migrated = context.BI(waiting);
  assert.equal(migrated.job, "knight");
  assert.equal(migrated.jobLevel, 1);
  assert.equal(migrated.jobExp, 0);
  assert.deepEqual(plain(migrated.talents), original.talents);
  assert.equal(migrated.inventory, original.inventory);
});

test("a current second-job suspended run is not mistaken for a legacy promotion", () => {
  const { context } = fixture();
  const current = context.BI(hero("mage", "wizard"));
  Object.assign(current, { jobLevel: 9, jobExp: 11 });
  current.talents["wizard.fixture"] = 2;
  context.Ah = () => assert.fail("canonical second jobs do not need a legacy-run check");
  const loaded = context.BI(plain(current));
  assert.equal(loaded.job, "wizard");
  assert.equal(loaded.promotion, "wizard");
  assert.equal(loaded.jobLevel, 9);
  assert.equal(loaded.jobExp, 11);
  assert.deepEqual(plain(loaded.talents), plain(current.talents));
});

test("ordinary first-job saves and online promotions keep their existing behavior", () => {
  const normal = hero(), before = structuredClone(normal), f = fixture();
  assert.deepEqual(plain(f.context.BI(normal)), before);
  const online = fixture({ standalone: false }), original = hero("mage", "wizard");
  const loaded = online.context.BI(original);
  assert.equal(loaded.job, "mage");
  assert.equal(loaded.promotion, "wizard");
  assert.equal(loaded.jobLevel, 50);
  assert.deepEqual(plain(loaded.talents), original.talents);
  assert.equal(loaded.standalonePromotion, undefined);
});

test("fresh promotion is validated and starts a real second job at Job Lv 1", () => {
  const { context, writes } = fixture(), original = hero();
  assert.equal(context.Aw(original, "wizard"), false);
  assert.equal(writes.length, 0);
  assert.equal(original.promotion, undefined);
  assert.equal(context.Aw(original, "knight"), true);
  assert.equal(original.job, "knight");
  assert.equal(original.promotion, "knight");
  assert.equal(context.vg(original), 1);
  assert.equal(original.jobExp, 0);
  assert.equal(writes.length, 1);
});

function endingRun(jobExp = 400) {
  return {
    stageId: "prt_castle", promotion: "knight", time: 10, level: 3,
    kills: 1, mvpsKilled: [], storyLoot: [], runLoot: [], runCards: [],
    runEggs: [], runJewels: [], runBalls: [], killsBy: new Map(), cardPity: { save: () => [] }, difficulty: {},
    charExp: { base: 0, job: jobExp }, serverDrops: false,
  };
}

test("the first castle promotion does not award the old run's Job EXP to the new job", () => {
  const { context } = fixture();
  context.Ht = hero();
  context.W = endingRun();
  context.pt.prt_castle = { story: true, bosses: [{ id: "castle-fixture" }] };
  let result;
  const realRecordResult = context.Rw;
  context.Rw = (character, data) => { result = data; return realRecordResult(character, data); };
  context.Pc(true);
  assert.equal(context.Ht.job, "knight");
  assert.equal(result.jobExp, 0);
  assert.equal(context.Ht.jobLevel, 1);
  assert.equal(context.Ht.jobExp, 0);
  assert.equal(context.Ht.record.runs, 1);
});

// Second jobs are now taken on the Talents page (progress.skipStory), so an unfinished run of the first job
// can still be waiting when the job changes. Whichever way it ends, its Job EXP belongs to the old job.
for (const [ending, settle] of [
  ["resumed and won", (context, saved) => { context.Ht = saved; context.W = { ...endingRun(), stageId: "payon", promotion: undefined }; context.Pc(true); }],
  ["discarded", (context, saved) => context.Rw(saved, { time: 10, level: 3, kills: 1, mvps: [], stage: "payon", win: false,
    loot: [], cards: [], baseExp: 0, jobExp: 400, killsBy: {} })],
]) test(`an unfinished run ${ending} after a Talents-page promotion pays no Job EXP to the new job`, () => {
  const { context, writes } = fixture();
  context.pt.payon = { bosses: [{ id: "payon-fixture" }] };
  let suspended = { v: 1 };
  context.Ah = () => suspended;
  context.td = () => { suspended = null; };
  const character = hero();
  assert.equal(context.Aw(character, "knight"), true);
  assert.equal(character.job, "swordsman", "the job changes once the unfinished run is settled");
  const saved = context.BI(plain(writes.at(-1)));
  assert.equal(saved.job, "swordsman");
  context.td();
  settle(context, saved);
  const loaded = context.BI(plain(writes.at(-1)));
  assert.equal(loaded.job, "knight");
  assert.equal(loaded.jobLevel, 1);
  assert.equal(loaded.jobExp, 0);
  assert.equal(loaded.record.runs, 1);
});

test("subsequent runs still award Job EXP to the same promoted character", () => {
  const { context } = fixture();
  context.Ht = context.BI(hero("swordsman", "knight"));
  context.W = endingRun(60);
  context.pt.prt_castle = { story: true, bosses: [{ id: "castle-fixture" }] };
  context.Pc(true);
  assert.equal(context.Ht.job, "knight");
  assert.ok(context.Ht.jobLevel > 1);
  assert.equal(context.Ht.record.runs, 1);
});
