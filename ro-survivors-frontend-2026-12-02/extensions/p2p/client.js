import { PARTY_LIMIT, PARTY_TO_HOST, partyText, validatePartyProfile, validateSharedPartyLoot } from "../../standalone-party-protocol.js";
import { MAX_PLAYERS, number, position, stats, expedition, battleData } from "./room.js";

const id = value => number(value, 1e9, 1);
const name = value => typeof value === "string" && /^[\p{L}\p{N} _-]{2,16}$/u.test(value);
const player = p => {
  const profile = validatePartyProfile(p), pos = position(p);
  return profile && pos && id(p.id) ? { ...profile, ...pos, id: p.id } : null;
};

const runId = value => typeof value === "string" && /^[a-f0-9-]{36}$/.test(value);

// Map only supported game actions to the wire. In particular, never forward
// the native hello, full character profile, links, or account-level actions.
export function command(m) {
  const t = m?.t;
  switch (t) {
    case "enter": {
      const profile = validatePartyProfile(m), pos = position(m);
      return profile && pos && { t, ...profile, ...pos };
    }
    case "profile": return { t, ...stats(m.p) };
    case "move": {
      const pos = position(m);
      return pos && { t, ...pos };
    }
    case "look": {
      const profile = validatePartyProfile({ name: "OK", look: m.look });
      return profile && { t, look: profile.look };
    }
    case "chat": return ["local", "party"].includes(m.ch) && { t, ch: m.ch, text: partyText(m.text, 160) };
    case "emote": return number(m.e, 200) && { t, e: m.e };
    case "partyInvite": return id(m.id) && { t, id: m.id };
    case "partyLead": case "partyKick": return id(m.mid) && { t, mid: m.mid };
    case "partyReply": case "partyReady": return { t, ok: m.ok === true };
    case "partyLeave": return { t };
    case "partyGo": {
      const trip = expedition(m.trip);
      return trip && { t, trip };
    }
    case "mapOpen": {
      const trip = expedition(m.trip);
      return trip && { t, trip };
    }
    case "mapJoin": return runId(m.run) && { t, run: m.run };
    default: return null;
  }
}

function memberView(row) {
  const profile = validatePartyProfile(row);
  if (!profile || !id(row.id)) return null;
  const { job, promotion, gender } = profile.look;
  return { ...profile, job, promotion, gender, id: row.id, mid: row.id,
    ...stats(row), online: row.online === true, inRun: row.inRun === true, channel: 1 };
}
// An open map may have a single player; a party has at least two.
function partyView(m, me, least = 2) {
  if (!Array.isArray(m.members) || m.members.length < least || m.members.length > PARTY_LIMIT) return null;
  const members = [];
  for (const row of m.members) {
    const member = memberView(row);
    if (!member || members.some(p => p.id === member.id)) return null;
    members.push(member);
  }
  if (![me, m.leader].every(key => members.some(p => p.id === key))) return null;
  return { members, me, leader: m.leader };
}

function battleClient(room, me, send, release) {
  const mates = new Map(room.members.filter(p => p.id !== me).map(p => [p.id, p]));
  let handlers, online = false, closed = false, host = room.leader, early = [];
  const here = new Set(); // Mates whose battle has loaded.
  const looted = new Set();
  // Drops that the room has not confirmed, as its host may have disappeared.
  const pending = new Map();
  function share(d) {
    if (validateSharedPartyLoot(d)) pending.set(d.id, d);
    return write({ t: "loot", d });
  }
  function resend() {
    if (online && host === me) for (const d of [...pending.values()]) write({ t: "loot", d });
  }
  // The room-code mesh sends packets directly, so one may overtake the room's
  // notice that its sender joined or became the host. Keep it for that notice.
  const fresh = ([, at]) => Date.now() - at < 10000;
  function hold(m, at) {
    early = early.filter(fresh);
    if (early.length < 256) early.push([m, at]);
  }
  function replay() {
    const list = early.filter(fresh);
    early = [];
    for (const [m, at] of list) receive(m, at);
  }
  const write = data => !closed && send({ ...data, run: room.run });
  // Somebody stepped into this open map.
  function meet(row) {
    const member = room.map && memberView(row);
    if (!member || member.id === me || mates.has(member.id) || mates.size >= PARTY_LIMIT - 1) return;
    mates.set(member.id, member);
    room.members = [...room.members.filter(p => p.id !== member.id), member];
  }
  function close() {
    if (closed) return;
    closed = true;
    online = false;
    release();
    send({ t: "return", run: room.run });
  }
  return {
    me, close, get closed() { return closed; },
    // Who should get this packet, for a transport that delivers it directly.
    targets: d => !online ? [] : (PARTY_TO_HOST.has(d?.k) ? [host] : [...here])
      .filter(i => i !== me && here.has(i) && (d?.k !== "got" || i === d.to)),
    backToLobby: () => false,
    // The room has a new host, which may not know yet that this battle loaded.
    retry() { if (!closed && handlers) write({ t: "loaded" }); resend(); },
    disconnected() {
      close();
      handlers?.fatal("私人房間連線已中斷。");
    },
    createRunLink(callbacks) {
      handlers = callbacks;
      if (closed) queueMicrotask(() => handlers.fatal("私人房間已關閉。"));
      else write({ t: "loaded" });
      return {
        get online() { return online; },
        send(d) {
          if (online && room.map && host === me && ["win", "over"].includes(d?.k)) write({ t: "shut" });
          return online && write({ t: "packet", d });
        },
        shareLoot: d => online && share(d),
        say: text => online && write({ t: "chat", text: partyText(text, 160) }),
        close,
      };
    },
    receive: m => receive(m, Date.now()),
  };
  function receive(m, at) {
    if (closed || room.run !== m.run) return;
    // Everything else is repeated once the map has loaded.
    if (m.t === "mate") return meet(m.member);
    if (!handlers) { if (m.t === "left") mates.delete(m.from); return; }
    if (m.t === "welcomeRun" && Array.isArray(m.members)) for (const row of m.members.slice(0, PARTY_LIMIT)) meet(row);
    const mate = mates.get(m.from);
    switch (m.t) {
      case "welcomeRun":
        if (m.host !== me && !mates.has(m.host) || !Array.isArray(m.ids) || m.ids.length >= PARTY_LIMIT) return;
        if (online) {
          // Repeated by a new host: catch up on what the former one did not deliver.
          for (const i of m.ids) if (mates.has(i) && !here.has(i)) { here.add(i); handlers.join(mates.get(i)); }
          if (m.host !== host) { host = m.host; handlers.host(host, "left"); resend(); }
          return replay();
        }
        online = true;
        host = m.host;
        for (const i of m.ids) if (mates.has(i)) here.add(i);
        handlers.welcome(me, host, [...here].map(i => mates.get(i)));
        handlers.status("online");
        replay();
        break;
      case "joined":
        if (!online || !mate || here.has(m.from)) return;
        here.add(m.from);
        handlers.join(mate);
        replay();
        break;
      case "left":
        if (!mate) return;
        mates.delete(m.from);
        here.delete(m.from);
        if (online) handlers.leave(m.from);
        if (host === m.from && (m.host === me || mates.has(m.host))) {
          host = m.host;
          if (online) handlers.host(host, "left");
          resend();
          replay();
        }
        break;
      case "packet":
        if (!mate || !battleData(m.d, true)) return;
        if (online && here.has(m.from) && battleData(m.d, host === m.from) && (!PARTY_TO_HOST.has(m.d.k) || host === me))
          handlers.data(m.from, m.d);
        else hold(m, at);
        break;
      case "loot": {
        // Directly from a mate, or without `from` when the room confirms it.
        const loot = validateSharedPartyLoot(m.d);
        if (!loot || m.from !== undefined && !mate) return;
        if (!online || m.from !== undefined && m.from !== host) return hold(m, at);
        if (m.from === undefined) pending.delete(loot.id);
        if (looted.has(loot.id)) return;
        if (m.from !== undefined) pending.set(loot.id, loot);
        looted.add(loot.id);
        handlers.loot?.(loot);
        break;
      }
      case "norun":
        close();
        handlers.fatal("隊伍出發時主機離線，請返回廣場重新出發。");
        break;
      case "chat": {
        const member = room.members.find(p => p.id === m.id);
        if (online && member) handlers.chat({ name: member.name, text: partyText(m.text, 160) });
      }
    }
  }
}

export function createClient(send, notify, onMaps = () => {}) {
  let view, battle, closed = false, maps = [];
  const setMaps = list => { maps = list; onMaps(); };
  return {
    attach(usePlaza) {
      if (closed) return;
      const api = usePlaza(class {
        constructor(presence, on) {
          let me, team, offered, approved, wanted, disposed = false;
          const proposal = trip => JSON.stringify([team?.leader, team?.members.map(p => p.id), trip]);
          // The same trip and party, except for members that have left since.
          const agreed = trip => {
            if (!approved) return false;
            const [, members, wanted] = JSON.parse(approved);
            return JSON.stringify(trip) === JSON.stringify(wanted) && team.members.every(p => members.includes(p.id));
          };
          this.lobby = 1;
          this.online = false;
          this.close = () => {
            disposed = true;
            this.online = false;
            if (!battle && !closed) send({ t: "exit" });
            if (view === this) view = null;
          };
          this.disconnected = () => {
            this.online = false;
            on.party(null);
            on.partyCheckEnd("cancel");
            on.status("offline");
          };
          // The room has a new host, whose copy may be slightly older than what
          // this player has seen. Enter again to get the current plaza.
          this.retry = () => {
            if (disposed) return;
            this.online = false;
            const packet = command({ ...presence(), t: "enter" });
            if (packet) send(packet);
          };
          this.blocked = trip => api.blocked(trip);
          /** { trip } opens a map, { run } steps into one. Returns why not, or an empty string. */
          this.map = ({ trip, run }) => {
            if (!this.online || disposed || closed) return "廣場還沒連上，請稍候再試。";
            if (team) return "你在隊伍裡，請先離開隊伍，或由隊長找遠征隊長出發。";
            const goal = trip ?? maps.find(m => m.run === run)?.trip;
            if (!goal) return "這張地圖已經關閉。";
            const packet = command(trip ? { t: "mapOpen", trip } : { t: "mapJoin", run });
            const reason = packet ? api.blocked(goal) : "這個地圖或難度不支援組隊。";
            if (reason) return reason;
            wanted = { trip: JSON.stringify(packet.trip ?? goal), run };
            send(packet);
            return "";
          };
          // Moved to another room: same plaza, new identity.
          this.rejoin = () => {
            this.online = false;
            team = approved = offered = wanted = null;
            setMaps([]);
            on.party(null);
            on.partyCheckEnd("cancel");
            this.retry();
          };
          this.send = action => {
            if (!this.online || disposed || closed) return false;
            const packet = command(action);
            if (action.t === "partyGo") {
              const reason = packet ? api.blocked(packet.trip) : "這個地圖或難度不支援私人組隊。";
              if (team?.members.some(p => !p.online)) { notify("請等所有隊員返回廣場。"); return true; }
              if (reason || team?.leader !== me) { notify(reason || "請由隊長選擇遠征。"); return true; }
              approved = proposal(packet.trip);
            }
            if (action.t === "partyReady") approved = packet.ok ? offered : null;
            return !!packet && send(packet);
          };
          this.receive = m => {
            if (disposed) return;
            switch (m.t) {
              case "duplicate": return notify("私人廣場已有同名角色，請更換角色。");
              case "invalid": return notify("角色名稱或外觀不符組隊規則，請更換角色。");
              case "welcome":
                if (this.online || !id(m.id) || !Array.isArray(m.players) || m.players.length >= MAX_PLAYERS) return;
                me = m.id;
                this.online = true;
                on.welcome(me, m.players.map(player).filter(Boolean), false);
                on.status("online", 1);
                return;
            }
            if (!this.online) return;
            switch (m.t) {
              case "join": {
                const p = player(m.player);
                if (p && p.id !== me) on.join(p);
                break;
              }
              case "leave": if (id(m.id)) on.leave(m.id); break;
              case "move": if (id(m.id) && position(m)) on.moves([[m.id, m.x, m.y, m.f]]); break;
              case "look": {
                const profile = validatePartyProfile(m);
                if (id(m.id) && profile) on.look(m.id, profile.look);
                break;
              }
              case "chat":
                if (id(m.id) && name(m.name) && ["local", "party"].includes(m.ch))
                  on.chat({ id: m.id, name: m.name, ch: m.ch, text: partyText(m.text, 160) });
                break;
              case "emote": if (id(m.id) && number(m.e, 200)) on.emote(m.id, m.e); break;
              case "ask": if (!team && id(m.id) && name(m.name)) on.partyAsk(m.id, m.name); break;
              case "party":
                team = partyView(m, me);
                if (!team) approved = offered = null;
                on.party(team);
                break;
              case "check": {
                const trip = expedition(m.trip);
                if (!team || !trip || !Array.isArray(m.ready) || m.ready.length > PARTY_LIMIT || !m.ready.every(id)) return;
                const next = proposal(trip);
                if (offered && next !== offered) return;
                offered = next;
                on.partyCheck(trip, m.ready);
                break;
              }
              case "cancel":
                if (!approved && !offered) return;
                approved = offered = null;
                on.partyCheckEnd("cancel");
                break;
              case "maps":
                if (Array.isArray(m.maps)) setMaps(m.maps.slice(0, MAX_PLAYERS).map(row => ({ run: row?.run, trip: expedition(row?.trip),
                  name: name(row?.name) ? row.name : "", size: row?.size }))
                  .filter(row => runId(row.run) && row.trip && row.name && number(row.size, PARTY_LIMIT, 1)));
                break;
              case "nomap":
                if (!wanted) return;
                wanted = null;
                notify("這張地圖已滿或已關閉。");
                break;
              case "map": {
                const trip = expedition(m.trip), group = partyView(m, me, 1);
                if (battle || !trip || !group || !runId(m.run)) return;
                // Never step into something this player did not ask for.
                if (!wanted || wanted.run && wanted.run !== m.run || JSON.stringify(trip) !== wanted.trip || api.blocked(trip)) {
                  send({ t: "return", run: m.run });
                  return this.retry();
                }
                wanted = null;
                const room = { ...group, mode: "coop", trip, run: m.run, phase: "running", map: true };
                battle = battleClient(room, me, send, () => { battle = null; });
                api.start(battle, room);
                break;
              }
              case "begin": {
                const trip = expedition(m.trip);
                if (battle || !team || !trip || typeof m.run !== "string" || !/^[a-f0-9-]{36}$/.test(m.run)) return;
                if (!agreed(trip) || api.blocked(trip)) {
                  // Tell the room, or the others would wait for this player.
                  send({ t: "return", run: m.run });
                  const packet = command({ ...presence(), t: "enter" });
                  if (packet) send(packet);
                  return;
                }
                approved = offered = null;
                const room = { ...team, mode: "coop", trip, run: m.run, phase: "running" };
                battle = battleClient(room, me, send, () => { battle = null; });
                api.start(battle, room);
              }
            }
          };
          view = this;
          const packet = command({ ...presence(), t: "enter" });
          if (!packet) notify("私人廣場需要符合組隊規則的角色名稱和外觀。");
          else send(packet);
        }
      });
    },
    get busy() { return !!battle; },
    /** Open maps of this room, as last heard in the plaza. */
    get maps() { return maps; },
    get ready() { return !!view?.online; },
    map: request => view ? view.map(request) : "請先進入廣場。",
    targets: d => battle?.targets(d) ?? [],
    retry() { if (battle) battle.retry(); else view?.retry(); },
    rejoin() { view?.rejoin(); },
    receive(m) {
      if (closed || !m) return;
      if (battle) battle.receive(m);
      else view?.receive(m);
    },
    close() {
      if (closed) return;
      closed = true;
      view?.disconnected();
      battle?.disconnected();
    },
  };
}
