import { createRoom, position, stats, expedition, MAX_PLAYERS } from "../p2p/room.js";
import { createClient } from "../p2p/client.js";
import { sameVersion } from "./version.js";
import { PARTY_LIMIT, validatePartyProfile, validateSharedPartyLoot } from "../../standalone-party-protocol.js";

// Every browser is linked to every other one. At any moment a single member,
// the lead, runs the room (../p2p/room.js) and copies its state to the rest.
// When the lead disappears, the reachable member with the lowest key restores
// the room from its own copy. Keys never change, unlike seats, so members with
// slightly different copies still choose the same successor. No server takes part in this.
//
// gid   identifies a room, and survives a change of lead.
// epoch grows by one for each lead of the same room, so that a lead that was
//       only frozen notices that it has been replaced.
//
// Members with another build of the game know other jobs, monsters and maps.
// Every heartbeat names the build, and until both match a link carries nothing
// else: each build gets its own room, and the panel tells why.
//
// A lead may stall for 2.5 s (loading, garbage collection) without being
// replaced: `silent` also covers one beat before the stall and some delay.
// A crash is noticed after at most `silent` plus one beat.
export const TIMING = { beat: 500, silent: 3500, orphan: 9000, join: 3000, check: 3000 };

// What one member may send to another. A busy battle needs about 30 messages
// and 15 KB per second; the burst covers a connection that was stuck.
export const LIMITS = { size: 1 << 20, count: 300, bytes: 2 << 20, burst: 5 };

const text = (v, max = 64) => typeof v === "string" && v.length > 0 && v.length <= max;
const int = (v, max = 1e9) => Number.isInteger(v) && v >= 0 && v <= max;
const unique = list => new Set(list).size === list.length;

// A snapshot comes from another player. Rebuild it from known fields only.
export function readState(s) {
  try {
    if (!int(s.sequence) || s.seats.length > MAX_PLAYERS) return null;
    const seats = s.seats.map(p => ({
      id: p.id, key: p.key, present: p.present === true, stats: stats(p.stats),
      profile: p.profile ? validatePartyProfile(p.profile) : null, position: position(p.position),
    }));
    const ids = seats.map(p => p.id);
    if (!unique(ids) || !unique(seats.map(p => p.key)) ||
        !seats.every(p => int(p.id, s.sequence) && p.id > 0 && text(p.key) && (!p.present || p.profile && p.position))) return null;
    const group = list => Array.isArray(list) && list.length <= PARTY_LIMIT && unique(list) && list.every(i => ids.includes(i));
    const teams = s.teams.map(({ leader, members }) => ({ leader, members }));
    const runs = s.runs.map(({ id, trip, map, open, host, members, ready, loot }) => ({
      id, trip: expedition(trip), ...(map === true ? { map, open: open === true } : {}), host, members, ready, loot: loot && loot.slice(0, 4096).map(validateSharedPartyLoot).filter(Boolean),
    }));
    if (!teams.every(t => group(t.members) && t.members.includes(t.leader)) || !unique(teams.flatMap(t => t.members)) ||
        !runs.every(r => text(r.id) && r.trip && group(r.members) && group(r.ready) && r.members.includes(r.host) &&
          r.ready.every(i => r.members.includes(i))) || !unique(runs.flatMap(r => r.members))) return null;
    return { sequence: s.sequence, seats, teams, runs };
  } catch { return null; }
}

// `post(key, message)` sends to one linked browser, in order.
export function createMesh({ self, version = "", post, notify = () => {}, onUpdate = () => {}, onBlock = () => {}, onMaps = () => {}, timing = TIMING, now = Date.now }) {
  const links = new Map(); // key -> { live, heard, same, stranger, gid, epoch, lead, size, up }
  let gid, epoch, lead, state, room = null, endpoints = new Map();
  let checked = 0, orphaned = null, joining = null, backlog = [], closed = false, scheduled = false, last = now(), awake = -Infinity;
  const blocked = new Set();

  const live = key => links.get(key)?.live === true;
  const send = (key, m) => { if (live(key)) post(key, m); };
  // Events of a room that this browser has left meanwhile must not arrive late.
  const local = from => m => queueMicrotask(() => { if (room === from) client.receive(m); });
  const sendTo = key => key === self ? local(room) : m => send(key, { t: "ev", g: gid, e: epoch, m });
  const update = () => onUpdate({ size: state.seats.length, lead, isLead: lead === self, orphaned: orphaned !== null });

  const keyOf = id => state.seats.find(p => p.id === id)?.key;
  const idOf = key => state.seats.find(p => p.key === key)?.id;
  // Battle traffic goes straight to the mates, so that a battle does not
  // depend on the lead. The lead only forwards it where a link is missing.
  function direct({ t, run, d }, to) {
    for (const key of to.map(keyOf)) {
      if (live(key)) post(key, { t: "battle", kind: t, g: gid, run, d });
      else if (t === "packet" && key && lead !== self && orphaned === null) send(lead, { t: "relay", g: gid, to: key, run, d });
    }
  }

  // Commands of this browser's own player.
  function command(m) {
    if (closed) return false;
    if (m.t === "packet" && m.d?.k !== "bye" || m.t === "loot") {
      const to = client.targets(m.d);
      // In the same order as everything that the room itself sends.
      queueMicrotask(() => { if (!closed) direct(m, to); });
      if (m.t === "packet") return true; // The room also has to record loot.
    }
    if (lead === self) queueMicrotask(() => endpoints.get(self)?.receive(m));
    else if (orphaned === null && live(lead)) send(lead, { t: "cmd", g: gid, m });
    // The client itself repeats moves, packets and unconfirmed loot.
    else if (!["move", "packet", "loot"].includes(m.t) && backlog.length < 64) backlog.push(m);
    return true;
  }
  const client = createClient(command, notify, onMaps);

  // A battle keeps its players where they are, so the other room has to move.
  const held = () => client.busy || state.runs.length > 0;
  function beat(key) {
    const hello = { t: "hb", v: version };
    const m = { ...hello, g: gid, e: epoch, lead, size: state.seats.length, held: held(), up: lead === self || orphaned === null && live(lead) };
    // Silent links are included: that is how both sides discover a recovery.
    for (const k of key ? [key] : links.keys()) post(k, links.get(k)?.same ? m : hello);
  }
  function replicate() {
    if (scheduled || !room) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      if (!room || closed) return;
      state = room.snapshot();
      const light = { ...state, runs: state.runs.map(({ loot, ...r }) => r) };
      for (const key of endpoints.keys()) if (key !== self) send(key, { t: "rep", g: gid, e: epoch, s: light });
      update();
    });
  }
  const newRoom = () => createRoom({
    onChange: replicate,
    onLoot(run, d) {
      state.runs.find(r => r.id === run)?.loot.push(d);
      for (const key of endpoints.keys()) if (key !== self) send(key, { t: "loot", g: gid, e: epoch, run, d });
    },
  });
  function flush() {
    const list = backlog;
    backlog = [];
    for (const m of list) command(m);
  }
  function found() {
    gid = crypto.randomUUID(); epoch = 1; lead = self; orphaned = null;
    room = newRoom();
    endpoints = new Map([[self, room.add(sendTo(self), self)]]);
    state = room.snapshot();
  }
  // Continue the room from the local copy. `alone` starts a separate room
  // when the others still have a lead that this browser cannot reach.
  function promote(alone) {
    const same = key => !alone && live(key) && links.get(key).gid === gid;
    const copy = { ...state, runs: state.runs.map(r => ({ ...r, loot: r.loot ?? [] })) };
    const members = new Set(state.seats.filter(p => p.key !== lead && same(p.key)).map(p => p.key));
    if (alone) { gid = crypto.randomUUID(); epoch = 1; } else epoch++;
    lead = self; orphaned = null; joining = null;
    beat(); // Announce first: members only accept events of a known lead.
    room = newRoom();
    endpoints = room.restore(copy, key => key === self || members.has(key) ? sendTo(key) : null);
    state = room.snapshot();
    client.retry();
    flush();
    update();
  }
  function elect() {
    if (closed || orphaned === null) return;
    const inRoom = key => live(key) && links.get(key).gid === gid;
    const reach = state.seats.filter(p => p.key !== lead && (p.key === self || inRoom(p.key))).sort((a, b) => a.key < b.key ? -1 : 1);
    // Somebody still hears the lead, so it may be this browser that is cut off.
    const disputed = reach.some(p => p.key !== self && links.get(p.key).lead === lead && links.get(p.key).up);
    if (reach[0]?.key === self && !disputed) promote(false);
    else if (now() - orphaned > timing.orphan) promote(true);
  }
  function lose() {
    if (orphaned !== null || lead === self) return;
    orphaned = now();
    beat();
    update();
    elect();
  }
  function down(key) {
    const link = links.get(key);
    if (!link?.live) return;
    link.live = false;
    if (joining?.key === key) joining = null;
    if (lead === self) {
      const peer = endpoints.get(key);
      endpoints.delete(key);
      peer?.drop();
    }
    if (key === lead) lose(); else elect();
    update();
  }
  function join(key, room) {
    // Never pull a player out of a running battle; try again afterwards.
    if (client.busy || !live(key) || joining && now() - joining.at < timing.join) return;
    joining = { key, gid: room, at: now() };
    send(key, { t: "join" });
  }
  function adopt(key, m, copy) {
    if (lead === self) { room?.close(); room = null; endpoints = new Map(); }
    else if (key !== lead) send(lead, { t: "quit", g: gid });
    gid = m.g; epoch = m.e; lead = key; state = copy;
    orphaned = joining = null; backlog = [];
    beat();
    client.rejoin();
    update();
  }
  function consider(key) {
    const i = links.get(key);
    if (!i?.live || !i.gid) return;
    if (key === lead && (i.gid !== gid || i.lead !== key)) lose(); // It moved to another room or resigned.
    if (i.gid === gid) {
      if (i.lead === lead) return;
      const newer = i.epoch > epoch || i.epoch === epoch && (orphaned !== null || i.lead < lead);
      if (!newer) return;
      if (lead === self) return join(i.lead, gid);
      if (i.lead !== key) return;
      lead = key; epoch = i.epoch; orphaned = null;
      send(key, { t: "here", g: gid });
      client.retry();
      flush();
      beat();
      return update();
    }
    // Two rooms with the same code: the one without a battle moves, otherwise
    // the smaller one. Else a player in an open map and a newcomer would wait
    // for each other until the battle ends.
    // Members left behind by their lead follow at once.
    const size = state.seats.length;
    if (orphaned !== null ? i.up : i.held !== held() ? i.held : i.size > size || i.size === size && i.gid < gid) join(i.lead, i.gid);
  }
  function seat(key) {
    if (lead !== self) return beat(key);
    endpoints.get(key)?.drop();
    endpoints.delete(key);
    try { endpoints.set(key, room.add(sendTo(key), key)); }
    catch { return send(key, { t: "full" }); }
    state = room.snapshot();
    send(key, { t: "seat", g: gid, e: epoch, s: state });
  }
  // A flood would slow this browser down for everybody in the room, so cut
  // off its sender. The others decide for themselves, from what they receive.
  function admit(key, link, size) {
    const t = now();
    // Everything sent while this tab was suspended arrives at once.
    if (t - last > timing.beat * 3 || t - awake < 3000) return true;
    const seconds = (t - (link.since ?? 0)) / 1000;
    link.since = t;
    link.count = Math.max(0, (link.count ?? 0) - seconds * LIMITS.count) + 1;
    link.bytes = Math.max(0, (link.bytes ?? 0) - seconds * LIMITS.bytes) + size;
    if (size <= LIMITS.size && link.count <= LIMITS.count * LIMITS.burst && link.bytes <= LIMITS.bytes * LIMITS.burst) return true;
    blocked.add(key);
    down(key);
    links.delete(key);
    notify("有一位成員傳送過多資料，已中斷與他的連線。");
    onBlock(key);
    return false;
  }
  const current = (key, m) => key === lead && m.g === gid && m.e === epoch && orphaned === null;

  function receive(key, m, size = 0) {
    const link = links.get(key);
    if (closed || !link || !admit(key, link, size) || !m || typeof m !== "object") return;
    if (m.t === "bye") return down(key);
    link.heard = now();
    if (m.t === "hb" && !link.same && !link.stranger) {
      if (sameVersion(version, m.v)) { link.same = true; beat(key); }
      else { link.stranger = true; down(key); }
    }
    if (!link.same) return;
    if (!link.live) { link.live = true; beat(key); }
    switch (m.t) {
      case "hb":
        if (!text(m.g) || !text(m.lead) || !int(m.e) || !int(m.size, MAX_PLAYERS)) return;
        Object.assign(link, { gid: m.g, epoch: m.e, lead: m.lead, size: m.size, held: m.held === true, up: m.up === true });
        // The answer came from somebody who no longer leads that room: ask again.
        if (joining?.key === key && (m.lead !== key || m.g !== joining.gid)) joining = null;
        consider(key);
        return elect();
      case "join": return seat(key);
      case "full":
        if (joining?.key === key) notify("這個房號的房間已滿（最多 " + MAX_PLAYERS + " 人）。");
        return;
      case "seat": {
        // A repeated request gets a new seat, which replaces the earlier one.
        const expected = joining?.key === key || key === lead && m.g === gid;
        const copy = expected && !client.busy && readState(m.s);
        if (copy && text(m.g) && int(m.e) && copy.seats.some(p => p.key === self)) adopt(key, m, copy);
        else send(key, { t: "quit", g: m.g });
        return;
      }
      case "quit":
        if (lead === self && m.g === gid && key !== self) {
          const peer = endpoints.get(key);
          endpoints.delete(key);
          peer?.drop();
        }
        return;
      case "here":
      case "cmd": {
        if (lead !== self || m.g !== gid) return;
        const peer = endpoints.get(key);
        if (!peer) return send(key, { t: "noseat", g: gid });
        if (m.t === "cmd") peer.receive(m.m);
        else if (m.check !== true) send(key, { t: "rep", g: gid, e: epoch, s: room.snapshot() });
        return;
      }
      // The sender is whoever owns this link; no message can claim otherwise.
      case "battle":
        if (m.g === gid && idOf(key) && ["packet", "loot"].includes(m.kind))
          client.receive({ t: m.kind, run: m.run, from: idOf(key), d: m.d });
        return;
      case "relay": {
        if (lead !== self || m.g !== gid) return;
        const from = idOf(key), to = idOf(m.to);
        if (state.runs.some(r => r.id === m.run && r.ready.includes(from) && r.ready.includes(to)))
          sendTo(m.to)({ t: "packet", run: m.run, from, d: m.d });
        return;
      }
      case "noseat": if (key === lead && m.g === gid) join(key, gid); return;
      case "ev": if (current(key, m)) client.receive(m.m); return;
      case "rep": {
        const copy = current(key, m) && readState(m.s);
        if (!copy) return;
        for (const run of copy.runs) run.loot ??= state.runs.find(r => r.id === run.id)?.loot ?? [];
        state = copy;
        return update();
      }
      case "loot": {
        const d = current(key, m) && validateSharedPartyLoot(m.d);
        const run = d && state.runs.find(r => r.id === m.run);
        if (run && run.loot.length < 4096) run.loot.push(d);
      }
    }
  }
  function tick() {
    if (closed) return;
    // After this tab itself was suspended, everybody deserves a fresh chance.
    if (now() - last > timing.beat * 3) {
      awake = now();
      for (const link of links.values()) link.heard = now();
    }
    last = now();
    for (const [key, link] of links) if (link.live && now() - link.heard > timing.silent) down(key);
    beat();
    // Make sure that the lead still has a seat for this browser.
    if (now() - checked >= timing.check && lead !== self && orphaned === null) {
      checked = now();
      send(lead, { t: "here", g: gid, check: true });
    }
    for (const key of links.keys()) consider(key);
    elect();
  }

  found();
  const timer = setInterval(tick, timing.beat);
  return {
    client,
    get info() { return { gid, epoch, lead, size: state.seats.length, orphaned: orphaned !== null }; },
    /** Open maps as the room itself knows them, also while this player is in a battle. */
    get maps() { return state.runs.filter(r => r.open).map(r => ({ run: r.id, stage: r.trip.stage, size: r.members.length })); },
    get members() {
      const list = [...links.values()];
      return { linked: list.filter(l => l.live && l.same).length, strangers: list.filter(l => l.stranger).length };
    },
    blocked: key => blocked.has(key),
    connect(key) {
      if (closed || key === self || blocked.has(key)) return;
      links.set(key, { live: true, heard: now() });
      beat(key);
    },
    disconnect(key) { down(key); links.delete(key); },
    receive,
    close() {
      if (closed) return;
      for (const key of links.keys()) send(key, { t: "bye" });
      closed = true;
      clearInterval(timer);
      room?.close();
      client.close();
    },
  };
}
