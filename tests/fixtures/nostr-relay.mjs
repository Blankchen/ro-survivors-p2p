import { WebSocketServer } from "ws";

// The few Nostr messages that browser pairing needs, for offline tests only.
export function startRelay(port = 0) {
  const server = new WebSocketServer({ host: "127.0.0.1", port }), subs = new Map(), recent = [];
  const matches = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.since || e.created_at >= f.since) &&
    Object.entries(f).every(([k, v]) => k[0] !== "#" || e.tags.some(t => t[0] === k.slice(1) && v.includes(t[1])));
  server.on("connection", socket => {
    subs.set(socket, new Map());
    socket.on("close", () => subs.delete(socket));
    socket.on("message", raw => {
      const [type, a, ...filters] = JSON.parse(raw);
      if (type === "REQ") {
        subs.get(socket)?.set(a, filters);
        for (const e of recent) if (filters.some(f => matches(f, e))) socket.send(JSON.stringify(["EVENT", a, e]));
        socket.send(JSON.stringify(["EOSE", a]));
      } else if (type === "CLOSE") subs.get(socket)?.delete(a);
      else if (type === "EVENT") {
        if (a.kind < 20000 || a.kind >= 30000) recent.push(a);
        socket.send(JSON.stringify(["OK", a.id, true, ""]));
        for (const [s, list] of subs) for (const [id, f] of list)
          if (f.some(x => matches(x, a))) s.send(JSON.stringify(["EVENT", id, a]));
      }
    });
  });
  return new Promise(done => server.on("listening", () => done({
    url: "ws://127.0.0.1:" + server.address().port,
    get clients() { return subs.size; },
    close() { for (const s of subs.keys()) s.terminate(); server.close(); },
  })));
}
