import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { PARTY_DEFAULT_TRIP as trip } from "../ro-survivors-frontend-2026-12-02/standalone-party-protocol.js";
import { createMesh, readState, LIMITS } from "../ro-survivors-frontend-2026-12-02/extensions/mesh/mesh.js";
import { createProblems, explain, PATIENCE } from "../ro-survivors-frontend-2026-12-02/extensions/mesh/problems.js";
import { runningVersion, latestVersion, sameVersion } from "../ro-survivors-frontend-2026-12-02/extensions/mesh/version.js";

const avatar = name => ({ name, look: { job: "swordsman", gender: "m" }, x: 1, y: 2, f: 0 });
mock.timers.enable({ apis: ["setInterval", "setTimeout", "Date"], now: 1e6 });
// Room ids decide which room wins, so every scenario runs with many of them.
let random = 1;
mock.method(crypto, "randomUUID", () => {
  const hex = () => { random = Math.imul(random ^ random >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0; return ((random ^ random >>> 13) >>> 0).toString(16).padStart(8, "0"); };
  const s = hex() + hex() + hex() + hex();
  return [s.slice(0, 8), s.slice(8, 12), s.slice(12, 16), s.slice(16, 20), s.slice(20)].join("-");
});
const SEEDS = Number(process.env.MESH_SEEDS ?? 100);
const scenario = (name, run) => test(name, async () => {
  for (let seed = 1; seed <= SEEDS; seed++) {
    random = seed * 7919;
    try { await run(); } catch (error) { error.message = `seed ${seed}: ${error.message}`; throw error; }
  }
});
// Wait until every message has arrived and nobody has anything left to say.
let travelling = 0;
const settle = async () => { for (let quiet = 0; quiet < 20; quiet = travelling ? 0 : quiet + 1) await 0; };
const pass = async seconds => { for (let i = 0; i < seconds * 4; i++) { mock.timers.tick(250); await settle(); } };

// An in-memory network. Messages are copied and stay in order on each link,
// while every link has its own, changing delay.
function network() {
  const nodes = new Map(), cut = new Set(), queues = new Map(), slow = new Set();
  const pair = (a, b) => [a, b].sort().join("|");
  const linked = (a, b) => nodes.has(a) && nodes.has(b) && !nodes.get(a).frozen && !nodes.get(b).frozen && !cut.has(pair(a, b));
  function add(key, name = "Player " + key, version = "build 1") {
    const node = { key, frozen: false, events: [], notes: [], battles: [] };
    node.mesh = createMesh({ self: key, version, notify: t => node.notes.push(t), post(to, m) {
      const copy = JSON.stringify(m);
      let hops = 1 + (parseInt(crypto.randomUUID().slice(0, 4), 16) % 12) + (slow.has(key + to) ? 100 : 0);
      travelling++;
      queues.set(key + to, (queues.get(key + to) ?? Promise.resolve()).then(async () => {
        while (hops--) await 0;
        travelling--;
        if (linked(key, to)) nodes.get(to).mesh.receive(key, JSON.parse(copy));
      }));
    } });
    const log = type => (...args) => node.events.push([type, ...args]);
    node.enter = () => node.mesh.client.attach(Network => {
      node.view = new Network(() => avatar(name), {
        welcome: (me, players) => { node.me = me; node.others = new Set(players.map(p => p.id)); },
        join: p => node.others.add(p.id), leave: id => node.others.delete(id),
        party: team => { node.team = team; }, status: log("status"), partyAsk: () => node.view.send({ t: "partyReply", ok: true }),
        partyCheck: () => node.view.send({ t: "partyReady", ok: true }), partyCheckEnd: log("cancel"),
        moves: log("moves"), look: log("look"), chat: log("chat"), emote: log("emote"),
      });
      return { blocked: () => null, start(link, room) {
        const battle = { room, host: room.leader, data: [], loot: [], mates: new Set() };
        // The real game first loads the map, and only then connects the battle.
        const connect = () => battle.run = link.createRunLink({
          welcome: (me, host, mates) => { battle.online = true; battle.host = host; for (const p of mates) battle.mates.add(p.id); },
          status() {}, join: p => { battle.mates.add(p.id); node.onJoin?.(battle.run); }, leave: id => battle.mates.delete(id),
          host: id => { battle.host = id; }, data: (from, d) => battle.data.push([from, d]),
          loot: d => battle.loot.push(d), chat() {}, fatal: t => { battle.fatal = t; node.onFatal?.(); },
        });
        if (node.loading) setTimeout(connect, node.loading); else connect();
        node.battle = battle;
      } };
    });
    for (const other of nodes.values()) { other.mesh.connect(key); node.mesh.connect(other.key); }
    nodes.set(key, node);
    return node;
  }
  return {
    add, nodes, slow: (from, to) => slow.add(from.key + to.key), cut: (a, b) => cut.add(pair(a, b)), heal: () => cut.clear(),
    // The tab is gone without a word: only silence tells the others.
    crash(node) { nodes.delete(node.key); node.mesh.close(); },
    // The tab is closed normally and the channel reports it at once.
    leave(node) { node.mesh.close(); nodes.delete(node.key); for (const n of nodes.values()) n.mesh.disconnect(node.key); },
    end() { for (const n of nodes.values()) n.mesh.close(); },
  };
}
const leads = list => new Set(list.map(n => n.mesh.info.lead));
const one = list => {
  assert.equal(leads(list).size, 1, JSON.stringify(list.map(n => [n.key, n.mesh.info])));
  assert.equal(new Set(list.map(n => n.mesh.info.gid)).size, 1);
  for (const n of list) assert.equal(n.mesh.info.size, list.length);
  return list.find(n => n.mesh.info.lead === n.key);
};
async function team(net, names) {
  const list = names.map(n => net.add(n));
  await pass(5);
  const lead = one(list);
  for (const n of list) n.enter();
  await pass(1);
  for (const n of list) assert.equal(n.others.size, list.length - 1);
  return { list, lead, rest: list.filter(n => n !== lead) };
}
async function fight(captain, mates) {
  for (const m of mates) { captain.view.send({ t: "partyInvite", id: m.me }); await pass(1); }
  assert.equal(captain.team?.members.length, mates.length + 1);
  captain.view.send({ t: "partyGo", trip });
  await pass(1);
  for (const n of [captain, ...mates]) assert.ok(n.battle?.online, n.key);
}

scenario("mesh: browsers that open the same code at once end up in a single room", async () => {
  const net = network();
  const list = [..."hbfaecgd"].map(k => net.add(k));
  await pass(8);
  one(list);
  const extra = net.add("z");
  await pass(8);
  assert.equal(extra.mesh.info.size, 1);
  assert.match(extra.notes[0], /已滿/);
  net.end();
});

for (const how of ["leave", "crash"]) scenario(`mesh: the plaza and the battle survive when the host disappears (${how})`, async () => {
  const net = network();
  const { list, lead, rest } = await team(net, ["a", "b", "c"]);
  await fight(lead, rest);
  lead.battle.run.send({ k: "win", secs: 1 });
  await settle();
  assert.equal(rest[0].battle.data.length, 1);
  net[how](lead);
  await pass(how === "leave" ? 1 : 8);
  const next = one(rest);
  // The battle may be led by either of them, as long as both agree.
  const fighter = rest.find(n => n.me === rest[0].battle.host), mate = rest.find(n => n !== fighter);
  assert.ok(fighter);
  for (const n of rest) {
    assert.equal(n.battle.host, fighter.me);
    assert.equal(n.battle.mates.has(lead.me), false);
    assert.equal(n.battle.fatal, undefined);
  }
  fighter.battle.run.send({ k: "over", win: true });
  mate.battle.run.send({ k: "hits", h: [[1, 10]] });
  await settle();
  assert.deepEqual(mate.battle.data.at(-1), [fighter.me, { k: "over", win: true }]);
  assert.deepEqual(fighter.battle.data.at(-1), [mate.me, { k: "hits", h: [[1, 10]] }]);
  // The code still admits people after its creator has gone.
  const fourth = net.add("d");
  await pass(4);
  fourth.enter();
  for (const n of rest) { n.mesh.client.busy && n.battle.run.close(); }
  for (const n of rest) n.enter();
  await pass(2);
  one([...rest, fourth]);
  assert.equal(fourth.others.size, 2);
  assert.equal(next.team.members.length, 2);
  net.end();
});

scenario("mesh: hosts can disappear one after another until a single player is left fighting", async () => {
  const net = network();
  const { lead, rest } = await team(net, ["a", "b", "c"]);
  await fight(lead, rest);
  net.crash(lead);
  await pass(9);
  const next = one(rest), last = rest.find(n => n !== next);
  net.crash(next);
  await pass(9);
  one([last]);
  assert.equal(last.battle.host, last.me);
  assert.equal(last.battle.mates.size, 0);
  assert.equal(last.battle.fatal, undefined);
  net.end();
});

scenario("mesh: losing the room host does not disturb a battle hosted by somebody else", async () => {
  const net = network();
  const { lead, rest } = await team(net, ["a", "b", "c"]);
  await fight(rest[0], [rest[1]]);
  net.crash(lead);
  await pass(8);
  one(rest);
  assert.equal(rest[1].battle.host, rest[0].me);
  rest[0].battle.run.send({ k: "over", win: true });
  await settle();
  assert.equal(rest[1].battle.data.length, 1);
  net.end();
});

const win = { k: "win", secs: 1 }, hits = { k: "hits", h: [[1, 10]] };
const drop = n => ({ id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`, kind: "loot", ref: 501, quality: 0, src: "", value: 1 });
scenario("mesh: battle packets still arrive while nobody has noticed that the room host crashed", async () => {
  const net = network();
  const { lead, rest: [captain, mate] } = await team(net, ["a", "b", "c"]);
  await fight(captain, [mate]);
  net.crash(lead);
  captain.battle.run.shareLoot(drop(1));
  captain.battle.run.send(win);
  mate.battle.run.send(hits);
  await settle();
  assert.equal(captain.mesh.info.orphaned || mate.mesh.info.orphaned, false);
  assert.deepEqual(mate.battle.data, [[captain.me, win]]);
  assert.deepEqual(captain.battle.data, [[mate.me, hits]]);
  assert.deepEqual(mate.battle.loot.map(d => d.id), [drop(1).id]);
  net.end();
});

const received = n => n.battle.loot.map(d => d.id).sort();
const ids = (...list) => list.map(n => drop(n).id);
scenario("mesh: drops between the crash of the room host and its replacement reach everybody exactly once", async () => {
  const net = network();
  const { lead, rest: [captain, mate, other] } = await team(net, ["a", "b", "c", "d"]);
  await fight(captain, [mate, other]);
  const share = n => assert.ok(captain.battle.run.shareLoot(drop(n)));
  share(1);
  // The host dies at any moment while it is passing on the first drop.
  for (let i = random & 31; i > 0; i--) await 0;
  net.crash(lead);
  for (const [n, wait] of [[2, 1], [3, 2], [4, 0.25], [5, 0.25], [6, 0.25], [7, 0.25]]) { share(n); await pass(wait); }
  await pass(3);
  const next = one([captain, mate, other]);
  for (const n of [captain, mate, other]) assert.deepEqual(received(n), ids(1, 2, 3, 4, 5, 6, 7), n.key);
  // The new host has them on record as well, for its own successor.
  net.crash(next);
  const later = captain === next ? [] : [8];
  if (later.length) share(8);
  await pass(6);
  for (const n of [captain, mate, other]) if (n !== next) assert.deepEqual(received(n), ids(1, 2, 3, 4, 5, 6, 7, ...later), n.key);
  net.end();
});

scenario("mesh: a drop that the crashing battle host sent to one mate only reaches everybody", async () => {
  const net = network();
  const { lead, rest: [captain, first, second] } = await team(net, ["a", "b", "c", "d"]);
  net.slow(lead, second); // The first mate is ready earlier, and thus the successor.
  await fight(captain, [first, second]);
  net.slow(captain, lead);
  net.slow(captain, second);
  captain.battle.run.shareLoot(drop(1));
  for (let i = 0; i < 60; i++) await 0;
  net.crash(captain);
  assert.deepEqual([first, second].map(received), [ids(1), []]);
  await pass(6);
  assert.equal(second.battle.host, first.me);
  assert.deepEqual([first, second].map(received), [ids(1), ids(1)]);
  net.end();
});

scenario("mesh: a drop that only the next room host heard of reaches everybody", async () => {
  const net = network();
  const { lead, rest } = await team(net, ["a", "b", "c"]);
  await fight(lead, rest);
  const next = rest.find(n => n.key === rest.map(r => r.key).sort()[0]), other = rest.find(n => n !== next);
  net.slow(lead, other);
  lead.battle.run.shareLoot(drop(1));
  for (let i = 0; i < 60; i++) await 0;
  net.crash(lead);
  assert.deepEqual([next, other].map(received), [ids(1), []]);
  await pass(6);
  assert.equal(one(rest), next);
  assert.deepEqual([next, other].map(received), [ids(1), ids(1)]);
  net.end();
});

scenario("mesh: packets in somebody else's name are discarded", async () => {
  const net = network();
  const { lead, rest } = await team(net, ["a", "b", "c", "d"]);
  const [captain, mate, stranger] = rest;
  await fight(captain, [mate]);
  const run = mate.battle.room.run, g = lead.mesh.info.gid;
  const forged = { g, run, from: captain.me, key: captain.key, d: win };
  for (const kind of ["packet", "loot"]) mate.mesh.receive(stranger.key, { ...forged, t: "battle", kind, d: kind === "loot" ? drop(1) : win });
  mate.mesh.receive(stranger.key, { t: "ev", g, e: lead.mesh.info.epoch, m: { t: "packet", run, from: captain.me, d: win } });
  lead.mesh.receive(stranger.key, { ...forged, t: "relay", to: mate.key });
  // A mate who is not the battle host cannot speak for the host either.
  captain.mesh.receive(mate.key, { ...forged, t: "battle", kind: "packet" });
  captain.mesh.receive(mate.key, { ...forged, t: "battle", kind: "loot", d: drop(2) });
  await pass(1);
  for (const n of [captain, mate]) { assert.deepEqual(n.battle.data, []); assert.deepEqual(n.battle.loot, []); }
  captain.battle.run.send(win);
  await settle();
  assert.deepEqual(mate.battle.data, [[captain.me, win]]);
  net.end();
});

scenario("mesh: the room host forwards battle packets between mates without a link", async () => {
  const net = network();
  const { lead, rest: [captain, mate] } = await team(net, ["a", "b", "c"]);
  await fight(captain, [lead, mate]);
  net.cut(captain.key, mate.key);
  await pass(6);
  captain.battle.run.send(win);
  mate.battle.run.send(hits);
  await settle();
  for (const n of [mate, lead]) assert.deepEqual(n.battle.data, [[captain.me, win]], n.key);
  assert.deepEqual(captain.battle.data, [[mate.me, hits]]);
  net.end();
});

scenario("mesh: packets that overtake the notices of the room host are kept", async () => {
  const net = network(), go = secs => ({ k: "go", secs });
  const { lead, rest: [captain, first, second] } = await team(net, ["a", "b", "c", "d"]);
  // The game's host greets everybody who joins, and so does its successor.
  net.slow(lead, second);
  captain.onJoin = run => run.send(go(1));
  await fight(captain, [first, second]);
  assert.deepEqual(second.battle.data.at(-1), [captain.me, go(1)]);
  for (const n of [first, second]) {
    const battle = n.battle;
    battle.data.length = 0;
    Object.defineProperty(battle, "host", { get: () => battle.now ?? captain.me, set(id) { battle.now = id; if (id === n.me) battle.run.send(go(2)); } });
  }
  net.crash(captain);
  await pass(5);
  const next = [first, second].find(n => n.me === n.battle.host), other = next === first ? second : first;
  assert.deepEqual(other.battle.data, [[next.me, go(2)]]);
  net.end();
});

// Any moment between the captain's request and the start on every screen.
const starts = { battle: 0, plaza: 0, cut: 0 };
for (const fighting of [false, true]) scenario(`mesh: a crash of the room host at the start of a battle leaves nobody behind (${fighting ? "host in the party" : "host in the plaza"})`, async () => {
  const net = network(), pick = n => parseInt(crypto.randomUUID().slice(0, 6), 16) % n;
  const { lead, rest } = await team(net, ["a", "b", "c", "d"].slice(0, fighting ? 3 : 4));
  const captain = fighting && pick(2) ? lead : rest[0], party = fighting ? [lead, ...rest] : rest;
  for (const m of party) if (m !== captain) { captain.view.send({ t: "partyInvite", id: m.me }); await pass(1); }
  assert.equal(captain.team?.members.length, 3);
  for (const n of party) {
    n.loading = [0, 1000, 3000, 6000][pick(4)];
    n.onFatal = () => { n.battle = null; n.enter(); };
  }
  if (pick(2)) net.slow(lead, rest[pick(rest.length)]);
  captain.view.send({ t: "partyGo", trip });
  for (let i = pick(180); i > 0; i--) await 0;
  net.crash(lead);
  await settle();
  const begun = rest.filter(n => n.battle).length;
  if (begun && begun < rest.length) starts.cut++;
  await pass(15);
  one(rest);
  const state = rest.map(n => [n.key, n.loading, n.battle ? n.battle.online ? "battle" : "loading" : n.view.online ? "plaza" : "offline"]);
  assert.equal(new Set(state.map(s => s[2])).size, 1, JSON.stringify([begun, state]));
  if (state[0][2] === "battle") {
    starts.battle++;
    const host = rest.find(n => n.me === rest[0].battle.host);
    assert.ok(host);
    for (const n of rest) {
      assert.equal(n.battle.host, host.me);
      assert.equal(n.battle.room.run, host.battle.room.run);
      for (const m of rest) assert.equal(n.battle.mates.has(m.me), m !== n);
    }
    host.battle.run.send(win);
    await settle();
    for (const n of rest) if (n !== host) assert.deepEqual(n.battle.data, [[host.me, win]]);
  } else {
    starts.plaza++;
    assert.equal(state[0][2], "plaza");
    for (const n of rest) { assert.equal(n.others.size, rest.length - 1); assert.equal(n.team.members.length, rest.length); }
    // Nothing is left over that would prevent the next expedition.
    rest.find(n => n.me === n.team.leader).view.send({ t: "partyGo", trip: { ...trip, stage: "sewer" } });
    await pass(8);
    for (const n of rest) assert.ok(n.battle?.online, n.key);
  }
  net.end();
});
// 像傳送門：一個人先開圖，其他人之後才走進去。
for (const how of ["leave", "crash"]) scenario(`mesh: an open map starts alone and mates step in during the battle (${how})`, async () => {
  const net = network();
  const { list, lead, rest } = await team(net, ["a", "b", "c", "d"]);
  const [owner, late, last] = Math.random() < .5 ? rest : [lead, ...rest], spare = list.find(n => ![owner, late, last].includes(n));
  assert.equal(owner.mesh.client.map({ trip }), "");
  await pass(1);
  assert.ok(owner.battle.online);
  assert.equal(owner.battle.room.members.length, 1);
  for (const n of [late, last, spare]) assert.deepEqual(n.mesh.client.maps.map(m => [m.name, m.size]), [["Player " + owner.key, 1]]);
  const { run } = late.mesh.client.maps[0];
  assert.equal(late.mesh.client.map({ run }), "");
  await pass(1);
  assert.ok(late.battle.online && owner.battle.mates.has(late.me) && late.battle.mates.has(owner.me));
  assert.equal(late.battle.host, owner.me);
  owner.battle.run.send({ k: "go", secs: 0 });
  late.battle.run.send({ k: "hits", h: [[1, 5]] });
  await settle();
  assert.deepEqual([late.battle.data.length, owner.battle.data.length], [1, 1]);
  assert.deepEqual(spare.mesh.maps.map(m => [m.run, m.size]), [[run, 2]]);
  last.mesh.client.map({ run });
  await pass(1);
  assert.equal(last.battle.mates.size, 2);
  // 滿三人就進不去。
  assert.equal(spare.mesh.client.map({ run }), "");
  await pass(1);
  assert.equal(spare.battle, undefined);
  assert.match(spare.notes.at(-1), /已滿/);
  // 開圖的人走了，其他人繼續，空位再開放。
  net[how](owner);
  await pass(how === "leave" ? 1 : 8);
  const left = [late, last], host = left.find(n => n.battle.host === n.me);
  assert.ok(host);
  for (const n of left) assert.deepEqual([n.battle.fatal, n.battle.mates.size, n.battle.host], [undefined, 1, host.me]);
  assert.equal(spare.mesh.client.maps[0]?.size, 2);
  assert.equal(spare.mesh.client.map({ run }), "");
  await pass(1);
  assert.equal(spare.battle.mates.size, 2);
  spare.battle.run.close();
  await pass(1);
  spare.enter();
  await pass(1);
  // 打完就關門。
  host.battle.run.send({ k: "over", win: true });
  await pass(1);
  assert.deepEqual(spare.mesh.client.maps, []);
  for (const n of left) { n.battle.run.close(); n.enter(); }
  await pass(1);
  for (const n of [...left, spare]) assert.deepEqual([n.others.size, n.team ?? null, n.mesh.maps.length], [2, null, 0]);
  net.end();
});

scenario("mesh: newcomers move to the room with a battle, whoever has the smaller room id", async () => {
  const net = network();
  const owner = net.add("a");
  owner.enter();
  await pass(1);
  assert.equal(owner.mesh.client.map({ trip }), "");
  await pass(1);
  assert.ok(owner.battle.online);
  const { gid } = owner.mesh.info;
  // 另外兩人可能已經自成一間較大的房。
  const late = net.add("b"), last = net.add("c");
  await pass(8);
  assert.equal(one([owner, late, last]).mesh.info.gid, gid);
  assert.equal(owner.battle.fatal, undefined);
  late.enter();
  await pass(1);
  assert.equal(late.mesh.client.map({ run: late.mesh.client.maps[0].run }), "");
  await pass(1);
  assert.ok(owner.battle.mates.has(late.me));
  net.end();
});

test("mesh: the scenarios above covered every outcome", () => {
  for (const [what, times] of Object.entries(starts)) assert.ok(times > SEEDS / 50, `${what}: ${times}`);
});

scenario("mesh: a host that stalls for 2.5 seconds keeps the room", async () => {
  const net = network();
  const { list, lead, rest } = await team(net, ["a", "b", "c"]);
  await fight(lead, rest);
  await pass(Math.abs(random % 4) / 4); // Stall at any moment between two beats.
  const { gid, epoch } = lead.mesh.info;
  lead.frozen = true;
  for (let i = 0; i < 10; i++) {
    await pass(0.25);
    for (const n of rest) assert.equal(n.mesh.info.orphaned, false, n.key);
  }
  lead.frozen = false;
  await pass(5);
  assert.equal(one(list), lead);
  assert.deepEqual([lead.mesh.info.gid, lead.mesh.info.epoch], [gid, epoch]);
  for (const n of list) { assert.equal(n.battle.host, lead.me); assert.equal(n.battle.mates.size, 2); }
  net.end();
});

scenario("mesh: a crashed host is replaced within 4.5 seconds", async () => {
  const net = network();
  const { lead, rest } = await team(net, ["a", "b", "c"]);
  await pass(Math.abs(random % 4) / 4);
  net.crash(lead);
  await pass(4.25);
  one(rest);
  for (const n of rest) assert.equal(n.mesh.info.orphaned, false, n.key);
  net.end();
});

scenario("mesh: a host that was only frozen returns as an ordinary member", async () => {
  const net = network();
  const { list, lead, rest } = await team(net, ["a", "b", "c"]);
  lead.frozen = true;
  await pass(8);
  assert.notEqual(one(rest), lead);
  lead.frozen = false;
  await pass(8);
  assert.notEqual(one(list), lead);
  for (const n of list) assert.equal(n.others.size, 2, n.key);
  net.end();
});

scenario("mesh: a member that loses only its link to the host does not steal the room", async () => {
  const net = network();
  const { list, lead, rest } = await team(net, ["a", "b", "c"]);
  net.cut(lead.key, rest[0].key);
  await pass(8);
  assert.equal(rest[1].mesh.info.lead, lead.key);
  await pass(8);
  net.heal();
  await pass(12);
  one(list);
  for (const n of list) assert.equal(n.others.size, 2, n.key);
  net.end();
});

scenario("mesh: a split room lets both battles finish and merges afterwards", async () => {
  const net = network();
  const { list, lead, rest } = await team(net, ["a", "b", "c"]);
  await fight(lead, rest);
  for (const n of rest) net.cut(lead.key, n.key);
  await pass(9);
  one(rest); one([lead]);
  net.heal();
  await pass(5);
  assert.ok(lead.mesh.client.busy);
  assert.equal(lead.mesh.info.size, 1);
  lead.battle.run.close();
  lead.enter();
  await pass(6);
  one(list);
  net.end();
});

for (const [what, amount, size] of [["messages", 5000, 100], ["bytes", 30, 1 << 19], ["size", 1, LIMITS.size + 1]])
  scenario(`mesh: a member that exceeds the limit is cut off without affecting the others (${what})`, async () => {
    const net = network();
    const { list, lead, rest: [captain, mate, noisy] } = await team(net, ["a", "b", "c", "d"]);
    await fight(captain, [mate]);
    const good = [lead, captain, mate], { gid, epoch } = lead.mesh.info;
    for (const n of good) for (let i = 0; i < amount; i++) n.mesh.receive(noisy.key, { t: "noise" }, size);
    await settle();
    assert.equal(one(good), lead);
    await pass(12);
    // It stays out, even when its connection is opened again.
    for (const n of good) n.mesh.connect(noisy.key);
    await pass(5);
    assert.equal(one(good), lead);
    assert.deepEqual([lead.mesh.info.gid, lead.mesh.info.epoch], [gid, epoch]);
    assert.equal(noisy.mesh.info.size, 1);
    captain.battle.run.send(win);
    await settle();
    assert.deepEqual(mate.battle.data, [[captain.me, win]]);
    for (const n of good) assert.equal(n.notes.filter(t => t.includes("過多資料")).length, 1);
    net.end();
  });

scenario("mesh: a room host that exceeds the limit is replaced", async () => {
  const net = network();
  const { lead, rest } = await team(net, ["a", "b", "c"]);
  for (const n of rest) for (let i = 0; i < 5000; i++) n.mesh.receive(lead.key, { t: "noise" }, 100);
  await pass(5);
  one(rest);
  net.end();
});

test("mesh: busy members and a tab that wakes up are not mistaken for a flood", () => {
  let clock = 1e6, blocked = 0;
  const mesh = createMesh({ self: "a", post() {}, now: () => clock, onBlock: () => blocked++ });
  // No grace for a room that has just been opened.
  mesh.connect("x");
  for (let i = 0; i < 3000; i++) mesh.receive("x", { t: "noise" }, 100);
  assert.equal(blocked, 1);
  blocked = 0;
  mesh.connect("b");
  // Ten times the traffic measured in a real battle.
  for (let i = 0; i < 3000; i++) { clock += 1000 / 250; mesh.receive("b", { t: "noise" }, 2300); if (i % 125 === 0) mock.timers.tick(500); }
  assert.equal(blocked, 0);
  clock += 120000;
  for (let i = 0; i < 3000; i++) mesh.receive("b", { t: "noise" }, 2300);
  mock.timers.tick(500);
  for (let i = 0; i < 3000; i++) mesh.receive("b", { t: "noise" }, 2300);
  assert.equal(blocked, 0);
  // Afterwards the limit applies again.
  for (let i = 0; i < 8; i++) { clock += 500; mock.timers.tick(500); }
  for (let i = 0; i < 3000; i++) mesh.receive("b", { t: "noise" }, 2300);
  assert.equal(blocked, 1);
  mesh.close();
});

test("mesh: snapshots from other players are rebuilt from known fields", () => {
  const seat = (id, key) => ({ id, key, present: true, stats: {}, profile: avatar("Al" + id), position: { x: 1, y: 1, f: 0 }, secret: 1 });
  const good = { sequence: 2, seats: [seat(1, "a"), seat(2, "b")], teams: [{ leader: 1, members: [1, 2] }], runs: [] };
  assert.equal(JSON.stringify(readState(good)).includes("secret"), false);
  for (const bad of [null, {}, { ...good, sequence: 1 }, { ...good, seats: [seat(1, "a"), seat(1, "b")] },
    { ...good, teams: [{ leader: 3, members: [1, 2] }] }, { ...good, runs: [{ id: "x", host: 9, members: [1], ready: [] }] }])
    assert.equal(readState(bad), null);
});

scenario("mesh: members with another build get their own room and disturb nobody", async () => {
  const net = network();
  const { list, lead, rest } = await team(net, ["b", "d", "f"]);
  await fight(lead, rest);
  // Smaller and larger keys, so that either side could have been preferred.
  const others = [net.add("a", undefined, "build 2"), net.add("g", undefined, "build 2")];
  await pass(8);
  assert.equal(one(list), lead);
  one(others);
  for (const n of list) assert.deepEqual(n.mesh.members, { linked: 2, strangers: 2 });
  for (const n of others) assert.deepEqual(n.mesh.members, { linked: 1, strangers: 3 });
  for (const n of others) n.enter();
  // Not even a message made by hand gets through.
  lead.mesh.receive("a", { t: "join" }, 10);
  lead.mesh.receive("a", { t: "quit", g: lead.mesh.info.gid }, 10);
  rest[0].mesh.receive("a", { t: "battle", kind: "packet", g: lead.mesh.info.gid, run: "x", d: win }, 10);
  await pass(2);
  assert.equal(one(list), lead);
  // The room still replaces its host, although strangers are listening.
  net.crash(lead);
  await pass(6);
  one(rest); one(others);
  // Reloading brings the newer build under a new key.
  net.leave(others[0]);
  net.leave(others[1]);
  for (const n of rest) assert.deepEqual(n.mesh.members, { linked: 1, strangers: 0 });
  const back = net.add("h");
  await pass(4);
  one([...rest, back]);
  net.end();
});

scenario("mesh: a build without a version check never learns about the room", async () => {
  const sent = [], mesh = createMesh({ self: "b", version: "build 2", post: (key, m) => sent.push([key, m]) });
  mesh.connect("old");
  mesh.receive("old", { t: "hb", g: "0", e: 1, lead: "old", size: 5, up: true }, 80);
  mesh.receive("old", { t: "seat", g: "0", e: 1, s: {} }, 80);
  mesh.receive("old", { t: "join" }, 10);
  await pass(5);
  assert.deepEqual(mesh.members, { linked: 0, strangers: 1 });
  assert.equal(mesh.info.lead, "b");
  assert.ok(sent.length > 5);
  for (const [, m] of sent) assert.deepEqual(m, { t: "hb", v: "build 2" });
  mesh.disconnect("old");
  assert.equal(mesh.members.strangers, 0);
  mesh.close();
});

test("mesh: 直連失敗時回報連線錯誤，成功後清除", () => {
  let clock = 1e6, online = true, relays = true, members = { linked: 0, strangers: 0 }, shown = [], reports = 0;
  const p = createProblems({ online: () => online, relays: () => relays, members: () => members, now: () => clock, onChange: list => { shown = list; reports++; } });
  const reasons = () => shown.map(s => s.reason);
  p.check();
  assert.equal(reports, 0);
  p.unreachable("x");
  assert.deepEqual(shown, [{ reason: "direct", count: 1, linked: 0 }]);
  assert.match(explain(shown[0]), /找到 1 位成員.*無法直連.*換個網路.*手機熱點/);
  p.unreachable("x");
  assert.equal(reports, 1);
  p.reached("x");
  assert.deepEqual(shown, []);
  // Only one of two members is unreachable.
  p.unreachable("x"); p.unreachable("y");
  members = { linked: 1, strangers: 0 };
  p.reached("y");
  assert.deepEqual(shown, [{ reason: "direct", count: 1, linked: 1 }]);
  assert.match(explain(shown[0]), /已連上 1 位成員，但另有 1 位無法直連/);
  // It left without ever getting through.
  clock += PATIENCE.direct + 1;
  p.check();
  assert.deepEqual(shown, []);
  // A short interruption of the relays is not worth mentioning.
  relays = false; p.check(); clock += PATIENCE.relay - 1; p.check();
  assert.deepEqual(shown, []);
  clock += 2; p.check();
  assert.deepEqual(reasons(), ["relay"]);
  assert.match(explain(shown[0]), /配對伺服器.*已連上的成員不受影響/);
  relays = true; p.check();
  assert.deepEqual(shown, []);
  relays = false; members = { linked: 0, strangers: 0 }; p.noRelay();
  assert.match(explain(shown[0]), /連不上配對伺服器，所以找不到朋友/);
  // Without any network, only that matters, and nothing stale remains afterwards.
  p.unreachable("x"); online = false; p.check();
  assert.deepEqual(reasons(), ["offline"]);
  assert.match(explain(shown[0]), /你的裝置目前沒有網路/);
  online = relays = true; members = { linked: 1, strangers: 1 }; p.check();
  assert.deepEqual(shown, [{ reason: "version", count: 1 }]);
  assert.match(explain(shown[0], true), /你的遊戲是舊版.*重新整理到最新版/);
  assert.match(explain(shown[0], false), /請對方重新整理到最新版/);
  assert.match(explain(shown[0]), /請雙方都重新整理到最新版/);
});

test("mesh: the build comes from the worker in charge, otherwise from sw.js", async () => {
  const requests = [], old = "ro-shell-0123456789ab", now = "ro-shell-ba9876543210";
  mock.method(globalThis, "fetch", async url => { requests.push(String(url)); return new Response(`const SHELL = '${now}';`); });
  const container = {};
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { serviceWorker: container } });
  // A worker from before this check does not name its build: unknown, not newest.
  container.controller = { postMessage: (m, [port]) => port.postMessage({ t: "release", release: "1" }) };
  assert.equal(await runningVersion(), "");
  container.controller = { postMessage: (m, [port]) => port.postMessage({ t: "release", release: "1", shell: old }) };
  assert.equal(await runningVersion(), "0123456789ab");
  assert.equal(requests.length, 0);
  // Another worker takes over: this page still runs what it has loaded.
  container.controller = null;
  assert.equal(await runningVersion(), "0123456789ab");
  assert.equal(await latestVersion(), "ba9876543210");
  assert.match(requests[0], /\/ro-survivors-frontend-2026-12-02\/sw\.js$/);
  assert.equal(sameVersion("a", "a") && sameVersion("a", "") && sameVersion("", "a"), true);
  assert.equal(sameVersion("a", "b") || sameVersion("a", undefined) || sameVersion("", undefined), false);
});
