import { describe, expect, it, vi } from "vitest";

// In-memory stand-in for the `locks` collection that mimics the two MongoDB behaviours withLock relies on:
//  - findOneAndUpdate with upsert fails with E11000 when the _id exists but the filter does not match
//  - deleteOne only deletes when the token matches
const store = new Map<string, { token: string; expiresAt: Date }>();
vi.mock("../config/database.js", () => ({
  db: {
    collection: () => ({
      async findOneAndUpdate(filter: { _id: string; expiresAt: { $lte: Date } }, update: { $set: { token: string; expiresAt: Date } }) {
        const existing = store.get(filter._id);
        if (existing && !(existing.expiresAt <= filter.expiresAt.$lte)) throw Object.assign(new Error("dup"), { code: 11000 });
        store.set(filter._id, { token: update.$set.token, expiresAt: update.$set.expiresAt });
        return null;
      },
      async deleteOne(filter: { _id: string; token: string }) {
        if (store.get(filter._id)?.token === filter.token) store.delete(filter._id);
        return { deletedCount: 1 };
      },
    }),
  },
}));

import { withLock } from "../utils/lock.js";

describe("withLock (per-studio mutual exclusion)", () => {
  it("serialises concurrent critical sections for the same key", async () => {
    let inside = 0;
    let maxInside = 0;
    const critical = async () =>
      withLock("studio:abc", async () => {
        inside++;
        maxInside = Math.max(maxInside, inside);
        await new Promise((r) => setTimeout(r, 20));
        inside--;
      });
    await Promise.all([critical(), critical(), critical(), critical()]);
    expect(maxInside).toBe(1);
    expect(store.size).toBe(0); // lock released
  });

  it("does not block different studios", async () => {
    let inside = 0;
    let maxInside = 0;
    const run = (key: string) =>
      withLock(key, async () => {
        inside++;
        maxInside = Math.max(maxInside, inside);
        await new Promise((r) => setTimeout(r, 20));
        inside--;
      });
    await Promise.all([run("studio:a"), run("studio:b")]);
    expect(maxInside).toBe(2);
  });

  it("releases the lock even if the critical section throws", async () => {
    await expect(withLock("studio:err", async () => { throw new Error("boom"); })).rejects.toThrow("boom");
    expect(store.has("studio:err")).toBe(false);
  });
});
