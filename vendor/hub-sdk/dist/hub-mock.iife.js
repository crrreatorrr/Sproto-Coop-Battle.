/*! @metaverse/hub-sdk/mock 0.17.3 IIFE global HubSDKMock. For tests and local play only. */
"use strict";
var HubSDKMock = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // packages/hub-sdk/src/entry/mock.ts
  var mock_exports = {};
  __export(mock_exports, {
    MOCK_HUB_URL: () => MOCK_HUB_URL,
    createMockHub: () => createMockHub,
    createMockRealtimeServer: () => createMockRealtimeServer,
    mockArrival: () => mockArrival,
    mockLabelMatches: () => mockLabelMatches,
    seedSocial: () => seedSocial
  });

  // packages/hub-sdk/src/errors.ts
  var RETRYABLE_CODES = /* @__PURE__ */ new Set(["timeout", "rate_limited", "too_soon", "maintenance"]);
  var HubSdkError = class extends Error {
    code;
    status;
    capLeft;
    sessionCapLeft;
    dailyCapLeft;
    details;
    constructor(code, message, status, capLeft, sessionCapLeft, dailyCapLeft, details) {
      super(message);
      this.name = "HubSdkError";
      this.code = code;
      this.status = status;
      this.capLeft = capLeft;
      this.sessionCapLeft = sessionCapLeft ?? (code === "session_ticket_cap" ? capLeft : void 0);
      this.dailyCapLeft = dailyCapLeft ?? (code === "daily_ticket_cap" ? capLeft : void 0);
      if (details && Object.keys(details).length) this.details = details;
    }
    get retryable() {
      if (RETRYABLE_CODES.has(this.code)) return true;
      const status = this.status;
      return status === 408 || status === 429 || status !== void 0 && status >= 500;
    }
    get retryAt() {
      const raw = this.details?.retryAt;
      const value = typeof raw === "string" && raw.trim() !== "" ? Number(raw) : raw;
      if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return void 0;
      return value < 1e12 ? value * 1e3 : value;
    }
  };
  function errorDetails(body) {
    if (!body || typeof body !== "object" || Array.isArray(body)) return void 0;
    const out = {};
    for (const [key, value] of Object.entries(body)) {
      if (key === "error" || key === "message") continue;
      out[key] = value;
    }
    return Object.keys(out).length ? out : void 0;
  }
  function bodyStatus(body) {
    if (body.error !== "rpc_failed") return void 0;
    const status = body.status;
    return typeof status === "number" && Number.isInteger(status) && status >= 400 && status <= 599 ? status : void 0;
  }
  function timeoutError(what, ms) {
    return new HubSdkError("timeout", `${what} timed out after ${ms} ms`, void 0, void 0, void 0, void 0, { timeoutMs: ms });
  }

  // packages/hub-sdk/src/realtime/chatRules.ts
  var CHAT_TEXT_MAX = 120;
  var CHAT_RAW_MAX_BYTES = 512;
  var CHAT_COLORS = ["yellow", "red", "green", "cyan", "purple", "white", "flash1", "flash2", "flash3", "glow1", "glow2", "glow3"];
  var CHAT_EFFECTS = ["wave", "wave2", "shake", "scroll", "slide"];
  var CHAT_RATE = { burst: 5, refillMs: 1500, guestRefillMs: 3e3, duplicateWindowMs: 3e4 };
  var STRIP = /[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁤⁦-⁯﻿]/g;
  function normalizeChatText(text2) {
    let out = text2;
    try {
      out = out.normalize("NFC");
    } catch {
    }
    return out.replace(/[\t\n\r\f\v]/g, " ").replace(STRIP, "").replace(/\s+/g, " ").trim();
  }
  function byteLength(text2) {
    let n = 0;
    for (let i = 0; i < text2.length; i += 1) {
      const c = text2.charCodeAt(i);
      if (c < 128) n += 1;
      else if (c < 2048) n += 2;
      else if (c >= 55296 && c <= 56319) {
        n += 4;
        i += 1;
      } else n += 3;
    }
    return n;
  }
  function validateChatContent(raw) {
    if (typeof raw !== "string" || byteLength(raw) > CHAT_RAW_MAX_BYTES) return { ok: false, code: "chat_too_long" };
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return { ok: false, code: "chat_bad_json" };
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return { ok: false, code: "chat_bad_json" };
    const body = parsed;
    if (typeof body.text !== "string") return { ok: false, code: "chat_bad_json" };
    const text2 = normalizeChatText(body.text);
    if (!text2) return { ok: false, code: "chat_empty" };
    if (text2.length > CHAT_TEXT_MAX) return { ok: false, code: "chat_too_long" };
    const content = { text: text2 };
    if (typeof body.color === "string" && CHAT_COLORS.includes(body.color)) content.color = body.color;
    if (typeof body.effect === "string" && CHAT_EFFECTS.includes(body.effect)) content.effect = body.effect;
    return { ok: true, content };
  }
  var CHAT_RULE_FIXTURES = [
    { raw: '{"text":"hello"}', expect: "ok:hello" },
    { raw: '{"text":"  hi   there \\n you "}', expect: "ok:hi there you" },
    { raw: '{"text":"a\\u200bb\\u0007c"}', expect: "ok:abc" },
    { raw: '{"text":"   "}', expect: "chat_empty" },
    { raw: '{"text":""}', expect: "chat_empty" },
    { raw: `{"text":"${"x".repeat(121)}"}`, expect: "chat_too_long" },
    { raw: `{"text":"${"x".repeat(120)}"}`, expect: `ok:${"x".repeat(120)}` },
    { raw: `{"text":"${"x".repeat(600)}"}`, expect: "chat_too_long" },
    { raw: "not json", expect: "chat_bad_json" },
    { raw: '"just a string"', expect: "chat_bad_json" },
    { raw: "[1,2]", expect: "chat_bad_json" },
    { raw: '{"text":5}', expect: "chat_bad_json" },
    { raw: '{"text":"e\\u0301"}', expect: "ok:é" },
    { raw: '{"text":"hey","color":"red","effect":"wave","extra":1}', expect: "ok:hey|red|wave" },
    { raw: '{"text":"hey","color":"blink","effect":"spin"}', expect: "ok:hey" }
  ];
  function takeChatToken(state5, now, refillMs, burst = CHAT_RATE.burst) {
    let tokens = burst;
    let last = now;
    if (state5) {
      const [t, l] = state5.split(":");
      const pt = Number(t);
      const pl = Number(l);
      if (Number.isFinite(pt) && Number.isFinite(pl)) {
        tokens = Math.min(burst, pt + Math.max(0, now - pl) / refillMs);
        last = now;
      }
    }
    if (tokens < 1) return { allowed: false, state: `${tokens}:${last}` };
    return { allowed: true, state: `${tokens - 1}:${last}` };
  }

  // packages/hub-sdk/src/realtime/friends.ts
  function missing(what) {
    return new HubSdkError("unsupported", `This hub does not have ${what}`, 404);
  }
  function isMissing(error) {
    const { code, status } = error ?? {};
    return code === "unsupported" && status === 404;
  }
  function asUnsupported(error) {
    if (!(error instanceof HubSdkError)) return error;
    return error.status === 404 || /^RPC function not found/.test(error.message) ? missing("friends and parties") : error;
  }
  function createFriends(rpc) {
    async function call(id, body) {
      try {
        return await rpc(id, body);
      } catch (error) {
        throw asUnsupported(error);
      }
    }
    return {
      async list(state5) {
        const answer = await call("friends.list", state5 === void 0 ? {} : { state: state5 });
        return answer.friends ?? [];
      },
      async add(target) {
        return call("friends.add", { ...target });
      },
      async remove(userId) {
        await call("friends.remove", { userId });
      },
      async block(userId) {
        await call("friends.block", { userId });
      },
      async unblock(userId) {
        await call("friends.unblock", { userId });
      }
    };
  }

  // packages/hub-sdk/src/realtime/protocol.ts
  var utf8Encoder = new TextEncoder();
  var utf8Decoder = new TextDecoder();
  function utf8Encode(text2) {
    return utf8Encoder.encode(text2);
  }
  function utf8Decode(bytes) {
    return utf8Decoder.decode(bytes);
  }
  function bytesToBase64(bytes) {
    let binary = "";
    const chunk = 32768;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }
  function base64ToBytes(text2) {
    const binary = atob(text2);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
    return out;
  }
  function encodePayload(data) {
    if (data === void 0) return new Uint8Array(0);
    if (data instanceof Uint8Array) return data;
    if (typeof data === "string") return utf8Encode(data);
    return utf8Encode(JSON.stringify(data));
  }
  function presenceFromWire(p) {
    return { userId: p?.user_id ?? "", sessionId: p?.session_id ?? "", username: p?.username ?? "" };
  }
  function presenceToWire(p) {
    return { user_id: p.userId, session_id: p.sessionId, username: p.username };
  }
  function matchmakerUserFromWire(u) {
    return {
      presence: presenceFromWire(u?.presence),
      stringProperties: { ...u?.string_properties ?? {} },
      numericProperties: { ...u?.numeric_properties ?? {} }
    };
  }
  function labelFromWire(label) {
    if (label === null || label === void 0) return null;
    if (typeof label === "string") return label;
    return typeof label.value === "string" ? label.value : null;
  }
  function opCodeFromWire(op) {
    const n = typeof op === "number" ? op : Number(op ?? 0);
    return Number.isFinite(n) ? n : 0;
  }
  function timeFromWire(value) {
    if (typeof value === "number") return value;
    if (!value) return 0;
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? ms : 0;
  }
  function channelJoinBody(target, persistence, hidden) {
    if ("room" in target) return { target: target.room, type: 1, persistence, hidden };
    if ("direct" in target) return { target: target.direct, type: 2, persistence, hidden };
    return { target: target.group, type: 3, persistence, hidden };
  }
  function chatContentFromWire(raw) {
    if (!raw) return { text: "" };
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const obj = parsed;
        return { ...obj, text: typeof obj.text === "string" ? obj.text : "" };
      }
      return { text: typeof parsed === "string" ? parsed : String(parsed) };
    } catch {
      return { text: raw };
    }
  }
  function chatMessageFromWire(m) {
    return {
      channelId: m.channel_id ?? "",
      messageId: m.message_id ?? "",
      senderId: m.sender_id ?? "",
      username: m.username ?? "",
      content: chatContentFromWire(m.content),
      createdAt: timeFromWire(m.create_time),
      persistent: m.persistent === true
    };
  }
  function errorCodeFromMessage(message, fallback) {
    if (!message) return fallback;
    const stripped = message.replace(/^\s*(?:Error:\s*)?/, "");
    const match = /^[a-z0-9_:.-]+/.exec(stripped);
    return match ? match[0] : fallback;
  }
  var RT_ERROR = {
    RUNTIME_EXCEPTION: 0,
    UNRECOGNIZED_PAYLOAD: 1,
    MISSING_PAYLOAD: 2,
    BAD_INPUT: 3,
    MATCH_NOT_FOUND: 4,
    MATCH_JOIN_REJECTED: 5,
    RUNTIME_FUNCTION_NOT_FOUND: 6,
    RUNTIME_FUNCTION_EXCEPTION: 7
  };
  function errorFromEnvelope(error, kind = "other") {
    const message = error.message ?? "";
    if (error.code === RT_ERROR.MATCH_NOT_FOUND) return new HubSdkError("match_not_found", message || "Match not found");
    if (error.code === RT_ERROR.MATCH_JOIN_REJECTED || kind === "match_join" && error.code !== RT_ERROR.RUNTIME_EXCEPTION) {
      const reason = errorCodeFromMessage(message, "rejected");
      return new HubSdkError(`match_rejected:${reason}`, message || "Match join rejected");
    }
    return new HubSdkError(errorCodeFromMessage(message, "rt_error"), message || "Realtime error");
  }

  // packages/hub-sdk/src/realtime/client.ts
  var Emitter = class {
    list = /* @__PURE__ */ new Set();
    on(cb) {
      this.list.add(cb);
      return () => {
        this.list.delete(cb);
      };
    }
    get size() {
      return this.list.size;
    }
    emit(...args) {
      for (const cb of [...this.list]) {
        try {
          cb(...args);
        } catch (error) {
          console.error("[hub-sdk realtime] listener failed", error);
        }
      }
    }
    clear() {
      this.list.clear();
    }
  };
  var MATCH_QUEUE_MAX = 256;
  var CONNECTING = 0;
  var OPEN = 1;
  var HEARTBEAT_GRACE_MS = 1e3;
  function samePresence(a, b) {
    return a.userId === b.userId && a.sessionId === b.sessionId;
  }
  function matchData(matchId, opCode, data, sender, reliable) {
    let text2 = null;
    return {
      matchId,
      opCode,
      data,
      sender,
      reliable,
      text() {
        if (text2 === null) text2 = utf8Decode(data);
        return text2;
      },
      json() {
        return JSON.parse(this.text());
      }
    };
  }
  function presenceFromToken(token) {
    try {
      const part = token.split(".")[1] ?? "";
      const json = JSON.parse(utf8Decode(base64ToBytes(part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "="))));
      return { userId: json.uid ?? "", sessionId: "", username: json.usn ?? "" };
    } catch {
      return { userId: "", sessionId: "", username: "" };
    }
  }
  function matchmakerBody(req) {
    const body = {
      query: req.query,
      min_count: req.minCount,
      max_count: req.maxCount,
      string_properties: req.stringProperties ?? {},
      numeric_properties: req.numericProperties ?? {}
    };
    if (req.countMultiple) body.count_multiple = req.countMultiple;
    return body;
  }
  function createRealtime(options) {
    const timers = options.timers ?? { setTimeout: globalThis.setTimeout.bind(globalThis), clearTimeout: globalThis.clearTimeout.bind(globalThis) };
    const requestTimeoutMs = options.requestTimeoutMs ?? 1e4;
    const openTimeoutMs = options.openTimeoutMs ?? 15e3;
    const now = options.now ?? (() => Date.now());
    const reconnectCfg = options.reconnect === false ? null : {
      maxAttempts: options.reconnect?.maxAttempts ?? Infinity,
      baseDelayMs: options.reconnect?.baseDelayMs ?? 500,
      maxDelayMs: options.reconnect?.maxDelayMs ?? 15e3,
      giveUpAfterMs: options.reconnect?.giveUpAfterMs ?? Infinity
    };
    const heartbeatMs = options.heartbeat === false ? 0 : options.heartbeat?.intervalMs ?? 1e4;
    let state5 = "idle";
    let self = null;
    let socket = null;
    let cid = 0;
    let attempt = 0;
    let wanted = false;
    let reconnectTimer = null;
    let connecting = null;
    let restoring = false;
    let heartbeatTimer = null;
    let heard = false;
    let downSince = 0;
    let generation = 0;
    let abortConnect = null;
    function isCurrent(gen) {
      return gen === generation && wanted;
    }
    function superseded() {
      return new HubSdkError("rt_closed", "Realtime connection was closed");
    }
    const pending = /* @__PURE__ */ new Map();
    const orphans = /* @__PURE__ */ new Map();
    let joinsInFlight = 0;
    async function joinRequest(body, use) {
      joinsInFlight += 1;
      try {
        return use(await request({ match_join: body }, "match_join"));
      } finally {
        joinsInFlight -= 1;
        if (joinsInFlight === 0) orphans.clear();
      }
    }
    function holdOrphan(matchId, env) {
      if (joinsInFlight === 0 || !matchId) return;
      const held = orphans.get(matchId) ?? [];
      if (held.length < 256) held.push(env);
      orphans.set(matchId, held);
    }
    function replayOrphans(matchId) {
      const held = orphans.get(matchId) ?? [];
      orphans.delete(matchId);
      for (const env of held) onEnvelope(env);
    }
    const matches = /* @__PURE__ */ new Map();
    const channels = /* @__PURE__ */ new Map();
    const matchmaker = /* @__PURE__ */ new Map();
    const stateEvents = new Emitter();
    const matchedEvents = new Emitter();
    const notificationEvents = new Emitter();
    const errorEvents = new Emitter();
    function setState(next, info = {}) {
      if (state5 === next) return;
      state5 = next;
      const page = globalThis;
      if (next === "reconnecting") page.addEventListener?.("online", onOnline);
      else page.removeEventListener?.("online", onOnline);
      stateEvents.emit(next, { attempt, ...info });
    }
    function httpBase() {
      if (options.serverUrl) return options.serverUrl.replace(/\/$/, "");
      if (typeof location !== "undefined") return location.origin;
      throw new HubSdkError("no_server", "serverUrl is required outside a browser");
    }
    function wsUrl(token) {
      const base = httpBase().replace(/^http/, "ws");
      return `${base}/ws?lang=en&status=${options.appearOnline === true}&token=${encodeURIComponent(token)}`;
    }
    function rawSend(env) {
      if (!socket || socket.readyState !== OPEN) throw new HubSdkError("rt_closed", "Realtime socket is not open");
      socket.send(JSON.stringify(env));
    }
    function request(env, kind = "other") {
      if (!socket || socket.readyState !== OPEN || state5 !== "open" && !restoring) {
        return Promise.reject(new HubSdkError(state5 === "reconnecting" ? "rt_disconnected" : "rt_closed", "Realtime socket is not open"));
      }
      cid += 1;
      const id = String(cid);
      return new Promise((resolve, reject) => {
        const timer = timers.setTimeout(() => {
          pending.delete(id);
          reject(new HubSdkError("rt_timeout", "Realtime request timed out"));
        }, requestTimeoutMs);
        pending.set(id, { resolve, reject, timer, kind });
        try {
          rawSend({ cid: id, ...env });
        } catch (error) {
          timers.clearTimeout(timer);
          pending.delete(id);
          reject(error instanceof HubSdkError ? error : new HubSdkError("rt_closed", String(error)));
        }
      });
    }
    function stopHeartbeat() {
      if (heartbeatTimer !== null) timers.clearTimeout(heartbeatTimer);
      heartbeatTimer = null;
    }
    function heartbeat(ws) {
      stopHeartbeat();
      if (!heartbeatMs) return;
      const after = (ms, run) => {
        heartbeatTimer = timers.setTimeout(() => {
          heartbeatTimer = null;
          if (socket === ws) run();
        }, ms);
        heartbeatTimer.unref?.();
      };
      const orElse = (run) => () => heard ? heartbeat(ws) : run();
      heard = false;
      after(heartbeatMs, orElse(() => {
        try {
          rawSend({ cid: "hb", ping: {} });
        } catch {
        }
        after(requestTimeoutMs, orElse(() => {
          after(HEARTBEAT_GRACE_MS, orElse(() => {
            handleClose(ws, 4e3, "heartbeat timeout");
            try {
              ws.close(4e3, "heartbeat timeout");
            } catch {
            }
          }));
        }));
      }));
    }
    function rejectPending(code) {
      for (const [id, p] of pending) {
        timers.clearTimeout(p.timer);
        pending.delete(id);
        p.reject(new HubSdkError(code, "Realtime socket closed"));
      }
    }
    function closeMatch(entry, reason) {
      if (entry.closed) return;
      entry.closed = true;
      matches.delete(entry.matchId);
      entry.close.emit(reason);
      entry.message.clear();
      entry.presence.clear();
      entry.rejoin.clear();
      entry.close.clear();
      entry.queued.length = 0;
    }
    function onEnvelope(env) {
      if (env.cid) {
        const p = pending.get(env.cid);
        if (p) {
          pending.delete(env.cid);
          timers.clearTimeout(p.timer);
          if (env.error) p.reject(errorFromEnvelope(env.error, p.kind));
          else p.resolve(env);
        }
        return;
      }
      if (env.error) {
        errorEvents.emit(errorFromEnvelope(env.error));
        return;
      }
      if (env.match_data) {
        const d = env.match_data;
        const entry = matches.get(d.match_id ?? "");
        const sender = d.presence && d.presence.user_id ? presenceFromWire(d.presence) : null;
        const bytes = d.data ? base64ToBytes(d.data) : new Uint8Array(0);
        if (!entry) {
          holdOrphan(d.match_id, env);
          return;
        }
        const msg = matchData(entry.matchId, opCodeFromWire(d.op_code), bytes, sender, d.reliable !== false);
        if (entry.message.size === 0) {
          if (entry.early.length < 256) entry.early.push(msg);
        } else {
          entry.message.emit(msg);
        }
        return;
      }
      if (env.match_presence_event) {
        const e = env.match_presence_event;
        const entry = matches.get(e.match_id ?? "");
        if (!entry || entry.rejoining) {
          holdOrphan(e.match_id, env);
          return;
        }
        const joins = (e.joins ?? []).map(presenceFromWire).filter((p) => !samePresence(p, entry.self));
        const leavesAll = (e.leaves ?? []).map(presenceFromWire);
        if (leavesAll.some((p) => samePresence(p, entry.self))) {
          closeMatch(entry, "kicked");
          return;
        }
        for (const p of joins) if (!entry.presences.some((q) => samePresence(p, q))) entry.presences.push(p);
        entry.presences = entry.presences.filter((q) => !leavesAll.some((p) => samePresence(p, q)));
        entry.presence.emit({ joins, leaves: leavesAll });
        return;
      }
      if (env.match_ended) {
        const entry = matches.get(env.match_ended.match_id ?? "");
        if (entry) closeMatch(entry, "ended");
        else holdOrphan(env.match_ended.match_id, env);
        return;
      }
      if (env.matchmaker_matched) {
        const m = env.matchmaker_matched;
        let ticket = m.ticket ?? "";
        for (const entry of matchmaker.values()) {
          if (entry.current === ticket) {
            ticket = entry.original;
            matchmaker.delete(entry.original);
            break;
          }
        }
        matchedEvents.emit({
          ticket,
          matchId: m.match_id || null,
          token: m.token || null,
          self: matchmakerUserFromWire(m.self),
          users: (m.users ?? []).map(matchmakerUserFromWire)
        });
        return;
      }
      if (env.channel_message) {
        const msg = chatMessageFromWire(env.channel_message);
        const entry = channels.get(msg.channelId);
        if (entry) entry.message.emit(msg);
        return;
      }
      if (env.channel_presence_event) {
        const e = env.channel_presence_event;
        const entry = channels.get(e.channel_id ?? "");
        if (!entry) return;
        const joins = (e.joins ?? []).map(presenceFromWire);
        const leaves = (e.leaves ?? []).map(presenceFromWire);
        for (const p of joins) if (!entry.presences.some((q) => samePresence(p, q))) entry.presences.push(p);
        entry.presences = entry.presences.filter((q) => !leaves.some((p) => samePresence(p, q)));
        entry.presence.emit({ joins, leaves });
        return;
      }
      if (env.notifications) {
        for (const n of env.notifications.notifications ?? []) {
          let content = n.content;
          try {
            content = n.content ? JSON.parse(n.content) : null;
          } catch {
          }
          notificationEvents.emit({
            id: n.id ?? "",
            subject: n.subject ?? "",
            code: typeof n.code === "number" ? n.code : Number(n.code ?? 0),
            content,
            senderId: n.sender_id ?? "",
            persistent: n.persistent === true,
            createdAt: timeFromWire(n.create_time)
          });
        }
      }
    }
    async function openSocket(gen) {
      if (!openTimeoutMs || !Number.isFinite(openTimeoutMs)) return openSocketNow(gen);
      let timer;
      let expired = false;
      const attemptPromise = openSocketNow(gen, () => expired);
      try {
        await Promise.race([
          attemptPromise,
          new Promise((_, reject) => {
            timer = timers.setTimeout(() => {
              expired = true;
              reject(timeoutError("Realtime connect", openTimeoutMs));
            }, openTimeoutMs);
          })
        ]);
      } catch (error) {
        if (expired) attemptPromise.catch(() => void 0);
        if (expired && isCurrent(gen)) {
          const ws = socket;
          if (ws && ws.readyState !== OPEN) {
            socket = null;
            try {
              ws.close(1e3, "connect timeout");
            } catch {
            }
          }
        }
        throw error;
      } finally {
        if (timer !== void 0) timers.clearTimeout(timer);
      }
    }
    async function openSocketNow(gen, abandoned = () => false) {
      const token = await options.getToken();
      if (!isCurrent(gen) || abandoned()) throw superseded();
      const Impl = options.WebSocketImpl ?? globalThis.WebSocket;
      if (!Impl) throw new HubSdkError("rt_unavailable", "WebSocket is not available");
      const ws = new Impl(wsUrl(token));
      socket = ws;
      await new Promise((resolve, reject) => {
        let opened = false;
        ws.onopen = () => {
          opened = true;
          resolve();
        };
        ws.onerror = () => {
          if (!opened) reject(new HubSdkError("rt_connect_failed", "Realtime socket failed to open"));
        };
        ws.onclose = (event) => {
          if (!opened) {
            reject(new HubSdkError("rt_connect_failed", `Realtime socket closed (${event.code})`));
            return;
          }
          handleClose(ws, event.code, event.reason);
        };
        ws.onmessage = (event) => {
          if (socket !== ws) return;
          heard = true;
          let env;
          try {
            env = JSON.parse(typeof event.data === "string" ? event.data : String(event.data));
          } catch {
            return;
          }
          onEnvelope(env);
        };
      });
      if (!isCurrent(gen) || socket !== ws || abandoned()) {
        if (socket === ws) socket = null;
        try {
          ws.close(1e3, "client disconnect");
        } catch {
        }
        throw superseded();
      }
      self = presenceFromToken(token);
    }
    async function restore(gen) {
      for (const entry of [...matches.values()]) {
        if (entry.closed) continue;
        try {
          entry.rejoining = true;
          await joinRequest({ match_id: entry.matchId, metadata: entry.metadata ?? {} }, (env) => {
            if (!isCurrent(gen)) throw superseded();
            const m = env.match ?? {};
            entry.self = presenceFromWire(m.self);
            if (entry.self.sessionId) self = entry.self;
            entry.label = labelFromWire(m.label);
            entry.presences = (m.presences ?? []).map(presenceFromWire).filter((p) => !samePresence(p, entry.self));
            entry.rejoining = false;
            replayOrphans(entry.matchId);
          }).finally(() => {
            entry.rejoining = false;
          });
          if (entry.closed) continue;
          while (entry.queued.length) {
            rawSend({ match_data_send: entry.queued[0] });
            entry.queued.shift();
          }
          entry.rejoined = true;
          entry.rejoin.emit();
        } catch (error) {
          if (error instanceof HubSdkError && (error.code === "rt_disconnected" || error.code === "rt_closed")) throw error;
          closeMatch(entry, "rejoin_failed");
        }
      }
      for (const entry of [...channels.values()]) {
        try {
          const env = await request({ channel_join: channelJoinBody(entry.target, entry.persistence, entry.hidden) });
          if (!isCurrent(gen)) throw superseded();
          entry.presences = (env.channel?.presences ?? []).map(presenceFromWire);
          if (env.channel?.self?.session_id) self = presenceFromWire(env.channel.self);
        } catch (error) {
          if (error instanceof HubSdkError && (error.code === "rt_disconnected" || error.code === "rt_closed")) throw error;
          errorEvents.emit(error instanceof HubSdkError ? error : new HubSdkError("rt_error", String(error)));
        }
      }
      for (const entry of [...matchmaker.values()]) {
        try {
          const env = await request({ matchmaker_add: matchmakerBody(entry.request) });
          if (!isCurrent(gen)) throw superseded();
          entry.current = env.matchmaker_ticket?.ticket ?? entry.current;
        } catch (error) {
          if (error instanceof HubSdkError && (error.code === "rt_disconnected" || error.code === "rt_closed")) throw error;
          matchmaker.delete(entry.original);
          errorEvents.emit(error instanceof HubSdkError ? error : new HubSdkError("rt_error", String(error)));
        }
      }
    }
    async function establish(isReconnect, gen) {
      if (!isCurrent(gen)) throw superseded();
      await openSocket(gen);
      if (!isCurrent(gen)) throw superseded();
      if (isReconnect) {
        restoring = true;
        try {
          await restore(gen);
        } finally {
          restoring = false;
        }
        if (!isCurrent(gen)) throw superseded();
      }
      attempt = 0;
      downSince = 0;
      if (socket) heartbeat(socket);
      setState("open");
    }
    function reconnect() {
      reconnectTimer = null;
      if (!wanted) return;
      const gen = generation;
      establish(true, gen).catch((error) => {
        if (!isCurrent(gen)) return;
        if (reconnectTimer || socket && socket.readyState === OPEN) return;
        socket = null;
        scheduleReconnect(void 0, error instanceof Error ? error.message : String(error));
      });
    }
    function onOnline() {
      if (socket && socket.readyState !== CONNECTING) return;
      if (reconnectTimer) {
        timers.clearTimeout(reconnectTimer);
      } else {
        generation += 1;
        const ws = socket;
        socket = null;
        ws?.close(1e3, "online again");
      }
      reconnect();
    }
    function scheduleReconnect(code, reason) {
      if (!downSince) downSince = now();
      const left = reconnectCfg ? reconnectCfg.giveUpAfterMs - (now() - downSince) : 0;
      if (!reconnectCfg || !wanted || attempt >= reconnectCfg.maxAttempts || left <= 0) {
        wanted = false;
        downSince = 0;
        restoring = false;
        setState("closed", { code, reason });
        for (const entry of [...matches.values()]) closeMatch(entry, "rejoin_failed");
        return;
      }
      for (const entry of matches.values()) entry.rejoined = false;
      setState("reconnecting", { code, reason });
      const hundredth = reconnectCfg.giveUpAfterMs / 100;
      if (left < hundredth) {
        reconnectTimer = timers.setTimeout(() => {
          reconnectTimer = null;
          if (wanted) scheduleReconnect(code, reason);
        }, left + hundredth);
        return;
      }
      const limit = Math.min(reconnectCfg.maxDelayMs, reconnectCfg.baseDelayMs * 2 ** attempt, left / 2);
      attempt += 1;
      reconnectTimer = timers.setTimeout(reconnect, limit * Math.random());
    }
    function handleClose(ws, code, reason) {
      if (socket !== ws) return;
      socket = null;
      stopHeartbeat();
      rejectPending("rt_disconnected");
      if (!wanted) {
        setState("closed", { code, reason });
        return;
      }
      scheduleReconnect(code, reason);
    }
    function matchHandle(entry) {
      return {
        get matchId() {
          return entry.matchId;
        },
        get label() {
          return entry.label;
        },
        get self() {
          return entry.self;
        },
        get presences() {
          return entry.presences;
        },
        get state() {
          if (entry.closed) return "closed";
          return state5 === "open" || entry.rejoined ? "open" : "reconnecting";
        },
        send(opCode, data, opts) {
          if (entry.closed) return false;
          const live = !!socket && socket.readyState === OPEN && (state5 === "open" || entry.rejoined);
          if (!live && !opts?.queue) return false;
          const body = {
            match_id: entry.matchId,
            op_code: String(opCode),
            data: bytesToBase64(encodePayload(data))
          };
          if (opts?.to) body.presences = opts.to.map(presenceToWire);
          if (opts?.reliable === false) body.reliable = false;
          else body.reliable = true;
          if (!live) {
            entry.queued.push(body);
            if (entry.queued.length > MATCH_QUEUE_MAX) entry.queued.shift();
            return true;
          }
          try {
            socket.send(JSON.stringify({ match_data_send: body }));
            return true;
          } catch {
            return false;
          }
        },
        onMessage(cb) {
          const off = entry.message.on(cb);
          if (entry.early.length) {
            const early = entry.early.splice(0);
            for (const msg of early) entry.message.emit(msg);
          }
          return off;
        },
        onPresence: (cb) => entry.presence.on(cb),
        onRejoin: (cb) => entry.rejoin.on(cb),
        onClose: (cb) => entry.close.on(cb),
        async leave() {
          if (entry.closed) return;
          try {
            if (state5 === "open") await request({ match_leave: { match_id: entry.matchId } });
          } catch {
          } finally {
            closeMatch(entry, "left");
          }
        }
      };
    }
    function channelHandle(entry) {
      return {
        get id() {
          return entry.id;
        },
        get target() {
          return entry.target;
        },
        get presences() {
          return entry.presences;
        },
        async send(content) {
          const body = typeof content === "string" ? { text: content } : content;
          const env = await request({ channel_message_send: { channel_id: entry.id, content: JSON.stringify(body) } });
          return { messageId: env.channel_message_ack?.message_id ?? "" };
        },
        async history(opts) {
          const params = new URLSearchParams({ limit: String(Math.max(1, Math.min(100, opts?.limit ?? 30))), forward: "false" });
          if (opts?.cursor) params.set("cursor", opts.cursor);
          const body = await rest(
            `/v2/channel/${encodeURIComponent(entry.id)}?${params}`
          );
          return {
            messages: (body.messages ?? []).map(chatMessageFromWire),
            cursor: body.next_cursor ? body.next_cursor : null
          };
        },
        onMessage: (cb) => entry.message.on(cb),
        onPresence: (cb) => entry.presence.on(cb),
        async leave() {
          if (entry.closed) return;
          entry.closed = true;
          channels.delete(entry.id);
          try {
            if (state5 === "open") await request({ channel_leave: { channel_id: entry.id } });
          } catch {
          }
          entry.message.clear();
          entry.presence.clear();
        }
      };
    }
    async function rest(path) {
      const fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
      const token = await options.getToken();
      const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      let timer;
      let response;
      let text2;
      try {
        ({ response, text: text2 } = await Promise.race([
          (async () => {
            const res = await fetchImpl(`${httpBase()}${path}`, {
              headers: { Authorization: `Bearer ${token}` },
              ...controller ? { signal: controller.signal } : {}
            });
            return { response: res, text: await res.text() };
          })(),
          new Promise((_, reject) => {
            timer = timers.setTimeout(() => {
              controller?.abort();
              reject(timeoutError("Realtime REST request", requestTimeoutMs));
            }, requestTimeoutMs);
          })
        ]));
      } finally {
        if (timer !== void 0) timers.clearTimeout(timer);
      }
      if (!response.ok) throw new HubSdkError("rest_failed", text2 || `HTTP ${response.status}`, response.status);
      return text2 ? JSON.parse(text2) : {};
    }
    async function ensureOpen() {
      if (state5 === "open") return;
      if (state5 === "idle" || state5 === "closed") await api.connect();
      else if (connecting) await connecting;
      if (state5 !== "open") throw new HubSdkError("rt_disconnected", "Realtime socket is not open");
    }
    const friends = createFriends((id, body) => api.rpc(id, body));
    const api = {
      get state() {
        return state5;
      },
      get self() {
        return self;
      },
      connect() {
        if (state5 === "open") return Promise.resolve();
        if (connecting) return connecting;
        if (state5 === "reconnecting") {
          return new Promise((resolve, reject) => {
            const off = stateEvents.on((next) => {
              if (next === "open") {
                off();
                resolve();
              } else if (next === "closed") {
                off();
                reject(new HubSdkError("rt_closed", "Realtime socket closed"));
              }
            });
          });
        }
        wanted = true;
        attempt = 0;
        generation += 1;
        const gen = generation;
        let abort;
        const aborted = new Promise((_, reject) => {
          abort = () => reject(superseded());
        });
        abortConnect = abort;
        const attemptPromise = Promise.race([
          Promise.resolve().then(() => establish(false, gen)),
          aborted
        ]).catch((error) => {
          if (!isCurrent(gen)) throw superseded();
          socket = null;
          wanted = false;
          setState("closed", { reason: error instanceof Error ? error.message : String(error) });
          throw error instanceof HubSdkError ? error : new HubSdkError("rt_connect_failed", String(error));
        }).finally(() => {
          if (connecting === attemptPromise) connecting = null;
          if (abortConnect === abort) abortConnect = null;
        });
        connecting = attemptPromise;
        setState("connecting");
        return attemptPromise;
      },
      disconnect() {
        wanted = false;
        generation += 1;
        connecting = null;
        if (abortConnect) {
          const abort = abortConnect;
          abortConnect = null;
          abort();
        }
        if (reconnectTimer) {
          timers.clearTimeout(reconnectTimer);
          reconnectTimer = null;
        }
        const ws = socket;
        socket = null;
        stopHeartbeat();
        rejectPending("rt_closed");
        for (const entry of [...matches.values()]) closeMatch(entry, "left");
        for (const entry of [...channels.values()]) {
          entry.closed = true;
          entry.message.clear();
          entry.presence.clear();
        }
        channels.clear();
        matchmaker.clear();
        if (ws) {
          try {
            ws.close(1e3, "client disconnect");
          } catch {
          }
        }
        setState("closed", { code: 1e3, reason: "client disconnect" });
      },
      onState: (cb) => stateEvents.on(cb),
      async joinMatch(target, metadata) {
        await ensureOpen();
        const body = "matchId" in target ? { match_id: target.matchId } : { token: target.token };
        if (metadata) body.metadata = metadata;
        return joinRequest(body, (env) => {
          const m = env.match ?? {};
          const matchId = m.match_id ?? ("matchId" in target ? target.matchId : "");
          const existing = matches.get(matchId);
          if (existing) closeMatch(existing, "left");
          const me = presenceFromWire(m.self);
          if (me.sessionId) self = me;
          const entry = {
            matchId,
            label: labelFromWire(m.label),
            self: me,
            presences: (m.presences ?? []).map(presenceFromWire).filter((p) => !samePresence(p, me)),
            metadata,
            message: new Emitter(),
            early: [],
            presence: new Emitter(),
            rejoin: new Emitter(),
            close: new Emitter(),
            closed: false,
            queued: [],
            rejoined: false,
            rejoining: false
          };
          matches.set(matchId, entry);
          replayOrphans(matchId);
          if (entry.closed) throw new HubSdkError("match_ended", "The match ended before the join was done");
          return matchHandle(entry);
        });
      },
      async listMatches(query) {
        const params = new URLSearchParams({ authoritative: "true", limit: String(query?.limit ?? 100) });
        if (query?.label !== void 0) params.set("label", query.label);
        if (query?.query !== void 0) params.set("query", query.query);
        if (query?.minSize !== void 0) params.set("min_size", String(query.minSize));
        if (query?.maxSize !== void 0) params.set("max_size", String(query.maxSize));
        const body = await rest(
          `/v2/match?${params}`
        );
        return (body.matches ?? []).map((m) => ({
          matchId: m.match_id ?? "",
          size: typeof m.size === "number" ? m.size : Number(m.size ?? 0),
          label: labelFromWire(m.label),
          authoritative: m.authoritative !== false
        }));
      },
      async joinMatchByQuery(query) {
        const list = await api.listMatches(query);
        const max = query.maxSize;
        const open = list.filter((m) => max === void 0 || m.size < max);
        if (!open.length) return null;
        open.sort((a, b) => query.pick === "fullest" ? b.size - a.size : a.size - b.size);
        return api.joinMatch({ matchId: open[0].matchId });
      },
      async joinViaRpc(rpcId, body, metadata) {
        const placed = await api.rpc(rpcId, body ?? {});
        const matchId = placed.matchId ?? placed.match_id;
        if (!matchId) throw new HubSdkError("match_not_found", `${rpcId} returned no matchId`);
        return api.joinMatch({ matchId }, metadata);
      },
      async addMatchmaker(req) {
        await ensureOpen();
        const env = await request({ matchmaker_add: matchmakerBody(req) });
        const ticket = env.matchmaker_ticket?.ticket ?? "";
        matchmaker.set(ticket, { original: ticket, current: ticket, request: { ...req } });
        return { ticket };
      },
      async removeMatchmaker(ticket) {
        const entry = matchmaker.get(ticket);
        matchmaker.delete(ticket);
        if (state5 !== "open") return;
        await request({ matchmaker_remove: { ticket: entry?.current ?? ticket } });
      },
      onMatchmakerMatched: (cb) => matchedEvents.on(cb),
      async joinChat(target, opts) {
        await ensureOpen();
        const persistence = opts?.persistence ?? true;
        const hidden = opts?.hidden ?? false;
        const env = await request({ channel_join: channelJoinBody(target, persistence, hidden) });
        const c = env.channel ?? {};
        const id = c.id ?? "";
        if (c.self?.session_id) self = presenceFromWire(c.self);
        const existing = channels.get(id);
        if (existing) return channelHandle(existing);
        const entry = {
          id,
          target,
          persistence,
          hidden,
          presences: (c.presences ?? []).map(presenceFromWire),
          message: new Emitter(),
          presence: new Emitter(),
          closed: false
        };
        channels.set(id, entry);
        return channelHandle(entry);
      },
      async rpc(id, body) {
        await ensureOpen();
        const env = await request({ rpc: { id, payload: JSON.stringify(body ?? {}) } });
        const raw = env.rpc?.payload ?? "";
        const parsed = raw ? JSON.parse(raw) : {};
        if (parsed && typeof parsed === "object" && typeof parsed.error === "string") {
          throw new HubSdkError(parsed.error, parsed.message || parsed.error, bodyStatus(parsed), void 0, void 0, void 0, errorDetails(parsed));
        }
        return parsed;
      },
      onNotification: (cb) => notificationEvents.on(cb),
      onError: (cb) => errorEvents.on(cb),
      friends: { ...friends, add: async (target) => void await friends.add(target) }
    };
    return api;
  }

  // packages/hub-sdk/src/realtime/mock.ts
  function wire(p) {
    return presenceToWire(p);
  }
  function mockLabelMatches(label, query) {
    if (!query.trim()) return true;
    let parsed = {};
    try {
      parsed = label ? JSON.parse(label) : {};
    } catch {
      return false;
    }
    for (const term of query.trim().split(/\s+/)) {
      const m = /^([+-]?)label\.([A-Za-z0-9_]+):(.*)$/.exec(term);
      if (!m) continue;
      const [, sign, key, rawValue] = m;
      if (sign !== "+" && sign !== "-") continue;
      const actual = parsed[key];
      let ok;
      const value = rawValue;
      if (value.startsWith("<") || value.startsWith(">")) {
        const n = Number(value.slice(value.startsWith("<=") || value.startsWith(">=") ? 2 : 1));
        const a = Number(actual);
        if (value.startsWith("<=")) ok = a <= n;
        else if (value.startsWith(">=")) ok = a >= n;
        else if (value.startsWith("<")) ok = a < n;
        else ok = a > n;
      } else if (value === "T" || value === "F") {
        ok = actual === (value === "T");
      } else {
        ok = String(actual) === value;
      }
      if (sign === "+" && !ok) return false;
      if (sign === "-" && ok) return false;
    }
    return true;
  }
  function createMockRealtimeServer(options) {
    const now = options?.now ?? (() => Date.now());
    let pending = 0;
    let seq = 0;
    const conns = /* @__PURE__ */ new Set();
    const handlers = /* @__PURE__ */ new Map();
    const matches = /* @__PURE__ */ new Map();
    const relayTokens = /* @__PURE__ */ new Map();
    const rpcs = /* @__PURE__ */ new Map();
    const roomPatterns = [];
    const channels = /* @__PURE__ */ new Map();
    const buckets = /* @__PURE__ */ new Map();
    const lastText = /* @__PURE__ */ new Map();
    const tickets = [];
    let matchedFn = null;
    const usernames = /* @__PURE__ */ new Map();
    function schedule(fn) {
      pending += 1;
      queueMicrotask(() => {
        try {
          fn();
        } finally {
          pending -= 1;
        }
      });
    }
    function push(conn, env) {
      const text2 = JSON.stringify(env);
      pending += 1;
      setTimeout(() => {
        try {
          if (conn.open && conn.ws.readyState === 1) conn.ws.onmessage?.({ data: text2 });
        } finally {
          pending -= 1;
        }
      }, 0);
    }
    function errorReply(conn, cid, code, message) {
      push(conn, { cid, error: { code, message } });
    }
    function dispatcherFor(match) {
      return {
        broadcast(opCode, data, to, sender) {
          const bytes = encodePayload(data);
          const targets = to ? [...match.members.values()].filter((c) => to.some((p) => p.sessionId === c.presence.sessionId)) : [...match.members.values()];
          const body = { match_id: match.id, op_code: String(opCode), data: bytesToBase64(bytes), reliable: true };
          if (sender) body.presence = wire(sender);
          for (const c of targets) push(c, { match_data: body });
        },
        kick(presences) {
          for (const p of presences) {
            const c = match.members.get(p.sessionId);
            if (!c) continue;
            push(c, { match_presence_event: { match_id: match.id, leaves: [wire(c.presence)] } });
            removeFromMatch(match, c);
          }
        },
        setLabel(label) {
          match.label = label;
        },
        end() {
          if (match.ended) return;
          match.ended = true;
          for (const c of match.members.values()) {
            push(c, { match_ended: { match_id: match.id } });
            c.matches.delete(match.id);
          }
          match.members.clear();
          matches.delete(match.id);
        }
      };
    }
    function removeFromMatch(match, conn) {
      if (!match.members.delete(conn.presence.sessionId)) return;
      conn.matches.delete(match.id);
      for (const other of match.members.values()) {
        push(other, { match_presence_event: { match_id: match.id, leaves: [wire(conn.presence)] } });
      }
      if (match.handler?.leave) match.handler.leave(match.state, [conn.presence], dispatcherFor(match));
    }
    function newMatch(name, params) {
      seq += 1;
      const id = `mock-${seq}.mock`;
      const handler = name ? handlers.get(name) ?? null : null;
      if (name && !handler) throw new HubSdkError("match_not_found", `No mock match handler "${name}"`);
      const init = handler ? handler.init(params) : { state: null, label: void 0 };
      const match = {
        id,
        name,
        handler,
        state: init.state,
        label: init.label ?? null,
        members: /* @__PURE__ */ new Map(),
        queue: [],
        tick: 0,
        ended: false
      };
      matches.set(id, match);
      return match;
    }
    function joinMatch(conn, cid, body) {
      let matchId = typeof body.match_id === "string" ? body.match_id : "";
      if (!matchId && typeof body.token === "string") matchId = relayTokens.get(body.token) ?? "";
      const match = matches.get(matchId);
      if (!match || match.ended) {
        errorReply(conn, cid, 4, "Match not found");
        return;
      }
      const metadata = body.metadata && typeof body.metadata === "object" ? body.metadata : {};
      if (match.handler?.joinAttempt) {
        const verdict = match.handler.joinAttempt(match.state, conn.presence, metadata);
        if (!verdict.accept) {
          errorReply(conn, cid, 5, verdict.reason ?? "rejected");
          return;
        }
      }
      const others = [...match.members.values()].map((c) => wire(c.presence));
      match.members.set(conn.presence.sessionId, conn);
      conn.matches.add(match.id);
      push(conn, {
        cid,
        match: {
          match_id: match.id,
          authoritative: !!match.handler,
          label: match.label ?? void 0,
          size: match.members.size,
          presences: others,
          self: wire(conn.presence)
        }
      });
      for (const other of match.members.values()) {
        if (other === conn) continue;
        push(other, { match_presence_event: { match_id: match.id, joins: [wire(conn.presence)] } });
      }
      if (match.handler?.join) match.handler.join(match.state, [conn.presence], dispatcherFor(match));
    }
    function dataSend(conn, body) {
      const match = matches.get(String(body.match_id ?? ""));
      if (!match || !match.members.has(conn.presence.sessionId)) return;
      const opCode = Number(body.op_code ?? 0);
      const bytes = typeof body.data === "string" ? base64ToBytes(body.data) : new Uint8Array(0);
      if (match.handler) {
        match.queue.push({ sender: conn.presence, opCode, data: bytes });
        return;
      }
      const to = Array.isArray(body.presences) ? body.presences : null;
      for (const other of match.members.values()) {
        if (other === conn) continue;
        if (to && !to.some((p) => p.session_id === other.presence.sessionId)) continue;
        push(other, {
          match_data: { match_id: match.id, presence: wire(conn.presence), op_code: String(opCode), data: body.data ?? "", reliable: body.reliable !== false }
        });
      }
    }
    function tryMatchmake() {
      const groups = /* @__PURE__ */ new Map();
      for (const t of tickets) {
        const game = t.request.stringProperties?.game ?? "";
        const list = groups.get(game) ?? [];
        list.push(t);
        groups.set(game, list);
      }
      for (const list of groups.values()) {
        const need = list[0].request.minCount;
        const picked = [];
        for (const t of list) {
          if (picked.some((p) => p.conn.presence.userId === t.conn.presence.userId)) continue;
          picked.push(t);
          if (picked.length >= need) break;
        }
        if (picked.length < need) continue;
        for (const p of picked) tickets.splice(tickets.indexOf(p), 1);
        const entries = picked.map((p) => ({ ticket: p.ticket, presence: p.conn.presence, request: p.request }));
        const chosen = matchedFn ? matchedFn(entries) : null;
        let matchId = null;
        let token = null;
        if (typeof chosen === "string" && chosen) {
          matchId = chosen;
        } else {
          const relay = newMatch(null, {});
          seq += 1;
          token = `mock-token-${seq}`;
          relayTokens.set(token, relay.id);
        }
        const users = picked.map((p) => ({
          presence: wire(p.conn.presence),
          string_properties: p.request.stringProperties ?? {},
          numeric_properties: p.request.numericProperties ?? {}
        }));
        picked.forEach((p, i) => {
          const body = { ticket: p.ticket, users, self: users[i] };
          if (matchId) body.match_id = matchId;
          if (token) body.token = token;
          push(p.conn, { matchmaker_matched: body });
        });
      }
    }
    function channelIdFor(target, type) {
      return type === 3 ? `3.${target}..` : `2...${target}`;
    }
    function joinChannel(conn, cid, body) {
      const target = String(body.target ?? "");
      const type = Number(body.type ?? 1);
      if (type === 1 && roomPatterns.length && !roomPatterns.some((p) => p.test(target))) {
        errorReply(conn, cid, 0, "Error: room_not_allowed at mockChannelJoin (mock)");
        return;
      }
      if (type === 2) {
        errorReply(conn, cid, 0, "Error: not_allowed at mockChannelJoin (mock)");
        return;
      }
      const id = channelIdFor(target, type);
      const channel = channels.get(id) ?? { id, members: /* @__PURE__ */ new Map(), history: [] };
      channels.set(id, channel);
      const others = [...channel.members.values()].filter((c) => c !== conn).map((c) => wire(c.presence));
      channel.members.set(conn.presence.sessionId, conn);
      conn.channels.add(id);
      push(conn, { cid, channel: { id, presences: others, self: wire(conn.presence) } });
      for (const other of channel.members.values()) {
        if (other !== conn) push(other, { channel_presence_event: { channel_id: id, joins: [wire(conn.presence)] } });
      }
    }
    function leaveChannel(conn, id) {
      const channel = channels.get(id);
      conn.channels.delete(id);
      if (!channel || !channel.members.delete(conn.presence.sessionId)) return;
      for (const other of channel.members.values()) {
        push(other, { channel_presence_event: { channel_id: id, leaves: [wire(conn.presence)] } });
      }
    }
    function sendChat(conn, cid, body) {
      const channel = channels.get(String(body.channel_id ?? ""));
      if (!channel || !channel.members.has(conn.presence.sessionId)) {
        errorReply(conn, cid, 3, "Error: channel_not_joined at mock");
        return;
      }
      const checked = validateChatContent(String(body.content ?? ""));
      if (!checked.ok) {
        errorReply(conn, cid, 0, `Error: ${checked.code} at mockChannelMessageSend (mock)`);
        return;
      }
      const at = now();
      const userId = conn.presence.userId;
      const bucket = takeChatToken(buckets.get(userId) ?? null, at, CHAT_RATE.refillMs);
      if (!bucket.allowed) {
        buckets.set(userId, bucket.state);
        errorReply(conn, cid, 0, "Error: chat_rate_limited at mockChannelMessageSend (mock)");
        return;
      }
      const last = lastText.get(userId);
      if (last && last.text === checked.content.text && at - last.at < CHAT_RATE.duplicateWindowMs) {
        errorReply(conn, cid, 0, "Error: chat_duplicate at mockChannelMessageSend (mock)");
        return;
      }
      buckets.set(userId, bucket.state);
      lastText.set(userId, { text: checked.content.text, at });
      seq += 1;
      const message = {
        channel_id: channel.id,
        message_id: `msg-${seq}`,
        sender_id: userId,
        username: conn.presence.username,
        content: JSON.stringify(checked.content),
        create_time: new Date(at).toISOString(),
        persistent: true
      };
      channel.history.push(message);
      push(conn, { cid, channel_message_ack: { channel_id: channel.id, message_id: message.message_id } });
      for (const member of channel.members.values()) push(member, { channel_message: message });
    }
    function callRpc(conn, cid, body) {
      const id = String(body.id ?? "");
      const fallback = options?.rpc;
      const fn = rpcs.get(id) ?? (fallback && ((ctx, input2) => fallback(ctx, id, input2)));
      if (!fn) {
        errorReply(conn, cid, 6, `RPC function not found: ${id}`);
        return;
      }
      let input = {};
      try {
        input = typeof body.payload === "string" && body.payload ? JSON.parse(body.payload) : {};
      } catch {
        errorReply(conn, cid, 3, "Error: bad_json at mockRpc (mock)");
        return;
      }
      try {
        const result = fn({ userId: conn.presence.userId }, input);
        push(conn, { cid, rpc: { id, payload: typeof result === "string" ? result : JSON.stringify(result ?? {}) } });
      } catch (error) {
        if (error instanceof HubSdkError && error.status === 404) {
          errorReply(conn, cid, 6, `RPC function not found: ${id}`);
          return;
        }
        const message = error instanceof HubSdkError ? error.code : error instanceof Error ? error.message : String(error);
        errorReply(conn, cid, 7, `Error: ${message} at mockRpc (mock)`);
      }
    }
    function onClientMessage(conn, raw) {
      let env;
      try {
        env = JSON.parse(raw);
      } catch {
        return;
      }
      const cid = env.cid;
      const get = (key) => env[key] && typeof env[key] === "object" ? env[key] : null;
      let body;
      if (body = get("match_join")) return joinMatch(conn, cid, body);
      if (body = get("match_leave")) {
        const match = matches.get(String(body.match_id ?? ""));
        if (match) removeFromMatch(match, conn);
        push(conn, { cid });
        return;
      }
      if (body = get("match_data_send")) return dataSend(conn, body);
      if (body = get("matchmaker_add")) {
        seq += 1;
        const ticket = `mock-ticket-${seq}`;
        const request = {
          query: String(body.query ?? ""),
          minCount: Number(body.min_count ?? 2),
          maxCount: Number(body.max_count ?? 2),
          stringProperties: body.string_properties ?? {},
          numericProperties: body.numeric_properties ?? {}
        };
        if (body.count_multiple) request.countMultiple = Number(body.count_multiple);
        tickets.push({ ticket, conn, request });
        push(conn, { cid, matchmaker_ticket: { ticket } });
        tryMatchmake();
        return;
      }
      if (body = get("matchmaker_remove")) {
        const i = tickets.findIndex((t) => t.ticket === body.ticket && t.conn === conn);
        if (i >= 0) tickets.splice(i, 1);
        push(conn, { cid });
        return;
      }
      if (body = get("channel_join")) return joinChannel(conn, cid, body);
      if (body = get("channel_leave")) {
        leaveChannel(conn, String(body.channel_id ?? ""));
        push(conn, { cid });
        return;
      }
      if (body = get("channel_message_send")) return sendChat(conn, cid, body);
      if (get("channel_message_update") || get("channel_message_remove")) {
        errorReply(conn, cid, 0, "Error: chat_readonly at mock");
        return;
      }
      if (body = get("rpc")) return callRpc(conn, cid, body);
      if (get("ping")) {
        push(conn, { cid, pong: {} });
        return;
      }
      if (cid) errorReply(conn, cid, 1, "Unrecognized payload");
    }
    function cleanup(conn) {
      conn.open = false;
      conns.delete(conn);
      for (const id of [...conn.matches]) {
        const match = matches.get(id);
        if (match) removeFromMatch(match, conn);
      }
      for (const id of [...conn.channels]) leaveChannel(conn, id);
      for (let i = tickets.length - 1; i >= 0; i -= 1) if (tickets[i].conn === conn) tickets.splice(i, 1);
    }
    class FakeSocket {
      readyState = 0;
      onopen = null;
      onclose = null;
      onmessage = null;
      onerror = null;
      conn = null;
      constructor(url) {
        const token = new URL(url).searchParams.get("token") ?? "";
        const userId = token.startsWith("mock:") ? token.slice(5) : "";
        schedule(() => {
          if (!userId || this.readyState !== 0) {
            this.readyState = 3;
            this.onerror?.({});
            this.onclose?.({ code: 4001, reason: "unauthorized" });
            return;
          }
          seq += 1;
          this.conn = {
            ws: this,
            presence: { userId, sessionId: `sess-${seq}`, username: usernames.get(userId) ?? userId },
            matches: /* @__PURE__ */ new Set(),
            channels: /* @__PURE__ */ new Set(),
            open: true
          };
          conns.add(this.conn);
          this.readyState = 1;
          this.onopen?.({});
        });
      }
      send(data) {
        if (this.readyState !== 1 || !this.conn) throw new Error("InvalidStateError");
        const conn = this.conn;
        schedule(() => {
          if (conn.open) onClientMessage(conn, data);
        });
      }
      close(code = 1e3, reason = "") {
        if (this.readyState === 3) return;
        this.readyState = 3;
        if (this.conn) cleanup(this.conn);
        schedule(() => this.onclose?.({ code, reason }));
      }
      /** Server-side drop. */
      drop() {
        if (this.readyState === 3) return;
        this.readyState = 3;
        if (this.conn) cleanup(this.conn);
        schedule(() => this.onclose?.({ code: 1006, reason: "mock drop" }));
      }
    }
    async function mockFetch(input) {
      const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
      if (url.pathname === "/v2/match") {
        const min = url.searchParams.get("min_size");
        const max = url.searchParams.get("max_size");
        const query = url.searchParams.get("query") ?? "";
        const label = url.searchParams.get("label");
        const limit = Number(url.searchParams.get("limit") ?? 100);
        const list = [...matches.values()].filter((m) => m.handler && !m.ended).filter((m) => (min === null || m.members.size >= Number(min)) && (max === null || m.members.size <= Number(max))).filter((m) => (label === null || m.label === label) && mockLabelMatches(m.label, query)).slice(0, limit).map((m) => ({ match_id: m.id, authoritative: true, label: m.label ?? void 0, size: m.members.size }));
        return new Response(JSON.stringify({ matches: list }), { status: 200 });
      }
      if (url.pathname.startsWith("/v2/channel/")) {
        const id = decodeURIComponent(url.pathname.slice("/v2/channel/".length));
        const channel = channels.get(id);
        const limit = Number(url.searchParams.get("limit") ?? 30);
        const offset = Number(url.searchParams.get("cursor") ?? 0) || 0;
        const newestFirst = [...channel?.history ?? []].reverse();
        const page = newestFirst.slice(offset, offset + limit);
        const next = offset + limit < newestFirst.length ? String(offset + limit) : "";
        return new Response(JSON.stringify({ messages: page, next_cursor: next }), { status: 200 });
      }
      return new Response("not found", { status: 404 });
    }
    return {
      connect(user) {
        usernames.set(user.userId, user.username ?? user.userId);
        const client = createRealtime({
          serverUrl: "http://mock.realtime",
          getToken: () => `mock:${user.userId}`,
          WebSocketImpl: FakeSocket,
          fetchImpl: mockFetch,
          reconnect: { baseDelayMs: 0, maxDelayMs: 0 },
          requestTimeoutMs: 5e3
        });
        return client;
      },
      registerMatch(name, handler) {
        handlers.set(name, handler);
      },
      createMatch(name, params) {
        return newMatch(name ?? null, params ?? {}).id;
      },
      onMatchmakerMatched(fn) {
        matchedFn = fn;
      },
      registerRpc(id, fn) {
        rpcs.set(id, fn);
      },
      notify(userId, { code, subject, content }) {
        seq += 1;
        const notification = { id: `note-${seq}`, code, subject, content: JSON.stringify(content ?? {}), create_time: new Date(now()).toISOString(), persistent: false };
        for (const conn of conns) if (conn.presence.userId === userId) push(conn, { notifications: { notifications: [notification] } });
      },
      allowRooms(pattern) {
        roomPatterns.push(pattern);
      },
      tick(count = 1) {
        for (let i = 0; i < count; i += 1) {
          for (const match of [...matches.values()]) {
            if (!match.handler || match.ended) continue;
            match.tick += 1;
            const batch = match.queue.splice(0);
            match.handler.loop?.(match.state, batch, dispatcherFor(match), match.tick);
          }
        }
      },
      async flush() {
        let idle = 0;
        for (let i = 0; i < 200 && idle < 3; i += 1) {
          await new Promise((resolve) => setTimeout(resolve, 0));
          idle = pending === 0 ? idle + 1 : 0;
        }
      },
      drop(userId) {
        for (const conn of [...conns]) {
          if (conn.presence.userId === userId) conn.ws.drop();
        }
      },
      matchesByLabel(query) {
        return [...matches.values()].filter((m) => !m.ended && (!query || query(m.label))).map((m) => ({ matchId: m.id, size: m.members.size, label: m.label, authoritative: !!m.handler }));
      }
    };
  }

  // packages/hub-sdk/src/features.ts
  var HUB_FEATURES = ["identity.v1", "import.v1", "items.v1", "rewards.v1", "friends.v1", "party.v1", "ghosts.v1"];

  // packages/hub-sdk/src/social.ts
  var BEAT_MS = 45e3;
  var PARTY_CHANGED = 1101;
  var PARTY_INVITE = 1102;
  var PARTY_TRAVEL = 1103;
  var FRIENDS_CHANGED = [1104, -1, -2, -3, -9];
  var realTimers = {
    now: () => Date.now(),
    set: (run, ms) => setTimeout(run, ms),
    clear: (timer) => clearTimeout(timer)
  };
  function codeOf(error) {
    const code = error?.code;
    const plain = typeof code === "string" ? code.replace(/^match_rejected:/, "") : "";
    return /^[a-z0-9_]{1,40}$/.test(plain) ? plain : "failed";
  }
  var isOver = (error) => ["session_closed", "unauthorized", "no_session"].includes(codeOf(error));
  function listeners() {
    const all = /* @__PURE__ */ new Set();
    return {
      on(listener) {
        all.add(listener);
        return () => {
          all.delete(listener);
        };
      },
      tell(value) {
        for (const listener of [...all]) {
          try {
            listener(value);
          } catch (error) {
            console.warn("hub-sdk: a social listener failed", error);
          }
        }
      }
    };
  }
  function readInvite(content) {
    const { inviteId, partyId, from, name, size, expiresAt } = content ?? {};
    if (typeof inviteId !== "string" || typeof partyId !== "string" || typeof from !== "string") return null;
    if (typeof size !== "number" || typeof expiresAt !== "number") return null;
    return { inviteId, partyId, from: { userId: from, name: typeof name === "string" ? name : "" }, size, expiresAt };
  }
  var listsParties = /* @__PURE__ */ new WeakMap();
  function createSocial(options) {
    const timers = options.timers ?? realTimers;
    const partyChanged = listeners();
    const invited = listeners();
    const inviteGone = listeners();
    const friendsChanged = listeners();
    const met = /* @__PURE__ */ new Set();
    async function listed2(feature) {
      if (!options.supports || met.has(feature)) return true;
      if (!await options.supports(feature)) return met.has(feature);
      met.add(feature);
      return true;
    }
    async function ask(id, body) {
      try {
        return await options.rpc(id, body);
      } catch (error) {
        throw asUnsupported(error);
      }
    }
    async function call(feature, id, body) {
      if (!await listed2(feature)) throw missing(feature);
      const answer = await ask(id, body);
      met.add(feature);
      return answer;
    }
    let current = null;
    let asked = 0;
    let taken = 0;
    function take(party, request) {
      if (party && current?.partyId === party.partyId) {
        if (party.rev < current.rev) return;
      } else if (request < taken) {
        if (party || current) void readSoon();
        return;
      }
      taken = Math.max(taken, request);
      if (JSON.stringify(party) === JSON.stringify(current)) return;
      current = party;
      partyChanged.tell(party);
    }
    async function askParty(id, body) {
      const request = ++asked;
      const answer = await call("party.v1", id, body);
      const party = answer.party ?? null;
      take(party, request);
      return { ...answer, party };
    }
    const set = async (body) => {
      await askParty("party.set", body);
    };
    const seen = /* @__PURE__ */ new Set();
    const open = /* @__PURE__ */ new Set();
    function noteInvite(invite, tell) {
      if (seen.has(invite.inviteId)) return;
      seen.add(invite.inviteId);
      open.add(invite.inviteId);
      if (tell) invited.tell(invite);
    }
    function dropInvite(inviteId) {
      if (open.delete(inviteId)) inviteGone.tell(inviteId);
    }
    async function read(tellInvites) {
      const before = [...open];
      const { party, invites = [] } = await askParty("party.get", {});
      for (const id of before) if (!invites.some((invite) => invite.inviteId === id)) dropInvite(id);
      for (const invite of invites) noteInvite(invite, tellInvites);
      return { party, invites };
    }
    let reading = false;
    let readAgain = false;
    async function readSoon() {
      readAgain = true;
      if (reading) return;
      reading = true;
      while (readAgain) {
        readAgain = false;
        await read(true).catch(() => void 0);
      }
      reading = false;
    }
    function hear({ code, content }) {
      if (FRIENDS_CHANGED.includes(code)) friendsChanged.tell();
      else if (code === PARTY_TRAVEL) void readSoon();
      else if (code === PARTY_CHANGED) {
        const { partyId, rev } = content ?? {};
        if (current?.partyId !== partyId || typeof rev !== "number" || rev > current.rev) void readSoon();
      } else if (code === PARTY_INVITE) {
        const invite = readInvite(content);
        if (invite) noteInvite(invite, true);
        else void readSoon();
      }
    }
    let deafen = null;
    function listen() {
      deafen ??= options.realtime?.onNotification(hear) ?? null;
    }
    listen();
    let shard;
    let every = BEAT_MS;
    let requests = null;
    let run = 0;
    let runs = 0;
    let timer = null;
    let nextAt = 0;
    let unlisted = false;
    async function beat() {
      const mine = run;
      const had = met.has("friends.v1");
      if (timer !== null) timers.clear(timer);
      timer = null;
      nextAt = timers.now() + every;
      const request = ++asked;
      try {
        const answer = await call("friends.v1", "social.beat", shard === void 0 ? {} : { shard });
        if (run !== mine) return;
        if (typeof answer.nextMs === "number" && answer.nextMs >= 1e3) every = answer.nextMs;
        take(answer.party ?? null, request);
        if ((answer.invites ?? 0) !== open.size) void readSoon();
        const before = requests ?? 0;
        requests = answer.requests ?? 0;
        if (requests !== before) friendsChanged.tell();
      } catch (error) {
        if (run !== mine) return;
        unlisted = isMissing(error) && !had;
        if (isOver(error) || unlisted) return halt();
      }
      if (run !== mine) return;
      nextAt = timers.now() + every;
      timer = timers.set(() => void beat(), every);
      timer?.unref?.();
    }
    function begin() {
      unlisted = false;
      if (!run && typeof document !== "undefined") document.addEventListener("visibilitychange", onVisible);
      run = ++runs;
      void beat();
    }
    function onVisible() {
      if (!run || document.visibilityState !== "visible" || timers.now() < nextAt) return;
      run = ++runs;
      void beat();
    }
    function halt() {
      if (!run) return;
      run = 0;
      if (timer !== null) timers.clear(timer);
      timer = null;
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisible);
    }
    const rest = createFriends((id, body) => call("friends.v1", id, body));
    const changing = async (change) => {
      const answer = await change;
      friendsChanged.tell();
      return answer;
    };
    const social = {
      friends: {
        list: (state5) => rest.list(state5),
        add: (target) => changing(rest.add(target)),
        remove: (userId) => changing(rest.remove(userId)),
        unblock: (userId) => changing(rest.unblock(userId)),
        async block(userId) {
          await changing(rest.block(userId));
          if (current) await readSoon();
        }
      },
      party: {
        get current() {
          return current;
        },
        get: async () => (await read(true)).party,
        invites: async () => (await read(false)).invites,
        async invite(userId) {
          await call("party.v1", "party.invite", { userId });
          if (!current) await readSoon();
        },
        async respond(inviteId, accept) {
          try {
            const { party } = await askParty("party.respond", { inviteId, accept });
            dropInvite(inviteId);
            return party;
          } catch (error) {
            if (codeOf(error) === "invite_invalid") {
              dropInvite(inviteId);
              void readSoon();
            }
            throw error;
          }
        },
        join: async (friendId) => (await askParty("party.join", { friendId })).party,
        async leave() {
          const request = ++asked;
          await call("party.v1", "party.leave", {});
          take(null, request);
        },
        kick: (userId) => set({ kick: userId }),
        lead: (userId) => set({ leader: userId }),
        setOpen: (open2) => set({ open: open2 }),
        travel: async (game, opts) => (await askParty("party.travel", { game, ...opts })).party,
        async cancelTravel() {
          await askParty("party.travel", { cancel: true });
        },
        async stay(travelId) {
          await call("party.v1", "party.stay", { travelId });
          await readSoon();
        }
      },
      prefs: () => call("friends.v1", "social.prefs", {}),
      setPrefs: (patch) => call("friends.v1", "social.prefs", { set: patch }),
      async report(input) {
        await call("friends.v1", "social.report", input);
      },
      async arrival(versions) {
        try {
          const answer = await ask("party.arrival", versions ? { versions } : {});
          met.add("party.v1").add("friends.v1");
          if (unlisted) begin();
          return answer.arrival ?? null;
        } catch (error) {
          if (isMissing(error) || codeOf(error) === "unsupported" && !await listed2("party.v1")) return null;
          throw error;
        }
      },
      async arrived(travelId, result) {
        await call("party.v1", "party.arrived", { travelId, ...result });
      },
      start(opts) {
        shard = opts?.shard;
        listen();
        begin();
      },
      stop() {
        halt();
        unlisted = false;
        deafen?.();
        deafen = null;
      },
      onParty: partyChanged.on,
      onInvite: invited.on,
      onInviteGone: inviteGone.on,
      onFriends: (cb) => friendsChanged.on(() => cb())
    };
    listsParties.set(social, () => listed2("party.v1"));
    return social;
  }

  // packages/hub-sdk/src/storage.ts
  function memoryKeyValue() {
    const map = /* @__PURE__ */ new Map();
    return {
      getItem: (key) => map.has(key) ? map.get(key) : null,
      setItem: (key, value) => {
        map.set(key, value);
      },
      removeItem: (key) => {
        map.delete(key);
      }
    };
  }

  // packages/hub-sdk/src/registry.gen.ts
  var GAME_IDS = [
    "hpos10i",
    "nobu",
    "peoples-bitcoin",
    "sproto",
    "sproto-fighter",
    "sproto-arcade",
    "sproto-coop-battle",
    "sproto-open-world",
    "sproto-racer"
  ];
  var GAME_RELICS = {
    "hpos10i": "hpos10i_core",
    "nobu": "cones_tip",
    "peoples-bitcoin": "genesis_shard",
    "sproto": "tinubu_crown",
    "sproto-fighter": "tidebreaker_belt",
    "sproto-arcade": "breakwater_coin",
    "sproto-coop-battle": "marina_anchor"
  };
  var BoardId = {
    Hpos10iActTime: "hpos10i_act_time",
    NobuTrialTime: "nobu_trial_time",
    PbTotalXp: "pb_total_xp",
    SprotoWins: "sproto_wins",
    Meta: "meta"
  };

  // packages/hub-sdk/src/types.ts
  var RELIC_IDS = [
    "hpos10i_core",
    "genesis_shard",
    "cones_tip",
    "tinubu_crown",
    "tidebreaker_belt",
    "breakwater_coin",
    "marina_anchor",
    "dragon_scale"
  ];
  var RELIC_BY_GAME = GAME_RELICS;
  var BoardId2 = BoardId;
  var BOARD_IDS = Object.values(BoardId2);
  var TICKETS_PER_VERSE = 10;
  var VERSE_DAILY_CAP = 50;
  var MOCK_TICKET_EARN_CAP = 1e3;
  var SAVE_MAX_BYTES = 16384;
  var HPOS_ACT_TIME = { zone: "z1_retro_rush_hills", act: 1, least: 23, most: 1800 };
  var NOBU_TRIAL_FLOOR_MS = {
    "1": 15e3,
    "2": 15e3,
    "3": 12e3,
    "1v2": 25700,
    "2v2": 26e3,
    "3v2": 20600,
    "4": 24e3,
    "6": 3e4,
    "5": 21e3
  };
  var NOBU_TRIAL_CEIL_MS = 18e5;
  function isGameId(value) {
    return GAME_IDS.includes(value);
  }
  function canonicalGameId(value) {
    return isGameId(value) ? value : null;
  }
  function isRelicId(value) {
    return RELIC_IDS.includes(value);
  }
  function isBoardId(value) {
    return BOARD_IDS.includes(value);
  }

  // packages/hub-sdk/src/ticket.ts
  function bytesToBase64Url(bytes) {
    let binary = "";
    for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i] ?? 0);
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }

  // packages/hub-sdk/src/earnRules.ts
  var MOCK_EARN_RULES = {
    hpos10i: { level_end: 20 },
    nobu: { level_end: 20 },
    sproto: { win: 0, duel_win: 0 },
    "sproto-fighter": { fighter_win: 0 },
    "sproto-arcade": { arcade_clear: 20 }
  };
  var SERVER_ONLY_GAME = "peoples-bitcoin";
  var MOCK_SESSION_CAP = 200;

  // packages/hub-sdk/src/events.ts
  var HubEvent = {
    Ready: "ready",
    GameBeaten: "game_beaten",
    Hpos10iLevelComplete: "hpos10i.level_complete",
    Hpos10iBossDefeated: "hpos10i.boss_defeated",
    PbQuestComplete: "pb.quest_complete",
    NobuBossDefeated: "nobu.boss_defeated",
    SprotoBossDefeated: "sproto.boss_defeated",
    FighterStoryLevelComplete: "fighter.story_level_complete",
    ArcadeBossDefeated: "arcade.boss_defeated",
    CoopStageClear: "coop.stage_clear"
  };
  function record(data) {
    return data;
  }
  function relicForEvent(game, eventId, data) {
    const payload = record(data);
    const own = RELIC_BY_GAME[game];
    if (eventId === HubEvent.Ready || eventId === HubEvent.GameBeaten) return void 0;
    if (eventId === HubEvent.Hpos10iLevelComplete && game === "hpos10i") {
      if (payload.zone === "z1_retro_rush_hills" && payload.act === 1) return own;
      return void 0;
    }
    if (eventId === HubEvent.PbQuestComplete && game === SERVER_ONLY_GAME) {
      if (payload.questId === "quest_tutorial") return own;
      return void 0;
    }
    if (eventId === HubEvent.NobuBossDefeated && game === "nobu") {
      if (payload.boss === "cone") return own;
      return void 0;
    }
    if (eventId === HubEvent.SprotoBossDefeated && game === "sproto") {
      if (payload.boss === "tinubu") return own;
      return void 0;
    }
    if (eventId === HubEvent.FighterStoryLevelComplete && game === "sproto-fighter") {
      if (payload.world === 1) return own;
      return void 0;
    }
    if (eventId === HubEvent.ArcadeBossDefeated && game === "sproto-arcade") {
      if (payload.boss === "bront") return own;
      return void 0;
    }
    if (eventId === HubEvent.CoopStageClear && game === "sproto-coop-battle") {
      if (payload.stage === 1) return own;
      return void 0;
    }
    return void 0;
  }

  // packages/hub-sdk/src/save.ts
  var EMPTY_SAVE = Object.freeze({ data: null, updatedAt: 0 });
  function encodeSave(data) {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new HubSdkError("bad_save", "A save must be a JSON object");
    }
    let text2;
    try {
      text2 = JSON.stringify(data);
    } catch {
      throw new HubSdkError("bad_save", "A save must be JSON");
    }
    if (new TextEncoder().encode(text2).length > SAVE_MAX_BYTES) {
      throw new HubSdkError("save_too_large", `A save is at most ${SAVE_MAX_BYTES} bytes`);
    }
    return text2;
  }

  // packages/hub-sdk/src/inventory.ts
  var GOALS = {
    "hpos10i.emeralds_complete": { data: { count: 8, godMode: false }, itemId: "hpos_speed_trail" },
    "nobu.kennel_complete": { data: { all: true }, itemId: "pet_kennel_pup" },
    "sproto.gauntlet_complete": { data: { complete: true, godMode: false }, itemId: "duel_warlock_robe" },
    "openworld.boss_defeated": { data: { boss: "scrapjaw", godMode: false }, itemId: "pet_scrapjaw" },
    "arcade.campaign_complete": { data: { complete: true }, itemId: "arc_the_remote" }
  };
  var ITEM_TEXT = Object.freeze({
    worn: "Worn",
    owned: "Owned",
    locked: "Locked",
    loading: "Loading your items…",
    failed: "Your items could not be loaded."
  });

  // packages/hub-sdk/src/mock/items.gen.ts
  var CATALOG_VERSION = "25e681400e817a9e";
  var SLOTS = { "hub": ["title", "trail", "outfit", "held"], "hpos10i": ["feet", "pet"], "nobu": ["raft", "trail"], "sproto": ["staff_look", "bolt"], "sproto-fighter": ["nameplate"], "sproto-arcade": ["vehicle", "pet"], "sproto-coop-battle": ["weapon", "outfit", "pet"], "sproto-open-world": ["trail", "outfit", "pet"], "sproto-racer": ["trail", "passenger", "decal"] };
  var TARGET_NAMES = { "hub": "the plaza", "hpos10i": "HPOS10I", "nobu": "NOBU: Saviour Dog", "sproto": "Sproto Duel", "sproto-fighter": "Sproto Fighter", "sproto-arcade": "Sproto Arcade", "sproto-coop-battle": "Sproto Coop Battle", "sproto-open-world": "Sproto Open World", "sproto-racer": "Sproto Racer" };
  var STARTERS = ["pet_starter", "pet_gorilla", "pet_condor", "duel_staff_sproto"];
  var FROM_RELIC = {
    hpos10i_core: ["nobu_clown_collar", "pb_summon_speed_sproto", "duel_staff_momentum", "pet_speed_sproto", "pet_runner"],
    genesis_shard: ["hpos_skin_golden_sproto", "nobu_golden_collar", "duel_staff_moonward", "pet_president"],
    cones_tip: ["hpos_skin_nobu", "pb_summon_nobu", "duel_staff_nobu", "pet_nobu"],
    tinubu_crown: ["pb_summon_duelist_sproto", "nobu_wizard_hat", "hpos_cape_duelist", "pet_duelist_sproto", "duel_staff_fighter", "pet_wizard"],
    tidebreaker_belt: ["duel_staff_fighters_might", "nobu_champions_crown", "pb_summon_champion_sproto", "hpos_skin_tidebreaker", "pet_fighter"],
    breakwater_coin: ["duel_staff_alien_ray", "pet_mecha", "nobu_wizard_hat_2", "hpos_skin_nobu"],
    dragon_scale: ["duel_staff_shooter", "pet_soldier"]
  };
  var CATALOG = [
    { "id": "hpos10i_core", "name": "HPOS10I Core", "type": "relic", "sourceGame": "hpos10i", "howTo": "Clear Retro Rush Hills, act 1.", "art": {}, "uses": {}, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 100, "signedInOnly": false },
    { "id": "genesis_shard", "name": "Genesis Block Shard", "type": "relic", "sourceGame": SERVER_ONLY_GAME, "howTo": "Finish the tutorial quest.", "art": {}, "uses": {}, "maxQty": 1, "accountBound": true, "mature": true, "status": "live", "sort": 110, "signedInOnly": false },
    { "id": "cones_tip", "name": "Cone's Tip", "type": "relic", "sourceGame": "nobu", "howTo": "Defeat Cone.", "art": {}, "uses": {}, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 120, "signedInOnly": false },
    { "id": "tinubu_crown", "name": "Archmage's Crown", "type": "relic", "sourceGame": "sproto", "howTo": "Beat the last boss of the Boss Gauntlet.", "art": {}, "uses": {}, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 130, "signedInOnly": false },
    { "id": "tidebreaker_belt", "name": "Tidebreaker Belt", "type": "relic", "sourceGame": "sproto-fighter", "howTo": "Win the first Story fight.", "art": {}, "uses": {}, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 140, "signedInOnly": false },
    { "id": "breakwater_coin", "name": "Breakwater Coin", "type": "relic", "sourceGame": "sproto-arcade", "howTo": "Beat the first story boss at Tidebreak Marina.", "art": {}, "uses": {}, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 150, "signedInOnly": false },
    { "id": "marina_anchor", "name": "Marina Anchor", "type": "relic", "sourceGame": "sproto-coop-battle", "howTo": "Clear stage 1, Tidebreak Marina, alone or online.", "art": {}, "uses": { "sproto": { "slot": "staff_look", "kind": "look", "text": "Your staff looks like the Anchor." }, "sproto-racer": { "slot": "decal", "kind": "look", "text": "An anchor on your kart." }, "nobu": { "slot": "raft", "kind": "perk", "text": "Saves you from one raft fall. Solo only." } }, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 160, "signedInOnly": false },
    { "id": "dragon_scale", "name": "Dragon Scale", "type": "relic", "sourceGame": "sproto-shooter", "howTo": "No longer earned.", "art": {}, "uses": {}, "maxQty": 1, "accountBound": true, "mature": false, "status": "retired", "sort": 170, "signedInOnly": false },
    { "id": "hpos_speed_trail", "name": "Speed Trail", "type": "effect", "sourceGame": "hpos10i", "howTo": "Collect all 8 emeralds in HPOS10I.", "art": {}, "uses": { "hub": { "slot": "trail", "kind": "look", "text": "A speed trail behind you in the plaza." }, "sproto-racer": { "slot": "trail", "kind": "look", "text": "A speed trail behind your kart." }, "sproto-open-world": { "slot": "trail", "kind": "look", "text": "A speed trail when you run." }, "nobu": { "slot": "trail", "kind": "look", "text": "A speed trail behind Nobu." }, "sproto-fighter": { "slot": "nameplate", "kind": "look", "text": "A speed trail on your nameplate." } }, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 200, "signedInOnly": false },
    { "id": "pet_kennel_pup", "name": "Kennel Pup", "type": "pet", "sourceGame": "nobu", "howTo": "Free every dog in NOBU: Saviour Dog.", "art": {}, "uses": { "hub": { "slot": "pet", "kind": "look", "text": "Follows you." }, "sproto-open-world": { "slot": "pet", "kind": "look", "text": "Follows you." }, "hpos10i": { "slot": "pet", "kind": "look", "text": "Follows you." }, "sproto-coop-battle": { "slot": "pet", "kind": "look", "text": "Follows you. It does not fight." }, "sproto-racer": { "slot": "passenger", "kind": "look", "text": "Rides in your kart." } }, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 210, "signedInOnly": false },
    { "id": "pb_gavel", "name": "The Gavel", "type": "wearable", "sourceGame": SERVER_ONLY_GAME, "howTo": "Finish the quest The Way Out in the 18+ game.", "art": {}, "uses": { "sproto": { "slot": "staff_look", "kind": "look", "text": "Your staff looks like the Gavel." }, "sproto-coop-battle": { "slot": "weapon", "kind": "look", "text": "Your weapon looks like the Gavel." }, "sproto-fighter": { "slot": "nameplate", "kind": "look", "text": "A gavel on your nameplate." } }, "maxQty": 1, "accountBound": true, "mature": true, "status": "live", "sort": 220, "signedInOnly": false },
    { "id": "duel_warlock_robe", "name": "Warlock Robe", "type": "wearable", "sourceGame": "sproto", "howTo": "Clear the Boss Gauntlet in Sproto Duel.", "art": {}, "uses": { "hub": { "slot": "outfit", "kind": "look", "text": "Wear the robe." }, "sproto-open-world": { "slot": "outfit", "kind": "look", "text": "Wear the robe." }, "sproto-coop-battle": { "slot": "outfit", "kind": "look", "text": "Wear the robe." }, "sproto-fighter": { "slot": "nameplate", "kind": "look", "text": "A robe pattern on your nameplate." } }, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 230, "signedInOnly": false },
    { "id": "pet_scrapjaw", "name": "Scrapjaw", "type": "pet", "sourceGame": "sproto-open-world", "howTo": "Beat Scrapjaw in Sproto Open World.", "art": {}, "uses": { "hub": { "slot": "pet", "kind": "look", "text": "Follows you." }, "hpos10i": { "slot": "pet", "kind": "look", "text": "Follows you." }, "sproto-arcade": { "slot": "pet", "kind": "look", "text": "Follows you." }, "sproto-racer": { "slot": "passenger", "kind": "look", "text": "Rides in your kart." } }, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 240, "signedInOnly": false },
    { "id": "racer_racing_stripes", "name": "Racing Stripes", "type": "wearable", "sourceGame": "sproto-racer", "howTo": "Win an online race in Sproto Racer.", "art": {}, "uses": { "hpos10i": { "slot": "feet", "kind": "look", "text": "Striped shoes." }, "nobu": { "slot": "raft", "kind": "look", "text": "A striped raft." }, "sproto-arcade": { "slot": "vehicle", "kind": "look", "text": "Stripes on your vehicle." } }, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 250, "signedInOnly": true },
    { "id": "fighter_duelist_title", "name": "Duelist", "type": "title", "sourceGame": "sproto-fighter", "howTo": "Win an online duel in Sproto Fighter.", "art": {}, "uses": { "hub": { "slot": "title", "kind": "look", "text": "Shown with your name in the plaza, and in games that draw titles." } }, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 260, "signedInOnly": true },
    { "id": "duel_spellbreaker_title", "name": "Spellbreaker", "type": "title", "sourceGame": "sproto", "howTo": "", "art": {}, "uses": { "hub": { "slot": "title", "kind": "look", "text": "Shown with your name in the plaza, and in games that draw titles." } }, "maxQty": 1, "accountBound": true, "mature": false, "status": "unreleased", "sort": 265, "signedInOnly": true },
    { "id": "arc_the_remote", "name": "The Remote", "type": "trophy", "sourceGame": "sproto-arcade", "howTo": "Finish the campaign in Sproto Arcade.", "art": {}, "uses": { "hub": { "slot": "held", "kind": "look", "text": "Hold it in the plaza." }, "sproto": { "slot": "bolt", "kind": "look", "text": "Your bolts look like TV static." } }, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 270, "signedInOnly": false },
    { "id": "arcade_player_two_title", "name": "Player Two", "type": "title", "sourceGame": "sproto-arcade", "howTo": "", "art": {}, "uses": { "hub": { "slot": "title", "kind": "look", "text": "Shown with your name in the plaza, and in games that draw titles." } }, "maxQty": 1, "accountBound": true, "mature": false, "status": "unreleased", "sort": 275, "signedInOnly": true },
    { "id": "pet_starter", "name": "Spark", "type": "pet", "sourceGame": "hub", "howTo": "Everyone has it.", "art": { "model": "/world/v2/pets/pet_starter.glb" }, "uses": { "hub": { "slot": "pet", "kind": "look", "text": "Follows you." } }, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 300, "signedInOnly": false },
    { "id": "pet_gorilla", "name": "Gorilla", "type": "pet", "sourceGame": "hub", "howTo": "Everyone has it.", "art": { "model": "/world/v2/pets/pet_gorilla.glb" }, "uses": { "hub": { "slot": "pet", "kind": "look", "text": "Follows you." } }, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 310, "signedInOnly": false },
    { "id": "pet_condor", "name": "Condor", "type": "pet", "sourceGame": "hub", "howTo": "Everyone has it.", "art": { "model": "/world/v2/pets/pet_condor.glb" }, "uses": { "hub": { "slot": "pet", "kind": "look", "text": "Follows you." } }, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 320, "signedInOnly": false },
    { "id": "pet_pepe_bull", "name": "Pepe Bull", "type": "pet", "sourceGame": "hub", "howTo": "Sold in the plaza for Tickets.", "art": { "model": "/world/v2/pets/pet_pepe_bull.glb" }, "uses": { "hub": { "slot": "pet", "kind": "look", "text": "Follows you." } }, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 330, "signedInOnly": false },
    { "id": "pet_honk_sproto", "name": "Honk Sproto", "type": "pet", "sourceGame": "hpos10i", "howTo": "Clear Retro Rush Hills, act 2.", "art": { "model": "/world/v2/pets/pet_honk_sproto.glb" }, "uses": { "hub": { "slot": "pet", "kind": "look", "text": "Follows you." } }, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 340, "signedInOnly": false },
    { "id": "pet_spiral_sproto", "name": "Spiral Sproto", "type": "pet", "sourceGame": "hpos10i", "howTo": "Clear Wizard Academy, act 2.", "art": { "model": "/world/v2/pets/pet_spiral_sproto.glb" }, "uses": { "hub": { "slot": "pet", "kind": "look", "text": "Follows you." } }, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 350, "signedInOnly": false },
    { "id": "pet_mecha_sproto", "name": "Mecha Sproto", "type": "pet", "sourceGame": "nobu", "howTo": "Defeat the Bird.", "art": { "model": "/world/v2/pets/pet_mecha_sproto.glb" }, "uses": { "hub": { "slot": "pet", "kind": "look", "text": "Follows you." } }, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 360, "signedInOnly": false },
    { "id": "pet_conehead_sproto", "name": "Conehead Sproto", "type": "pet", "sourceGame": "nobu", "howTo": "Defeat the Cat.", "art": { "model": "/world/v2/pets/pet_conehead_sproto.glb" }, "uses": { "hub": { "slot": "pet", "kind": "look", "text": "Follows you." } }, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 370, "signedInOnly": false },
    { "id": "pet_presidential_sproto", "name": "Presidential Sproto", "type": "pet", "sourceGame": "sproto", "howTo": "Win the second fight of the Boss Gauntlet.", "art": { "model": "/world/v2/pets/pet_presidential_sproto.glb" }, "uses": { "hub": { "slot": "pet", "kind": "look", "text": "Follows you." } }, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 380, "signedInOnly": false },
    { "id": "pet_moon_sproto", "name": "Moon Sproto", "type": "pet", "sourceGame": SERVER_ONLY_GAME, "howTo": "Finish the Moonward quest.", "art": { "model": "/world/v2/pets/pet_moon_sproto.glb" }, "uses": { "hub": { "slot": "pet", "kind": "look", "text": "Follows you." } }, "maxQty": 1, "accountBound": true, "mature": true, "status": "live", "sort": 390, "signedInOnly": false },
    { "id": "pet_sproto_pup", "name": "Sproto Pup", "type": "pet", "sourceGame": SERVER_ONLY_GAME, "howTo": "Finish the Hatchery quest.", "art": { "model": "/world/v2/pets/pet_sproto_pup.glb" }, "uses": { "hub": { "slot": "pet", "kind": "look", "text": "Follows you." } }, "maxQty": 1, "accountBound": true, "mature": true, "status": "live", "sort": 400, "signedInOnly": false },
    { "id": "pet_four_lights_sproto", "name": "Four Lights Sproto", "type": "pet", "sourceGame": "hub", "howTo": "", "art": { "model": "/world/v2/pets/pet_four_lights_sproto.glb" }, "uses": { "hub": { "slot": "pet", "kind": "look", "text": "Follows you." } }, "maxQty": 1, "accountBound": true, "mature": false, "status": "unreleased", "sort": 410, "signedInOnly": false },
    { "id": "pet_baby_sproto", "name": "Baby Sproto", "type": "pet", "sourceGame": "hub", "howTo": "", "art": { "model": "/world/v2/pets/pet_baby_sproto.glb" }, "uses": { "hub": { "slot": "pet", "kind": "look", "text": "Follows you." } }, "maxQty": 1, "accountBound": true, "mature": false, "status": "unreleased", "sort": 420, "signedInOnly": false },
    { "id": "pet_hopium_sproto", "name": "Hopium Sproto", "type": "pet", "sourceGame": "hub", "howTo": "", "art": { "model": "/world/v2/pets/pet_hopium_sproto.glb" }, "uses": { "hub": { "slot": "pet", "kind": "look", "text": "Follows you." } }, "maxQty": 1, "accountBound": true, "mature": false, "status": "unreleased", "sort": 430, "signedInOnly": false },
    { "id": "pet_coom_sproto", "name": "Coom Sproto", "type": "pet", "sourceGame": "hub", "howTo": "", "art": { "model": "/world/v2/pets/pet_coom_sproto.glb" }, "uses": { "hub": { "slot": "pet", "kind": "look", "text": "Follows you." } }, "maxQty": 1, "accountBound": true, "mature": false, "status": "unreleased", "sort": 440, "signedInOnly": false },
    { "id": "pet_speed_sproto", "name": "Speed Sproto", "type": "pet", "sourceGame": "hpos10i", "howTo": "Comes with the HPOS10I Core.", "art": { "model": "/world/v2/pets/pet_speed_sproto.glb" }, "uses": { "hub": { "slot": "pet", "kind": "look", "text": "Follows you." } }, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 450, "signedInOnly": false },
    { "id": "pet_runner", "name": "Runner Pet", "type": "pet", "sourceGame": "hpos10i", "howTo": "Comes with the HPOS10I Core.", "art": { "model": "/world/v2/pets/pet_runner.glb" }, "uses": { "hub": { "slot": "pet", "kind": "look", "text": "Follows you." } }, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 460, "signedInOnly": false },
    { "id": "pet_president", "name": "President Pet", "type": "pet", "sourceGame": SERVER_ONLY_GAME, "howTo": "Comes with the Genesis Block Shard.", "art": { "model": "/world/v2/pets/pet_president.glb" }, "uses": { "hub": { "slot": "pet", "kind": "look", "text": "Follows you." } }, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 470, "signedInOnly": false },
    { "id": "pet_nobu", "name": "Nobu", "type": "pet", "sourceGame": "nobu", "howTo": "Comes with Cone's Tip.", "art": { "model": "/world/v2/pets/pet_nobu.glb" }, "uses": { "hub": { "slot": "pet", "kind": "look", "text": "Follows you." } }, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 480, "signedInOnly": false },
    { "id": "pet_duelist_sproto", "name": "Duelist Sproto", "type": "pet", "sourceGame": "sproto", "howTo": "Comes with the Archmage's Crown.", "art": { "model": "/world/v2/pets/pet_duelist_sproto.glb" }, "uses": { "hub": { "slot": "pet", "kind": "look", "text": "Follows you." } }, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 490, "signedInOnly": false },
    { "id": "pet_wizard", "name": "Wizard Pet", "type": "pet", "sourceGame": "sproto", "howTo": "Comes with the Archmage's Crown.", "art": { "model": "/world/v2/pets/pet_wizard.glb" }, "uses": { "hub": { "slot": "pet", "kind": "look", "text": "Follows you." } }, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 500, "signedInOnly": false },
    { "id": "pet_fighter", "name": "Fighter Pet", "type": "pet", "sourceGame": "sproto-fighter", "howTo": "Comes with the Tidebreaker Belt.", "art": { "model": "/world/v2/pets/pet_fighter.glb" }, "uses": { "hub": { "slot": "pet", "kind": "look", "text": "Follows you." } }, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 510, "signedInOnly": false },
    { "id": "pet_mecha", "name": "Mecha Pet", "type": "pet", "sourceGame": "sproto-arcade", "howTo": "Comes with the Breakwater Coin.", "art": { "model": "/world/v2/pets/pet_mecha.glb" }, "uses": { "hub": { "slot": "pet", "kind": "look", "text": "Follows you." } }, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 520, "signedInOnly": false },
    { "id": "pet_soldier", "name": "Soldier Pet", "type": "pet", "sourceGame": "sproto-shooter", "howTo": "Comes with the Dragon Scale.", "art": { "model": "/world/v2/pets/pet_soldier.glb" }, "uses": { "hub": { "slot": "pet", "kind": "look", "text": "Follows you." } }, "maxQty": 1, "accountBound": true, "mature": false, "status": "retired", "sort": 530, "signedInOnly": false },
    { "id": "duel_staff_sproto", "name": "Sproto Staff", "type": "wearable", "sourceGame": "hub", "howTo": "Everyone has it.", "art": {}, "uses": {}, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 600, "signedInOnly": false },
    { "id": "duel_staff_momentum", "name": "Momentum Staff", "type": "wearable", "sourceGame": "hpos10i", "howTo": "Comes with the HPOS10I Core.", "art": {}, "uses": {}, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 610, "signedInOnly": false },
    { "id": "duel_staff_moonward", "name": "Moonward Staff", "type": "wearable", "sourceGame": SERVER_ONLY_GAME, "howTo": "Comes with the Genesis Block Shard.", "art": {}, "uses": {}, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 620, "signedInOnly": false },
    { "id": "duel_staff_nobu", "name": "Nobu Staff", "type": "wearable", "sourceGame": "nobu", "howTo": "Comes with Cone's Tip.", "art": {}, "uses": {}, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 630, "signedInOnly": false },
    { "id": "duel_staff_fighter", "name": "Fighter Staff", "type": "wearable", "sourceGame": "sproto", "howTo": "Comes with the Archmage's Crown.", "art": {}, "uses": {}, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 640, "signedInOnly": false },
    { "id": "duel_staff_fighters_might", "name": "Fighter's Might", "type": "wearable", "sourceGame": "sproto-fighter", "howTo": "Comes with the Tidebreaker Belt.", "art": {}, "uses": {}, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 650, "signedInOnly": false },
    { "id": "duel_staff_alien_ray", "name": "Alien Ray Staff", "type": "wearable", "sourceGame": "sproto-arcade", "howTo": "Comes with the Breakwater Coin.", "art": {}, "uses": {}, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 660, "signedInOnly": false },
    { "id": "duel_staff_shooter", "name": "Shooter Staff", "type": "wearable", "sourceGame": "sproto-shooter", "howTo": "Comes with the Dragon Scale.", "art": {}, "uses": {}, "maxQty": 1, "accountBound": true, "mature": false, "status": "retired", "sort": 670, "signedInOnly": false },
    { "id": "hpos_skin_golden_sproto", "name": "Golden Sproto", "type": "wearable", "sourceGame": SERVER_ONLY_GAME, "howTo": "Comes with the Genesis Block Shard.", "art": {}, "uses": {}, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 680, "signedInOnly": false },
    { "id": "hpos_skin_nobu", "name": "Nobu Suit", "type": "wearable", "sourceGame": "nobu", "howTo": "Comes with Cone's Tip or the Breakwater Coin.", "art": {}, "uses": {}, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 690, "signedInOnly": false },
    { "id": "hpos_skin_tidebreaker", "name": "Tidebreaker Suit", "type": "wearable", "sourceGame": "sproto-fighter", "howTo": "Comes with the Tidebreaker Belt.", "art": {}, "uses": {}, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 700, "signedInOnly": false },
    { "id": "hpos_cape_duelist", "name": "Duelist Cape", "type": "wearable", "sourceGame": "sproto", "howTo": "Comes with the Archmage's Crown.", "art": {}, "uses": {}, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 710, "signedInOnly": false },
    { "id": "nobu_clown_collar", "name": "Clown-Nose Collar", "type": "wearable", "sourceGame": "hpos10i", "howTo": "Comes with the HPOS10I Core.", "art": {}, "uses": {}, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 720, "signedInOnly": false },
    { "id": "nobu_golden_collar", "name": "Golden Collar", "type": "wearable", "sourceGame": SERVER_ONLY_GAME, "howTo": "Comes with the Genesis Block Shard.", "art": {}, "uses": {}, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 730, "signedInOnly": false },
    { "id": "nobu_wizard_hat", "name": "Wizard Hat", "type": "wearable", "sourceGame": "sproto", "howTo": "Comes with the Archmage's Crown.", "art": {}, "uses": {}, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 740, "signedInOnly": false },
    { "id": "nobu_wizard_hat_2", "name": "Wizard Hat II", "type": "wearable", "sourceGame": "sproto-arcade", "howTo": "Comes with the Breakwater Coin.", "art": {}, "uses": {}, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 750, "signedInOnly": false },
    { "id": "nobu_champions_crown", "name": "Champion's Crown", "type": "wearable", "sourceGame": "sproto-fighter", "howTo": "Comes with the Tidebreaker Belt.", "art": {}, "uses": {}, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 760, "signedInOnly": false },
    { "id": "pb_summon_speed_sproto", "name": "Speed Sproto Summon", "type": "wearable", "sourceGame": "hpos10i", "howTo": "Comes with the HPOS10I Core.", "art": {}, "uses": {}, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 770, "signedInOnly": false },
    { "id": "pb_summon_nobu", "name": "Nobu Summon", "type": "wearable", "sourceGame": "nobu", "howTo": "Comes with Cone's Tip.", "art": {}, "uses": {}, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 780, "signedInOnly": false },
    { "id": "pb_summon_duelist_sproto", "name": "Duelist Sproto Summon", "type": "wearable", "sourceGame": "sproto", "howTo": "Comes with the Archmage's Crown.", "art": {}, "uses": {}, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 790, "signedInOnly": false },
    { "id": "pb_summon_champion_sproto", "name": "Champion Sproto Summon", "type": "wearable", "sourceGame": "sproto-fighter", "howTo": "Comes with the Tidebreaker Belt.", "art": {}, "uses": {}, "maxQty": 1, "accountBound": true, "mature": false, "status": "live", "sort": 800, "signedInOnly": false },
    { "id": "duel_time_spirit_potion", "name": "Time Spirit Potion", "type": "trophy", "sourceGame": "sproto", "howTo": "", "art": {}, "uses": {}, "maxQty": 1, "accountBound": true, "mature": false, "status": "unreleased", "sort": 900, "signedInOnly": false },
    { "id": "pb_space_goggles", "name": "Space Goggles", "type": "trophy", "sourceGame": SERVER_ONLY_GAME, "howTo": "", "art": {}, "uses": {}, "maxQty": 1, "accountBound": true, "mature": true, "status": "unreleased", "sort": 910, "signedInOnly": false },
    { "id": "hub_v_coin", "name": "V Coin", "type": "trophy", "sourceGame": SERVER_ONLY_GAME, "howTo": "", "art": {}, "uses": {}, "maxQty": 1, "accountBound": true, "mature": true, "status": "unreleased", "sort": 920, "signedInOnly": false },
    { "id": "hub_life_medal", "name": "Life Medal", "type": "trophy", "sourceGame": "hpos10i", "howTo": "", "art": {}, "uses": {}, "maxQty": 1, "accountBound": true, "mature": false, "status": "unreleased", "sort": 930, "signedInOnly": false },
    { "id": "quantum_cell", "name": "Quantum Cell", "type": "trophy", "sourceGame": "hub", "howTo": "", "art": {}, "uses": {}, "maxQty": 1, "accountBound": true, "mature": false, "status": "unreleased", "sort": 940, "signedInOnly": false }
  ];
  var ITEM_RULES = [
    { "game": "hpos10i", "event": "hpos10i.level_complete", "match": { "zone": "z1_retro_rush_hills", "act": 2 }, "itemId": "pet_honk_sproto", "trust": "reported" },
    { "game": "hpos10i", "event": "hpos10i.level_complete", "match": { "zone": "z2_wizard_academy", "act": 2 }, "itemId": "pet_spiral_sproto", "trust": "reported" },
    { "game": "nobu", "event": "nobu.boss_defeated", "match": { "boss": "bird" }, "itemId": "pet_mecha_sproto", "trust": "reported" },
    { "game": "nobu", "event": "nobu.boss_defeated", "match": { "boss": "cat" }, "itemId": "pet_conehead_sproto", "trust": "reported" },
    { "game": "hpos10i", "event": "hpos10i.boss_defeated", "match": { "boss": "deathbot" }, "itemId": "hub_life_medal", "trust": "reported", "held": true },
    { "game": SERVER_ONLY_GAME, "event": "pb.quest_complete", "match": { "questId": "quest_moonward" }, "itemId": "pet_moon_sproto", "trust": "reported" },
    { "game": SERVER_ONLY_GAME, "event": "pb.quest_complete", "match": { "questId": "quest_hatchery" }, "itemId": "pet_sproto_pup", "trust": "reported" },
    { "game": SERVER_ONLY_GAME, "event": "pb.quest_complete", "match": { "questId": "quest_way_out" }, "itemId": "hub_v_coin", "trust": "reported", "requires": ["pb_space_goggles"] },
    { "game": "hpos10i", "event": "hpos10i.emeralds_complete", "match": { "count": 8, "godMode": false }, "itemId": "hpos_speed_trail", "trust": "reported" },
    { "game": "nobu", "event": "nobu.kennel_complete", "match": { "all": true }, "itemId": "pet_kennel_pup", "trust": "reported" },
    { "game": "sproto", "event": "sproto.gauntlet_complete", "match": { "complete": true, "godMode": false }, "itemId": "duel_warlock_robe", "trust": "reported" },
    { "game": "sproto-open-world", "event": "openworld.boss_defeated", "match": { "boss": "scrapjaw", "godMode": false }, "itemId": "pet_scrapjaw", "trust": "reported" },
    { "game": "sproto-arcade", "event": "arcade.campaign_complete", "match": { "complete": true }, "itemId": "arc_the_remote", "trust": "reported" },
    { "game": SERVER_ONLY_GAME, "event": "pb.quest_complete", "match": { "questId": "quest_way_out" }, "itemId": "pb_gavel", "trust": "verified" },
    { "game": "sproto-racer", "event": "srv.racer.race_won", "match": { "online": true }, "itemId": "racer_racing_stripes", "trust": "verified" },
    { "game": "sproto-fighter", "event": "srv.fighter.duel_won", "match": { "online": true }, "itemId": "fighter_duelist_title", "trust": "verified" },
    { "game": "sproto", "event": "srv.sproto.duel_won", "match": { "checked": true }, "itemId": "duel_spellbreaker_title", "trust": "verified" },
    { "game": "sproto-arcade", "event": "srv.arcade.coop_cleared", "match": { "checked": true }, "itemId": "arcade_player_two_title", "trust": "verified" }
  ];

  // packages/hub-sdk/src/mock/refuse.ts
  function refuse(code, message = code, details) {
    const num = (value) => typeof value === "number" ? value : void 0;
    const session = num(details?.sessionCapLeft);
    const daily = num(details?.dailyCapLeft);
    return new HubSdkError(code, message, void 0, num(details?.capLeft) ?? session ?? daily, session, daily, details);
  }
  function sized(body, most = 8192) {
    if (JSON.stringify(body).length > most) throw refuse("bad_json");
  }
  function text(body, key) {
    const value = body[key];
    return typeof value === "string" ? value : "";
  }
  function stable(value) {
    if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
    if (Array.isArray(value)) return `[${value.map((item) => stable(item)).join(",")}]`;
    const obj = value;
    return `{${Object.keys(obj).sort().map((key) => `${JSON.stringify(key)}:${stable(obj[key])}`).join(",")}}`;
  }

  // packages/hub-sdk/src/mock/items.ts
  function catalogOf(added = []) {
    const all = new Map(CATALOG.map((def) => [def.id, def]));
    for (const row of added) {
      if (!/^[a-z0-9_]{1,48}$/.test(row.id)) throw new Error(`"${row.id}" is no item id: use a to z, 0 to 9 and _`);
      if (all.has(row.id)) throw new Error(`The hub already has an item "${row.id}"`);
      if (row.status !== void 0 && !["live", "unreleased", "retired"].includes(row.status)) throw new Error(`"${row.id}": there is no status "${row.status}"`);
      for (const [target, use] of Object.entries(row.uses)) {
        if (!use) continue;
        if (target !== "hub" && !isGameId(target)) throw new Error(`"${row.id}": there is no game "${target}"`);
        const slots = [...SLOTS[target] ?? [], ...target === "hub" && row.type === "pet" ? ["pet"] : []];
        if (use.slot !== null && !slots.includes(use.slot)) throw new Error(`"${row.id}": ${target} has no slot "${use.slot}", only ${slots.join(", ") || "none"}`);
      }
      all.set(row.id, {
        name: row.id,
        type: "wearable",
        sourceGame: "hub",
        howTo: "",
        art: {},
        maxQty: 1,
        accountBound: true,
        mature: false,
        signedInOnly: false,
        status: "live",
        sort: 1e5 + all.size,
        ...Object.fromEntries(Object.entries(row).filter(([, value]) => value !== void 0))
      });
    }
    return all;
  }
  var versionOf = ({ hub }) => hub.catalog.size === CATALOG.length ? CATALOG_VERSION : `${CATALOG_VERSION}+${hub.catalog.size - CATALOG.length}`;
  var DAY_MS = 864e5;
  var REPORTED_A_DAY = 12;
  var PLAZA_ORDER = ["trail", "outfit", "held", "pet"];
  var BOSS_TICKETS = 20;
  var BOSSES = {
    sproto: { event: "sproto.boss_defeated", ids: ["sahil", "broccoli", "agent", "tinubu"] },
    "sproto-fighter": {
      event: "fighter.boss_defeated",
      ids: ["sproto3215", "sproto2616", "sproto3152", "rivet", "sproto865", "sproto943", "nick", "guest07", "vela", "vaudream"]
    }
  };
  function bossesOf(added = [], catalog) {
    for (const { game, boss, itemId } of added) {
      if (!BOSSES[game]) throw new Error(`"${boss}": ${game} has no story bosses, only ${Object.keys(BOSSES).join(" and ")}`);
      if (itemId !== void 0 && !catalog.has(itemId)) throw new Error(`"${boss}": there is no item "${itemId}"`);
    }
    return added;
  }
  function state(ctx) {
    return ctx.hub.state("items", () => ({ worn: /* @__PURE__ */ new Map(), pets: /* @__PURE__ */ new Map(), reported: /* @__PURE__ */ new Map(), bossesPaid: /* @__PURE__ */ new Set() }));
  }
  var today = (ctx) => `${ctx.player.id}
${new Date(ctx.now).toISOString().slice(0, 10)}`;
  function wornAt(ctx, target) {
    return state(ctx).worn.get(`${ctx.player.id}
${target}`) ?? { target, slots: {}, seq: 0, updatedAt: 0 };
  }
  function plazaPet(ctx) {
    return state(ctx).pets.get(ctx.player.id) ?? { pet: "pet_starter", seq: 0, updated_at: null };
  }
  function mayShow(ctx, id) {
    return ctx.player.matureOk || ctx.game === SERVER_ONLY_GAME || !ctx.hub.catalog.get(id)?.mature;
  }
  function visible(ctx, row) {
    return { ...row, slots: Object.fromEntries(Object.entries(row.slots).filter(([, id]) => id === null || mayShow(ctx, id))) };
  }
  function gameRows(ctx) {
    const mine = `${ctx.player.id}
`;
    const rows = [...state(ctx).worn].filter(([key, row]) => key.startsWith(mine) && row.target !== "hub").map(([, row]) => visible(ctx, row));
    return rows.sort((a, b) => a.target < b.target ? -1 : 1);
  }
  function shown(ctx) {
    const target = ctx.game ?? "hub";
    const own = wornAt(ctx, target).slots;
    const plaza = { ...wornAt(ctx, "hub").slots, pet: plazaPet(ctx).pet };
    const out = {};
    const show = (slot, id) => {
      if (id && ctx.player.items.includes(id) && mayShow(ctx, id)) out[slot] = id;
    };
    for (const slot of SLOTS[target] ?? []) {
      if (slot in own) show(slot, own[slot]);
      else show(slot, PLAZA_ORDER.map((from) => plaza[from]).find((id) => id && ctx.hub.catalog.get(id)?.uses[target]?.slot === slot));
    }
    show("title", plaza.title);
    if (target === "hub") show("pet", plaza.pet);
    return out;
  }
  function inventoryGet(ctx, body) {
    if (body.v !== 1 || body.catalogVersion !== void 0 && typeof body.catalogVersion !== "string") throw refuse("bad_json");
    return {
      ok: true,
      v: 1,
      catalogVersion: versionOf(ctx),
      matureOk: ctx.player.matureOk,
      ...body.catalogVersion === versionOf(ctx) ? {} : { catalog: [...ctx.hub.catalog.values()], targetNames: TARGET_NAMES },
      items: ownedItems(ctx.hub.owned(ctx.player.id)).filter(({ id }) => mayShow(ctx, id)),
      worn: {
        hub: visible(ctx, wornAt(ctx, "hub")),
        ...ctx.game ? { game: visible(ctx, wornAt(ctx, ctx.game)) } : { game: null, games: gameRows(ctx) }
      },
      shown: shown(ctx),
      serverTime: ctx.now
    };
  }
  function equip(ctx, body) {
    const { target, slot, itemId, seq } = body;
    if (body.v !== 1 || typeof target !== "string" || typeof slot !== "string" || !slot) throw refuse("bad_json");
    if (itemId !== null && (typeof itemId !== "string" || !itemId)) throw refuse("bad_json");
    if (typeof seq !== "number" || !Number.isSafeInteger(seq) || seq <= 0 || seq > ctx.now + DAY_MS) throw refuse("bad_json");
    if (target !== "hub" && !isGameId(target)) throw refuse("bad_target");
    if (ctx.scope === "game" && target === "hub") throw refuse("not_hub_session");
    if (ctx.scope === "game" && target !== ctx.game) throw refuse("wrong_game");
    const stored = wornAt(ctx, target);
    const yes = (row) => ({ ok: true, v: 1, ...visible(ctx, row) });
    const no = (reason) => ({ ok: false, v: 1, ...visible(ctx, stored), reason });
    if (!SLOTS[target]?.includes(slot)) return no("bad_slot");
    if (itemId !== null && ctx.hub.catalog.get(itemId)?.uses[target]?.slot !== slot) return no("bad_slot");
    if (ctx.session && !sessionIsOpen(ctx.session, ctx.now)) throw refuse("session_closed");
    const same = slot in stored.slots && stored.slots[slot] === itemId;
    if (seq < stored.seq || seq === stored.seq && !same) return no("stale_seq");
    if (seq === stored.seq) return yes(stored);
    if (itemId !== null && !ctx.player.items.includes(itemId)) return no("not_owned");
    const next = { target, slots: { ...stored.slots, [slot]: itemId }, seq, updatedAt: ctx.now };
    state(ctx).worn.set(`${ctx.player.id}
${target}`, next);
    return yes(next);
  }
  function pets(ctx) {
    const owned = ctx.player.items.filter((id) => ctx.hub.catalog.get(id)?.type === "pet").sort();
    const { pet } = plazaPet(ctx);
    return { owned, active: pet !== null && owned.includes(pet) ? pet : null };
  }
  function setHubPet(ctx, body) {
    requireHub(ctx);
    sized(body);
    const { pet, seq } = body;
    if (body.v !== void 0 && body.v !== 1 || pet !== null && (typeof pet !== "string" || !pet)) throw refuse("bad_json");
    if (typeof seq !== "number" || !Number.isSafeInteger(seq) || seq <= 0) throw refuse("bad_json");
    const stored = plazaPet(ctx);
    const answer = (row, reason) => ({
      ok: !reason,
      v: 1,
      slots: { pet: row.pet },
      seq: row.seq,
      updated_at: row.updated_at,
      ...reason ? { reason } : {}
    });
    if (pet !== null && (ctx.hub.catalog.get(pet)?.type !== "pet" || !ctx.player.items.includes(pet))) return answer(stored, "not_owned");
    if (seq === stored.seq && pet === stored.pet) return answer(stored);
    if (seq <= stored.seq) return answer(stored, "stale_seq");
    const next = { pet, seq, updated_at: new Date(ctx.now).toISOString() };
    state(ctx).pets.set(ctx.player.id, next);
    return answer(next);
  }
  function addedRules(ctx) {
    return ctx.hub.storyBosses.flatMap(({ game, boss, itemId }) => {
      const event = BOSSES[game]?.event;
      return event && itemId ? [{ game, event, match: { boss }, itemId, trust: "reported" }] : [];
    });
  }
  function grant(ctx, event) {
    const { reported } = state(ctx);
    const verified = event.trust === "verified";
    const isNewGoal = Object.prototype.hasOwnProperty.call(GOALS, event.eventId);
    if (isNewGoal && !ctx.hub.has("rewards.v1")) return [];
    const granted = [];
    for (const rule of [...ITEM_RULES, ...addedRules(ctx)]) {
      if (rule.game !== ctx.game || rule.event !== event.eventId || rule.held) continue;
      if (rule.trust === "verified" && !verified) continue;
      if (!Object.entries(rule.match).every(([field, value]) => event.data[field] === value)) continue;
      if (ctx.player.items.includes(rule.itemId) || !(rule.requires ?? []).every((id) => ctx.player.items.includes(id))) continue;
      if (!verified) {
        const used = reported.get(today(ctx)) ?? 0;
        if (used >= REPORTED_A_DAY) continue;
        reported.set(today(ctx), used + 1);
      }
      ctx.player.give(rule.itemId);
      granted.push(rule.itemId);
    }
    return granted.sort();
  }
  function bossRow(ctx, { eventId, data }) {
    const rule = ctx.game ? BOSSES[ctx.game] : void 0;
    if (rule?.event !== eventId || typeof data.boss !== "string") return null;
    if (!rule.ids.includes(data.boss) && !ctx.hub.storyBosses.some(({ game, boss }) => game === ctx.game && boss === data.boss)) return null;
    return `${today(ctx)}
${ctx.game}
${data.boss}`;
  }
  function bossTickets(ctx, event) {
    const row = bossRow(ctx, event);
    if (!row) return null;
    return state(ctx).bossesPaid.has(row) ? 0 : BOSS_TICKETS;
  }
  function bossPaid(ctx, event) {
    const row = bossRow(ctx, event);
    if (row) state(ctx).bossesPaid.add(row);
  }
  var itemsArea = {
    name: "items",
    rpcs: { "items.v1": { "inventory.get": inventoryGet, "loadout.equip": equip } },
    profile: (ctx) => ctx.hub.has("items.v1") ? { worn: shown(ctx) } : {},
    onEvent: grant
  };
  function ownedItems(owned) {
    const all = /* @__PURE__ */ new Map();
    const add = (row) => {
      if (!all.has(row.id)) all.set(row.id, row);
    };
    for (const [id, at] of owned.relics) add({ id, qty: 1, acquiredAt: at, from: "relic" });
    for (const [id, { qty, at, from }] of owned.items) add({ id, qty, acquiredAt: at, from });
    for (const [relic, at] of [...owned.relics].sort((a, b) => a[1] - b[1])) {
      for (const id of FROM_RELIC[relic] ?? []) add({ id, qty: 1, acquiredAt: at, from: "derived" });
    }
    for (const id of STARTERS) add({ id, qty: 1, acquiredAt: null, from: "starter" });
    return [...all.values()].sort((a, b) => a.id < b.id ? -1 : 1);
  }
  var GATES = [
    {
      gateId: "hub_arcade_vcoin_game",
      actionType: "session",
      target: "vcoin",
      needs: ["hub_v_coin"],
      hints: [
        "The screen's dark. The coin slot isn't the usual shape.",
        "INSERT V. ...Whatever that means.",
        "It hums like it's waiting for someone in particular.",
        "Regular coins just bounce back out.",
        "Someone scratched a tiny letter next to the slot. Just one."
      ]
    },
    {
      gateId: "hub_hatchery",
      actionType: "portal",
      target: "hatchery",
      needs: ["arc_the_remote", "duel_time_spirit_potion", "pb_space_goggles", "hub_v_coin", "hub_life_medal", "quantum_cell"],
      hints: [
        "Something about this door wants proof you've been everywhere.",
        "Warm, like an egg nobody's ready to hatch yet.",
        "You've stood in this place before. In a ring, in a cabinet, in a coin queue. Never like this.",
        "Scratches on the shell-shaped door. Souvenirs from every world, it seems to say. Bring them home.",
        "Not yet. Eggs don't hatch because you knock.",
        "It doesn't want money. It wants the things you only get by finishing."
      ]
    },
    {
      gateId: "hub_quantum_door",
      actionType: "zone",
      target: "quantum_door",
      needs: ["quantum_cell"],
      hints: [
        "No handle. No keyhole. Just a slot shaped like a heartbeat.",
        "Something hums on the other side. It wants what you don't have yet.",
        "It's listening for a song. You're not humming it.",
        "Whatever opens this was broken up and scattered a long way from here.",
        "Put your ear to it. Somewhere, very far off, a dog barks."
      ]
    }
  ];
  function gates(owned, guest = false) {
    const have = new Set(ownedItems(owned).map(({ id }) => id));
    return GATES.map(({ gateId, actionType, target, needs, hints }) => ({
      gateId,
      unlocked: !guest && needs.every((id) => have.has(id)),
      actionType,
      target,
      lockedHintPool: `${hints.join("\n")}
`
    }));
  }

  // packages/hub-sdk/src/mock/core.ts
  var ASCENDING = /* @__PURE__ */ new Set(["hpos10i_act_time", "nobu_trial_time"]);
  var BOARD_GAME = { hpos10i_act_time: "hpos10i", nobu_trial_time: "nobu", pb_total_xp: SERVER_ONLY_GAME };
  var SHORTEST_BOSS_FIGHT = 15;
  var EVENT_MAX = 65536;
  var FEEDBACK_MAX = 24e4;
  var SCORE_META_MAX = 512;
  var SCORE_EVERY_MS = 5e3;
  function state2(ctx) {
    return ctx.hub.state("core", () => ({ keys: /* @__PURE__ */ new Map(), earnedToday: /* @__PURE__ */ new Map(), verseToday: /* @__PURE__ */ new Map(), verseEarned: /* @__PURE__ */ new Map(), scores: /* @__PURE__ */ new Map(), posts: /* @__PURE__ */ new Map(), notes: 0 }));
  }
  function requireHub(ctx) {
    if (ctx.scope !== "hub") throw refuse("not_hub_session");
  }
  function requireGame(ctx) {
    if (ctx.scope !== "game" || !ctx.game || !ctx.session) throw refuse("not_game_session");
    return { game: ctx.game, session: ctx.session };
  }
  function sessionIsOpen(session, now) {
    return session.closedAt === null && now < session.leaseUntil;
  }
  function day(now) {
    return new Date(now).toISOString().slice(0, 10);
  }
  function keyOf(body) {
    const key = text(body, "key");
    if (!key || key.length > 80) throw refuse("bad_key", "Idempotency key is required");
    return key;
  }
  function once(ctx, rpc, body, request, run) {
    const { keys } = state2(ctx);
    const id = `${ctx.player.id}
${keyOf(body)}`;
    const asked = `${rpc}
${stable(request)}`;
    const known = keys.get(id);
    if (known) {
      if (known.request !== asked) throw refuse("idempotency_mismatch", "Idempotency key was reused with a different request");
      if (known.refusal) throw known.refusal;
      return known.answer;
    }
    if (!sessionIsOpen(requireGame(ctx).session, ctx.now)) throw refuse("session_closed");
    const answer = run();
    keys.set(id, { request: asked, answer });
    return answer;
  }
  function rooms(ctx) {
    const { game, session } = requireGame(ctx);
    const today2 = state2(ctx).earnedToday.get(`${ctx.player.id}:${game}:${day(ctx.now)}`) ?? 0;
    return { sessionCapLeft: Math.max(0, MOCK_SESSION_CAP - session.credited), dailyCapLeft: Math.max(0, MOCK_TICKET_EARN_CAP - today2) };
  }
  function capHit(ctx, amount) {
    const { sessionCapLeft, dailyCapLeft } = rooms(ctx);
    if (amount > sessionCapLeft) return { code: "session_ticket_cap", left: { capLeft: sessionCapLeft, sessionCapLeft } };
    if (amount > dailyCapLeft) return { code: "daily_ticket_cap", left: { capLeft: dailyCapLeft, dailyCapLeft } };
    return null;
  }
  function credit(ctx, amount) {
    const { game, session } = requireGame(ctx);
    if (game === SERVER_ONLY_GAME) throw refuse("server_reason", "This game's Tickets are granted by its server");
    const cap = capHit(ctx, amount);
    if (cap) throw refuse(cap.code, cap.code, cap.left);
    const dayKey = `${ctx.player.id}:${game}:${day(ctx.now)}`;
    const today2 = state2(ctx).earnedToday;
    today2.set(dayKey, (today2.get(dayKey) ?? 0) + amount);
    session.credited += amount;
    ctx.player.tickets[game] = (ctx.player.tickets[game] ?? 0) + amount;
    return ctx.player.tickets[game];
  }
  function shop(ctx, body) {
    const { game, session } = requireGame(ctx);
    sized(body);
    keyOf(body);
    if (text(body, "game") !== game) throw refuse("bad_game", "Unknown game");
    const names = [text(body, "shop_id"), text(body, "item_id")];
    if (names.some((name) => !name || name.length > 64)) throw refuse("unknown_item", "Unknown item");
    const { packs } = body;
    if (typeof packs !== "number" || !Number.isInteger(packs) || packs < 1 || packs > 1e6) throw refuse("bad_amount", "Quantity must be a positive integer");
    if (game === SERVER_ONLY_GAME) throw refuse("server_only", "This shop is run by the game's server");
    if (!sessionIsOpen(session, ctx.now)) throw refuse("session_closed");
    throw refuse("unknown_item", "Unknown item");
  }
  function variantOf(boardId, asked) {
    if (boardId === "nobu_trial_time") {
      const level = typeof asked === "number" ? String(asked) : asked;
      if (typeof level === "string" && Object.prototype.hasOwnProperty.call(NOBU_TRIAL_FLOOR_MS, level)) return level;
      throw refuse("bad_variant", "Unknown level");
    }
    if (boardId !== "hpos10i_act_time" || asked === void 0 || asked === "") return "";
    if (asked === "open") return "open";
    throw refuse("bad_variant", "Unknown list");
  }
  function coreRpcs(host) {
    return {
      "portal.enter": (ctx, body) => {
        requireHub(ctx);
        sized(body);
        const game = canonicalGameId(text(body, "game"));
        if (!game) throw refuse("bad_game", "Unknown game");
        if (body.ranked !== void 0 && typeof body.ranked !== "boolean") throw refuse("bad_json", "ranked must be boolean");
        const request = { game, ranked: body.ranked === true, confirm: body.confirm === true };
        if (body.travel !== void 0 && (ctx.hub.has("party.v1") || ctx.hub.isOff("party.v1"))) {
          if (typeof body.travel !== "string" || !body.travel || request.ranked) throw refuse("bad_json", "travel is not valid here");
          if (body.confirm !== void 0 && typeof body.confirm !== "boolean") throw refuse("bad_json", "confirm must be boolean");
          if (ctx.hub.isOff("party.v1")) throw refuse("unsupported", "Parties are switched off");
          request.travel = body.travel;
        }
        const session = host.openPortal(ctx, request);
        return { ticket: session.ticket, sessionId: session.sid, expiresAt: Math.floor(session.ticketUntil / 1e3), serverTime: ctx.now };
      },
      "profile.get": (ctx) => ({
        playerId: ctx.player.id,
        relics: [...ctx.player.relics],
        gameBeaten: Object.entries(RELIC_BY_GAME).filter(([, relic]) => ctx.player.relics.includes(relic)).map(([game]) => game).sort(),
        scope: ctx.scope,
        verse: ctx.player.verse,
        verseEarned: [...state2(ctx).verseEarned.get(ctx.player.id) ?? []].map(([gameId, lifetime]) => ({ gameId, lifetime })).sort((a, b) => a.gameId < b.gameId ? -1 : 1),
        ...ctx.scope === "game" ? { ticketsCapLeft: rooms(ctx).dailyCapLeft, effects: {}, ranked: ctx.session.ranked } : {},
        serverTime: ctx.now,
        pets: pets(ctx),
        // Relics have their own list. The hub never puts them in this one.
        items: ctx.player.items.filter((id) => !isRelicId(id)),
        gates: gates(ctx.hub.owned(ctx.player.id), ctx.player.guest),
        ...host.profile(ctx)
      }),
      "session.close": (ctx) => {
        const { session } = requireGame(ctx);
        if (session.closedAt === null) ctx.hub.closeSession(session);
        return { ok: true };
      },
      "session.event": (ctx, body) => {
        const { game } = requireGame(ctx);
        sized(body, EVENT_MAX);
        const eventId = text(body, "eventId");
        const data = body.data;
        if (!eventId || eventId.length > 80) throw refuse("bad_event", "Event id is required");
        if (eventId.startsWith("srv.") || eventId === "coop.boss_clear") throw refuse("server_reason", "This event is granted by the server");
        keyOf(body);
        if (!data || typeof data !== "object" || Array.isArray(data)) throw refuse("bad_event", "Event data must be an object");
        if (game === SERVER_ONLY_GAME) throw refuse("server_reason", "This game's events are granted by its server");
        const fields = data;
        if (game === "sproto" && eventId === HubEvent.SprotoBossDefeated && !(typeof fields.elapsed === "number" && fields.elapsed >= SHORTEST_BOSS_FIGHT)) {
          throw refuse("implausible", "This boss fight is too short to count");
        }
        return once(ctx, "session.event", body, { eventId, data }, () => {
          const relic = relicForEvent(game, eventId, fields);
          const granted = relic && !ctx.player.relics.includes(relic) ? relic : null;
          if (granted) ctx.player.give(granted);
          const event = { eventId, data: fields, godMode: body.godMode === true || fields.godMode === true, trust: "reported" };
          const tickets = bossTickets(ctx, event);
          const cap = tickets ? capHit(ctx, tickets) : null;
          const items = cap && !ctx.hub.has("rewards.v1") ? {} : { granted_items: host.grant(ctx, event) };
          if (cap) {
            const refusal = refuse(cap.code, cap.code, { ...cap.left, relic_granted: granted !== null, tickets: 0, ...items });
            state2(ctx).keys.set(`${ctx.player.id}
${text(body, "key")}`, { request: `session.event
${stable({ eventId, data })}`, refusal });
            throw refusal;
          }
          if (tickets) {
            credit(ctx, tickets);
            bossPaid(ctx, event);
          }
          return { granted, ...items, ...tickets === null ? {} : { tickets } };
        });
      },
      "tickets.earn": (ctx, body) => {
        const { game } = requireGame(ctx);
        sized(body);
        keyOf(body);
        const reason = text(body, "reason");
        const amount = typeof body.amount === "number" && Number.isFinite(body.amount) ? Math.floor(body.amount) : 0;
        if (amount < 1 || amount > 1e6) throw refuse("bad_amount", "Ticket amount must be a positive whole number");
        if (!reason || reason.length > 64) throw refuse("bad_reason", "Reason must be 1 to 64 characters");
        if (reason.startsWith("srv_")) throw refuse("server_reason", "This reason is granted by the server");
        if (game === SERVER_ONLY_GAME) throw refuse("server_reason", "This game's Tickets are granted by its server");
        return once(ctx, "tickets.earn", body, { amount, reason }, () => {
          const rules = MOCK_EARN_RULES[game] ?? {};
          const most = Object.prototype.hasOwnProperty.call(rules, reason) ? rules[reason] : void 0;
          if (most === void 0) throw refuse("unknown_reason", `The hub has no Ticket rule for "${reason}"`);
          if (amount > most) throw refuse("amount_over_rule", `"${reason}" pays at most ${most} Tickets at once`);
          return { balance: credit(ctx, amount), capped: false };
        });
      },
      "tickets.exchange": (ctx, body) => {
        const { game } = requireGame(ctx);
        if (game === "hpos10i") throw refuse("exchange_not_allowed", "Exchange is not available for this game");
        sized(body);
        keyOf(body);
        const asked = body.tickets;
        if (typeof asked !== "number" || !Number.isFinite(asked) || asked <= 0 || asked > 1e6) throw refuse("bad_amount", "Exchange amount must be positive");
        const tickets = Math.floor(asked);
        return once(ctx, "tickets.exchange", body, { tickets }, () => {
          const wanted = Math.floor(tickets / TICKETS_PER_VERSE);
          if (wanted < 1) throw refuse("below_rate", `Need at least ${TICKETS_PER_VERSE} Tickets to mint 1 Verse`);
          const dayKey = `${ctx.player.id}:${game}:${day(ctx.now)}`;
          const today2 = state2(ctx).verseToday;
          const room = VERSE_DAILY_CAP - (today2.get(dayKey) ?? 0);
          if (wanted > room) throw refuse("verse_cap", "Daily Verse cap reached for this game", { verseCapLeft: room });
          const cost = wanted * TICKETS_PER_VERSE;
          const balance = ctx.player.tickets[game] ?? 0;
          if (balance < cost) throw refuse("insufficient_tickets", "Not enough Tickets");
          ctx.player.tickets[game] = balance - cost;
          ctx.player.verse += wanted;
          today2.set(dayKey, (today2.get(dayKey) ?? 0) + wanted);
          const { verseEarned } = state2(ctx);
          const earned = verseEarned.get(ctx.player.id) ?? /* @__PURE__ */ new Map();
          verseEarned.set(ctx.player.id, earned.set(game, (earned.get(game) ?? 0) + wanted));
          return { verse: ctx.player.verse, ticketsLeft: balance - cost, balance: balance - cost, receiptId: ctx.hub.nextId("receipt"), verseCapLeft: room - wanted };
        });
      },
      // Only that game has a Ticket shop, and only its server may buy or sell there.
      "tickets.spend": shop,
      "tickets.sell": shop,
      "tickets.balance": (ctx, body) => {
        const { game } = requireGame(ctx);
        sized(body);
        if (text(body, "game") !== game) throw refuse("bad_game", "Unknown game");
        return { balance: ctx.player.tickets[game] ?? 0, ...rooms(ctx), serverTime: ctx.now };
      },
      "save.get": (ctx) => ctx.player.save(requireGame(ctx).game),
      "save.put": (ctx, body) => {
        const { game } = requireGame(ctx);
        const data = body.data;
        encodeSave(data);
        const { ifVersion } = body;
        const any2 = ifVersion === void 0 || ifVersion === null;
        if (!any2 && (typeof ifVersion !== "string" || ifVersion.length > 128)) throw refuse("bad_save", "ifVersion must be a save version string");
        const current = ctx.player.save(game);
        if (!any2 && ifVersion !== (current.version ?? "")) {
          throw refuse("save_conflict", "The cloud save changed since it was read", { ...current, version: current.version ?? "" });
        }
        return ctx.player.save(game, data);
      },
      // The checks and their order are those of `submit` in server/modules/src/leaderboard.ts.
      "score.submit": (ctx, body) => {
        const { game, session } = requireGame(ctx);
        sized(body);
        const boardId = text(body, "boardId");
        if (boardId === "meta" || boardId === "sproto_wins") return { accepted: false, reason: "server_board" };
        if (!isBoardId(boardId)) throw refuse("bad_board", "Unknown board");
        const value = body.value;
        if (typeof value !== "number" || !Number.isFinite(value) || value < 0) throw refuse("bad_score", "Score must be a non-negative number");
        const meta = body.meta ?? {};
        if (typeof meta !== "object" || Array.isArray(meta)) throw refuse("bad_json", "meta must be an object");
        const { godMode: _godMode, god: _god, god_mode: _god_mode, ...stored } = meta;
        sized(stored, SCORE_META_MAX);
        let variant = "";
        if (boardId === "nobu_trial_time") {
          variant = typeof meta.level === "number" ? String(meta.level) : text(meta, "level");
          if (!Object.prototype.hasOwnProperty.call(NOBU_TRIAL_FLOOR_MS, variant)) throw refuse("bad_variant", "Unknown level");
          if (!Number.isInteger(value)) throw refuse("bad_score", "Time must be whole milliseconds");
          if (value < NOBU_TRIAL_FLOOR_MS[variant] || value > NOBU_TRIAL_CEIL_MS) throw refuse("implausible_score", "Time is out of bounds");
        } else if (boardId === "hpos10i_act_time") {
          if (meta.zone !== HPOS_ACT_TIME.zone || meta.act !== HPOS_ACT_TIME.act) throw refuse("bad_variant", "Unknown act");
          if (value < HPOS_ACT_TIME.least || value > HPOS_ACT_TIME.most) throw refuse("implausible_score", "Time is out of bounds");
          if (!session.ranked && ctx.player.guest) return { accepted: false, reason: "guest" };
          if (!session.ranked) variant = "open";
        }
        const { scores: scores2, posts } = state2(ctx);
        const key = `${boardId}:${variant}:${ctx.player.id}`;
        const list = `${boardId}:${variant === "open" ? "" : variant}:${ctx.player.id}`;
        if (ctx.now - (posts.get(list) ?? -Infinity) < SCORE_EVERY_MS) throw refuse("rate_limited");
        posts.set(list, ctx.now);
        if (!sessionIsOpen(session, ctx.now)) throw refuse("session_closed");
        if (!session.ranked && game === "sproto") return { accepted: false, reason: "unranked" };
        if ([body.godMode, body.god_mode, meta.godMode, meta.god, meta.god_mode].includes(true)) return { accepted: false, reason: "god_mode" };
        if (BOARD_GAME[boardId] !== game) throw refuse("bad_board", "This is another game's board");
        const before = scores2.get(key);
        const ascending = ASCENDING.has(boardId);
        const whole = Math.round(value);
        const best = before === void 0 ? whole : ascending ? Math.min(before, whole) : Math.max(before, whole);
        scores2.set(key, best);
        return { accepted: true, posted: best !== before, value: best, order: ascending ? "asc" : "desc" };
      },
      "leaderboard.top": (ctx, body) => {
        sized(body);
        const boardId = text(body, "boardId");
        if (!isBoardId(boardId)) throw refuse("bad_board", "Unknown board");
        const variant = variantOf(boardId, body.variant);
        const order = ASCENDING.has(boardId) ? "asc" : "desc";
        const prefix = `${boardId}:${variant}:`;
        const rows = [...state2(ctx).scores].filter(([key]) => key.startsWith(prefix)).map(([key, value]) => ({ userId: key.slice(prefix.length), name: ctx.hub.find(key.slice(prefix.length))?.name ?? "", value, rank: 0 })).sort((a, b) => (order === "asc" ? a.value - b.value : b.value - a.value) || (a.userId < b.userId ? -1 : 1));
        rows.forEach((row, i) => {
          row.rank = i > 0 && rows[i - 1].value === row.value ? rows[i - 1].rank : i + 1;
        });
        const limit = typeof body.limit === "number" && Number.isFinite(body.limit) ? Math.min(50, Math.max(1, Math.floor(body.limit))) : 10;
        return { boardId, variant, order, rows: rows.slice(0, limit), me: rows.find((row) => row.userId === ctx.player.id) ?? null };
      },
      "loadout.set_hub": setHubPet,
      "feedback.can": (ctx) => {
        if (ctx.player.guest) throw refuse("sign_in_required", "Sign in to a hub account to send feedback");
        return { ok: true, game: ctx.game ?? "hub", username: ctx.player.name };
      },
      "feedback.submit": (ctx, body) => {
        sized(body, FEEDBACK_MAX);
        if (ctx.player.guest) throw refuse("sign_in_required", "Sign in to a hub account to send feedback");
        state2(ctx).notes += 1;
        return { id: `MOCK-${String(state2(ctx).notes).padStart(4, "0")}` };
      }
    };
  }

  // packages/hub-sdk/src/mock/social.ts
  var SECOND = 1e3;
  var MINUTE = 60 * SECOND;
  var HOUR = 60 * MINUTE;
  var FRIENDS_MAX = 200;
  var REQUESTS_MAX = 50;
  var BLOCKS_MAX = 500;
  var RECEIVED_SHOWN = 100;
  var BODY_MAX = 4096;
  var ASK_AGAIN = 24 * HOUR;
  var ASKS_PER_HOUR = 10;
  var PARTY_MAX = 6;
  var INVITE_TTL = 10 * MINUTE;
  var INVITE_AGAIN = MINUTE;
  var INVITE_AFTER_NO = 10 * MINUTE;
  var ENTER_BY = 10 * MINUTE;
  var OPTIONS_BYTES = 256;
  var ROOMS_PER_TRIP = 3;
  var CLAIM = 10 * SECOND;
  var BEAT = 45 * SECOND;
  var AWAY = 150 * SECOND;
  var DROP = 30 * MINUTE;
  var DROP_IN_GAME = 2 * HOUR;
  var IN_USE = 2 * HOUR;
  var PARTY_OF_ONE = 30 * MINUTE;
  var SEAT_CODE = /^[a-z0-9_]{1,40}$/;
  var REASONS = ["harassment", "hate", "sexual", "spam", "cheating", "name", "other"];
  var PREFS = {
    presence: ["everyone", "friends", "nobody"],
    invites: ["friends", "nobody"],
    dms: ["friends", "nobody"]
  };
  var ROOMS = {
    "sproto-coop-battle": { kind: "private", match: "sproto_coop", min: 1, seats: 4, versions: ["protocol", "fingerprint"] },
    "sproto-racer": { kind: "private", match: "sproto_racer", min: 2, seats: 6, versions: ["version", "simVersion"] },
    "sproto-fighter": { kind: "private", match: "sproto_duel", min: 2, seats: 2, versions: ["sim"] },
    sproto: { kind: "private", match: "sproto_arena", min: 2, seats: 2, versions: ["v"] },
    "sproto-arcade": { kind: "private", match: "sproto_arcade_coop", min: 2, seats: 2, versions: ["v"], options: { level: (n) => Number.isInteger(n) && Number(n) >= 1 && Number(n) <= 14 } },
    [SERVER_ONLY_GAME]: { kind: "world", match: "pb_world", min: 1, seats: 6, versions: ["proto", "sim"] }
  };
  var NO_ROOM = { kind: "none", match: "", min: 1, seats: PARTY_MAX };
  var isMature = (game) => game === SERVER_ONLY_GAME;
  function createServer(hub) {
    const people = /* @__PURE__ */ new Map();
    const parties = /* @__PURE__ */ new Map();
    const trips = [];
    const reports = [];
    let world = null;
    function person(id) {
      let found = people.get(id);
      if (!found) {
        found = {
          prefs: { presence: "friends", invites: "friends", dms: "friends" },
          friends: /* @__PURE__ */ new Set(),
          sent: /* @__PURE__ */ new Set(),
          hidden: /* @__PURE__ */ new Set(),
          blocks: /* @__PURE__ */ new Set(),
          asked: /* @__PURE__ */ new Map(),
          invited: /* @__PURE__ */ new Map(),
          plaza: null,
          play: null,
          beatSid: null
        };
        people.set(id, found);
      }
      return found;
    }
    const nameOf = (id) => hub.find(id)?.name ?? "";
    const blocked2 = (a, b) => person(a).blocks.has(b) || person(b).blocks.has(a);
    const blockedIn = (party, id) => party.members.some((member) => blocked2(member.id, id));
    const askedAt = (from, to) => person(from).asked.get(to) ?? 0;
    const requestsTo = (id) => [...people.keys()].filter((other) => person(other).sent.has(id)).reverse().sort((a, b) => askedAt(b, id) - askedAt(a, id));
    const friendsChanged = (...ids) => ids.forEach((id) => hub.notify(id, { code: 1104, subject: "friends_changed", content: {} }));
    const isAlive = (matchId) => matchId !== null && hub.realtime.matchesByLabel().some((match) => match.matchId === matchId);
    function befriend(a, b) {
      for (const [me, other] of [[a, b], [b, a]]) {
        person(me).friends.add(other);
        person(me).sent.delete(other);
        person(me).hidden.delete(other);
      }
    }
    function addFriend(me, other) {
      const mine = person(me);
      if (mine.friends.has(other)) return 0;
      if (person(other).sent.has(me) || person(other).hidden.has(me) && !blocked2(me, other)) {
        if (mine.friends.size + mine.sent.size + mine.hidden.size >= FRIENDS_MAX) throw refuse("friends_full");
        befriend(me, other);
        friendsChanged(me, other);
        return 0;
      }
      if (mine.sent.has(other) || mine.hidden.has(other)) return 1;
      if (mine.blocks.has(other)) throw refuse("blocked_by_you");
      const now = hub.now();
      const before = mine.asked.get(other);
      if (before !== void 0 && now - before < ASK_AGAIN) throw refuse("rate_limited", void 0, { retryAt: before + ASK_AGAIN });
      const lastHour = [...mine.asked.values()].filter((at) => now - at < HOUR).sort((a, b) => a - b);
      if (lastHour.length >= ASKS_PER_HOUR) throw refuse("rate_limited", void 0, { retryAt: lastHour[0] + HOUR });
      if (mine.sent.size + mine.hidden.size >= REQUESTS_MAX) throw refuse("requests_full");
      if (mine.friends.size + mine.sent.size + mine.hidden.size >= FRIENDS_MAX) throw refuse("friends_full");
      mine.asked.set(other, now);
      if (person(other).blocks.has(me)) mine.hidden.add(other);
      else {
        mine.sent.add(other);
        friendsChanged(other);
      }
      friendsChanged(me);
      return 1;
    }
    function removeFriend(ctx, other) {
      const me = ctx.player.id;
      const mine = person(me);
      const theirs = person(other);
      if (mine.friends.has(other)) {
        if (ctx.scope !== "hub") throw refuse("wrong_scope");
        mine.friends.delete(other);
        theirs.friends.delete(me);
      } else if (mine.blocks.has(other)) {
        throw refuse("not_found");
      } else if (mine.hidden.delete(other) || !mine.sent.delete(other) && !theirs.sent.delete(me)) {
        return friendsChanged(me);
      }
      friendsChanged(me, other);
    }
    function block(me, other) {
      const mine = person(me);
      const theirs = person(other);
      if (!mine.blocks.has(other) && mine.blocks.size >= BLOCKS_MAX) throw refuse("blocks_full");
      mine.blocks.add(other);
      const noticed = [theirs.friends.delete(me), theirs.sent.delete(me), mine.sent.has(other)].includes(true);
      for (const list of [mine.friends, mine.sent, mine.hidden]) list.delete(other);
      friendsChanged(me, ...noticed ? [other] : []);
      for (const party2 of parties.values()) {
        for (const [id, invite2] of party2.invites) {
          if (blocked2(invite2.from, invite2.to) || blockedIn(party2, invite2.to)) party2.invites.delete(id);
        }
      }
      const party = partyOf(me);
      if (party?.members.some((member) => member.id === other)) leave(party, party.leader === me ? other : me);
    }
    const fresh = (beat) => beat !== null && hub.now() - beat.at < AWAY;
    function shardOf(id) {
      const { play, plaza } = person(id);
      return fresh(plaza) && !fresh(play) ? plaza.shard : void 0;
    }
    function placeOf(id, viewer) {
      const { play, plaza } = person(id);
      if (fresh(play)) {
        const { game } = play;
        return isMature(game) && !hub.find(viewer)?.matureOk ? { where: "game" } : { where: "game", game };
      }
      return { where: fresh(plaza) ? "plaza" : "offline" };
    }
    function openPartyOf(friend, viewer) {
      const party = partyOf(friend);
      if (!party || party.open !== "friends" || person(friend).prefs.presence === "nobody") return null;
      if (!person(viewer).friends.has(friend) || !person(viewer).friends.has(party.leader)) return null;
      if (party.kicked.has(viewer) || blockedIn(party, viewer)) return null;
      return party;
    }
    function friendsOf(viewer, state5) {
      const mine = person(viewer);
      const row = (userId, as) => ({ userId, username: nameOf(userId), online: false, state: as });
      const friends = [...mine.friends].reverse().map((id) => {
        const shown2 = person(id).prefs.presence === "nobody" ? { where: "offline" } : placeOf(id, viewer);
        const party = openPartyOf(id, viewer);
        const joinable = party !== null && party.members.length < PARTY_MAX && partyOf(viewer) !== party && !hub.find(viewer)?.guest;
        return { ...row(id, 0), online: shown2.where !== "offline", place: { ...shown2, joinable } };
      });
      const waiting = [...mine.sent, ...mine.hidden].reverse().sort((a, b) => askedAt(viewer, b) - askedAt(viewer, a));
      const all = [
        ...friends,
        ...waiting.map((id) => row(id, 1)),
        ...requestsTo(viewer).slice(0, RECEIVED_SHOWN).map((id) => row(id, 2)),
        ...[...mine.blocks].reverse().map((id) => row(id, 3))
      ];
      return state5 === void 0 ? all : all.filter((friend) => friend.state === state5);
    }
    const here = (member) => hub.now() - member.seenAt < AWAY;
    const memberOf = (party, id) => party.members.find((member) => member.id === id);
    const openTrip = (party) => trips.find((trip) => trip.party === party && trip.closedAt === null);
    function partyOf(id) {
      for (const party of parties.values()) if (memberOf(party, id)) return party;
      return null;
    }
    function changed(party, ...also) {
      party.rev += 1;
      party.changedAt = hub.now();
      for (const id of /* @__PURE__ */ new Set([...party.members.map((member) => member.id), ...also])) {
        hub.notify(id, { code: 1101, subject: "party_changed", content: { partyId: party.id, rev: party.rev } });
      }
    }
    function makeParty(leader) {
      const party = { id: hub.nextId("party"), rev: 1, leader, open: "invite", members: [], kicked: /* @__PURE__ */ new Set(), invites: /* @__PURE__ */ new Map(), changedAt: hub.now() };
      party.members.push({ id: leader, seenAt: hub.now() });
      parties.set(party.id, party);
      return party;
    }
    function handOver(party) {
      const leader = memberOf(party, party.leader);
      if (leader && here(leader)) return false;
      const next = party.members.find(here) ?? (leader ? void 0 : party.members[0]);
      if (!next) return false;
      party.leader = next.id;
      return true;
    }
    function takeOut(party, id) {
      party.members = party.members.filter((member) => member.id !== id);
      for (const trip of trips) {
        const seat = trip.party === party.id ? trip.seats.get(id) : void 0;
        if (!seat || seat.state === "failed" || seat.state === "declined") continue;
        Object.assign(seat, { state: seat.state === "joined" ? "joined" : "failed", code: "removed" });
      }
      handOver(party);
      checkTrip(party.id);
      if (!party.members.length) end(party);
    }
    function leave(party, id) {
      takeOut(party, id);
      changed(party, id);
    }
    function end(party) {
      const trip = openTrip(party.id);
      if (trip) close(trip);
      parties.delete(party.id);
    }
    function sweep(party) {
      const now = hub.now();
      const before = party.members.map((member) => member.id);
      for (const { id, seenAt } of [...party.members]) {
        const redeemedAt = hub.openSession(id)?.redeemedAt ?? null;
        const inGame = redeemedAt !== null && now - redeemedAt < DROP_IN_GAME;
        if (now - seenAt >= DROP && !inGame) takeOut(party, id);
      }
      for (const [id, invite2] of party.invites) if (now >= invite2.expiresAt) party.invites.delete(id);
      if (before.length === 1 && party.members.length === 1 && !party.invites.size && now - party.changedAt >= PARTY_OF_ONE) {
        party.members = [];
        end(party);
      }
      const trip = openTrip(party.id);
      const tripOver = trip?.matchId && !isAlive(trip.matchId) ? roomGone(trip) === "ended" : false;
      const news = [handOver(party), checkTrip(party.id), tripOver, before.length !== party.members.length];
      if (news.includes(true)) changed(party, ...before);
    }
    function current(id) {
      const party = partyOf(id);
      if (party) sweep(party);
      return partyOf(id);
    }
    function lead(id) {
      const party = current(id);
      if (!party) throw refuse("not_in_party");
      if (party.leader !== id) throw refuse("not_leader");
      return party;
    }
    function viewOf(party, ctx) {
      const me = ctx.player.id;
      const mayRejoin = (one) => {
        const seat = one.seats.get(me);
        return one.party === party.id && !!seat && ["entered", "joined"].includes(seat.state) && seat.code !== "removed" && isAlive(one.matchId);
      };
      const trip = openTrip(party.id) ?? trips.filter(mayRejoin).pop();
      const plaza = person(party.leader).plaza;
      const leaderShard = ctx.scope === "hub" && placeOf(party.leader, me).where === "plaza" ? plaza?.shard : void 0;
      const mine = memberOf(party, me)?.blocked;
      return {
        partyId: party.id,
        rev: party.rev,
        leaderId: party.leader,
        open: party.open,
        max: PARTY_MAX,
        members: party.members.map((member) => ({
          userId: member.id,
          name: nameOf(member.id),
          leader: member.id === party.leader,
          state: here(member) ? "here" : "away",
          ...placeOf(member.id, me)
        })),
        travel: trip ? travelView(trip) : null,
        ...leaderShard ? { leaderShard } : {},
        ...mine ? { blocked: mine } : {}
      };
    }
    function travelView(trip) {
      return {
        travelId: trip.id,
        game: trip.game,
        room: trip.room,
        enterBy: trip.enterBy,
        seats: [...trip.seats].map(([userId, { state: state5, code }]) => ({ userId, state: code === "removed" ? "failed" : state5, ...code ? { code } : {} }))
      };
    }
    function invitesOf(id) {
      for (const party of parties.values()) sweep(party);
      return [...parties.values()].flatMap(
        (party) => [...party.invites].filter(([, invite2]) => invite2.to === id).map(([inviteId, invite2]) => ({ inviteId, partyId: party.id, from: { userId: invite2.from, name: nameOf(invite2.from) }, size: party.members.length, expiresAt: invite2.expiresAt }))
      );
    }
    function invite(me, other) {
      const now = hub.now();
      const last = person(me).invited.get(other);
      const again = last ? Math.max(last.at + INVITE_AGAIN, last.refusedAt + INVITE_AFTER_NO) : 0;
      if (now < again) throw refuse("rate_limited", void 0, { retryAt: again });
      const mine = current(me);
      if (mine && mine.leader !== me) throw refuse("not_leader");
      if (mine && mine.members.length >= PARTY_MAX) throw refuse("party_full");
      if (!person(me).friends.has(other)) throw refuse("not_allowed");
      const party = mine ?? makeParty(me);
      person(me).invited.set(other, { at: now, refusedAt: -INVITE_AFTER_NO });
      party.kicked.delete(other);
      if (!mine) changed(party);
      if (memberOf(party, other) || person(other).prefs.invites === "nobody" || blockedIn(party, other)) return;
      for (const [id, old] of party.invites) if (old.to === other) party.invites.delete(id);
      const inviteId = hub.nextId("invite");
      party.invites.set(inviteId, { from: me, to: other, expiresAt: now + INVITE_TTL });
      const { from, ...rest } = invitesOf(other).find((one) => one.inviteId === inviteId);
      hub.notify(other, { code: 1102, subject: "party_invite", content: { ...rest, from: from.userId, name: from.name } });
    }
    function join(me, party) {
      if (memberOf(party, me)) return party;
      if (blockedIn(party, me)) throw refuse("invite_invalid");
      if (party.members.length >= PARTY_MAX) throw refuse("party_full");
      const old = partyOf(me);
      if (old) leave(old, me);
      party.members.push({ id: me, seenAt: hub.now() });
      for (const [id, open] of party.invites) if (open.to === me || blocked2(open.to, me)) party.invites.delete(id);
      changed(party);
      return party;
    }
    function respond(me, inviteId, accept) {
      const party = [...parties.values()].find((one) => one.invites.has(inviteId));
      if (party) sweep(party);
      const found = party?.invites.get(inviteId);
      if (!party || found?.to !== me) throw refuse("invite_invalid");
      if (accept) join(me, party);
      else {
        party.invites.delete(inviteId);
        const asked = person(found.from).invited.get(me);
        if (asked) asked.refusedAt = hub.now();
      }
    }
    const isLive = (seat, trip) => seat.state === "joined" || seat.state === "entered" && (seat.code === "" || hub.now() < trip.enterBy) || seat.state === "held" && trip.closedAt === null && hub.now() < trip.enterBy;
    const roster = (trip) => [...trip.seats].filter(([, seat]) => isLive(seat, trip)).map(([id]) => id);
    function close(trip, code = "") {
      trip.closedAt = hub.now();
      trip.closedCode = code;
    }
    function checkTrip(party) {
      const trip = openTrip(party);
      if (!trip) return false;
      const late = hub.now() >= trip.enterBy;
      const lapsed = [...trip.seats.values()].filter((seat) => late && seat.state === "held");
      for (const seat of lapsed) Object.assign(seat, { state: "failed", code: "too_late" });
      const live = roster(trip).length;
      if (trip.matchId === null && live < trip.min) close(trip, "party_too_small");
      else if (live === 0 || late && (trip.matchId === null || trip.room !== "private")) close(trip);
      return lapsed.length > 0 || trip.closedAt !== null;
    }
    function roomGone(trip) {
      if (trip.closedAt !== null) return "ended";
      const someoneWasIn = [...trip.seats.values()].some((seat) => seat.state === "joined");
      if (trip.rooms >= ROOMS_PER_TRIP || hub.now() >= trip.enterBy || someoneWasIn) {
        close(trip);
        return "ended";
      }
      trip.matchId = null;
      trip.creatingAt = null;
      return "retry";
    }
    function travel(me, body) {
      const party = lead(me);
      if (body.cancel === true) {
        const trip2 = openTrip(party.id);
        if (trip2) {
          close(trip2);
          changed(party);
        }
        return party;
      }
      const game = canonicalGameId(text(body, "game"));
      if (!game) throw refuse("bad_game", "Unknown game");
      const room = ROOMS[game] ?? NO_ROOM;
      const options = body.options ?? {};
      if (typeof options !== "object" || options === null || Array.isArray(options)) throw refuse("bad_options");
      const known = (key) => Object.prototype.hasOwnProperty.call(room.options ?? {}, key) && room.options[key](options[key]);
      if (JSON.stringify(options).length > OPTIONS_BYTES || !Object.keys(options).every(known)) throw refuse("bad_options");
      const named = body.members;
      if (named !== void 0 && !(Array.isArray(named) && named.every((id) => typeof id === "string"))) throw refuse("bad_json");
      const asked = named ? /* @__PURE__ */ new Set([me, ...named]) : new Set(party.members.map((member) => member.id));
      const can = party.members.filter((member) => asked.has(member.id) && (member.id === me || here(member))).map((member) => member.id);
      const cannot = [...asked].filter((id) => !can.includes(id));
      if (named && cannot.length) {
        const away = party.members.filter((member) => cannot.includes(member.id) && member.blocked?.game !== game);
        for (const member of away) member.blocked = { game, code: "away" };
        if (away.length) changed(party);
        throw refuse("members_unavailable", void 0, { userIds: cannot });
      }
      if (can.length > room.seats) throw refuse("party_too_large", void 0, { seats: room.seats, size: can.length });
      if (can.length < room.min) throw refuse("party_too_small", void 0, { min: room.min });
      const old = openTrip(party.id);
      if (old) close(old);
      const trip = {
        id: hub.nextId("travel"),
        party: party.id,
        leader: me,
        game,
        room: room.kind,
        min: room.min,
        options,
        versions: null,
        matchId: null,
        rooms: 0,
        creatingAt: null,
        enterBy: hub.now() + ENTER_BY,
        closedAt: null,
        closedCode: "",
        seats: new Map(can.map((id) => [id, { state: "held", code: "", sid: null }]))
      };
      trips.push(trip);
      for (const member of party.members) member.blocked = cannot.includes(member.id) ? { game, code: "away" } : void 0;
      changed(party);
      const content = { partyId: party.id, travelId: trip.id, game, enterBy: trip.enterBy };
      for (const id of can) hub.notify(id, { code: 1103, subject: "party_travel", content });
      return party;
    }
    function tripChanged(trip) {
      checkTrip(trip.party);
      const party = parties.get(trip.party);
      if (party) changed(party);
    }
    function stay(me, travelId) {
      const trip = trips.find((one) => one.id === travelId);
      const seat = trip?.seats.get(me);
      if (!trip || !seat || seat.code === "removed") throw refuse("not_on_travel");
      if (seat.state !== "held" && seat.state !== "entered") return;
      Object.assign(seat, { state: "declined", code: "" });
      tripChanged(trip);
    }
    function mayEnter(ctx, { game, travel: travelId, confirm }) {
      const me = ctx.player.id;
      if (isMature(game) && !ctx.player.matureOk) throw refuse("mature_required");
      const trip = trips.find((one) => one.id === travelId);
      const seat = trip?.seats.get(me);
      if (!trip || !seat || seat.code === "removed") throw refuse("not_on_travel");
      if (trip.game !== game) throw refuse("travel_wrong_game");
      if (seat.state === "failed" || seat.state === "declined") throw refuse("travel_closed");
      const open = trip.closedAt === null && hub.now() < trip.enterBy;
      if (!open && (seat.state === "held" || !isAlive(trip.matchId))) throw refuse("travel_closed");
      if (confirm) return;
      const used = sessionInUse(ctx);
      if (used !== null && used !== seat.sid) throw refuse("in_game");
      if (seat.state !== "held") throw refuse("already_travelling", void 0, { inUse: used !== null });
    }
    function sessionInUse(ctx) {
      const session = hub.openSession(ctx.player.id);
      if (!session || session.redeemedAt === null) return null;
      const { play, beatSid } = person(ctx.player.id);
      const beats = play !== null && play.sid === session.sid && ctx.now - play.at < AWAY;
      const mayPlay = beatSid !== session.sid && ctx.now - session.redeemedAt < IN_USE;
      return beats || mayPlay ? session.sid : null;
    }
    function enter(ctx, request, session) {
      const mine = person(ctx.player.id);
      mine.play = null;
      mine.beatSid = null;
      const trip = request.travel ? trips.find((one) => one.id === request.travel) : void 0;
      const seat = trip?.seats.get(ctx.player.id);
      if (!trip || !seat) return;
      Object.assign(seat, { sid: session.sid, code: "", state: seat.state === "joined" ? "joined" : "entered" });
      const party = parties.get(trip.party);
      if (party) changed(party);
    }
    function mySeat(ctx) {
      for (const trip of trips) {
        const seat = trip.seats.get(ctx.player.id);
        if (seat && seat.sid === ctx.session.sid) return { trip, seat };
      }
      return null;
    }
    function openRoom(trip) {
      if (trip.room === "world" && isAlive(world)) return world;
      const going = roster(trip);
      const strings = Object.fromEntries(Object.entries(trip.options).map(([key, value]) => [key, String(value)]));
      const names = JSON.stringify(Object.fromEntries(going.map((id) => [id, nameOf(id)])));
      const who = JSON.stringify(going);
      const params = { ...strings, party: "1", private: "1", code: "", leader: trip.leader, names, roster: who, players: who, waitS: "60", joinS: "120" };
      let matchId;
      try {
        matchId = hub.realtime.createMatch(ROOMS[trip.game].match, params);
      } catch (error) {
        if (error.code !== "match_not_found") throw error;
        matchId = hub.realtime.createMatch();
      }
      if (trip.room === "world") world = matchId;
      return matchId;
    }
    function setCode(trip, seat, code) {
      if (seat.state !== "entered") return;
      if (seat.code === code) return;
      seat.code = code;
      tripChanged(trip);
    }
    function arrival(ctx, versions) {
      const mine = mySeat(ctx);
      if (!mine || mine.seat.state === "declined") return null;
      const { trip, seat } = mine;
      const answer = (state5, more = {}) => ({
        travelId: trip.id,
        game: trip.game,
        room: trip.room,
        state: state5,
        ...more,
        leaderId: trip.leader,
        seats: roster(trip).map((userId) => ({ userId, name: nameOf(userId) })),
        options: trip.options
      });
      if (seat.state === "failed") return answer("ended", { code: seat.code });
      if (trip.room === "none") return answer("solo");
      const needed = ROOMS[trip.game]?.versions ?? [];
      const want = trip.versions ?? Object.fromEntries(needed.map((key) => [key, versions[key] ?? "set by the server"]));
      if ([...needed, ...Object.keys(want)].some((key) => typeof versions[key] !== "string" || versions[key] !== want[key])) {
        setCode(trip, seat, "version_mismatch");
        throw refuse("version_mismatch", "This page is out of date", { want });
      }
      trip.versions ??= Object.fromEntries(Object.entries(versions).map(([key, value]) => [key, String(value)]));
      setCode(trip, seat, "");
      for (; ; ) {
        if (checkTrip(trip.party)) tripChanged(trip);
        if (trip.matchId !== null) {
          if (isAlive(trip.matchId)) return answer("ready", { matchId: trip.matchId });
          if (roomGone(trip) === "ended") return answer("ended", { code: "room_ended" });
        }
        if (trip.closedAt !== null) {
          if (trip.closedCode) return answer("ended", { code: trip.closedCode });
          return trip.rooms > 0 ? answer("ended", { code: "room_ended" }) : null;
        }
        const age = trip.creatingAt === null ? CLAIM : hub.now() - trip.creatingAt;
        if (age < CLAIM) return answer("wait", { retryMs: age < 5 * SECOND ? 500 : 2e3 });
        try {
          trip.matchId = openRoom(trip);
        } catch {
          trip.creatingAt = null;
          setCode(trip, seat, "room_failed");
          throw refuse("room_failed");
        }
        trip.rooms += 1;
        trip.creatingAt = null;
      }
    }
    function arrived(ctx, body) {
      const mine = mySeat(ctx);
      if (!mine || mine.trip.id !== body.travelId || mine.seat.state !== "entered" && mine.seat.state !== "joined") throw refuse("not_on_travel");
      const { trip, seat } = mine;
      if (seat.state === "joined") return;
      if (body.ok === true && trip.matchId === null) throw refuse("not_on_travel");
      const code = SEAT_CODE.test(text(body, "code")) ? text(body, "code") : "failed";
      if (body.ok === true) Object.assign(seat, { state: "joined", code: "" });
      else Object.assign(seat, { state: code === "version_mismatch" || code === "room_failed" ? "entered" : "failed", code });
      tripChanged(trip);
    }
    return {
      person,
      shardOf,
      reports,
      trips,
      partyOf,
      current,
      makeParty,
      befriend,
      addFriend,
      removeFriend,
      block,
      friendsOf,
      openPartyOf,
      requestsTo,
      viewOf,
      invitesOf,
      invite,
      join,
      respond,
      lead,
      leave,
      handOver,
      changed,
      memberOf,
      travel,
      stay,
      mayEnter,
      enter,
      arrival,
      arrived,
      sweepAll: () => [...parties.values()].forEach(sweep)
    };
  }
  var serverOf = (hub) => hub.state("social", () => createServer(hub));
  var any = (run) => (ctx, body) => {
    if (ctx.session && ctx.session.closedAt !== null) throw refuse("session_closed");
    sized(body, BODY_MAX);
    return run(ctx, body);
  };
  var plazaOnly = (run) => {
    const checked = any(run);
    return (ctx, body) => {
      if (ctx.scope !== "hub") throw refuse("wrong_scope");
      return checked(ctx, body);
    };
  };
  var gameOnly = (run) => {
    const checked = any(run);
    return (ctx, body) => {
      if (ctx.scope !== "game") throw refuse("wrong_scope");
      return checked(ctx, body);
    };
  };
  function signedIn(ctx) {
    if (ctx.player.guest) throw refuse("sign_in_required");
  }
  function otherIn(body, key = "userId") {
    const id = body[key];
    if (typeof id !== "string" || !id) throw refuse("bad_json", `${key} is required`);
    return id;
  }
  function contact(ctx, body) {
    const id = otherIn(body);
    if (id === ctx.player.id) throw refuse("self");
    if (!ctx.hub.find(id)) throw refuse("not_found");
    return id;
  }
  var friendRpcs = {
    "friends.list": any((ctx, body) => {
      const { state: state5 } = body;
      if (state5 !== void 0 && ![0, 1, 2, 3].includes(state5)) throw refuse("bad_json");
      return { friends: serverOf(ctx.hub).friendsOf(ctx.player.id, state5) };
    }),
    "friends.add": any((ctx, body) => {
      if (body.userId === void 0 === (body.username === void 0)) throw refuse("bad_json", "userId or username");
      if (body.username !== void 0 && ctx.scope !== "hub") throw refuse("wrong_scope");
      signedIn(ctx);
      const named = body.username === void 0 ? void 0 : ctx.hub.players().find((player) => player.name === body.username);
      const id = body.username === void 0 ? otherIn(body) : named?.id;
      if (id === ctx.player.id) throw refuse("self");
      const other = id === void 0 ? null : ctx.hub.find(id);
      if (!other || other.guest) throw refuse("not_found");
      return { state: serverOf(ctx.hub).addFriend(ctx.player.id, other.id) };
    }),
    "friends.remove": any((ctx, body) => {
      serverOf(ctx.hub).removeFriend(ctx, otherIn(body));
      return { ok: true };
    }),
    "friends.block": any((ctx, body) => {
      serverOf(ctx.hub).block(ctx.player.id, contact(ctx, body));
      return { ok: true };
    }),
    "friends.unblock": plazaOnly((ctx, body) => {
      if (!serverOf(ctx.hub).person(ctx.player.id).blocks.delete(otherIn(body))) throw refuse("not_found");
      ctx.hub.notify(ctx.player.id, { code: 1104, subject: "friends_changed", content: {} });
      return { ok: true };
    }),
    "social.beat": any((ctx, body) => {
      const server = serverOf(ctx.hub);
      const me = ctx.player.id;
      const mine = server.person(me);
      if (body.shard !== void 0 && typeof body.shard !== "string") throw refuse("bad_json");
      if (ctx.session) {
        mine.play = { at: ctx.now, game: ctx.session.game, sid: ctx.session.sid };
        mine.beatSid = ctx.session.sid;
      } else {
        const shard = body.shard === void 0 ? server.shardOf(me) : body.shard;
        mine.plaza = { at: ctx.now, ...shard ? { shard } : {} };
      }
      const joined = server.partyOf(me);
      if (joined) server.memberOf(joined, me).seenAt = ctx.now;
      const parties = ctx.hub.has("party.v1");
      const party = parties ? server.current(me) : null;
      return {
        rev: party?.rev ?? 0,
        party: party ? server.viewOf(party, ctx) : null,
        invites: parties ? server.invitesOf(me).length : 0,
        requests: server.requestsTo(me).length,
        nextMs: BEAT
      };
    }),
    "social.prefs": any((ctx, body) => {
      const { prefs } = serverOf(ctx.hub).person(ctx.player.id);
      if (body.set === void 0) return prefs;
      if (ctx.scope !== "hub") throw refuse("wrong_scope");
      const patch = body.set;
      const known = (key) => Object.prototype.hasOwnProperty.call(PREFS, key) && PREFS[key].includes(patch[key]);
      if (!patch || typeof patch !== "object" || !Object.keys(patch).every(known)) throw refuse("bad_json");
      return Object.assign(prefs, patch);
    }),
    "social.report": any((ctx, body) => {
      const target = text(body, "userId");
      if (target === ctx.player.id || !ctx.hub.find(target)) throw refuse("bad_target");
      if (!REASONS.includes(body.reason)) throw refuse("bad_reason");
      serverOf(ctx.hub).reports.push({ from: ctx.player.id, ...body });
      return { ok: true };
    })
  };
  var partyRpcs = {
    "party.get": any((ctx) => {
      const server = serverOf(ctx.hub);
      const party = server.current(ctx.player.id);
      return { party: party ? server.viewOf(party, ctx) : null, invites: server.invitesOf(ctx.player.id) };
    }),
    "party.invite": plazaOnly((ctx, body) => {
      signedIn(ctx);
      serverOf(ctx.hub).invite(ctx.player.id, otherIn(body));
      return { sent: true };
    }),
    "party.respond": any((ctx, body) => {
      signedIn(ctx);
      if (typeof body.accept !== "boolean") throw refuse("bad_json");
      const server = serverOf(ctx.hub);
      server.respond(ctx.player.id, otherIn(body, "inviteId"), body.accept);
      const party = server.current(ctx.player.id);
      return { party: party ? server.viewOf(party, ctx) : null };
    }),
    "party.join": plazaOnly((ctx, body) => {
      signedIn(ctx);
      const server = serverOf(ctx.hub);
      server.sweepAll();
      const friend = otherIn(body, "friendId");
      const theirs = server.partyOf(friend);
      const party = theirs && server.memberOf(theirs, ctx.player.id) ? theirs : server.openPartyOf(friend, ctx.player.id);
      if (!party) throw refuse("invite_invalid");
      return { party: server.viewOf(server.join(ctx.player.id, party), ctx) };
    }),
    "party.leave": any((ctx) => {
      const server = serverOf(ctx.hub);
      const party = server.partyOf(ctx.player.id);
      if (party) server.leave(party, ctx.player.id);
      return { ok: true };
    }),
    "party.set": plazaOnly((ctx, body) => {
      const keys = Object.keys(body);
      const value = body[keys[0] ?? ""];
      const valid = keys[0] === "open" ? value === "invite" || value === "friends" : (keys[0] === "kick" || keys[0] === "leader") && typeof value === "string";
      if (keys.length !== 1 || !valid) throw refuse("bad_json");
      const server = serverOf(ctx.hub);
      const party = server.lead(ctx.player.id);
      if (keys[0] === "open") {
        party.open = value;
        server.changed(party);
      } else if (value !== ctx.player.id && server.memberOf(party, value)) {
        if (keys[0] === "kick") {
          party.kicked.add(value);
          server.leave(party, value);
        } else {
          party.leader = value;
          server.changed(party);
        }
      }
      return { party: server.viewOf(party, ctx) };
    }),
    "party.travel": plazaOnly((ctx, body) => {
      const server = serverOf(ctx.hub);
      return { party: server.viewOf(server.travel(ctx.player.id, body), ctx) };
    }),
    "party.stay": any((ctx, body) => {
      serverOf(ctx.hub).stay(ctx.player.id, otherIn(body, "travelId"));
      return { ok: true };
    }),
    "party.arrival": gameOnly((ctx, body) => {
      const versions = body.versions ?? {};
      if (typeof versions !== "object" || Array.isArray(versions)) throw refuse("bad_json");
      return { arrival: serverOf(ctx.hub).arrival(ctx, versions) };
    }),
    "party.arrived": gameOnly((ctx, body) => {
      if (typeof body.ok !== "boolean") throw refuse("bad_json");
      otherIn(body, "travelId");
      serverOf(ctx.hub).arrived(ctx, body);
      return { ok: true };
    })
  };
  var socialArea = {
    name: "social",
    rpcs: { "friends.v1": friendRpcs, "party.v1": partyRpcs },
    switched: ["friends.v1", "party.v1"],
    beforePortal(ctx, request) {
      if (request.travel) serverOf(ctx.hub).mayEnter(ctx, request);
    },
    onPortal(ctx, request, session) {
      serverOf(ctx.hub).enter(ctx, request, session);
    },
    onSessionClosed(hub, session) {
      const mine = serverOf(hub).person(session.userId);
      if (mine.play?.sid === session.sid) mine.play = null;
    },
    onAdvance(hub) {
      serverOf(hub).sweepAll();
    }
  };
  var cores = /* @__PURE__ */ new WeakMap();
  function makeFriends(hub, a, b) {
    cores.set(hub.realtime, hub);
    if (a !== b) serverOf(hub).befriend(a, b);
  }
  function behind(hub) {
    const me = hub.player();
    me.befriend(me);
    return serverOf(cores.get(hub.realtime));
  }
  function seedSocial(hub, given) {
    const server = behind(hub);
    const me = hub.player().id;
    for (const [id, other] of Object.entries(given.others ?? {})) {
      hub.player(id);
      if (other.asked) server.person(id).sent.add(me);
      if (other.blocksYou) server.block(id, me);
      if (other.blockedByYou) server.block(me, id);
    }
    if (!given.party) return;
    const { leader, members, open = "invite" } = given.party;
    const party = server.makeParty(hub.player(leader).id);
    party.open = open;
    for (const id of members) if (id !== leader) server.join(hub.player(id).id, party);
  }
  async function mockArrival(options) {
    const { game, size, state: state5 = "ready" } = options;
    const hub = createMockHub();
    const server = behind(hub);
    const ids = Array.from({ length: size }, (_, i) => `player-${i + 1}`);
    ids.forEach((id, i) => Object.assign(hub.player(id), { name: `Player ${i + 1}`, matureOk: true }));
    seedSocial(hub, { party: { leader: ids[0], members: ids } });
    const { party } = await hub.plaza().rpc("party.travel", { game });
    const trip = server.trips.find((one) => one.id === party.travel.travelId);
    if (state5 === "solo") trip.room = "none";
    const pages = [];
    for (const id of ids) pages.push(hub.page(game, { hash: await hub.enter(game, { player: id, travel: trip.id }), device: id }));
    if (state5 === "wait") trip.creatingAt = hub.now();
    if (state5 === "ended") Object.assign(trip, { matchId: "over", rooms: ROOMS_PER_TRIP });
    return { hub, page: pages[0], others: pages.slice(1), travelId: trip.id };
  }

  // packages/hub-sdk/src/mock/ghosts.ts
  var FORMAT = 1;
  var BODY_MAX2 = 4096;
  var HPOS_LONGEST = 18788;
  var NOBU_LONGEST = 44204;
  var GHOST_BODY_MAX = NOBU_LONGEST + 2048;
  var PUT_EVERY_MS = 5e3;
  var BOARD_ROWS = 50;
  var BEST_MAX = 5;
  var FRIENDS_MAX2 = 20;
  var HPOS_TICKS_MAX = 36e3;
  var HPOS_BYTES_MAX = 14e3;
  var HPOS_FAR = 131072;
  var HPOS_LOOKS = 15;
  var HPOS_FALLS = [3, 10, 11, 12];
  var HPOS_PULL = 0.21875;
  var HPOS_TEXT = /^HPOSGHOST\|1\|z1_retro_rush_hills:1\|([1-9]\d{0,4})\|([0-9a-f]{1,8})\|((?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?)\|([0-9a-f]{1,8})$/;
  var HPOS_COURSE = /^(?:0|[1-9a-f][0-9a-f]{0,7})$/;
  var NOBU_TEXT = /^\{[A-Za-z0-9+/=[\]{}",:.-]+\}$/;
  var NOBU_STEP = 0.1;
  var NOBU_SLACK = 0.05;
  var NOBU_SAMPLES_MAX = 3001;
  var NOBU_LIST_MAX = 64;
  var NOBU_FAR = 1e4;
  var NOBU_TRIALS = ["1v2", "2v2", "3v2", "4", "6", "5"];
  function checksum(text2) {
    let h = 2166136261;
    for (let i = 0; i < text2.length; i += 1) h = Math.imul(h ^ text2.charCodeAt(i), 16777619);
    return (h >>> 0).toString(16);
  }
  function hposPoints(raw, ticks) {
    let at = 0;
    const byte = () => raw.charCodeAt(at++) || 0;
    const count = () => {
      let v = 0;
      for (let unit = 1; unit <= 2097152; unit *= 128) {
        const b = byte();
        v += (b & 127) * unit;
        if (b < 128) return v;
      }
      return NaN;
    };
    const signed = () => {
      const v = count();
      return v % 2 ? -(v + 1) / 2 : v / 2;
    };
    let [t, x, y, turn, look] = [0, 0, 0, 0, -1];
    let [speedX, speedY, span] = [0, 0, 0];
    while (at < raw.length) {
      const head = count();
      const dt = Math.floor(head / 8);
      const pull = HPOS_FALLS.includes(look & 15) ? HPOS_PULL * (span + dt) * dt / 2 : 0;
      if (head & 1) look = byte();
      if (head & 2) turn += signed();
      const both = head & 4 ? byte() : -1;
      const dx = Math.round(speedX * dt) + (both < 0 ? signed() : (both >> 4) - 8);
      const dy = Math.round(speedY * dt + pull) + (both < 0 ? signed() : (both & 15) - 8);
      t += dt;
      x += dx;
      y += dy;
      if (!(dt >= 1 && Math.abs(x) <= HPOS_FAR && Math.abs(y) <= HPOS_FAR && Math.abs(turn) <= HPOS_FAR)) return false;
      if (look > 31 || (look & 15) >= HPOS_LOOKS) return false;
      [speedX, speedY, span] = [dx / dt, dy / dt, dt];
    }
    return at === raw.length && t === ticks;
  }
  function hposTicks(text2, course) {
    const [, time, layout, points = "", sum = ""] = text2.length <= HPOS_LONGEST && HPOS_TEXT.exec(text2) || [];
    if (layout === void 0 || layout !== course || sum !== checksum(text2.slice(0, -sum.length - 1))) return 0;
    const raw = atob(points);
    return Number(time) <= HPOS_TICKS_MAX && raw.length <= HPOS_BYTES_MAX && hposPoints(raw, Number(time)) ? Number(time) : 0;
  }
  var isWhole = (value, least, most) => Number.isInteger(value) && Number(value) >= least && Number(value) <= most;
  function nobuMs(raw, variant) {
    const { ms, n, o, q, holds, cuts, d } = raw;
    if (raw.v !== FORMAT || raw.variant !== variant || !isWhole(ms, 1, Infinity) || !isWhole(n, 2, NOBU_SAMPLES_MAX)) return 0;
    if (!Array.isArray(o) || o.length !== 3 || !o.every((value) => typeof value === "number" && Math.abs(value) <= NOBU_FAR)) return 0;
    if (typeof q !== "number" || !(q > 0 && q <= 0.1)) return 0;
    let secs = ms / 1e3;
    let last = 0;
    if (!Array.isArray(holds) || holds.length > NOBU_LIST_MAX) return 0;
    for (const hold of holds) {
      if (!Array.isArray(hold) || !isWhole(hold[0], last, ms) || !isWhole(hold[1], 0, Infinity)) return 0;
      last = hold[0];
      secs += hold[1] / 1e3;
    }
    const spare = (n - 1) * NOBU_STEP - secs;
    if (spare < -NOBU_SLACK || spare > NOBU_STEP + NOBU_SLACK) return 0;
    last = 0;
    if (!Array.isArray(cuts) || cuts.length > NOBU_LIST_MAX) return 0;
    for (const cut of cuts) {
      if (!Array.isArray(cut) || cut.length !== 7 || !cut.every((value) => isWhole(value, -NOBU_FAR * 100, NOBU_FAR * 100))) return 0;
      if (cut[0] < last || cut[0] / 1e3 > (n - 1) * NOBU_STEP + NOBU_SLACK) return 0;
      last = cut[0];
    }
    return typeof d === "string" && d.length === n * 12 && /^[A-Za-z0-9+/]+$/.test(d) ? ms : 0;
  }
  var hpos = (ranked) => ({
    game: "hpos10i",
    board: `hpos10i_act_time:${ranked ? "" : "open"}:`,
    isCourse: (value) => typeof value === "string" && HPOS_COURSE.test(value),
    timeOf: hposTicks,
    onBoard: (ticks) => Math.round(ticks / 60)
  });
  var nobu = (variant) => ({
    game: "nobu",
    board: `nobu_trial_time:${variant}:`,
    isCourse: (value) => Number.isInteger(value) && Number(value) >= 1 && Number(value) <= 9999,
    timeOf(text2) {
      if (text2.length > NOBU_LONGEST || !NOBU_TEXT.test(text2)) return 0;
      try {
        return nobuMs(JSON.parse(text2), variant);
      } catch {
        return 0;
      }
    },
    onBoard: (ms) => ms
  });
  function trackOf(name, ranked) {
    if (name === "z1a1") return hpos(ranked);
    return typeof name === "string" && NOBU_TRIALS.includes(name) ? nobu(name) : null;
  }
  var state3 = (hub) => hub.state("ghosts", () => ({ ghosts: /* @__PURE__ */ new Map(), puts: /* @__PURE__ */ new Map() }));
  var scores = (hub) => hub.state("core", () => ({ keys: /* @__PURE__ */ new Map(), earnedToday: /* @__PURE__ */ new Map(), verseToday: /* @__PURE__ */ new Map(), verseEarned: /* @__PURE__ */ new Map(), scores: /* @__PURE__ */ new Map(), posts: /* @__PURE__ */ new Map(), notes: 0 })).scores;
  function ghostOf(hub, track, userId) {
    const ghost = state3(hub).ghosts.get(track.board + userId);
    const row = scores(hub).get(track.board + userId);
    return ghost && row !== void 0 && track.onBoard(ghost.time) >= row ? ghost : null;
  }
  function listed(ctx, player, as) {
    const list = socialArea.rpcs["friends.v1"]["friends.list"];
    const { friends } = list({ ...ctx, player, scope: "hub", game: null, session: null }, { state: as });
    return friends.map((friend) => friend.userId);
  }
  function blocked(ctx, other) {
    return listed(ctx, ctx.player, 3).includes(other.id) || listed(ctx, other, 3).includes(ctx.player.id);
  }
  var shownName = (player) => player.name.replace(/[^A-Za-z0-9 _.-]/g, "").slice(0, 24) || player.id.slice(0, 8);
  var served = (put, run) => (ctx, body) => {
    if (!ctx.session) throw refuse("wrong_scope");
    if (ctx.session.closedAt !== null) throw refuse("session_closed");
    if (put) {
      if (ctx.player.guest) throw refuse("sign_in_required");
      const { puts } = state3(ctx.hub);
      const page = `${ctx.game}:${ctx.player.id}`;
      if (ctx.now - (puts.get(page) ?? -Infinity) < PUT_EVERY_MS) throw refuse("rate_limited");
      puts.set(page, ctx.now);
    }
    sized(body, put ? GHOST_BODY_MAX : BODY_MAX2);
    const track = trackOf(body.track, ctx.session.ranked);
    if (!track || track.game !== ctx.game) throw refuse("bad_track");
    if (!track.isCourse(body.course)) throw refuse("bad_json");
    if (!put && !(Number.isInteger(body.format) && Number(body.format) >= 1)) throw refuse("bad_json");
    return run(ctx, body, track);
  };
  var ghostRpcs = {
    "ghosts.put": served(true, (ctx, body, track) => {
      const { text: text2, course } = body;
      if (typeof text2 !== "string" || !text2) throw refuse("bad_json");
      const time = track.timeOf(text2, course);
      if (!time) throw refuse("bad_ghost");
      const key = track.board + ctx.player.id;
      const row = scores(ctx.hub).get(key);
      if (row === void 0 || track.onBoard(time) < row) throw refuse("no_score");
      const old = ghostOf(ctx.hub, track, ctx.player.id);
      if (old && old.course === course && old.format === FORMAT && old.time <= time) return { kept: false, time: old.time };
      state3(ctx.hub).ghosts.set(key, { time, course, format: FORMAT, text: text2 });
      return { kept: true, time };
    }),
    "ghosts.list": served(false, (ctx, body, track) => {
      const friendIds = ctx.hub.has("friends.v1") ? listed(ctx, ctx.player, 0) : [];
      const board = [...scores(ctx.hub)].filter(([key]) => key.startsWith(track.board)).map(([key, value]) => ({ userId: key.slice(track.board.length), value })).sort((a, b) => a.value - b.value || (a.userId < b.userId ? -1 : 1));
      const rows = board.flatMap(({ userId }, place) => {
        const player = ctx.hub.find(userId);
        const ghost = ghostOf(ctx.hub, track, userId);
        if (!player || !ghost || ghost.course !== body.course || ghost.format !== body.format || blocked(ctx, player)) return [];
        return [{ userId, name: shownName(player), time: ghost.time, place }];
      });
      const others = rows.filter((row) => row.userId !== ctx.player.id).sort((a, b) => a.time - b.time || (a.userId < b.userId ? -1 : 1));
      const shown2 = (row) => ({ userId: row.userId, name: row.name, time: row.time });
      return {
        mine: rows.filter((row) => row.userId === ctx.player.id).map(shown2)[0] ?? null,
        friends: others.filter((row) => friendIds.includes(row.userId)).slice(0, FRIENDS_MAX2).map(shown2),
        best: others.filter((row) => row.place < BOARD_ROWS).slice(0, BEST_MAX).map(shown2)
      };
    }),
    "ghosts.get": served(false, (ctx, body, track) => {
      if (typeof body.userId !== "string" || !body.userId) throw refuse("bad_json");
      const player = ctx.hub.find(body.userId);
      const ghost = player && !blocked(ctx, player) ? ghostOf(ctx.hub, track, player.id) : null;
      return ghost && ghost.course === body.course && ghost.format === body.format ? { time: ghost.time, text: ghost.text } : { time: null };
    })
  };
  var ghostsArea = {
    name: "ghosts",
    rpcs: { "ghosts.v1": ghostRpcs },
    switched: ["ghosts.v1"],
    onAdvance(hub) {
      cores2.set(hub.realtime, hub);
    }
  };
  var cores2 = /* @__PURE__ */ new WeakMap();

  // packages/hub-sdk/src/mock/identity.ts
  function state4(ctx) {
    return ctx.hub.state("identity", () => ({ signedOut: /* @__PURE__ */ new Set(), imported: /* @__PURE__ */ new Set() }));
  }
  function sessionState(ctx, session) {
    if (sessionIsOpen(session, ctx.now)) return "open";
    if (state4(ctx).signedOut.has(session.sid)) return "signed_out";
    if (ctx.now >= session.leaseUntil) return "expired";
    return ctx.hub.openSession(ctx.player.id) ? "superseded" : "closed";
  }
  function importKey(ctx) {
    const { game } = requireGame(ctx);
    if (ctx.player.guest) throw refuse("sign_in_required", "Sign in to a hub account first");
    return `${ctx.player.id}
${game}`;
  }
  var reset = {
    "account.reset_status": () => ({ available: false }),
    "account.reset_request": (ctx) => {
      requireHub(ctx);
      throw refuse("reset_unavailable", "Password reset by email is not available yet");
    },
    "account.reset_confirm": (ctx) => {
      requireHub(ctx);
      throw refuse("reset_invalid", "This link does not work any more");
    }
  };
  var identityArea = {
    name: "identity",
    profile(ctx) {
      if (!ctx.hub.has("identity.v1")) return {};
      const { player, session } = ctx;
      return {
        account: { name: player.guest ? null : player.name, guest: player.guest, matureOk: player.matureOk },
        ...session ? { session: { state: sessionState(ctx, session), leaseUntil: session.leaseUntil } } : {}
      };
    },
    rpcs: {
      "identity.v1": {
        ...reset,
        "account.sign_out": (ctx) => {
          requireHub(ctx);
          const { signedOut } = state4(ctx);
          for (const session of ctx.hub.sessions(ctx.player.id)) {
            signedOut.add(session.sid);
            ctx.hub.closeSession(session);
          }
          return { ok: true };
        },
        "account.mature_set": (ctx, body) => {
          if (ctx.scope === "game" && ctx.game !== SERVER_ONLY_GAME) throw refuse("wrong_scope", "This game cannot store the 18+ answer");
          if (typeof body.ok !== "boolean") throw refuse("bad_json", "ok must be boolean");
          ctx.player.matureOk = body.ok;
          return { matureOk: body.ok };
        }
      },
      "import.v1": {
        "account.import_get": (ctx) => ({ decision: state4(ctx).imported.has(importKey(ctx)) ? "imported" : null, name: ctx.player.name }),
        "account.import_decide": (ctx, body) => {
          const key = importKey(ctx);
          if (body.decision !== "imported") throw refuse("bad_decision", 'Only "imported" is stored');
          const { imported } = state4(ctx);
          const first = !imported.has(key);
          imported.add(key);
          return { decision: "imported", first };
        }
      }
    }
  };

  // packages/hub-sdk/src/mock/hub.ts
  var MOCK_HUB_URL = "https://hub.test/";
  var TICKET_MS = 6e4;
  var LEASE_MS = 6 * 36e5;
  var ACCESS_MS = 2 * 36e5;
  var REFRESH_MS = 7 * 864e5;
  var FIRST_DEVICE = "device-1";
  var hubs = 0;
  function encodeToken(token, session, hub) {
    const claims = {
      tid: `token-${token.n}`,
      uid: token.userId,
      usn: token.userId,
      vrs: session ? { scope: "game", game: session.game, sid: session.sid, ranked: session.ranked ? "1" : "0" } : { scope: "hub" },
      iat: Math.floor(token.issuedAt / 1e3),
      exp: Math.floor(token.expiresAt / 1e3)
    };
    const part = (value) => bytesToBase64Url(new TextEncoder().encode(JSON.stringify(value)));
    return `${part({ alg: "HS256", typ: "JWT" })}.${part(claims)}.mock${hub}`;
  }
  var unauthenticated = () => new HubSdkError("auth_failed", '{"code":16,"message":"unauthenticated"}', 401);
  var copy = (value) => value === void 0 ? value : JSON.parse(JSON.stringify(value));
  function createMockHub(options = {}) {
    const features = options.features ?? HUB_FEATURES;
    const clock = options.now ?? (() => Date.now());
    const areas = [identityArea, itemsArea, socialArea, ghostsArea];
    const catalog = catalogOf(options.items);
    const mainId = options.player?.id ?? "player-1";
    const scripts = globalThis;
    const SdkError = options.HubSdkError ?? scripts.HubSDK?.HubSdkError ?? HubSdkError;
    let number = hubs += 1;
    let offset = 0;
    let counters = /* @__PURE__ */ new Map();
    let accounts = /* @__PURE__ */ new Map();
    let sessions = [];
    let usedTickets = /* @__PURE__ */ new Set();
    let tokens = /* @__PURE__ */ new Map();
    let refreshTokens = /* @__PURE__ */ new Map();
    let states = /* @__PURE__ */ new Map();
    let devices = /* @__PURE__ */ new Map();
    let failures = [];
    let network = "up";
    let log = [];
    let realtime = newRealtime();
    const now = () => clock() + offset;
    function newRealtime() {
      return createMockRealtimeServer({
        now: () => clock() + offset,
        // A socket belongs to the page the player is on: their game while a session is open, else the plaza.
        rpc: ({ userId }, id, body) => {
          const session = core.openSession(userId);
          return dispatch(id, context(userId, session?.redeemedAt ? session : null), body ?? {});
        }
      });
    }
    function nextId(kind) {
      const n = (counters.get(kind) ?? 0) + 1;
      counters.set(kind, n);
      return `${kind}-${n}`;
    }
    function account(id, given = {}) {
      const known = accounts.get(id);
      if (known) return known;
      const seed = id === mainId ? { name: "Player One", ...options.player } : given;
      const owned = { relics: /* @__PURE__ */ new Map(), items: /* @__PURE__ */ new Map() };
      const saves = /* @__PURE__ */ new Map();
      const player = {
        id,
        name: seed.name ?? id,
        guest: seed.guest ?? false,
        matureOk: seed.matureOk ?? false,
        verse: 0,
        tickets: {},
        get relics() {
          return [...owned.relics.keys()];
        },
        get items() {
          return ownedItems(owned).map((item) => item.id);
        },
        give(itemId) {
          if (isRelicId(itemId)) {
            if (!owned.relics.has(itemId)) owned.relics.set(itemId, now());
            return;
          }
          if (!catalog.has(itemId)) throw new Error(`The hub has no item "${itemId}"`);
          if (!player.items.includes(itemId)) owned.items.set(itemId, { qty: 1, at: now(), from: "event" });
        },
        befriend(other) {
          const id2 = typeof other === "string" ? account(other).player.id : other.id;
          makeFriends(core, id, id2);
        },
        save(game, data) {
          const current = saves.get(game) ?? { data: null, updatedAt: 0 };
          if (data === void 0) return copy(current);
          const version = `mock-${Number((current.version ?? "mock-0").slice(5)) + 1}`;
          const next = { data: copy(data), updatedAt: now(), version };
          saves.set(game, next);
          return copy(next);
        }
      };
      const made = { player, owned, saves, revoked: { hub: 0, game: 0 } };
      accounts.set(id, made);
      return made;
    }
    const playerOf = (id = mainId) => account(id).player;
    function end(session) {
      if (session.closedAt !== null) return;
      session.closedAt = now();
      for (const area of areas) area.onSessionClosed?.(core, session);
    }
    const core = {
      get realtime() {
        return realtime;
      },
      storyBosses: bossesOf(options.storyBosses, catalog),
      catalog,
      now,
      nextId,
      // Parties need the heartbeat of friends, and are off without them.
      has: (feature) => features.includes(feature) && (feature !== "party.v1" || features.includes("friends.v1")),
      isOff: (feature) => features.length > 0 && !core.has(feature) && areas.some((area) => area.switched?.includes(feature)),
      // The main player is there from the start: others can find them before a test has named them.
      find: (id) => (id === mainId ? account(id) : accounts.get(id))?.player ?? null,
      owned: (id) => account(id).owned,
      players: () => [account(mainId), ...accounts.values()].map((a) => a.player).filter((player, i, all) => all.indexOf(player) === i),
      openSession: (userId) => sessions.find((s) => s.userId === userId && s.closedAt === null) ?? null,
      sessions: (userId) => sessions.filter((s) => s.userId === userId),
      closeSession(session) {
        usedTickets.add(session.ticket);
        end(session);
      },
      revokeTokens(userId, scope) {
        const { revoked } = account(userId);
        const upTo = counters.get("token") ?? 0;
        if (scope !== "game") revoked.hub = upTo;
        if (scope !== "hub") revoked.game = upTo;
      },
      notify: (userId, notification) => realtime.notify?.(userId, notification),
      state(area, make) {
        if (!states.has(area)) states.set(area, make());
        return states.get(area);
      }
    };
    function context(userId, session) {
      return { player: playerOf(userId), scope: session ? "game" : "hub", game: session?.game ?? null, session, now: now(), hub: core };
    }
    function issue(userId, session) {
      nextId("token");
      const token = { userId, scope: session ? "game" : "hub", sid: session?.sid ?? null, issuedAt: now(), expiresAt: now() + ACCESS_MS, n: counters.get("token") };
      const access = encodeToken(token, session, number);
      const refreshToken = `refresh-${number}-${token.n}`;
      tokens.set(access, token);
      refreshTokens.set(refreshToken, { ...token, expiresAt: now() + REFRESH_MS });
      return { token: access, refreshToken };
    }
    function check(token) {
      if (!token || token.expiresAt <= now()) return null;
      return token.n <= account(token.userId).revoked[token.scope] ? null : token;
    }
    const host = {
      openPortal(ctx, request2) {
        for (const area of areas) area.beforePortal?.(ctx, request2);
        for (const session2 of sessions) if (session2.userId === ctx.player.id) end(session2);
        const session = {
          sid: nextId("sid"),
          userId: ctx.player.id,
          game: request2.game,
          ranked: request2.ranked,
          ticket: nextId("ticket"),
          openedAt: ctx.now,
          ticketUntil: ctx.now + TICKET_MS,
          leaseUntil: ctx.now + LEASE_MS,
          redeemedAt: null,
          closedAt: null,
          credited: 0
        };
        sessions.push(session);
        for (const area of areas) area.onPortal?.(ctx, request2, session);
        return session;
      },
      profile(ctx) {
        if (!features.length) return {};
        const extra = { features: features.filter(core.has) };
        for (const area of areas) Object.assign(extra, area.profile?.(ctx));
        return extra;
      },
      grant: (ctx, event) => areas.flatMap((area) => area.onEvent?.(ctx, event) ?? [])
    };
    const base = coreRpcs(host);
    const names = /* @__PURE__ */ new Set(["*", "authenticateDevice", "authenticateCustom", "sessionRefresh", ...Object.keys(base), ...areas.flatMap((area) => Object.values(area.rpcs).flatMap((rpcs) => Object.keys(rpcs ?? {})))]);
    const groups = new Set([...names].map((name) => name.split(".")[0]));
    const switchedOff = () => {
      throw refuse("unsupported", "This is switched off");
    };
    function find(id) {
      if (Object.prototype.hasOwnProperty.call(base, id)) return base[id];
      for (const area of areas) {
        for (const [feature, rpcs] of Object.entries(area.rpcs)) {
          if (!rpcs || !Object.prototype.hasOwnProperty.call(rpcs, id)) continue;
          if (core.has(feature)) {
            return (ctx, body) => {
              sized(body, id === "ghosts.put" ? GHOST_BODY_MAX : void 0);
              return rpcs[id](ctx, body);
            };
          }
          if (core.isOff(feature)) return switchedOff;
        }
      }
      return null;
    }
    function dispatch(id, ctx, body) {
      const fn = find(id);
      if (!fn) throw new HubSdkError("rpc_failed", `{"code":5,"message":"RPC function not found: ${id}"}`, 404);
      return copy(fn(ctx, body)) ?? {};
    }
    function takeFailure(rpc, admit) {
      const planned = failures.find((f) => f.left > 0 && (f.rpc === rpc || f.rpc === "*"));
      if (!planned) return null;
      const { how } = planned;
      if (how === "session_closed" || typeof how === "object" && how.status === void 0) admit?.();
      planned.left -= 1;
      return how;
    }
    async function request(rpc, userId, body, run, admit, scope = "game") {
      try {
        return await answer(rpc, userId, body, run, admit, scope);
      } catch (error) {
        if (SdkError === HubSdkError || !(error instanceof HubSdkError)) throw error;
        throw new SdkError(error.code, error.message, error.status, error.capLeft, error.sessionCapLeft, error.dailyCapLeft, error.details);
      }
    }
    async function answer(rpc, userId, body, run, admit, scope) {
      log.push({ rpc, userId, body: copy(body) });
      const how = network !== "up" && scope === "game" ? network : takeFailure(rpc, admit);
      await Promise.resolve();
      if (how === "timeout") throw timeoutError("Hub request", 15e3);
      if (how === "offline") throw new TypeError("Failed to fetch");
      if (how === "session_closed") throw refuse("session_closed");
      if (how && typeof how === "object") {
        const { error, status, ...details } = how;
        if (status !== void 0) throw new HubSdkError(error, error, status);
        throw refuse(error, error, details);
      }
      if (how === "lost_answer") {
        try {
          run();
        } catch {
        }
        throw new TypeError("Failed to fetch");
      }
      return run();
    }
    function deviceOf(id) {
      const known = devices.get(id) ?? { local: memoryKeyValue(), outbox: /* @__PURE__ */ new Map() };
      devices.set(id, known);
      return known;
    }
    const client = {
      get outbox() {
        return deviceOf(FIRST_DEVICE).outbox;
      },
      async authenticateDevice(deviceId) {
        return request("authenticateDevice", "", { deviceId }, () => {
          const userId = `guest-${deviceId}`;
          if (!accounts.has(userId)) account(userId, { guest: true, name: userId });
          return { ...issue(userId, null), userId };
        }, void 0, "hub");
      },
      async authenticateCustom(id, _create, vars) {
        return request("authenticateCustom", "", { id, ...vars }, () => {
          const session = sessions.find((s) => `t:${s.ticket}` === id);
          if (!session || usedTickets.has(session.ticket) || session.ticketUntil <= now()) throw unauthenticated();
          usedTickets.add(session.ticket);
          if (session.game !== vars?.game) throw unauthenticated();
          if (session.closedAt === null) session.redeemedAt = now();
          return { ...issue(session.userId, session), userId: session.userId };
        });
      },
      async sessionRefresh(refreshToken) {
        const known = refreshTokens.get(refreshToken);
        return request("sessionRefresh", known?.userId ?? "", {}, () => {
          const token = check(known);
          if (!token) throw unauthenticated();
          return issue(token.userId, sessions.find((s) => s.sid === token.sid) ?? null);
        }, void 0, known?.scope);
      },
      async rpc(id, body, opts) {
        if (!opts?.token) throw new HubSdkError("unauthorized", "Missing session");
        const known = tokens.get(opts.token);
        const wire2 = copy(body);
        const owner = () => {
          const token = check(known);
          if (!token) throw new HubSdkError("rpc_failed", '{"code":16,"message":"Auth token invalid"}', 401);
          return token;
        };
        const run = () => {
          const token = owner();
          return dispatch(id, context(token.userId, sessions.find((s) => s.sid === token.sid) ?? null), wire2);
        };
        return request(id, known?.userId ?? "", wire2, run, owner, known?.scope);
      }
    };
    function plaza(playerId) {
      const player = playerOf(playerId);
      let login = issue(player.id, null);
      const rpc = async (id, body = {}) => {
        const held = tokens.get(login.token);
        if (held && held.expiresAt <= now() && check(refreshTokens.get(login.refreshToken))) login = issue(player.id, null);
        return client.rpc(id, body, { token: login.token });
      };
      let social = null;
      return {
        player,
        rpc,
        get social() {
          return social ??= createSocial({ rpc, supports: core.has });
        }
      };
    }
    function page(game, opts = {}, tab = memoryKeyValue()) {
      const { local, outbox } = deviceOf(opts.device ?? FIRST_DEVICE);
      const location2 = { host: `play.${new URL(MOCK_HUB_URL).host}`, pathname: `/${game}/`, search: opts.search ?? "", hash: opts.hash ?? "" };
      const referrer = opts.referrer ?? (/(^#|&)(t|signin)=/.test(location2.hash) ? MOCK_HUB_URL : "");
      let gone = null;
      const replaceUrl = (url) => {
        const next = new URL(url, `https://${location2.host}${location2.pathname}`);
        location2.pathname = next.pathname;
        location2.search = next.search;
        location2.hash = next.hash;
      };
      const visit = { hubUrl: MOCK_HUB_URL, session: tab, now, referrer, location: location2, replaceUrl };
      return {
        visit,
        env: {
          client: { ...client, outbox },
          hubUrl: MOCK_HUB_URL,
          local,
          session: tab,
          now,
          visit,
          readHash: () => location2.hash,
          writeHash: (hash) => {
            location2.hash = hash;
          },
          assign: (url) => {
            gone = url;
          },
          releasePointer: () => void 0,
          clearBeforeUnload: () => void 0
        },
        address: () => `${location2.pathname}${location2.search}${location2.hash}`,
        left: () => gone,
        reload: (fragment) => page(game, { ...opts, search: location2.search, hash: fragment ?? location2.hash, referrer: void 0 }, tab)
      };
    }
    const lowHint = (graphics) => graphics === "low" ? "&g=low" : "";
    const hub = {
      client,
      get realtime() {
        return realtime;
      },
      player: playerOf,
      page: (game, opts) => page(game, opts),
      plaza,
      async enter(game, opts = {}) {
        const body = { game, ranked: opts.ranked === true };
        if (opts.travel) {
          delete body.ranked;
          body.travel = opts.travel;
        }
        if (opts.confirm) body.confirm = true;
        const { ticket } = await plaza(opts.player).rpc("portal.enter", body);
        return `#t=${ticket}${lowHint(opts.graphics)}`;
      },
      async signIn(url, opts = {}) {
        const params = new URLSearchParams(new URL(url, MOCK_HUB_URL).hash.slice(1));
        const game = canonicalGameId(params.get("signin") ?? "");
        const state5 = params.get("state") ?? "";
        if (!game || !/^[A-Za-z0-9_-]{43}$/.test(state5)) throw new Error(`The hub opens the plaza for "${url}": that is no sign-in request`);
        const rest = `&state=${state5}${lowHint(opts.graphics)}`;
        if (opts.cancel) return `#signin=cancelled${rest}`;
        const { ticket } = await plaza(opts.player).rpc("portal.enter", { game, ranked: false });
        return `#t=${ticket}${rest}`;
      },
      fail(rpc, how, times = 1) {
        const group = /^([a-z]\w*)\.[a-z]/.exec(rpc)?.[1];
        if (!names.has(rpc) && (!group || groups.has(group))) throw new Error(`The mock hub has no function "${rpc}", so that failure would never come. Use the hub's name, such as "loadout.equip", or "*"`);
        if (times > 0) failures.push({ rpc, how, left: times });
        else failures = failures.filter((planned) => rpc !== "*" && planned.rpc !== rpc);
      },
      network(state5) {
        network = state5;
      },
      calls: (rpc) => log.filter((call) => rpc === void 0 || call.rpc === rpc),
      now,
      advance(ms) {
        offset += ms;
        for (const area of areas) area.onAdvance?.(core);
      },
      reset() {
        number = hubs += 1;
        offset = 0;
        counters = /* @__PURE__ */ new Map();
        accounts = /* @__PURE__ */ new Map();
        sessions = [];
        usedTickets = /* @__PURE__ */ new Set();
        tokens = /* @__PURE__ */ new Map();
        refreshTokens = /* @__PURE__ */ new Map();
        states = /* @__PURE__ */ new Map();
        devices = /* @__PURE__ */ new Map();
        failures = [];
        network = "up";
        log = [];
        realtime = newRealtime();
      }
    };
    return hub;
  }
  return __toCommonJS(mock_exports);
})();
