// Minimal dependency-free Redis client (RESP2 over node:net) with an in-process
// memory fallback so local development works without a Redis server.
//
// Used for refresh-session storage and login throttling counters. Keys written
// by this API are prefixed (default `vomp:`) so the database stays dedicated to
// this admin stack.

import net from 'node:net';

function parseResp(buffer) {
  if (!buffer || buffer.length === 0) return null;
  const prefix = String.fromCharCode(buffer[0]);
  const lineEnd = buffer.indexOf('\r\n');
  if (lineEnd === -1) return null;
  const line = buffer.toString('utf8', 1, lineEnd);
  const rest = buffer.subarray(lineEnd + 2);

  if (prefix === '+') return { value: line, rest };
  if (prefix === '-') return { error: new Error(line), rest };
  if (prefix === ':') return { value: Number.parseInt(line, 10), rest };
  if (prefix === '$') {
    const len = Number.parseInt(line, 10);
    if (len === -1) return { value: null, rest };
    if (rest.length < len + 2) return null;
    return { value: rest.toString('utf8', 0, len), rest: rest.subarray(len + 2) };
  }
  if (prefix === '*') {
    const count = Number.parseInt(line, 10);
    if (count === -1) return { value: null, rest };
    const items = [];
    let cursor = rest;
    for (let i = 0; i < count; i += 1) {
      const item = parseResp(cursor);
      if (!item) return null;
      if (item.error) return { error: item.error, rest: item.rest };
      items.push(item.value);
      cursor = item.rest;
    }
    return { value: items, rest: cursor };
  }
  throw new Error(`Unexpected RESP prefix: ${prefix}`);
}

function encodeCommand(args) {
  let out = `*${args.length}\r\n`;
  for (const arg of args) {
    const text = String(arg);
    out += `$${Buffer.byteLength(text, 'utf8')}\r\n${text}\r\n`;
  }
  return out;
}

class RespClient {
  constructor(url, options = {}) {
    const parsed = new URL(url);
    this.host = parsed.hostname;
    this.port = Number(parsed.port || 6379);
    this.username = parsed.username ? decodeURIComponent(parsed.username) : '';
    this.password = parsed.password ? decodeURIComponent(parsed.password) : '';
    const dbPath = parsed.pathname.replace(/^\//, '');
    this.db = dbPath ? Number(dbPath) : 0;
    this.connectTimeoutMs = options.connectTimeoutMs ?? 2500;
    this.commandTimeoutMs = options.commandTimeoutMs ?? 3000;

    this.socket = null;
    this.buffer = Buffer.alloc(0);
    this.pending = [];
    this.connecting = null;
    this.ready = false;
  }

  ensureConnected() {
    if (this.socket && this.ready && !this.socket.destroyed) return Promise.resolve();
    if (this.connecting) return this.connecting;

    this.connecting = new Promise((resolve, reject) => {
      const socket = net.createConnection({ host: this.host, port: this.port });
      this.socket = socket;
      this.buffer = Buffer.alloc(0);
      this.pending = [];
      this.ready = false;
      let settled = false;

      const fail = (error) => {
        this.ready = false;
        this.connecting = null;
        if (!settled) {
          settled = true;
          reject(error);
        }
        try {
          socket.destroy();
        } catch {
          /* ignore */
        }
      };

      const timer = setTimeout(() => fail(new Error('Redis connection timed out')), this.connectTimeoutMs);
      if (typeof timer.unref === 'function') timer.unref();

      socket.setNoDelay(true);
      socket.on('data', (chunk) => this.onData(chunk));
      socket.on('error', (error) => {
        clearTimeout(timer);
        this.onDisconnect(error);
        if (!settled) {
          settled = true;
          this.connecting = null;
          reject(error);
        }
      });
      socket.on('close', () => {
        if (!settled) {
          clearTimeout(timer);
          settled = true;
          this.connecting = null;
          reject(new Error('Redis connection closed before ready'));
        }
        this.onDisconnect(new Error('Redis connection closed'));
      });

      socket.on('connect', async () => {
        try {
          if (this.password) {
            const authArgs = this.username ? ['AUTH', this.username, this.password] : ['AUTH', this.password];
            await this.sendNow(authArgs);
          }
          if (this.db) await this.sendNow(['SELECT', String(this.db)]);
          clearTimeout(timer);
          this.ready = true;
          this.connecting = null;
          settled = true;
          resolve();
        } catch (error) {
          clearTimeout(timer);
          fail(error);
        }
      });
    });
    return this.connecting;
  }

  onData(chunk) {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    for (;;) {
      let parsed;
      try {
        parsed = parseResp(this.buffer);
      } catch (error) {
        this.onDisconnect(error);
        return;
      }
      if (!parsed) break;
      this.buffer = parsed.rest;
      const pending = this.pending.shift();
      if (!pending) continue;
      clearTimeout(pending.timer);
      if (parsed.error) pending.reject(parsed.error);
      else pending.resolve(parsed.value);
    }
  }

  onDisconnect(error) {
    this.ready = false;
    const pending = this.pending;
    this.pending = [];
    for (const item of pending) {
      clearTimeout(item.timer);
      item.reject(error || new Error('Redis connection lost'));
    }
    if (this.socket) {
      try {
        this.socket.destroy();
      } catch {
        /* ignore */
      }
    }
    this.socket = null;
  }

  sendNow(args) {
    const socket = this.socket;
    if (!socket || socket.destroyed) return Promise.reject(new Error('Redis is not connected'));
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const index = this.pending.findIndex((item) => item.timer === timer);
        if (index >= 0) this.pending.splice(index, 1);
        reject(new Error('Redis command timed out'));
      }, this.commandTimeoutMs);
      if (typeof timer.unref === 'function') timer.unref();
      this.pending.push({ resolve, reject, timer });
      socket.write(encodeCommand(args));
    });
  }

  async command(...args) {
    await this.ensureConnected();
    return this.sendNow(args);
  }

  close() {
    this.ready = false;
    if (this.socket) {
      try {
        this.socket.destroy();
      } catch {
        /* ignore */
      }
    }
    this.socket = null;
    this.connecting = null;
  }
}

function createMemoryStore() {
  const map = new Map();
  const alive = (entry) => entry && (entry.expiresAt === 0 || entry.expiresAt > Date.now());
  return {
    async get(key) {
      const entry = map.get(key);
      if (!alive(entry)) {
        if (entry) map.delete(key);
        return null;
      }
      return entry.value;
    },
    async set(key, value, ttlSeconds) {
      map.set(key, {
        value: String(value),
        expiresAt: ttlSeconds > 0 ? Date.now() + ttlSeconds * 1000 : 0,
      });
    },
    async del(key) {
      map.delete(key);
    },
    async incr(key, ttlSeconds) {
      const entry = map.get(key);
      let next = 1;
      let expiresAt = ttlSeconds > 0 ? Date.now() + ttlSeconds * 1000 : 0;
      if (alive(entry)) {
        next = (Number.parseInt(entry.value, 10) || 0) + 1;
        expiresAt = entry.expiresAt;
      }
      map.set(key, { value: String(next), expiresAt });
      return next;
    },
  };
}

export async function createStore({ redisUrl, keyPrefix = 'vomp:', logger = console } = {}) {
  const prefix = keyPrefix;
  const memory = createMemoryStore();

  const memoryFacade = {
    kind: 'memory',
    async get(key) {
      return memory.get(prefix + key);
    },
    async set(key, value, ttlSeconds) {
      return memory.set(prefix + key, value, ttlSeconds);
    },
    async del(key) {
      return memory.del(prefix + key);
    },
    async incr(key, ttlSeconds) {
      return memory.incr(prefix + key, ttlSeconds);
    },
    async ping() {
      return 'PONG';
    },
    async close() {},
  };

  if (!redisUrl) {
    logger.info?.('[store] REDIS_URL not set — using in-process memory store.');
    return memoryFacade;
  }

  const client = new RespClient(redisUrl);
  let redisOk = false;
  try {
    const pong = await client.command('PING');
    if (String(pong) !== 'PONG') throw new Error('Unexpected PING response');
    redisOk = true;
    logger.info?.(`[store] Connected to Redis at ${client.host}:${client.port} (key prefix "${prefix}")`);
  } catch (error) {
    redisOk = false;
    logger.warn?.(
      `[store] Redis unavailable (${error?.message ?? error}) — falling back to in-process memory store.`,
    );
    client.close();
  }

  async function tryRedis(fn) {
    if (!redisOk) return { ok: false };
    try {
      const value = await fn();
      return { ok: true, value };
    } catch (_firstError) {
      try {
        // The client reconnects lazily on the next command.
        const value = await fn();
        return { ok: true, value };
      } catch (secondError) {
        redisOk = false;
        logger.warn?.(`[store] Redis command failed (${secondError?.message ?? secondError}); using memory fallback.`);
        return { ok: false };
      }
    }
  }

  return {
    kind: redisOk ? 'redis' : 'memory',
    async get(key) {
      const result = await tryRedis(() => client.command('GET', prefix + key));
      if (result.ok) return result.value;
      return memory.get(prefix + key);
    },
    async set(key, value, ttlSeconds) {
      const result = await tryRedis(() => {
        if (ttlSeconds > 0) return client.command('SET', prefix + key, String(value), 'EX', String(ttlSeconds));
        return client.command('SET', prefix + key, String(value));
      });
      if (!result.ok) await memory.set(prefix + key, value, ttlSeconds);
    },
    async del(key) {
      const result = await tryRedis(() => client.command('DEL', prefix + key));
      if (!result.ok) await memory.del(prefix + key);
    },
    async incr(key, ttlSeconds) {
      const result = await tryRedis(async () => {
        const next = Number(await client.command('INCR', prefix + key));
        if (next === 1 && ttlSeconds > 0) {
          await client.command('EXPIRE', prefix + key, String(ttlSeconds));
        }
        return next;
      });
      if (result.ok) return result.value;
      return memory.incr(prefix + key, ttlSeconds);
    },
    async ping() {
      if (!redisOk) return 'MEMORY';
      const result = await tryRedis(() => client.command('PING'));
      return result.ok ? String(result.value) : 'MEMORY';
    },
    async close() {
      client.close();
    },
  };
}
