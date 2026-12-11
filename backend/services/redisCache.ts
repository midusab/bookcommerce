import process from 'node:process';
import { Redis } from 'ioredis';

const KEY_PREFIX = 'melibrary:';
const MAX_MEM_ENTRIES = 250;

interface MemoryEntry {
  value: string | Buffer;
  expiresAtMs: number;
}

const memStore = new Map<string, MemoryEntry>();
let redisClient: Redis | null = null;
let redisReady = false;
let redisInitialized = false;
let loggedOfflineNotice = false;

function getRedisClient(): Redis | null {
  if (redisInitialized) return redisClient;
  redisInitialized = true;

  if (process.env.REDIS_DISABLED === 'true') {
    return null;
  }

  const redisUrl = (process.env.REDIS_URL || 'redis://127.0.0.1:6379').trim();
  try {
    const client = new Redis(redisUrl, {
      lazyConnect: true,
      enableOfflineQueue: false,
      connectTimeout: 1200,
      maxRetriesPerRequest: 1,
      retryStrategy(times) {
        // Gentle backoff so local dev without Redis stays silent and fast
        return Math.min(times * 2500, 30_000);
      },
    });

    client.on('ready', () => {
      redisReady = true;
      loggedOfflineNotice = false;
      console.log('[redis] Connected for high-speed caching.');
    });

    client.on('end', () => {
      redisReady = false;
    });

    client.on('error', () => {
      redisReady = false;
      if (!loggedOfflineNotice) {
        loggedOfflineNotice = true;
        console.warn('[redis] Redis unreachable — using fast in-memory LRU fallback until Redis is available.');
      }
    });

    // Kick off non-blocking background connection
    void client.connect().catch(() => {
      redisReady = false;
    });

    redisClient = client;
    return client;
  } catch {
    redisClient = null;
    return null;
  }
}

function setMemory(key: string, value: string | Buffer, ttlSeconds: number): void {
  if (memStore.has(key)) memStore.delete(key);
  memStore.set(key, {
    value,
    expiresAtMs: Date.now() + ttlSeconds * 1000,
  });
  while (memStore.size > MAX_MEM_ENTRIES) {
    const oldest = memStore.keys().next().value;
    if (oldest !== undefined) memStore.delete(oldest);
    else break;
  }
}

function getMemory(key: string): string | Buffer | null {
  const entry = memStore.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAtMs) {
    memStore.delete(key);
    return null;
  }
  // Refresh LRU order
  memStore.delete(key);
  memStore.set(key, entry);
  return entry.value;
}

export type CacheHitTier = 'REDIS-HIT' | 'MEM-HIT' | 'MISS';

export async function cacheGetJson<T>(
  key: string
): Promise<{ data: T | null; tier: CacheHitTier }> {
  const fullKey = `${KEY_PREFIX}${key}`;
  const client = getRedisClient();

  if (client && redisReady) {
    try {
      const raw = await client.get(fullKey);
      if (raw !== null) {
        const parsed = JSON.parse(raw) as T;
        return { data: parsed, tier: 'REDIS-HIT' };
      }
    } catch {
      // Fall through to memory cache
    }
  }

  const memVal = getMemory(fullKey);
  if (typeof memVal === 'string') {
    try {
      return { data: JSON.parse(memVal) as T, tier: 'MEM-HIT' };
    } catch {
      memStore.delete(fullKey);
    }
  }

  return { data: null, tier: 'MISS' };
}

export async function cacheSetJson(
  key: string,
  value: unknown,
  ttlSeconds: number
): Promise<void> {
  const fullKey = `${KEY_PREFIX}${key}`;
  const serialized = JSON.stringify(value);
  setMemory(fullKey, serialized, ttlSeconds);

  const client = getRedisClient();
  if (client && redisReady) {
    try {
      await client.set(fullKey, serialized, 'EX', Math.max(1, Math.round(ttlSeconds)));
    } catch {
      // Memory cache still holds the entry
    }
  }
}

export async function cacheGetBuffer(
  key: string
): Promise<{ data: Buffer | null; tier: CacheHitTier }> {
  const fullKey = `${KEY_PREFIX}${key}`;
  const client = getRedisClient();

  if (client && redisReady) {
    try {
      const buf = await client.getBuffer(fullKey);
      if (buf && buf.length > 0) {
        return { data: buf, tier: 'REDIS-HIT' };
      }
    } catch {
      // Fall through to memory cache
    }
  }

  const memVal = getMemory(fullKey);
  if (Buffer.isBuffer(memVal)) {
    return { data: memVal, tier: 'MEM-HIT' };
  }

  return { data: null, tier: 'MISS' };
}

export async function cacheSetBuffer(
  key: string,
  buffer: Buffer,
  ttlSeconds: number
): Promise<void> {
  const fullKey = `${KEY_PREFIX}${key}`;
  setMemory(fullKey, buffer, ttlSeconds);

  const client = getRedisClient();
  if (client && redisReady) {
    try {
      await client.set(fullKey, buffer, 'EX', Math.max(1, Math.round(ttlSeconds)));
    } catch {
      // Memory cache still holds the entry
    }
  }
}

export async function cacheDelete(key: string): Promise<void> {
  const fullKey = `${KEY_PREFIX}${key}`;
  memStore.delete(fullKey);

  const client = getRedisClient();
  if (client && redisReady) {
    try {
      await client.del(fullKey);
    } catch {
      // Non-fatal
    }
  }
}

export function getRedisCacheStatus(): {
  connected: boolean;
  mode: 'redis' | 'memory-fallback';
  memoryEntries: number;
} {
  // Ensure client connection is initialized
  getRedisClient();
  return {
    connected: redisReady,
    mode: redisReady ? 'redis' : 'memory-fallback',
    memoryEntries: memStore.size,
  };
}
