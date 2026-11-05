// Pure helpers (no env access) that turn a MongoDB connection failure into a clear explanation.
// Shared by the server start-up code and by `npm run db:check`.
import dns from "node:dns";

export type ConnectErrorKind = "dns" | "auth" | "network" | "unknown";

/** Remove credentials from a connection string before printing it. */
export function safeUri(uri: string) {
  return uri.replace(/\/\/[^@/]*@/, "//***@");
}

export function isSrvUri(uri: string) {
  return uri.startsWith("mongodb+srv://");
}

export function isLocalUri(uri: string) {
  return /^mongodb:\/\/(?:[^@/]*@)?(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:[/?,]|$)/i.test(uri);
}

export function classifyConnectError(err: unknown): ConnectErrorKind {
  const e = err as { message?: unknown; code?: unknown; syscall?: unknown } | null;
  const message = String(e?.message ?? "");
  // The driver resolves mongodb+srv:// itself with dns.resolveSrv / resolveTxt. Those errors look like
  // "querySrv ECONNREFUSED _mongodb._tcp.cluster0.xxxxx.mongodb.net".
  if (/\bquery(Srv|Txt)\b/.test(message) || e?.syscall === "querySrv" || e?.syscall === "queryTxt") return "dns";
  if (e?.code === 18 || /authentication failed|bad auth/i.test(message)) return "auth";
  if (/ECONNREFUSED|ETIMEDOUT|ENOTFOUND|ECONNRESET|server selection timed out|getaddrinfo/i.test(message)) return "network";
  return "unknown";
}

export function loopbackOnly(servers: string[] = dns.getServers()) {
  return servers.length > 0 && servers.every((s) => s === "127.0.0.1" || s === "::1" || s.startsWith("127."));
}

/** Human readable explanation, safe to print (credentials are removed). */
export function explainConnectError(err: unknown, uri: string, dnsServers: string[] = dns.getServers()): string {
  const original = err instanceof Error ? err.message.split("\n")[0] : String(err);
  const kind = classifyConnectError(err);
  const lines = [`Cannot connect to MongoDB (${safeUri(uri)}).`];

  if (kind === "dns") {
    lines.push(
      `The SRV/TXT DNS lookup that mongodb+srv:// needs failed. Node answers these two queries itself (c-ares), using the DNS servers it sees: [${dnsServers.join(", ")}].`,
      loopbackOnly(dnsServers)
        ? "Only a loopback address (127.0.0.1) is listed, and nothing is answering DNS there. nslookup, browsers and `Test-NetConnection` can still work because they use the Windows resolver, not Node's list."
        : "Check that the listed DNS servers are reachable from this network.",
      "Fix the cause (recommended):",
      "  1. Find who owns the loopback DNS entry (PowerShell): Get-DnsClientServerAddress -AddressFamily IPv4 | Where-Object ServerAddresses -contains '127.0.0.1'",
      "     Typical owners: a VPN or WARP client, a DNS filter/proxy (AdGuard, Acrylic, dnscrypt), Docker Desktop, WSL or Hyper-V virtual adapters.",
      "  2. Reset that adapter's DNS to automatic, or stop/uninstall the tool that set it, then open a NEW terminal.",
      "Or avoid SRV completely: in Atlas choose Connect > Drivers > the 'Node.js 2.2.12 or later' (standard, non-SRV) connection string and put it in MONGODB_URI.",
      "Run `npm run db:check` for a step-by-step diagnosis.",
    );
  } else if (kind === "auth") {
    lines.push(
      "The server was reached but rejected the username or password.",
      "Check the database user in Atlas (Database Access). If the password has special characters such as @ : / ? # [ ] you must URL-encode them in MONGODB_URI.",
    );
  } else if (kind === "network") {
    lines.push(
      isLocalUri(uri)
        ? "Local MongoDB is not accepting connections. Start it first (run `mongod`, or start the MongoDB service)."
        : "The cluster could not be reached. In Atlas open Network Access and allow your current IP (use 0.0.0.0/0 for Render), and check that the cluster is not paused.",
    );
  }
  lines.push(`Original error: ${original}`);
  return lines.join("\n  ");
}
