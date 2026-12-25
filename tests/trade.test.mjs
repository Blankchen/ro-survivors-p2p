import test from "node:test";
import assert from "node:assert/strict";
import { connect, loadKey, publicKeyOf } from "../ro-survivors-frontend-2026-12-02/extensions/world/relays.js";
import { createTrade, take, give, readOffer, lineOf } from "../ro-survivors-frontend-2026-12-02/extensions/world/trade.js";
import { DEAL_KIND } from "../ro-survivors-frontend-2026-12-02/extensions/world/rules.js";
import { startRelay } from "./fixtures/nostr-relay.mjs";

const wait = ms => new Promise(done => setTimeout(done, ms));
const until = async (check, what = "timeout") => { for (let i = 0; i < 300; i++) { if (await check()) return; await wait(20); } assert.fail(what); };
const sword = uid => ({ uid, itemId: 1101, cards: [null], quality: 3, affixes: [{ stat: "atk", value: 5 }], secret: "kept" });
let shift = 0, serial = 0;
const clock = () => Date.now() / 1000 + shift;
const storageOf = () => { const map = new Map(); return { getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: k => map.delete(k) }; };

/** 一位玩家：真的簽章、真的（本機）中繼站，背包放在記憶體。 */
function player(url, name, account, { key = loadKey(null), storage = storageOf(), drop = () => false } = {}) {
  const box = { account: { inventory: [], cards: {}, kafra: 0, materials: {}, ...account } }, log = [];
  const stash = { read: () => structuredClone(box.account), write(next) { box.account = structuredClone(next); return true; },
    validGear: item => item?.itemId === 1101 && typeof item.uid === "string" ? { uid: item.uid, itemId: 1101, cards: item.cards, quality: item.quality, affixes: item.affixes } : null,
    isCard: id => id === 4001, tradable: item => !!item.uid && !item.owner, newUid: () => "new" + ++serial };
  let trade;
  const raw = connect({ urls: [url], topic: "trade", key, clock, onStatus() {}, onEvent: e => { if (!drop(e, "in")) trade?.receive(e); } });
  const net = { quorum: 1, query: (...a) => raw.query(...a), send: (kind, data, o) => drop({ kind, data }, "out") ? Promise.resolve(null) : raw.send(kind, data, o) };
  const ui = Object.fromEntries(["asked", "askEnd", "open", "theirs", "state", "chat", "copy", "done", "end"].map(id => [id, (...args) => log.push([id, ...args])]));
  trade = createTrade({ me: publicKeyOf(key), net, stash, storage, clock, ui, name: () => name, every: () => 0, stopEvery() {} });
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
const offer = (p, gear = [], cards = [], kafra = 0) => p.trade.offer({ gear, cards, ores: [], kafra });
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
