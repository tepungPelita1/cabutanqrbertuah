// Undian Video Terbaik: one Durable Object holds the vote state.
// Phones vote over plain HTTP (/undian/api/vote); the live dashboard listens on a WebSocket (/undian/ws).
// One vote per phone: each browser keeps a random device id in localStorage, and the server keeps one row per id.
// The admin (same ADMIN_KEY secret as the cabutan) can open/close voting, hide the results and reset.
import { DurableObject } from "cloudflare:workers";

// The one list of entries. To add a family: add a line here and put its screenshot in web/undian/thumbs/.
// Keep the order once voting has started (votes are counted by position).
export const FAMILIES = [
  { name: "Keluarga Cik Eng", thumb: "thumbs/1.jpg", dur: "1:07" },
  { name: "Keluarga Wak Kong", thumb: "thumbs/2.jpg", dur: "3:01" },
  { name: "Keluarga Wak Nong dan Wak Umar", thumb: "thumbs/3.jpg", dur: "0:56" },
];
const DEVICE_RE = /^[A-Za-z0-9-]{8,64}$/;
const fresh = () => ({ open: false, hide: false, counts: FAMILIES.map(() => 0), last: 0 });

function keyMatches(given, expected) {
  if (typeof given !== "string" || !expected) return false;
  const enc = new TextEncoder(), a = enc.encode(given), b = enc.encode(expected);
  if (a.byteLength !== b.byteLength) return false;
  return crypto.subtle.timingSafeEqual(a, b);
}

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

export class Vote extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.s = null;
    ctx.blockConcurrencyWhile(async () => {
      this.s = (await ctx.storage.get("s")) || fresh();
      // a family added after deploy: give it a zero count
      while (this.s.counts.length < FAMILIES.length) this.s.counts.push(0);
      this.s.counts.length = FAMILIES.length;
    });
  }

  async save() { await this.ctx.storage.put("s", this.s); }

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
      const d = url.searchParams.get("d") || "";
      const voted = DEVICE_RE.test(d) ? await this.ctx.storage.get("v:" + d) : undefined;
      return json({ open: this.s.open, families: FAMILIES, voted: voted ?? null });
    }

    if (url.pathname === "/undian/api/vote" && request.method === "POST") {
      let b; try { b = await request.json(); } catch { return json({ ok: false, err: "bad" }, 400); }
      const d = b && b.d, f = b && b.f;
      if (typeof d !== "string" || !DEVICE_RE.test(d) || !Number.isInteger(f) || f < 0 || f >= FAMILIES.length)
        return json({ ok: false, err: "bad" }, 400);
      if (!this.s.open) return json({ ok: false, err: "closed" }, 409);
      const prev = await this.ctx.storage.get("v:" + d);
      if (prev !== undefined) return json({ ok: false, err: "voted", voted: prev }, 409);
      this.s.counts[f] += 1;
      this.s.last = Date.now();
      await this.ctx.storage.put({ ["v:" + d]: f, s: this.s });
      this.push();
      return json({ ok: true, voted: f });
    }

    return new Response("Not found", { status: 404 });
  }

  // ---------- live dashboard ----------
  viewState(admin) {
    const s = this.s, total = s.counts.reduce((a, b) => a + b, 0);
    return { open: s.open, hide: s.hide, total, last: s.last, families: FAMILIES, counts: s.hide && !admin ? null : s.counts };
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

    if (m.t === "open") this.s.open = !!m.v;
    else if (m.t === "hide") this.s.hide = !!m.v;
    else if (m.t === "reset") {
      await this.ctx.storage.deleteAll();
      this.s = { ...fresh(), open: this.s.open, hide: this.s.hide };
    } else return;
    await this.save();
    this.push();
  }

  async webSocketClose(ws) { try { ws.close(); } catch {} }
}
