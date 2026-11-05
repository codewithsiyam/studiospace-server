// Step-by-step MongoDB connectivity diagnosis. Never prints credentials.
//   npm run db:check
import "dotenv/config";
import dns from "node:dns";
import net from "node:net";
import { MongoClient } from "mongodb";
import { classifyConnectError, explainConnectError, isSrvUri, loopbackOnly, safeUri } from "../config/mongo-diagnostics.js";

const uri = process.env.MONGODB_URI?.trim();
const ok = (m: string) => console.log(`  [ok]   ${m}`);
const bad = (m: string) => console.log(`  [FAIL] ${m}`);
const info = (m: string) => console.log(`  [info] ${m}`);

function tcpCheck(host: string, port: number, timeoutMs = 5000) {
  return new Promise<void>((resolve, reject) => {
    const socket = net.connect({ host, port, timeout: timeoutMs });
    socket.once("connect", () => { socket.destroy(); resolve(); });
    socket.once("timeout", () => { socket.destroy(); reject(new Error("timeout")); });
    socket.once("error", reject);
  });
}

async function main() {
  console.log("StudioSpace MongoDB check\n");
  if (!uri) { bad("MONGODB_URI is not set (create .env from .env.example)."); process.exit(1); }
  if (!/^mongodb(\+srv)?:\/\//.test(uri)) { bad("MONGODB_URI must start with mongodb:// or mongodb+srv://"); process.exit(1); }

  info(`Node ${process.version} on ${process.platform}`);
  info(`Connection string: ${safeUri(uri)} (${isSrvUri(uri) ? "SRV" : "standard"})`);
  const servers = dns.getServers();
  (loopbackOnly(servers) ? bad : ok)(`DNS servers used by Node: [${servers.join(", ")}]${loopbackOnly(servers) ? " (loopback only)" : ""}`);

  let firstTarget: { host: string; port: number } | undefined;
  if (isSrvUri(uri)) {
    const host = new URL(uri).hostname;
    try {
      const srv = await dns.promises.resolve(`_mongodb._tcp.${host}`, "SRV");
      ok(`SRV lookup: ${srv.length} record(s), e.g. ${srv[0]?.name}:${srv[0]?.port}`);
      if (srv[0]) firstTarget = { host: srv[0].name, port: srv[0].port };
    } catch (err) {
      bad(`SRV lookup failed: ${(err as NodeJS.ErrnoException).syscall ?? ""} ${(err as NodeJS.ErrnoException).code ?? (err as Error).message}`);
    }
    try {
      await dns.promises.resolve(host, "TXT");
      ok("TXT lookup ok");
    } catch (err) {
      bad(`TXT lookup failed: ${(err as NodeJS.ErrnoException).code ?? (err as Error).message}`);
    }
  } else {
    const first = uri.replace(/^mongodb:\/\/(?:[^@/]*@)?/, "").split(/[/?]/)[0]?.split(",")[0] ?? "";
    const [h, p] = first.split(":");
    if (h) firstTarget = { host: h, port: Number(p) || 27017 };
  }

  if (firstTarget) {
    try {
      await tcpCheck(firstTarget.host, firstTarget.port);
      ok(`TCP connection to ${firstTarget.host}:${firstTarget.port}`);
    } catch (err) {
      bad(`TCP connection to ${firstTarget.host}:${firstTarget.port} failed (${(err as Error).message})`);
    }
  }

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10_000 });
  const started = Date.now();
  try {
    await client.connect();
    await client.db(process.env.DB_NAME || "studiospace").command({ ping: 1 });
    ok(`MongoDB connect + ping in ${Date.now() - started} ms`);
    await client.close();
  } catch (err) {
    bad(`MongoDB connect failed (${classifyConnectError(err)})`);
    console.log(`\n  ${explainConnectError(err, uri, servers)}\n`);
    await client.close().catch(() => undefined);
    process.exit(1);
  }
  console.log("\nAll checks passed.");
}

main().catch((err) => { console.error(err instanceof Error ? err.message : err); process.exit(1); });
