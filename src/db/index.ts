import { neon } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import * as schema from "./schema";

// neon() throws at module load if DATABASE_URL is unset, crashing next build
// before env vars are provisioned. Lazy init avoids this.
let _db: NeonHttpDatabase<typeof schema> | null = null;

export function getDb(): NeonHttpDatabase<typeof schema> {
  if (!_db) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    _db = drizzle({
      client: neon(url),
      schema,
      // [DEBUG-dbwake] TEMPORARY: find what wakes prod Neon. Vercel runtime
      // logs attach requestPath to each line. Remove after diagnosis.
      logger: {
        logQuery(query) {
          console.log(
            "[DEBUG-dbwake]",
            query.slice(0, 80).replace(/\s+/g, " "),
          );
        },
      },
    });
  }
  return _db;
}
