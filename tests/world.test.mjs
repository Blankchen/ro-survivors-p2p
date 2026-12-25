import test from "node:test";
import assert from "node:assert/strict";
import { createWorld, createSendGate, readMessage, clean, hasLink, CHAT_KIND, LIVE_KIND } from "../ro-survivors-frontend-2026-12-02/extensions/world/rules.js";
import { connect, loadKey, publicKeyOf, signEvent, validEvent } from "../ro-survivors-frontend-2026-12-02/extensions/world/relays.js";
import { startRelay } from "./fixtures/nostr-relay.mjs";

const A = "a".repeat(64), B = "b".repeat(64);
let serial = 0;
const event = (pubkey, kind, data, at = 1000) => ({ id: String(++serial).padStart(64, "0"), pubkey, kind, created_at: at, content: JSON.stringify(data) });
const say = (key, text, at, n = "波利") => event(key, CHAT_KIND, { n, text }, at);

test("names and messages lose hidden characters, line breaks and links", () => {
  assert.equal(clean("  安\u202e全\n\t名 字 ", 12), "安全 名 字");
  assert.equal(clean("一二三四五", 3), "一二三");
  assert.equal(clean({}, 3), "");
  for (const text of ["看 https://a.b", "evil.com", "ＥＶＩＬ．ＣＯＭ", "www . x", "discord.gg/abc"]) assert.ok(hasLink(text), text);
  for (const text of ["Lv.99 缺 2 人", "3.5 倍", "打 c3_thor 嗎...好"]) assert.ok(!hasLink(text), text);
  assert.equal(readMessage(say(A, "快來 evil.com", 1)), null);
  assert.equal(readMessage(event(A, CHAT_KIND, "text")), null);
  assert.equal(readMessage({ ...say(A, "x"), content: "{" }), null);
  assert.equal(readMessage(say(A, "hi", 1, "")).name, "冒險者");
});

test("chat stays in time order, ignores repeats, floods and blocked players", () => {
  const world = createWorld({ me: A, now: () => 1000 });
  assert.equal(world.add(say(B, "二", 900)), "line");
  assert.equal(world.add(say(B, "一", 800)), "line");
  assert.deepEqual(world.lines.map(l => l.text), ["一", "二"]);
  assert.equal(world.add(say(B, "一", 810)), null, "The same words again within half a minute");
  for (let i = 0; i < 10; i++) world.add(say(B, "洗頻" + i, 990 + i / 10));
  assert.equal(world.lines.filter(l => l.text.startsWith("洗頻")).length, 5);
  world.block(B);
  assert.equal(world.lines.length, 0);
  assert.equal(world.add(say(B, "還在嗎", 1000)), null);
});

test("people and public rooms appear, change and expire", () => {
  let now = 1000;
  const world = createWorld({ me: A, now: () => now }), room = { code: "ABCDEFGHJK", size: 2, title: "打王", version: "0123456789ab" };
  assert.equal(world.online, 1);
  assert.equal(world.add(event(B, LIVE_KIND, { n: "小惡魔", room })), "people");
  assert.equal(world.online, 2);
  assert.deepEqual(world.rooms().map(r => [r.code, r.size, r.title, r.name]), [["ABCDEFGHJK", 2, "打王", "小惡魔"]]);
  // 主機換人後，同一間房只列一次。
  world.add(event("c".repeat(64), LIVE_KIND, { n: "接手", room: { ...room, size: 3 } }, 1005));
  assert.deepEqual(world.rooms().map(r => [r.size, r.name]), [[3, "接手"]]);
  world.add(event("c".repeat(64), LIVE_KIND, { n: "接手" }, 1006));
  world.add(event(B, LIVE_KIND, { bye: true }, 1006));
  assert.equal(world.rooms().length, 0);
  assert.equal(world.online, 2);
  now = 1200;
  assert.equal(world.online, 1);
  for (const bad of [{ code: "short" }, { code: "ABCDEFGHJK", size: 9 }, { code: "ABCDEFGHJK", size: 0 }, 7])
    assert.equal(readMessage(event(B, LIVE_KIND, { room: bad })).room, null);
});

test("the player's own messages are limited before they are sent", () => {
  const gate = createSendGate();
  assert.equal(gate("你好", 0), "");
  assert.match(gate("再一句", 1), /太快/);
  assert.match(gate("你好", 10), /重複/);
  assert.match(gate("去 http://x", 20), /網址/);
  assert.match(gate("   ", 20), /輸入/);
  const burst = createSendGate();
  assert.equal([0, 4, 8, 12, 16, 20].filter(at => burst("第" + at, at) === "").length, 5);
});

test("signed messages cross a relay live and as history; forged ones do not", async () => {
  const relay = await startRelay(), clock = () => Date.now() / 1000, topic = "test";
  const until = async check => { for (let i = 0; i < 200; i++) { if (check()) return; await new Promise(r => setTimeout(r, 20)); } assert.fail("timeout"); };
  const join = key => { const got = []; const net = connect({ urls: [relay.url], topic, key, clock, onStatus() {}, onEvent: e => got.push(e) }); return { got, net }; };
  const a = loadKey(null), one = join(a), two = join(loadKey(null));
  try {
    await until(() => one.net.online && two.net.online);
    await new Promise(r => setTimeout(r, 100));
    assert.equal(await one.net.send(CHAT_KIND, { n: "甲", text: "哈囉" }), true);
    await until(() => two.got.length === 1);
    assert.equal(two.got[0].pubkey, publicKeyOf(a));
    assert.equal(one.got.length, 1, "The sender sees its own message exactly once");
    const real = await signEvent(a, { kind: CHAT_KIND, tags: [["t", topic]], content: '{"text":"真"}', created_at: Math.floor(clock()) });
    assert.equal(await validEvent(real), true);
    const raw = new WebSocket(relay.url);
    await new Promise(r => { raw.onopen = r; });
    raw.send(JSON.stringify(["EVENT", { ...real, content: '{"text":"假"}' }]));
    raw.send(JSON.stringify(["EVENT", real]));
    await until(() => two.got.length === 2);
    assert.equal(two.got[1].content, '{"text":"真"}');
    raw.close();
    const late = join(loadKey(null));
    await until(() => late.got.length === 2);
    late.net.close();
  } finally { one.net.close(); two.net.close(); relay.close(); }
});
