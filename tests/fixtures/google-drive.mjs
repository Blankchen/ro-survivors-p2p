// Google sign-in and the Drive calls the game makes, in memory. Never the real ones.
import { gunzipSync } from "node:zlib";

export function fakeGoogle() {
  const files = new Map(), log = [];
  const google = { files, log, visits: [], deny: false, ask: false, state: null, offline: false, expired: false, delay: 0, async attach(context) {
    await context.route(/^https:/, async route => {
      const request = route.request(), url = new URL(request.url()), method = request.method();
      if (url.href.startsWith("https://accounts.google.com/gsi/client")) return route.fulfill({ contentType: "text/javascript", body: `
        google = { accounts: { oauth2: {
          hasGrantedAllScopes: (r, s) => r.scope.includes(s),
          initTokenClient: o => ({ requestAccessToken() { window.signIns = (window.signIns ?? 0) + 1; setTimeout(() => window.denyGoogle ? o.error_callback({ type: "popup_closed" })
            : o.callback({ access_token: "test", expires_in: 3600, scope: o.scope }), 20); } }) } } };` });
      if (url.href.startsWith("https://accounts.google.com/o/oauth2/v2/auth?")) {
        google.visits.push(Object.fromEntries(url.searchParams));
        const answer = google.deny ? { error: "access_denied" } : google.ask && url.searchParams.get("prompt") === "none" ? { error: "interaction_required" } : { access_token: "test", token_type: "Bearer", expires_in: 3600, scope: url.searchParams.get("scope") };
        const back = url.searchParams.get("redirect_uri") + "#" + new URLSearchParams({ state: google.state ?? url.searchParams.get("state"), ...answer });
        return route.fulfill({ contentType: "text/html", body: `<script>location.replace(${JSON.stringify(back)})</script>` });
      }
      if (url.hostname !== "www.googleapis.com" || google.offline) return route.abort();
      if (google.delay) await new Promise(done => setTimeout(done, google.delay));
      const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
      const json = (body, status = 200) => route.fulfill({ status, headers: cors, json: body });
      if (method === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
      if (request.headers().authorization !== "Bearer test" || google.expired) return json({}, 401);
      log.push(method + " " + url.pathname);
      const view = ({ body, ...file }) => file, id = url.pathname.split("/").at(-1);
      if (url.pathname.startsWith("/upload/")) {
        const data = request.postDataBuffer(), mark = Buffer.from("\r\n\r\n");
        const meta = data.indexOf(mark) + 4, end = data.indexOf("\r\n--", meta), start = data.indexOf(mark, end) + 4;
        const body = data.subarray(start, data.lastIndexOf("\r\n--")), info = JSON.parse(data.subarray(meta, end));
        if (info.parents[0] !== "appDataFolder" || Object.entries(info.appProperties).some(([k, v]) => k.length + v.length > 124)) return json({}, 400);
        const last = Math.max(0, ...[...files.values()].map(f => Date.parse(f.createdTime)));
        const file = { id: "drive-" + (files.size + log.length), createdTime: new Date(Math.max(Date.now(), last + 1)).toISOString(), size: String(body.length), appProperties: info.appProperties, body };
        files.set(file.id, file);
        return json(view(file));
      }
      if (id === "about") return json({ user: { emailAddress: "player@example.com" } });
      if (id === "files") return json({ files: [...files.values()].map(view).reverse() });
      const file = files.get(id);
      if (!file) return json({}, 404);
      if (method === "DELETE") { files.delete(id); return route.fulfill({ status: 204, headers: cors }); }
      if (method === "PATCH") { Object.assign(file.appProperties, JSON.parse(request.postData()).appProperties); return json(view(file)); }
      if (url.searchParams.get("alt") === "media") return route.fulfill({ headers: cors, contentType: "application/gzip", body: file.body });
      return json(view(file));
    });
  }, newest() {
    const file = [...files.values()].sort((a, b) => a.createdTime < b.createdTime ? 1 : -1)[0];
    return JSON.parse(gunzipSync(file.body)).data["ro-survivors.characters.v1"];
  } };
  return google;
}
