import mongoose from "mongoose";
import { getServerInfraEnv } from "./env";

// Mitigate NoSQL operator injection globally before any query executes.
mongoose.set("sanitizeFilter", true);
mongoose.set("strictQuery", true);

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

declare global {
  var __mongooseCache: MongooseCache | undefined;
}

const cache: MongooseCache = globalThis.__mongooseCache ?? {
  conn: null,
  promise: null,
};
globalThis.__mongooseCache = cache;

/**
 * Returns a cached Mongoose connection singleton targeting the MongoDB Replica Set.
 */
export async function connectToDatabase(): Promise<typeof mongoose> {
  if (cache.conn && mongoose.connection.readyState === 1) {
    return cache.conn;
  }

  if (!cache.promise) {
    const { MONGODB_URI } = getServerInfraEnv();
    cache.promise = mongoose
      .connect(MONGODB_URI, {
        bufferCommands: false,
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 5000,
        connectTimeoutMS: 5000,
      })
      .catch((error: unknown) => {
        cache.promise = null;
        throw error;
      });
  }

  cache.conn = await cache.promise;
  return cache.conn;
}

/**
 * Verifies live MongoDB connectivity using an admin ping command.
 */
export async function pingDatabase(): Promise<boolean> {
  const conn = await connectToDatabase();
  const db = conn.connection.db;
  if (!db) {
    return false;
  }
  const result = await db.admin().ping();
  return result.ok === 1;
}
