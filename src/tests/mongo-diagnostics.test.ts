import { describe, expect, it } from "vitest";
import { classifyConnectError, explainConnectError, isLocalUri, loopbackOnly, safeUri } from "../config/mongo-diagnostics.js";

describe("MongoDB connection diagnostics", () => {
  it("recognises the Atlas SRV DNS failure", () => {
    const err = Object.assign(new Error("querySrv ECONNREFUSED _mongodb._tcp.cluster0.abc.mongodb.net"), { syscall: "querySrv", code: "ECONNREFUSED" });
    expect(classifyConnectError(err)).toBe("dns");
  });
  it("tells DNS, auth and network failures apart", () => {
    expect(classifyConnectError(new Error("queryTxt ETIMEOUT x"))).toBe("dns");
    expect(classifyConnectError(Object.assign(new Error("bad auth : Authentication failed."), { code: 18 }))).toBe("auth");
    expect(classifyConnectError(new Error("connect ECONNREFUSED 127.0.0.1:27017"))).toBe("network");
    expect(classifyConnectError(new Error("Server selection timed out after 10000 ms"))).toBe("network");
    expect(classifyConnectError(new Error("something else"))).toBe("unknown");
  });
  it("never prints credentials", () => {
    const uri = "mongodb+srv://admin:S3cret%40pw@cluster0.abc.mongodb.net/?retryWrites=true";
    const text = explainConnectError(new Error("querySrv ECONNREFUSED x"), uri, ["127.0.0.1"]);
    expect(text).not.toContain("S3cret");
    expect(text).not.toContain("admin:");
    expect(safeUri(uri)).toBe("mongodb+srv://***@cluster0.abc.mongodb.net/?retryWrites=true");
  });
  it("explains the loopback-only DNS case and offers the non-SRV alternative", () => {
    const text = explainConnectError(new Error("querySrv ECONNREFUSED x"), "mongodb+srv://u:p@c.mongodb.net", ["127.0.0.1"]);
    expect(text).toContain("loopback");
    expect(text).toContain("non-SRV");
    expect(text).not.toContain("NODE_OPTIONS");
  });
  it("detects loopback-only DNS server lists and local URIs", () => {
    expect(loopbackOnly(["127.0.0.1"])).toBe(true);
    expect(loopbackOnly(["127.0.0.1", "8.8.8.8"])).toBe(false);
    expect(loopbackOnly([])).toBe(false);
    expect(isLocalUri("mongodb://127.0.0.1:27017")).toBe(true);
    expect(isLocalUri("mongodb://localhost/studiospace")).toBe(true);
    expect(isLocalUri("mongodb://user:pw@ac-123-shard-00-00.abc.mongodb.net:27017/?ssl=true")).toBe(false);
    expect(isLocalUri("mongodb+srv://u:p@cluster0.abc.mongodb.net")).toBe(false);
  });
});
