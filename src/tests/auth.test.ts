import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

// Replace the real Better Auth instance and session resolver so these tests need no database.
vi.mock("../auth/auth.js", () => ({ auth: { handler: async () => new Response("ok") }, validatePasswordRules: () => null }));
vi.mock("../auth/auth.middleware.js", () => ({ resolveSession: vi.fn() }));
vi.mock("../config/database.js", () => ({ db: { command: vi.fn(), collection: vi.fn() }, connectDatabase: vi.fn(), closeDatabase: vi.fn() }));

import { resolveSession } from "../auth/auth.middleware.js";
import { createApp } from "../app.js";

const app = createApp();
const anonymous = () => vi.mocked(resolveSession).mockResolvedValue(null);
const signedIn = () => vi.mocked(resolveSession).mockResolvedValue({ id: "user-1", name: "Test User", email: "t@example.com", image: null });
const someId = "64b7f0f2a1b2c3d4e5f60718";

beforeEach(() => vi.resetAllMocks());

describe("Challenge 1: protected endpoints answer 401 without a valid session", () => {
  const protectedRoutes: [string, string][] = [
    ["post", "/api/studios"],
    ["delete", `/api/studios/${someId}`],
    ["patch", `/api/studios/${someId}`],
    ["put", `/api/studios/${someId}`],
    ["get", "/api/studios/my-listings"],
    ["post", "/api/bookings"],
    ["get", "/api/bookings/my-bookings"],
    ["get", "/api/bookings/host-requests"],
    ["get", `/api/bookings/${someId}`],
    ["patch", `/api/bookings/${someId}/cancel`],
    ["patch", `/api/bookings/${someId}/status`],
    ["post", `/api/studios/${someId}/reviews`],
    ["get", "/api/wishlist"],
    ["post", `/api/wishlist/${someId}`],
    ["delete", `/api/wishlist/${someId}`],
    ["post", "/api/uploads/image"],
    ["get", "/api/dashboard/summary"],
  ];

  it.each(protectedRoutes)("%s %s -> 401", async (method, path) => {
    anonymous();
    const res = await (request(app) as unknown as Record<string, (p: string) => request.Test>)[method]!(path).send({});
    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ success: false, code: "UNAUTHORIZED" });
  });
});

describe("request validation happens before any database work", () => {
  it("400 with field errors for an invalid studio payload", async () => {
    signedIn();
    const res = await request(app).post("/api/studios").send({ title: "x" });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("VALIDATION_ERROR");
    expect(Array.isArray(res.body.errors)).toBe(true);
  });
  it("400 for a malformed id", async () => {
    signedIn();
    const res = await request(app).delete("/api/studios/not-an-id");
    expect(res.status).toBe(400);
  });
  it("400 for an invalid explore query", async () => {
    const res = await request(app).get("/api/studios?category=castle");
    expect(res.status).toBe(400);
  });
  it("400 for malformed JSON", async () => {
    signedIn();
    const res = await request(app).post("/api/studios").set("Content-Type", "application/json").send("{bad json");
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("INVALID_JSON");
  });
});

describe("platform basics", () => {
  it("health endpoint is public", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
  });
  it("unknown routes return a JSON 404", async () => {
    const res = await request(app).get("/api/nope");
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });
  it("CORS allows the configured client origin with credentials and blocks others", async () => {
    const ok = await request(app).get("/api/health").set("Origin", "http://localhost:3000");
    expect(ok.headers["access-control-allow-origin"]).toBe("http://localhost:3000");
    expect(ok.headers["access-control-allow-credentials"]).toBe("true");
    const bad = await request(app).get("/api/health").set("Origin", "https://evil.example");
    expect(bad.headers["access-control-allow-origin"]).toBeUndefined();
  });
});
