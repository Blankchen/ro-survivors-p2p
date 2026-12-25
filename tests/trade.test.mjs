import test from "node:test";
import assert from "node:assert/strict";
import { connect, loadKey, publicKeyOf } from "../ro-survivors-frontend-2026-12-02/extensions/world/relays.js";
import { createTrade, take, give, readOffer, lineOf } from "../ro-survivors-frontend-2026-12-02/extensions/world/trade.js";
import { DEAL_KIND } from "../ro-survivors-frontend-2026-12-02/extensions/world/rules.js";
import { ORBS } from "../ro-survivors-frontend-2026-12-02/extensions/content/items/orbs.js";
import { startRelay } from "./fixtures/nostr-relay.mjs";

const wait = ms => new Promise(done => setTimeout(done, ms));
const until = async (check, what = "timeout") => { for (let i = 0; i < 300; i++) { if (await check()) return; await wait(20); } assert.fail(what); };
const sword = uid => ({ uid, itemId: 1101, cards: [null], quality: 3, affixes: [{ stat: "atk", value: 5 }], secret: "kept" });
let shift = 0, serial = 0;
const clock = () => Date.now() / 1000 + shift;
const storageOf = () => { const map = new Map(); return { getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: k => map.delete(k) }; };

/** 一位玩家：真的簽章、真的（本機）中繼站，背包放在記憶體。 */
function player(url, name, account, { key = loadKey(null), storage = storageOf(), drop = () => false, old = false, lock } = {}) {
  const box = { account: { inventory: [], cards: {}, kafra: 0, materials: {}, ...account } }, log = [];
  const stash = { read: () => structuredClone(box.account), write(next) { box.account = structuredClone(next); return true; },
    validGear: item => item?.itemId === 1101 && typeof item.uid === "string" ? { uid: item.uid, itemId: 1101, cards: item.cards, quality: item.quality, affixes: item.affixes } : null,
    isCard: id => id === 4001, tradable: item => !!item.uid && !item.owner, newUid: () => "new" + ++serial };
  let trade;
  const raw = connect({ urls: [url], topic: "trade", key, clock, onStatus() {}, onEvent: e => { if (!drop(e, "in")) trade?.receive(e); } });
  // old：舊版不會附上自己認得的通貨石。
  const net = { quorum: 1, query: (...a) => raw.query(...a), send: (kind, { ...data }, o) => (old && delete data.orbs, drop)({ kind, data }, "out") ? Promise.resolve(null) : raw.send(kind, data, o) };
  const ui = Object.fromEntries(["asked", "askEnd", "open", "theirs", "state", "chat", "copy", "done", "end"].map(id => [id, (...args) => log.push([id, ...args])]));
  trade = createTrade({ me: publicKeyOf(key), net, stash, storage, clock, ui, name: () => name, lock, every: () => 0, stopEvery() {} });
  const has = id => log.some(row => row[0] === id);
  return { box, log, has, trade, key, storage, me: publicKeyOf(key), raw, last: id => log.findLast(row => row[0] === id), close() { trade.destroy(); raw.close(); } };
}
async function meet(a, b) {
  a.log.length = b.log.length = 0;
  await until(() => a.raw.online && b.raw.online);
  await wait(60);
  assert.equal(a.trade.ask(b.me, "乙"), "");
  await until(() => b.has("asked"), "asked");
  b.trade.answer(true);
  await until(() => a.has("open") && b.has("open"), "open");
}
const offer = (p, gear = [], cards = [], kafra = 0, orbs = []) => p.trade.offer({ gear, cards, ores: [], kafra, orbs });
async function agree(a, b) {
  const same = p => p.last("state")?.[1].lock && p.last("state")?.[2].lock;
  await until(async () => { if (!a.last("state")?.[1].lock) a.trade.lock(); if (!b.last("state")?.[1].lock) b.trade.lock(); return same(a) && same(b); }, "lock");
  a.trade.confirm(); b.trade.confirm();
}

test("an offer is taken whole or not at all, and strangers' data is checked", () => {
  const account = { inventory: [sword("a"), sword("b")], cards: { 4001: 2 }, kafra: 50, extra: 1 };
  const rest = take(account, { gear: [sword("a")], cards: [[4001, 2]], kafra: 20 });
  assert.deepEqual([rest.inventory.map(i => i.uid), rest.cards, rest.kafra, rest.extra], [["b"], {}, 30, 1]);
  assert.equal(account.inventory.length, 2);
  for (const bad of [{ gear: [sword("z")], cards: [], kafra: 0 }, { gear: [], cards: [[4001, 3]], kafra: 0 }, { gear: [], cards: [], kafra: 51 }]) assert.equal(take(account, bad), null);
  assert.deepEqual(give(rest, { gear: [sword("a")], cards: [[4001, 2]], kafra: 20 }).cards, { 4001: 2 });
  const stash = { validGear: i => i?.itemId === 1101 ? { itemId: 1101 } : null, isCard: id => id === 4001 };
  for (const bad of [null, {}, { gear: [{ itemId: 9 }], cards: [], kafra: 0 }, { gear: [], cards: [[4001, -1]], kafra: 0 }, { gear: [], cards: [[4001, 1], [4001, 1]], kafra: 0 },
    { gear: [], cards: [], kafra: -5 }, { gear: [], cards: [], kafra: 1.5 }, { gear: Array(9).fill({ itemId: 1101 }), cards: [], kafra: 0 }]) assert.equal(readOffer(bad, stash), null);
});

test("two players swap gear, cards and points; nothing is copied or lost", async () => {
  const relay = await startRelay();
  const a = player(relay.url, "甲", { inventory: [sword("s1")], cards: { 4001: 3 } }), b = player(relay.url, "乙", { kafra: 1000 });
  try {
    await meet(a, b);
    offer(a, [sword("s1")], [[4001, 2]]); offer(b, [], [], 600);
    await until(() => b.last("theirs")?.[1].gear.length === 1 && a.last("theirs")?.[1].kafra === 600);
    // 內容一變，先前的確認就失效。
    await until(() => { a.trade.lock(); return a.last("state")[1].lock; });
    offer(b, [], [], 700);
    await until(() => a.last("theirs")[1].kafra === 700 && !a.last("state")[1].lock);
    a.trade.say("好喔"); await until(() => b.last("chat")?.[2] === "好喔");
    await agree(a, b);
    await until(() => a.has("done") && b.has("done"), "done");
    assert.deepEqual([a.box.account.inventory, a.box.account.cards, a.box.account.kafra], [[], { 4001: 1 }, 700]);
    const got = b.box.account.inventory[0];
    assert.deepEqual([b.box.account.inventory.length, b.box.account.cards, b.box.account.kafra, got.itemId, got.hands], [1, { 4001: 2 }, 300, 1101, 1]);
    assert.notEqual(got.uid, "s1");
    assert.equal(got.lid, await lineOf(sword("s1")));
    assert.equal(a.trade.pending || b.trade.pending, false);

    // 還原舊存檔再賣一次：買家會發現這件已經賣過。
    const again = player(relay.url, "甲", { inventory: [sword("s1")] }, { key: a.key }), c = player(relay.url, "丙", { kafra: 10 });
    await meet(again, c);
    offer(again, [sword("s1")]);
    await until(() => c.has("copy"), "copy");
    assert.match(c.trade.lock(), /賣給別人過/);
    c.trade.cancel(); await until(() => again.has("end"));
    assert.equal(again.box.account.inventory.length, 1);
    // 正當的新主人可以再賣。
    const d = player(relay.url, "丁", {});
    await meet(b, d);
    offer(b, [got]);
    await agree(b, d);
    await until(() => b.has("done") && d.has("done"), "resale");
    assert.equal(d.box.account.inventory[0].hands, 2);
    again.close(); c.close(); d.close();
  } finally { a.close(); b.close(); relay.close(); }
});

test("the first player disappears after handing over: the deal completes when they return", async () => {
  const relay = await startRelay();
  let gone = false;
  const a = player(relay.url, "甲", { inventory: [sword("s2")] }, { drop: (e, way) => gone && way === "in" }), b = player(relay.url, "乙", { kafra: 100 });
  try {
    await meet(a, b);
    offer(a, [sword("s2")]); offer(b, [], [], 100);
    await until(() => b.last("theirs")?.[1].gear.length === 1 && a.last("theirs")?.[1].kafra === 100);
    await until(async () => { a.trade.lock(); b.trade.lock(); return a.last("state")[2].lock && b.last("state")[2].lock && a.last("state")[1].lock && b.last("state")[1].lock; });
    b.trade.confirm();
    await until(() => a.last("state")[2].ok);
    gone = true;
    a.trade.confirm();
    await until(() => b.has("done"));
    assert.equal(b.box.account.inventory.length, 1);
    a.raw.close();
    const back = player(relay.url, "甲", {}, { key: a.key, storage: a.storage });
    back.box.account = a.box.account;
    await until(() => back.raw.online);
    if (back.trade.pending) { back.trade.tick(); await until(() => back.has("done")); }
    assert.equal(back.trade.pending, false);
    assert.deepEqual([back.box.account.inventory.length, back.box.account.kafra], [0, 100]);
    back.close();
  } finally { shift = 0; a.close(); b.close(); relay.close(); }
});

test("the second player never answers: the first gets the original piece back, only after the deadline", async () => {
  const relay = await startRelay();
  let deaf = false;
  const a = player(relay.url, "甲", { inventory: [sword("s3")] }), b = player(relay.url, "乙", { kafra: 100 }, { drop: e => deaf && e.kind === DEAL_KIND });
  try {
    await meet(a, b);
    offer(a, [sword("s3")]); offer(b, [], [], 100);
    await until(() => b.last("theirs")?.[1].gear.length === 1 && a.last("theirs")?.[1].kafra === 100);
    deaf = true;
    await agree(a, b);
    await until(() => a.trade.pending);
    assert.equal(a.box.account.inventory.length, 0, "Set aside while it is undecided");
    assert.match(a.trade.ask(b.me, "乙"), /還在確認/);
    a.trade.tick(); await wait(300);
    assert.equal(a.has("done"), false);
    shift = 90;
    await until(() => { a.trade.tick(); return a.has("done"); });
    assert.equal(a.last("done")[1], false);
    assert.deepEqual(a.box.account.inventory, [sword("s3")]);
    assert.equal(b.box.account.kafra, 100);
  } finally { shift = 0; a.close(); b.close(); relay.close(); }
});

test("a refusal, a cancel and a silent partner leave both bags alone", async () => {
  const relay = await startRelay();
  const a = player(relay.url, "甲", { inventory: [sword("s4")] }), b = player(relay.url, "乙", {});
  try {
    await until(() => a.raw.online && b.raw.online); await wait(60);
    a.trade.ask(b.me, "乙"); await until(() => b.has("asked"));
    b.trade.answer(false); await until(() => a.has("askEnd"));
    assert.equal(a.has("open"), false);
    shift += 20;
    await meet(a, b);
    offer(a, [sword("s4")]);
    await until(() => b.last("theirs")?.[1].gear.length === 1);
    b.raw.close(); shift += 40;
    a.trade.tick();
    assert.match(a.last("end")[1], /斷線/);
    assert.equal(a.box.account.inventory.length, 1);
  } finally { shift = 0; a.close(); b.close(); relay.close(); }
});

const [ORB, ORB2] = Object.keys(ORBS);
const orbTotals = (...players) => Object.fromEntries(Object.keys(ORBS).map(id => [id, players.reduce((sum, p) => sum + (p.box.account.materials[id] ?? 0), 0)]));
const tidy = p => assert.ok(Object.values(p.box.account.materials).every(count => Number.isSafeInteger(count) && count > 0), JSON.stringify(p.box.account.materials));
/** 雙方都看到對方的內容後成交到「甲已交出」為止。 */
async function shown(a, b, mine, theirs) {
  offer(a, [], [], 0, mine); offer(b, [], [], 0, theirs);
  await until(() => JSON.stringify([b.last("theirs")?.[1].orbs ?? [], a.last("theirs")?.[1].orbs ?? []]) === JSON.stringify([mine, theirs]), "orbs shown");
}

test("only known orbs in whole, sane amounts are accepted from a stranger", () => {
  const stash = { validGear: () => null, isCard: () => false }, read = orbs => readOffer({ gear: [], cards: [], kafra: 0, orbs }, stash);
  for (const id of Object.keys(ORBS)) assert.deepEqual(read([[id, 9999]]).orbs, [[id, 9999]]);
  for (const bad of [null, {}, "x", 1, [null], [ORB], [[ORB]], [[ORB, 0]], [[ORB, -1]], [[ORB, 1.5]], [[ORB, 10000]], [[ORB, "3"]], [[ORB, NaN]], [[ORB, null]], [[ORB, 1, 2]], [[[ORB], 1]],
    [["medal", 1]], [["984", 1]], [[984, 1]], [["__proto__", 1]], [["constructor", 1]], [["toString", 1]], [["orb_unknown", 1]], [[ORB, 1], [ORB, 1]]]) assert.equal(read(bad), null, JSON.stringify(bad));
  // 沒放通貨石的內容和舊版一模一樣，雙方才比對得起來。
  assert.equal(JSON.stringify(read([])), '{"gear":[],"cards":[],"ores":[],"kafra":0}');
  assert.equal(JSON.stringify(read(undefined)), JSON.stringify(read([])));

  const account = { inventory: [], cards: {}, kafra: 0, materials: { medal: 7, [ORB]: 3 } }, want = count => ({ gear: [], cards: [], kafra: 0, orbs: [[ORB, count]] });
  assert.equal(take(account, want(4)), null);
  assert.deepEqual(take(account, want(3)).materials, { medal: 7 }, "No empty entry is left");
  assert.deepEqual(give(take(account, want(2)), want(2)).materials, account.materials);
  assert.deepEqual(account.materials, { medal: 7, [ORB]: 3 });
});

test("orbs change hands with everything else, and a changed amount needs a new OK", async () => {
  const relay = await startRelay();
  const a = player(relay.url, "甲", { inventory: [sword("o1")], materials: { [ORB]: 5, medal: 9 } }), b = player(relay.url, "乙", { kafra: 100, materials: { [ORB]: 1, [ORB2]: 2 } });
  try {
    const before = orbTotals(a, b);
    await meet(a, b);
    assert.deepEqual([a, b].map(p => p.last("open")[4]), [Object.keys(ORBS), Object.keys(ORBS)]);
    assert.equal(offer(a, [], [], 0, [["medal", 1]]), false, "Medals stay with their owner");
    offer(a, [sword("o1")], [], 0, [[ORB, 2]]); offer(b, [], [], 40, [[ORB2, 2]]);
    await until(() => b.last("theirs")?.[1].orbs?.[0][1] === 2 && a.last("theirs")?.[1].orbs?.[0][1] === 2);
    await until(() => { b.trade.lock(); return b.last("state")[1].lock; });
    offer(a, [sword("o1")], [], 0, [[ORB, 5]]);
    await until(() => b.last("theirs")[1].orbs[0][1] === 5 && !b.last("state")[1].lock, "OK is withdrawn");
    await agree(a, b);
    await until(() => a.has("done") && b.has("done"), "done");
    assert.deepEqual(a.box.account.materials, { medal: 9, [ORB2]: 2 });
    assert.deepEqual(b.box.account.materials, { [ORB]: 6 });
    assert.deepEqual([a.box.account.kafra, b.box.account.kafra, b.box.account.inventory.length], [40, 60, 1]);
    assert.deepEqual(orbTotals(a, b), before);
    assert.equal(a.trade.pending || b.trade.pending, false);
  } finally { a.close(); b.close(); relay.close(); }
});

test("cancelling, or spending the orbs elsewhere before the exchange, moves nothing", async () => {
  const relay = await startRelay();
  const a = player(relay.url, "甲", { materials: { [ORB]: 5 } }), b = player(relay.url, "乙", { materials: { [ORB2]: 2 } });
  try {
    await meet(a, b);
    await shown(a, b, [[ORB, 5]], [[ORB2, 1]]);
    b.trade.cancel(); await until(() => a.has("end"));
    assert.deepEqual([a.box.account.materials, b.box.account.materials], [{ [ORB]: 5 }, { [ORB2]: 2 }]);
    shift += 20;
    // 發起的人在別的分頁用掉一顆。
    await meet(a, b);
    await shown(a, b, [[ORB, 5]], [[ORB2, 1]]);
    a.box.account.materials = { [ORB]: 4 };
    await agree(a, b);
    await until(() => a.has("end") && b.has("end"), "ends");
    assert.match(a.last("end")[1], /沒有這些東西/);
    assert.deepEqual([a.box.account.materials, b.box.account.materials, a.trade.pending, b.trade.pending], [{ [ORB]: 4 }, { [ORB2]: 2 }, false, false]);
    shift += 20;
    // 對方在別的分頁用掉：發起的人已經寄放，期限過後原數退回。
    await meet(a, b);
    await shown(a, b, [[ORB, 4]], [[ORB2, 2]]);
    b.box.account.materials = { [ORB2]: 1 };
    await agree(a, b);
    await until(() => b.has("end") && a.trade.pending, "second player fails");
    assert.deepEqual(a.box.account.materials, {});
    shift += 90;
    await until(() => { a.trade.tick(); return a.has("done"); });
    assert.equal(a.last("done")[1], false);
    assert.deepEqual([a.box.account.materials, b.box.account.materials], [{ [ORB]: 4 }, { [ORB2]: 1 }]);
    tidy(a); tidy(b);
  } finally { shift = 0; a.close(); b.close(); relay.close(); }
});

test("a crash at any step neither copies nor loses orbs", async () => {
  // set-aside：剛寫下紀錄；credited：東西已收下、紀錄還沒清掉。
  for (const moment of ["set-aside", "credited"]) {
    const relay = await startRelay(), storage = storageOf(), clear = storage.removeItem;
    let dead = false;
    const a = player(relay.url, "甲", { materials: { [ORB]: 5 } }, { storage, drop: () => dead, lock: async run => { try { return await run(); } catch { return new Promise(() => {}); } } }), b = player(relay.url, "乙", { materials: { [ORB2]: 3 } });
    let back;
    try {
      const before = orbTotals(a, b);
      await meet(a, b);
      await shown(a, b, [[ORB, 4]], [[ORB2, 3]]);
      const crash = () => { dead = true; throw Error("crash"); };
      if (moment === "credited") storage.removeItem = crash;
      else Object.defineProperty(a.box, "account", { configurable: true, get: () => a.box.kept, set: crash }), a.box.kept = { inventory: [], cards: {}, kafra: 0, materials: { [ORB]: 5 } };
      await agree(a, b);
      await until(() => dead, moment);
      await wait(50);
      storage.removeItem = clear;
      assert.equal(storage.getItem("ro-trade:pending"), null, "An old version in another tab must not finish an orb trade");
      assert.ok(storage.getItem("ro-trade:pending-orbs"));
      const saved = structuredClone(a.box.account);
      a.raw.close();
      back = player(relay.url, "甲", saved, { key: a.key, storage });
      await until(() => back.raw.online);
      assert.ok(back.trade.pending || back.has("done"));
      await until(() => { back.trade.tick(); return back.has("done"); }, "recovered");
      back.trade.tick(); await wait(100);
      assert.equal(back.trade.pending, false);
      if (moment === "credited") {
        await until(() => b.has("done"));
        assert.deepEqual([back.box.account.materials, b.box.account.materials], [{ [ORB]: 1, [ORB2]: 3 }, { [ORB]: 4 }]);
      } else assert.deepEqual([back.last("done")[1], back.box.account.materials, b.box.account.materials], [false, { [ORB]: 5 }, { [ORB2]: 3 }]);
      assert.deepEqual(orbTotals(back, b), before);
      tidy(back); tidy(b);
    } finally { back?.close(); a.close(); b.close(); relay.close(); }
  }
});

test("a player on the old version can still trade, but no orbs", async () => {
  const relay = await startRelay();
  const a = player(relay.url, "甲", { kafra: 50, materials: { [ORB]: 5 } }), b = player(relay.url, "乙", { inventory: [sword("o2")] }, { old: true });
  try {
    for (const [first, second] of [[a, b], [b, a]]) {
      await meet(first, second);
      assert.deepEqual(a.last("open")[4], []);
      assert.equal(offer(a, [], [], 0, [[ORB, 1]]), false);
      first.trade.cancel(); await until(() => second.has("end"));
      shift += 20;
    }
    await meet(a, b);
    offer(a, [], [], 50); offer(b, [sword("o2")]);
    await until(() => a.last("theirs")?.[1].gear.length === 1 && b.last("theirs")?.[1].kafra === 50);
    await agree(a, b);
    await until(() => a.has("done") && b.has("done"), "done");
    assert.deepEqual([a.box.account.inventory.length, a.box.account.materials, b.box.account.kafra, b.box.account.materials], [1, { [ORB]: 5 }, 50, {}]);
  } finally { shift = 0; a.close(); b.close(); relay.close(); }
});
