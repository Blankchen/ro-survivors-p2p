import {
  PARTY_LIMIT, PARTY_HOST_MESSAGES, PARTY_TO_HOST, partyText, partyStageAllowed,
  validatePartyProfile, validatePartyTrip, validateBattleData, validateSharedPartyLoot,
} from "../../standalone-party-protocol.js";

export const MAX_PLAYERS = 8;
export const number = (n, max, min = 0) => Number.isInteger(n) && n >= min && n <= max;
export const position = p => p && [p.x, p.y].every(v => Number.isFinite(v) && Math.abs(v) <= 100000)
  && number(p.f, 511) ? { x: Math.round(p.x), y: Math.round(p.y), f: p.f } : null;
export const stats = p => ({
  level: number(p?.level, 999, 1) ? p.level : 1,
  jobLevel: number(p?.jobLevel, 999, 1) ? p.jobLevel : 1,
  gs: number(p?.gs, 1e7) ? p.gs : 0,
});
export const expedition = trip => partyStageAllowed(trip?.stage) ? validatePartyTrip(trip) : null;
export const battleData = (data, leader) => validateBattleData(data)
  && !["roll", "rollPick", "rolled"].includes(data.k) && (leader || !PARTY_HOST_MESSAGES.has(data.k));

// A seat belongs to a single authenticated data channel. Names are display
// data only. A dropped channel loses its seat, even during an expedition.
// `onChange` and `onLoot` let the room-code mesh replicate the room to every
// member, so any of them can `restore` it when the current host disappears.
export function createRoom({ onChange = () => {}, onLoot = () => {} } = {}) {
  const seats = new Map();
  let sequence = 0, closed = false;
  const active = () => [...seats.values()].filter(p => p.present);
  const publicPlayer = p => ({ id: p.id, ...p.profile, ...p.position });
  const broadcast = (list, event, except) => {
    for (const p of list) if (p !== except) p.send(event);
  };
  const card = p => ({ id: p.id, ...p.profile, ...p.stats, inRun: !!p.run, online: p.present });
  // Open maps: one player starts at once, others step in later, also mid-battle.
  const runs = () => new Set([...seats.values()].map(p => p.run).filter(Boolean));
  const mapList = () => [...runs()].filter(r => r.open && r.host).map(r => ({ run: r.id, trip: r.trip, name: r.host.profile.name, size: r.members.size }));
  const publishMaps = (list = active()) => broadcast(list, { t: "maps", maps: mapList() });
  function sendMap(p) {
    const { id, trip, members, host } = p.run;
    p.send({ t: "map", run: id, trip, leader: host.id, members: [...members].map(card) });
  }
  function enterMap(p, run) {
    broadcast(run.members, { t: "mate", run: run.id, member: card(p) });
    run.members.add(p);
    p.run = run;
    hide(p);
    sendMap(p);
    publishMaps();
  }
  function publish(team) {
    const members = team.members.map(card);
    broadcast(team.members, { t: "party", members, leader: team.leader.id });
  }
  function cancel(team) {
    if (!team?.check) return;
    clearTimeout(team.check.timer);
    team.check = null;
    broadcast(team.members, { t: "cancel" });
  }
  function leave(p) {
    const team = p.team;
    if (!team) return;
    cancel(team);
    team.members = team.members.filter(other => other !== p);
    p.team = null;
    p.send({ t: "party", members: [] });
    if (team.members.length < 2) {
      for (const other of team.members) {
        other.team = null;
        other.send({ t: "party", members: [] });
      }
    } else {
      if (p === team.leader) team.leader = team.members[0];
      publish(team);
    }
  }
  function hide(p) {
    if (!p.present) return;
    p.present = false;
    p.invite = null;
    for (const other of seats.values()) if (other.invite?.from === p) other.invite = null;
    broadcast(active(), { t: "leave", id: p.id });
  }
  function endRun(p) {
    const run = p.run;
    if (!run) return;
    p.run = null;
    run.ready.delete(p);
    run.members.delete(p);
    if (run.host === p) run.host = run.ready.values().next().value ?? run.members.values().next().value;
    broadcast(run.members, { t: "left", run: run.id, from: p.id, host: run.host?.id });
    if (p.team) publish(p.team);
    if (run.map) publishMaps();
  }
  function checkReady(team) {
    const { trip, ready, timer } = team.check;
    if (ready.size !== team.members.length) {
      broadcast(team.members, { t: "check", trip, ready: [...ready] });
      return;
    }
    clearTimeout(timer);
    team.check = null;
    const run = { id: crypto.randomUUID(), trip, members: new Set(team.members), host: team.leader, ready: new Set(), loot: new Map() };
    for (const p of team.members) { p.run = run; hide(p); }
    broadcast(team.members, { t: "begin", trip, run: run.id });
  }
  function battle(p, m) {
    const run = p.run;
    if (m.run !== run.id) return;
    if (m.t === "return") return endRun(p);
    // The battle is decided: nobody else may step in.
    if (m.t === "shut") {
      if (run.host !== p || !run.open) return;
      run.open = false;
      return publishMaps();
    }
    if (m.t === "loaded") {
      // Repeated after a host change, in case the first answer was lost.
      p.send({ t: "welcomeRun", run: run.id, host: run.host.id, ids: [...run.ready].filter(q => q !== p).map(q => q.id),
        ...(run.map ? { members: [...run.members].map(card) } : {}) });
      if (run.ready.has(p)) return;
      broadcast(run.ready, { t: "joined", run: run.id, from: p.id });
      run.ready.add(p);
      for (const d of run.loot.values()) p.send({ t: "loot", run: run.id, d });
      return;
    }
    if (!run.ready.has(p)) return;
    if (m.t === "packet" && battleData(m.d, run.host === p)) {
      if (m.d.k === "bye") return endRun(p);
      const targets = PARTY_TO_HOST.has(m.d.k) ? [run.host] : run.ready;
      for (const q of targets) if (q !== p && (m.d.k !== "got" || q.id === m.d.to))
        q.send({ t: "packet", run: run.id, from: p.id, d: m.d });
    } else if (m.t === "loot" && run.host === p) {
      const d = validateSharedPartyLoot(m.d);
      if (!d || run.loot.has(d.id) || run.loot.size >= 4096) return;
      run.loot.set(d.id, d);
      onLoot(run.id, d);
      broadcast(run.ready, { t: "loot", run: run.id, d });
    } else if (m.t === "chat") chat(p, m, run.ready);
  }
  function chat(p, m, recipients) {
    const text = partyText(m.text, 160);
    if (!text || Date.now() - p.lastChat < 600) return;
    p.lastChat = Date.now();
    broadcast(recipients, { t: "chat", id: p.id, name: p.profile.name, ch: p.run ? "party" : m.ch, text, run: p.run?.id });
  }
  function receive(p, m) {
    handle(p, m);
    if (m && !["move", "chat", "emote", "packet", "loot"].includes(m.t)) onChange();
  }
  function handle(p, m) {
    if (!m || closed || !seats.has(p.id)) return;
    if (p.run && m.t === "enter" && !p.run.ready.has(p)) {
      // The former host disappeared before this player heard of the start.
      p.send({ t: "welcome", id: p.id, players: active().filter(q => q !== p).map(publicPlayer) });
      if (p.team) publish(p.team);
      if (p.run.map) return sendMap(p);
      return p.send({ t: "begin", trip: p.run.trip, run: p.run.id });
    }
    // Entering the plaza means the battle is over, even if "return" was lost.
    if (p.run && m.t === "enter") endRun(p);
    // This room never heard of that battle: it began just as its host disappeared.
    if (m.t === "loaded" && m.run !== p.run?.id) return p.send({ t: "norun", run: m.run });
    if (p.run) return battle(p, m);
    if (m.t === "enter" && p.present) {
      p.send({ t: "welcome", id: p.id, players: active().filter(q => q !== p).map(publicPlayer) });
      if (p.team) publish(p.team); else p.send({ t: "party", members: [] });
      // A question of the former host may still be on the screen.
      if (!p.team?.check) p.send({ t: "cancel" });
      publishMaps([p]);
      return;
    }
    if (m.t === "enter") {
      const profile = validatePartyProfile(m), pos = position(m);
      if (!profile || !pos) return p.send({ t: "invalid" });
      if ([...seats.values()].some(q => q !== p && q.profile?.name.toLowerCase() === profile.name.toLowerCase()))
        return p.send({ t: "duplicate" });
      if (p.profile && p.profile.name !== profile.name) leave(p);
      p.profile = profile;
      p.position = pos;
      p.send({ t: "welcome", id: p.id, players: active().map(publicPlayer) });
      broadcast(active(), { t: "join", player: publicPlayer(p) });
      p.present = true;
      if (p.team) publish(p.team);
      publishMaps([p]);
      return;
    }
    if (!p.present) return;
    const team = p.team;
    const leader = team?.leader === p;
    switch (m.t) {
      case "exit":
        hide(p); leave(p); p.profile = null; return;
      case "move": {
        const pos = position(m);
        if (pos) {
          p.position = pos;
          broadcast(active(), { t: "move", id: p.id, ...pos }, p);
        }
        return;
      }
      case "look": {
        const profile = validatePartyProfile({ name: p.profile.name, look: m.look });
        if (profile) {
          p.profile = profile;
          broadcast(active(), { t: "look", id: p.id, ...profile }, p);
        }
        return;
      }
      case "profile":
        p.stats = stats(m);
        if (team) publish(team);
        return;
      case "chat":
        if (m.ch === "local") chat(p, m, active());
        if (m.ch === "party" && team) chat(p, m, team.members.filter(q => q.present));
        return;
      case "emote":
        if (number(m.e, 200)) broadcast(active(), { t: "emote", id: p.id, e: m.e });
        return;
      case "partyInvite": {
        const q = seats.get(m.id);
        if (!q?.present || q === p || q.team || (team && (!leader || team.members.length >= PARTY_LIMIT))
            || q.invite?.until > Date.now()) return;
        q.invite = { from: p, until: Date.now() + 30000 };
        q.send({ t: "ask", id: p.id, name: p.profile.name });
        return;
      }
      case "partyReply": {
        const invite = p.invite, from = invite?.from;
        p.invite = null;
        if (!from?.present || invite.until < Date.now() || team || m.ok !== true) return;
        const group = from.team ?? { members: [from], leader: from };
        if (group.leader !== from || group.members.length >= PARTY_LIMIT || group.members.some(q => q.run)) return;
        cancel(group);
        p.team = from.team = group;
        group.members.push(p);
        publish(group);
        return;
      }
      case "partyLeave": return leave(p);
      case "partyKick":
      case "partyLead": {
        const target = team?.members.find(q => q.id === m.mid);
        if (!leader || !target?.present || target === p) return;
        if (m.t === "partyKick") return leave(target);
        cancel(team); team.leader = target; publish(team); return;
      }
      case "partyGo": {
        const trip = expedition(m.trip);
        if (!leader || !trip || team.check || team.members.some(q => !q.present)) return;
        team.check = { trip, ready: new Set([p.id]), timer: setTimeout(() => cancel(team), 30000) };
        return checkReady(team);
      }
      case "mapOpen": {
        const trip = expedition(m.trip);
        if (!trip || team) return p.send({ t: "nomap" });
        return enterMap(p, { id: crypto.randomUUID(), trip, map: true, open: true, members: new Set(), host: p, ready: new Set(), loot: new Map() });
      }
      case "mapJoin": {
        const run = [...runs()].find(r => r.id === m.run);
        if (team || !run?.open || run.members.size >= PARTY_LIMIT) return p.send({ t: "nomap" });
        return enterMap(p, run);
      }
      case "partyReady":
        if (!team?.check) return;
        if (m.ok !== true) return cancel(team);
        team.check.ready.add(p.id);
        checkReady(team);
    }
  }
  const endpoint = p => ({
    receive: m => receive(p, m),
    drop() {
      if (!seats.delete(p.id)) return;
      hide(p); endRun(p); leave(p);
      onChange();
    },
  });
  return {
    add(send, key) {
      if (closed || seats.size >= MAX_PLAYERS) throw Error("房間已滿或已關閉。");
      const p = { id: ++sequence, key, send, present: false, lastChat: 0, stats: stats() };
      seats.set(p.id, p);
      onChange();
      return endpoint(p);
    },
    // Everything a successor needs, as plain data. Pending invitations and
    // ready checks are short-lived and are simply cancelled on a host change.
    snapshot() {
      const list = [...seats.values()], ids = set => [...set].map(p => p.id);
      const teams = new Set(list.map(p => p.team).filter(Boolean));
      const runs = new Set(list.map(p => p.run).filter(Boolean));
      return {
        sequence,
        seats: list.map(({ id, key, present, profile, position, stats }) => ({ id, key, present, profile, position, stats })),
        teams: [...teams].map(t => ({ leader: t.leader.id, members: ids(t.members) })),
        runs: [...runs].map(r => ({ id: r.id, trip: r.trip, ...(r.map ? { map: true, open: r.open } : {}), host: r.host.id, members: ids(r.members), ready: ids(r.ready), loot: [...r.loot.values()] })),
      };
    },
    // Rebuild a snapshot. `sendFor(key)` returns null for a member that is no
    // longer reachable; that seat is dropped, which tells everybody else and
    // hands its battle and team to a remaining member.
    restore(state, sendFor) {
      if (closed || seats.size) throw Error("房間已經有成員。");
      const result = new Map(), missing = [];
      sequence = state.sequence;
      for (const { id, key, present, profile, position, stats } of state.seats) {
        const send = sendFor(key);
        const p = { id, key, present, profile, position, stats, send: send ?? (() => {}), lastChat: 0 };
        seats.set(id, p);
        if (send) result.set(key, endpoint(p)); else missing.push(endpoint(p));
      }
      const find = list => list.map(id => seats.get(id));
      for (const t of state.teams) {
        const team = { members: find(t.members), leader: seats.get(t.leader) };
        for (const p of team.members) p.team = team;
      }
      for (const r of state.runs) {
        const run = { id: r.id, trip: r.trip, map: r.map === true, open: r.open === true, members: new Set(find(r.members)), host: seats.get(r.host),
          ready: new Set(find(r.ready)), loot: new Map(r.loot.map(d => [d.id, d])) };
        for (const p of run.members) p.run = run;
      }
      for (const peer of missing) peer.drop();
      for (const team of new Set([...seats.values()].map(p => p.team).filter(Boolean)))
        broadcast(team.members, { t: "cancel" });
      // The former host may have recorded a drop without telling everybody.
      for (const run of new Set([...seats.values()].map(p => p.run).filter(Boolean)))
        for (const d of [...run.loot.values()].slice(-64)) broadcast(run.ready, { t: "loot", run: run.id, d });
      publishMaps();
      onChange();
      return result;
    },
    close() {
      closed = true;
      for (const p of seats.values()) clearTimeout(p.team?.check?.timer);
      seats.clear();
    },
  };
}
