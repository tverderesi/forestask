import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import { mongo } from "mongoose";

async function initializeFixture() {
  const port = Number(process.env.MIGRATION_REHEARSAL_PORT);
  assert.ok(Number.isSafeInteger(port) && port >= 1024 && port <= 65_535);
  const host = `127.0.0.1:${port}`;
  const client = new mongo.MongoClient(`mongodb://${host}/?directConnection=true`, {
    serverSelectionTimeoutMS: 5000,
  });
  try {
    const db = client.db("admin");
    const initial = await db.command({ hello: 1 });
    assert.equal(initial.isreplicaset, true, "requires a fresh uninitialized replica set");
    await db.command({ replSetInitiate: { _id: "forestask-migration-ci", members: [{ _id: 0, host }] } });
    for (let attempt = 0; attempt < 30; attempt++) {
      if ((await db.command({ hello: 1 })).isWritablePrimary) return;
      await wait(500);
    }
    throw new Error("Fixture primary did not become ready");
  } finally {
    await client.close();
  }
}

void initializeFixture().catch(() => {
  console.error("Could not initialize the disposable loopback replica set.");
  process.exitCode = 1;
});
