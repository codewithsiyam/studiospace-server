import { MongoClient } from "mongodb";
import { env } from "./env.js";

// MongoClient connects lazily, so Better Auth can be configured with `db` before connectDatabase() runs.
// Fail fast (8s instead of the 30s default) when MongoDB is not reachable.
export const mongoClient = new MongoClient(env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
export const db = mongoClient.db(env.DB_NAME);

/** Hide the username and password of a connection string before it is printed. */
function safeUri(uri: string) {
  return uri.replace(/\/\/[^@/]*@/, "//***@");
}

export async function connectDatabase() {
  try {
    await mongoClient.connect();
    await db.command({ ping: 1 });
  } catch (err) {
    throw new Error(
      `Cannot connect to MongoDB at ${safeUri(env.MONGODB_URI)}.\n` +
        "  - Local MongoDB: start it first (for example run `mongod`, or start the MongoDB service).\n" +
        "  - MongoDB Atlas: paste the connection string into MONGODB_URI and allow your IP under Network Access.\n" +
        `  Original error: ${err instanceof Error ? err.message.split("\n")[0] : String(err)}`,
    );
  }
}

export async function closeDatabase() {
  await mongoClient.close();
}
