// QR Bertuah — live draw server.
// One Durable Object ("Room") holds the draw state and every WebSocket (admin + viewers).
// The admin proves itself with ADMIN_KEY (a Cloudflare secret); every admin command is checked here.
// The random pick happens here, on the server, and the number is only sent out when the card is revealed.
import { DurableObject } from "cloudflare:workers";
export { Vote } from "./vote.js";

const NUMBERS = Array.from({ length: 80 }, (_, i) => i + 1); // NO-1 .. NO-80
const LEAD_MS = 900;     // time between "draw" being sent and the animation starting (network slack)
const REVEAL_MS = 5000;  // animation time from start until the winning petal flies out (matches the client timeline)

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/ws") {
      if (request.headers.get("Upgrade") !== "websocket") return new Response("Expected WebSocket", { status: 426 });
      return env.ROOM.getByName("majlis-setempayan-kasih").fetch(request);
    }
    // Undian Video Terbaik: vote API + live dashboard socket, all in one "Vote" Durable Object (src/vote.js)
    if (url.pathname === "/undian/ws" || url.pathname.startsWith("/undian/api/")) {
      return env.VOTE.getByName("undian-video-terbaik").fetch(request);
    }
    return env.ASSETS.fetch(request);
  },
};

// Uniform random integer 0..n-1 (crypto RNG + rejection sampling, no modulo bias)
function randInt(n) {
  const RANGE = 0x100000000, limit = RANGE - (RANGE % n), a = new Uint32Array(1);
  do { crypto.getRandomValues(a); } while (a[0] >= limit);
  return a[0] % n;
}

function keyMatches(given, expected) {
  if (typeof given !== "string" || !expected) return false;
  const enc = new TextEncoder(), a = enc.encode(given), b = enc.encode(expected);
  if (a.byteLength !== b.byteLength) return false;
  return crypto.subtle.timingSafeEqual(a, b);
}

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.s = null;
    ctx.blockConcurrencyWhile(async () => {
      this.s = (await ctx.storage.get("s")) || { drawn: [], phase: "idle", startAt: 0, pending: null, current: null };
    });
  }

  async save() { await this.ctx.storage.put("s", this.s); }

  async fetch() {
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ role: "viewer" });
    return new Response(null, { status: 101, webSocket: client });
  }

  // ---------- helpers ----------
  viewers() { return this.ctx.getWebSockets().filter(ws => (ws.deserializeAttachment() || {}).role !== "admin").length; }
  publicState() {
    const s = this.s;
    return {
      total: NUMBERS.length,
      drawn: s.drawn,
      phase: s.phase,
      startAt: s.startAt,
      idx: s.phase === "idle" ? s.drawn.length : s.phase === "drawing" ? s.drawn.length + 1 : s.drawn.length,
      current: s.phase === "showing" ? s.current : null, // never leak the pending number
      viewers: this.viewers(),
    };
  }
  send(ws, msg) { try { ws.send(JSON.stringify(msg)); } catch {} }
  broadcast(msg) { const m = JSON.stringify(msg); for (const ws of this.ctx.getWebSockets()) { try { ws.send(m); } catch {} } }

  // ---------- WebSocket events ----------
  async webSocketMessage(ws, raw) {
    let m; try { m = JSON.parse(raw); } catch { return; }
    const isAdmin = (ws.deserializeAttachment() || {}).role === "admin";

    if (m.t === "ping") return this.send(ws, { t: "pong", c: m.c, s: Date.now() });

    if (m.t === "hello") {
      const ok = m.key ? keyMatches(m.key, this.env.ADMIN_KEY) : false;
      ws.serializeAttachment({ role: ok ? "admin" : "viewer" });
      this.send(ws, { t: "welcome", role: ok ? "admin" : "viewer", badKey: !!m.key && !ok });
      this.send(ws, { t: "state", s: this.publicState(), now: Date.now() });
      this.broadcast({ t: "viewers", n: this.viewers() });
      return;
    }

    // everything below is admin-only
    if (!isAdmin) return this.send(ws, { t: "err", msg: "Hanya admin boleh buat cabutan." });
    const s = this.s;

    if (m.t === "draw" || m.t === "next") {
      if (s.phase === "drawing") return; // one draw at a time
      if (s.phase === "showing") { s.phase = "idle"; s.current = null; this.broadcast({ t: "close" }); }
      const pool = NUMBERS.filter(n => !s.drawn.includes(n));
      if (!pool.length) { await this.save(); return this.send(ws, { t: "err", msg: "Semua nombor dah dicabut." }); }
      s.pending = pool[randInt(pool.length)];
      s.phase = "drawing";
      s.startAt = Date.now() + LEAD_MS;
      await this.save();
      await this.ctx.storage.setAlarm(s.startAt + REVEAL_MS);
      this.broadcast({ t: "draw", startAt: s.startAt, idx: s.drawn.length + 1, now: Date.now() });
      return;
    }
    if (m.t === "close") {
      if (s.phase !== "showing") return;
      s.phase = "idle"; s.current = null;
      await this.save();
      this.broadcast({ t: "close" });
      return;
    }
    if (m.t === "reset") {
      await this.ctx.storage.deleteAlarm();
      this.s = { drawn: [], phase: "idle", startAt: 0, pending: null, current: null };
      await this.save();
      this.broadcast({ t: "reset" });
      this.broadcast({ t: "state", s: this.publicState(), now: Date.now() });
    }
  }

  // reveal time: record the winner and tell everyone which QR it is
  async alarm() {
    const s = this.s;
    if (s.phase !== "drawing" || s.pending == null) return;
    s.drawn.push(s.pending);
    s.current = s.pending; s.pending = null; s.phase = "showing";
    await this.save();
    this.broadcast({ t: "reveal", num: s.current, idx: s.drawn.length, drawn: s.drawn });
  }

  async webSocketClose(ws) {
    try { ws.close(); } catch {}
    this.broadcast({ t: "viewers", n: this.viewers() });
  }
  async webSocketError() { this.broadcast({ t: "viewers", n: this.viewers() }); }
}
