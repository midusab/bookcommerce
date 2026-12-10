/**
 * Health-aware Round-Robin Load Balancer with Circuit Breaker & Jittered Backoff.
 * Zero external dependencies; distributes gateway traffic across configured upstream URLs.
 */
export class GatewayLoadBalancer {
  constructor({
    name,
    urls,
    failureThreshold = 3,
    cooldownMs = 20_000,
    timeoutMs = 12_000,
  }) {
    this.name = name;
    this.failureThreshold = failureThreshold;
    this.cooldownMs = cooldownMs;
    this.timeoutMs = timeoutMs;
    this.cursor = 0;

    const unique = Array.from(new Set(urls.map((u) => u.replace(/\/+$/, '')).filter(Boolean)));
    this.nodes = unique.map((url) => ({
      url,
      consecutiveFailures: 0,
      circuitOpenUntilMs: 0,
      totalRequests: 0,
      totalFailures: 0,
      avgLatencyMs: 0,
    }));
  }

  selectNode() {
    if (this.nodes.length === 0) {
      throw new Error(`No upstream URLs configured for ${this.name}`);
    }
    const now = Date.now();
    // Round-robin over healthy or half-open nodes
    for (let i = 0; i < this.nodes.length; i += 1) {
      const idx = (this.cursor + i) % this.nodes.length;
      const node = this.nodes[idx];
      if (now >= node.circuitOpenUntilMs) {
        this.cursor = (idx + 1) % this.nodes.length;
        return node;
      }
    }
    // All circuits open: pick the node closest to cooldown expiry
    return [...this.nodes].sort((a, b) => a.circuitOpenUntilMs - b.circuitOpenUntilMs)[0];
  }

  recordSuccess(node, latencyMs) {
    node.consecutiveFailures = 0;
    node.circuitOpenUntilMs = 0;
    node.totalRequests += 1;
    node.avgLatencyMs =
      node.avgLatencyMs === 0
        ? Math.round(latencyMs)
        : Math.round(node.avgLatencyMs * 0.8 + latencyMs * 0.2);
  }

  recordFailure(node) {
    node.consecutiveFailures += 1;
    node.totalRequests += 1;
    node.totalFailures += 1;
    if (node.consecutiveFailures >= this.failureThreshold) {
      node.circuitOpenUntilMs = Date.now() + this.cooldownMs;
    }
  }

  async request(path, init = {}, { retryable = false, maxAttempts = 2, timeoutMs } = {}) {
    const effectiveTimeout = timeoutMs || this.timeoutMs;
    const attempts = retryable ? Math.min(maxAttempts, Math.max(1, this.nodes.length)) : 1;
    let lastError = null;

    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      const node = this.selectNode();
      const startedAt = Date.now();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), effectiveTimeout);

      try {
        const res = await fetch(`${node.url}${path}`, {
          ...init,
          signal: controller.signal,
        });
        const latencyMs = Date.now() - startedAt;

        if (res.status >= 500) {
          this.recordFailure(node);
          if (attempt < attempts) {
            const jitterMs = 80 + Math.floor(Math.random() * 140) * attempt;
            await new Promise((r) => setTimeout(r, jitterMs));
            continue;
          }
        } else {
          this.recordSuccess(node, latencyMs);
        }

        return { res, upstreamUrl: node.url, latencyMs };
      } catch (err) {
        this.recordFailure(node);
        lastError = err;
        if (attempt < attempts) {
          const jitterMs = 80 + Math.floor(Math.random() * 140) * attempt;
          await new Promise((r) => setTimeout(r, jitterMs));
          continue;
        }
      } finally {
        clearTimeout(timer);
      }
    }

    throw lastError || new Error(`All upstream nodes failed for ${this.name}`);
  }

  getHealth() {
    const now = Date.now();
    return this.nodes.map((n) => ({
      url: n.url,
      status: now < n.circuitOpenUntilMs ? 'circuit_open' : 'healthy',
      consecutiveFailures: n.consecutiveFailures,
      totalRequests: n.totalRequests,
      totalFailures: n.totalFailures,
      avgLatencyMs: n.avgLatencyMs,
    }));
  }
}
