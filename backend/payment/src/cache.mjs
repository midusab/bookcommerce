/**
 * Bounded LRU + TTL in-memory cache with in-flight request coalescing (single-flight).
 * Keeps memory strictly bounded without external Redis/npm dependencies.
 */
export class BoundedTtlCache {
  constructor({ maxEntries = 2000, defaultTtlMs = 60_000 } = {}) {
    this.maxEntries = Math.max(50, maxEntries);
    this.defaultTtlMs = Math.max(100, defaultTtlMs);
    this.store = new Map();
    this.inFlight = new Map();
    this.stats = {
      hits: 0,
      misses: 0,
      evictions: 0,
      coalesced: 0,
    };
  }

  get(key) {
    const entry = this.store.get(key);
    if (!entry) {
      this.stats.misses += 1;
      return undefined;
    }
    if (Date.now() > entry.expiresAtMs) {
      this.store.delete(key);
      this.stats.misses += 1;
      return undefined;
    }
    // Refresh LRU order
    this.store.delete(key);
    this.store.set(key, entry);
    this.stats.hits += 1;
    return entry.value;
  }

  set(key, value, ttlMs = this.defaultTtlMs) {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
        this.stats.evictions += 1;
      }
    }
    this.store.set(key, {
      value,
      expiresAtMs: Date.now() + Math.max(50, ttlMs),
    });
    return value;
  }

  delete(key) {
    return this.store.delete(key);
  }

  pruneExpired() {
    const now = Date.now();
    let removed = 0;
    for (const [key, entry] of this.store.entries()) {
      if (now > entry.expiresAtMs) {
        this.store.delete(key);
        removed += 1;
      }
    }
    return removed;
  }

  /**
   * Coalesces concurrent identical async calls into one upstream execution.
   */
  async singleFlight(key, ttlMs, loaderFn) {
    const cached = this.get(key);
    if (cached !== undefined) {
      return { value: cached, fromCache: true, coalesced: false };
    }

    const existing = this.inFlight.get(key);
    if (existing) {
      this.stats.coalesced += 1;
      const value = await existing;
      return { value, fromCache: false, coalesced: true };
    }

    const promise = (async () => {
      try {
        const result = await loaderFn();
        this.set(key, result, ttlMs);
        return result;
      } finally {
        this.inFlight.delete(key);
      }
    })();

    this.inFlight.set(key, promise);
    const value = await promise;
    return { value, fromCache: false, coalesced: false };
  }

  getMetrics() {
    return {
      size: this.store.size,
      maxEntries: this.maxEntries,
      inFlight: this.inFlight.size,
      ...this.stats,
    };
  }
}
