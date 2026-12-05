// Undian Video Terbaik: one Durable Object holds the vote state.
// Phones vote over plain HTTP (/undian/api/vote); the live dashboard listens on a WebSocket (/undian/ws).
// The admin (same ADMIN_KEY secret as the cabutan) can open/close voting, hide the results and reset.
//
// Anti ballot-stuffing (a script could send a fresh random device id with every request):
//  1. Rate limit: at most RATE_MAX (50) vote POSTs per IP per minute, else HTTP 429.
//  2. Device binding: the server gives each phone an HttpOnly + Secure cookie with its own id, signed with
//     HMAC. A vote needs that cookie, and the id the client sends ('d') is only a second key, not trusted alone.
//     Same phone, other browser: browsers do not share cookies, so the page also sends traits that are the
//     same in every browser on one phone (screen size, pixel ratio, time zone). One vote per
//     hash(IP + OS + traits), else 409 "limit". Two phones of the same model on the same Wi-Fi look alike,
//     so the second one is told to switch to mobile data. Each IP also has a total cap (VOTE_IP_CAP).
//  3. Input: 'd' must be a UUID, 'f' an integer 0..FAMILIES.length-1 (400).
//  4. Voting closed (s.open false, kept in Durable Object storage): 403.
//  5. Every vote and every refusal goes to the Workers log (IP, time, d), and accepted votes also to
//     storage (log:*). The admin reads them at GET /undian/api/log with header x-admin-key.
import { DurableObject } from "cloudflare:workers";

// The one list of entries. To add a family: add a line here and put its screenshot in web/undian/thumbs/.
// thumb must start with "/" (e.g. /undian/thumbs/4.jpg) or http(s)://, or it is not sent (see safeThumb).
// Keep the order once voting has started (votes are counted by position).
export const FAMILIES = [
  { name: "Keluarga Cik Eng", thumb: "/undian/thumbs/1.jpg", dur: "1:07" },
  { name: "Keluarga Wak Kong", thumb: "/undian/thumbs/2.jpg", dur: "3:01" },
  { name: "Keluarga Wak Nong", thumb: "/undian/thumbs/3.jpg", dur: "0:56" },
  { name: "Keluarga Cik Ady", thumb: "/undian/thumbs/4.jpg", dur: "3:46" },
  { name: "Keluarga Wak Bakri", thumb: "/undian/thumbs/5.jpg", dur: "1:25" },
];
// Thumbnails go out to every page, so only same-site paths ("/...", not "//host") or http(s) URLs are sent.
// Anything else (javascript:, data:, a bare "thumbs/x.jpg") becomes "" and the page shows no picture.
const THUMB_RE = /^(?:\/(?!\/)|https?:\/\/)[^\s"'<>\\]*$/i;
const safeThumb = (t) => (typeof t === "string" && t.length <= 300 && THUMB_RE.test(t) ? t : "");
const PUBLIC_FAMILIES = FAMILIES.map((f) => ({ name: String(f.name), thumb: safeThumb(f.thumb), dur: String(f.dur || "") }));
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const RATE_MAX = 50, RATE_WINDOW_MS = 60_000; // vote POSTs per IP per minute (high: venue Wi-Fi shares one IP)
// Total votes from one IP. The venue Wi-Fi shares one IP for everyone, so keep it above the guest count.
// Change it with the VOTE_IP_CAP var. This is what bounds a script that fakes the phone traits.
const IP_CAP_DEFAULT = 100;
const TRAITS_RE = /^\d{2,5}x\d{2,5}x\d{1,2}(?:\.\d{1,3})?\|[A-Za-z0-9_\/+-]{1,48}$/;
const osOf = (ua) => /iPhone|iPad|iPod/.test(ua) ? "ios" : /Android/.test(ua) ? "android"
  : /Windows/.test(ua) ? "windows" : /Mac OS X|Macintosh/.test(ua) ? "mac" : /Linux|CrOS/.test(ua) ? "linux" : "other";
const COOKIE = "uv_id", COOKIE_AGE = 60 * 60 * 24 * 14;
const fresh = () => ({ open: false, hide: false, counts: FAMILIES.map(() => 0), last: 0 });

const enc = new TextEncoder();
function keyMatches(given, expected) {
  if (typeof given !== "string" || !expected) return false;
  const a = enc.encode(given), b = enc.encode(expected);
  if (a.byteLength !== b.byteLength) return false;
  return crypto.subtle.timingSafeEqual(a, b);
}
const hex = (buf) => Array.from(new Uint8Array(buf), (x) => x.toString(16).padStart(2, "0")).join("");

const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });

export class Vote extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.s = null;
    this.hits = new Map(); // ip -> timestamps of recent vote POSTs (memory only; fine for one Durable Object)
    this.hmacKey = null;
    ctx.blockConcurrencyWhile(async () => {
      this.s = (await ctx.storage.get("s")) || fresh();
      // a family added after deploy: give it a zero count
      while (this.s.counts.length < FAMILIES.length) this.s.counts.push(0);
      this.s.counts.length = FAMILIES.length;
    });
  }

  async save() { await this.ctx.storage.put("s", this.s); }

  // ---------- helpers ----------
  async key() {
    if (!this.hmacKey) {
      const secret = this.env.ADMIN_KEY;
      if (!secret) throw new Error("ADMIN_KEY is not set");
      this.hmacKey = await crypto.subtle.importKey("raw", enc.encode("undian-v1:" + secret),
        { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    }
    return this.hmacKey;
  }
  async mac(text) { return hex(await crypto.subtle.sign("HMAC", await this.key(), enc.encode(text))); }

  // Signed cookie "id.sig" -> id, or null if missing or forged
  async cookieId(request) {
    const m = (request.headers.get("cookie") || "").match(/(?:^|;\s*)uv_id=([0-9a-f-]{36})\.([0-9a-f]{64})/i);
    if (!m || !UUID_RE.test(m[1])) return null;
    const want = await this.mac("cookie:" + m[1]);
    return keyMatches(m[2].toLowerCase(), want) ? m[1].toLowerCase() : null;
  }
  async newCookie() {
    const id = crypto.randomUUID();
    const v = id + "." + (await this.mac("cookie:" + id));
    return { id, header: `${COOKIE}=${v}; Path=/undian; Max-Age=${COOKIE_AGE}; HttpOnly; Secure; SameSite=Strict` };
  }

  // Sliding-window limit per IP. true = allowed.
  rateOk(ip, now) {
    const list = (this.hits.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
    const ok = list.length < RATE_MAX;
    if (ok) list.push(now);
    this.hits.set(ip, list);
    if (this.hits.size > 5000) for (const [k, v] of this.hits) if (!v.some((t) => now - t < RATE_WINDOW_MS)) this.hits.delete(k);
    return ok;
  }

  ipCap() {
    const n = parseInt(this.env.VOTE_IP_CAP, 10);
    return Number.isInteger(n) && n > 0 ? n : IP_CAP_DEFAULT;
  }

  // Look up an earlier vote by cookie id or client id. Old rows hold a number, new rows {f, ...}.
  async previous(...ids) {
    for (const id of ids) {
      if (!id) continue;
      const v = await this.ctx.storage.get("v:" + id);
      if (v !== undefined) return typeof v === "number" ? v : v.f;
    }
    return undefined;
  }

  log(ev, data) { console.log(JSON.stringify({ ev: "undian." + ev, ts: new Date().toISOString(), ...data })); }

  // ---------- HTTP ----------
  async fetch(request) {
    const url = new URL(request.url);

    if (url.pathname === "/undian/ws") {
      if (request.headers.get("Upgrade") !== "websocket") return new Response("Expected WebSocket", { status: 426 });
      const [client, server] = Object.values(new WebSocketPair());
      this.ctx.acceptWebSocket(server);
      server.serializeAttachment({ role: "viewer" });
      return new Response(null, { status: 101, webSocket: client });
    }

    if (url.pathname === "/undian/api/state" && request.method === "GET") {
      let cid = await this.cookieId(request), set = {};
      if (!cid) { const c = await this.newCookie(); cid = c.id; set = { "set-cookie": c.header }; }
      const d = url.searchParams.get("d") || "";
      const voted = await this.previous(cid, UUID_RE.test(d) ? d.toLowerCase() : null);
      return json({ open: this.s.open, families: PUBLIC_FAMILIES, voted: voted ?? null }, 200, set);
    }

    if (url.pathname === "/undian/api/vote" && request.method === "POST") {
      const now = Date.now();
      const ip = request.headers.get("cf-connecting-ip") || "unknown";
      const ua = (request.headers.get("user-agent") || "").slice(0, 300);

      // 1. rate limit per IP
      if (!this.rateOk(ip, now)) {
        this.log("ratelimited", { ip });
        return json({ ok: false, err: "slow" }, 429, { "retry-after": "60" });
      }

      // 3. input validation
      let b; try { b = await request.json(); } catch { return json({ ok: false, err: "bad" }, 400); }
      const d = b && b.d, f = b && b.f, t = b && b.t;
      if (typeof d !== "string" || !UUID_RE.test(d) || !Number.isInteger(f) || f < 0 || f >= FAMILIES.length) {
        this.log("bad", { ip, d: typeof d === "string" ? d.slice(0, 64) : null });
        return json({ ok: false, err: "bad" }, 400);
      }
      const did = d.toLowerCase();

      // 4. voting open?
      if (!this.s.open) return json({ ok: false, err: "closed" }, 403);

      // 2. device binding: signed HttpOnly cookie + hash(IP + User-Agent)
      const cid = await this.cookieId(request);
      if (!cid) {
        this.log("nocookie", { ip, d: did });
        return json({ ok: false, err: "nocookie" }, 403);
      }
      const prev = await this.previous(cid, did);
      if (prev !== undefined) return json({ ok: false, err: "voted", voted: prev }, 409);

      // same phone in another browser: IP + OS + screen traits (old pages without 't' fall back to the UA)
      const traits = typeof t === "string" && TRAITS_RE.test(t) ? t : "ua:" + ua;
      const ph = (await this.mac("phone:" + ip + "|" + osOf(ua) + "|" + traits)).slice(0, 32);
      const ih = (await this.mac("ip:" + ip)).slice(0, 32);
      const [phoneVote, ipUsed = 0] = await Promise.all([this.ctx.storage.get("p:" + ph), this.ctx.storage.get("i:" + ih)]);
      if (phoneVote !== undefined) {
        this.log("samephone", { ip, d: did, cid, traits });
        return json({ ok: false, err: "limit" }, 409);
      }
      if (ipUsed >= this.ipCap()) {
        this.log("ipcap", { ip, d: did, cid, ipUsed });
        return json({ ok: false, err: "ipcap" }, 409);
      }

      // count it
      this.s.counts[f] += 1;
      this.s.last = now;
      const row = { f, ts: now, ip, d: did, cid, traits, ph };
      await this.ctx.storage.put({
        ["v:" + cid]: row,
        ["v:" + did]: row,
        ["p:" + ph]: f,
        ["i:" + ih]: ipUsed + 1,
        ["log:" + String(now).padStart(15, "0") + ":" + cid.slice(0, 8)]: row,
        s: this.s,
      });
      // 5. logging (Workers observability is on in wrangler.jsonc)
      this.log("vote", { ip, d: did, cid, f });
      this.push();
      return json({ ok: true, voted: f });
    }

    // Admin audit: every accepted vote with IP, time and ids, oldest first.
    if (url.pathname === "/undian/api/log" && request.method === "GET") {
      if (!keyMatches(request.headers.get("x-admin-key"), this.env.ADMIN_KEY)) return json({ ok: false }, 403);
      const rows = [...(await this.ctx.storage.list({ prefix: "log:" })).values()];
      return json({ ok: true, counts: this.s.counts, votes: rows });
    }

    return new Response("Not found", { status: 404 });
  }

  // ---------- live dashboard ----------
  viewState(admin) {
    const s = this.s, total = s.counts.reduce((a, b) => a + b, 0);
    return { open: s.open, hide: s.hide, total, last: s.last, families: PUBLIC_FAMILIES, counts: s.hide && !admin ? null : s.counts };
  }
  push() {
    const now = Date.now();
    for (const ws of this.ctx.getWebSockets()) {
      const admin = (ws.deserializeAttachment() || {}).role === "admin";
      try { ws.send(JSON.stringify({ t: "state", s: this.viewState(admin), now })); } catch {}
    }
  }
  send(ws, msg) { try { ws.send(JSON.stringify(msg)); } catch {} }

  async webSocketMessage(ws, raw) {
    let m; try { m = JSON.parse(raw); } catch { return; }
    const admin = (ws.deserializeAttachment() || {}).role === "admin";

    if (m.t === "hello") {
      const ok = m.key ? keyMatches(m.key, this.env.ADMIN_KEY) : false;
      ws.serializeAttachment({ role: ok ? "admin" : "viewer" });
      this.send(ws, { t: "welcome", role: ok ? "admin" : "viewer", badKey: !!m.key && !ok });
      this.send(ws, { t: "state", s: this.viewState(ok), now: Date.now() });
      return;
    }
    if (!admin) return this.send(ws, { t: "err", msg: "Hanya admin boleh ubah undian." });

    if (m.t === "open") {
      this.s.open = !!m.v;
      this.log(this.s.open ? "opened" : "closed", {});
    } else if (m.t === "hide") this.s.hide = !!m.v;
    else if (m.t === "reset") {
      if (m.confirm !== "RESET") return this.send(ws, { t: "err", msg: "Reset perlu taip RESET." });
      await this.ctx.storage.deleteAll();
      this.s = { ...fresh(), open: this.s.open, hide: this.s.hide };
      this.log("reset", {});
    } else return;
    await this.save();
    this.push();
  }

  async webSocketClose(ws) { try { ws.close(); } catch {} }
}
