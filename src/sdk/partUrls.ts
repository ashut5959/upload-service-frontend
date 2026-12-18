// Presigned part URLs, fetched in batches (POST /uploads/:id/presign-parts).
//
// A worker asks for the URL of the part it is about to send. On a miss the
// cache fetches that part plus the next parts waiting in the queue, so a
// 100-part file needs ~5 presign calls instead of 100. Concurrent misses share
// one request. URLs are dropped a few minutes before they expire, and a
// failed PUT drops its URL so the retry signs a fresh one.

export type PresignBatch = (partNumbers: number[]) => Promise<{
    parts: { partNumber: number; url: string }[];
    expiresIn?: number;
}>;

const EXPIRY_MARGIN_MS = 5 * 60_000;
const DEFAULT_TTL_SEC = 15 * 60; // when the server doesn't say

export class PartUrlCache {
    private urls = new Map<number, { url: string; expiresAt: number }>();
    private pending: Promise<void> | null = null;

    private fetchBatch: PresignBatch;
    // part numbers (1-based) that will be needed next, in order
    private upcoming: () => number[];
    private batchSize: number;

    constructor(fetchBatch: PresignBatch, upcoming: () => number[], batchSize = 20) {
        this.fetchBatch = fetchBatch;
        this.upcoming = upcoming;
        this.batchSize = batchSize;
    }

    async get(partNumber: number): Promise<string> {
        for (let round = 0; round < 3; round++) {
            const hit = this.urls.get(partNumber);
            if (hit && hit.expiresAt > Date.now()) return hit.url;

            if (this.pending) {
                // someone is already fetching; it may cover this part
                await this.pending.catch(() => undefined);
                continue;
            }
            this.pending = this.fetchFor(partNumber).finally(() => (this.pending = null));
            await this.pending;
        }
        // Batches kept missing this part (shouldn't happen): fetch it alone.
        await this.fetch([partNumber]);
        const hit = this.urls.get(partNumber);
        if (!hit) throw new Error(`No presigned URL for part ${partNumber}`);
        return hit.url;
    }

    invalidate(partNumber: number) {
        this.urls.delete(partNumber);
    }

    private fetchFor(partNumber: number) {
        const now = Date.now();
        const wanted = [partNumber];
        for (const n of this.upcoming()) {
            if (wanted.length >= this.batchSize) break;
            if (n === partNumber) continue;
            const hit = this.urls.get(n);
            if (!hit || hit.expiresAt <= now) wanted.push(n);
        }
        return this.fetch(wanted);
    }

    private async fetch(partNumbers: number[]) {
        const res = await this.fetchBatch(partNumbers);
        const ttlMs = (res.expiresIn ?? DEFAULT_TTL_SEC) * 1000;
        const expiresAt = Date.now() + Math.max(ttlMs - EXPIRY_MARGIN_MS, ttlMs / 2);
        for (const p of res.parts) this.urls.set(p.partNumber, { url: p.url, expiresAt });
    }
}
