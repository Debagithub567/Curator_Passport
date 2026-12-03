import test from "node:test";
import assert from "node:assert/strict";
import { createFixtureAdapters } from "../lib/adapters/fixture";
import { createUnintegratedLiveAdapters } from "../lib/adapters/live";
import { formatUnitsExact, nextEnrollmentVersion } from "../lib/formatters";
const perform = async (
  a: ReturnType<typeof createFixtureAdapters>,
  input: Parameters<typeof a.transactions.request>[0],
) => a.transactions.waitForReceipt(await a.transactions.request(input), input);
test("central fixture totals match the recorded operations and contain no transaction hashes", async () => {
  const a = createFixtureAdapters();
  const s = await a.reads.refresh();
  assert.equal(s.activities.length, 14);
  for (const c of s.curators) {
    const events = s.activities.filter((e) => e.curator === c.id);
    assert.equal(events.length, c.ops);
    assert.equal(
      events.filter((e) => e.operation === "Add liquidity").length,
      c.adds,
    );
    assert.equal(new Set(events.map((e) => e.tokenId)).size, c.historical);
  }
  assert.deepEqual(s.summary.classifications, {
    CURATOR: 7,
    LP: 6,
    UNATTRIBUTABLE: 1,
  });
  assert(s.activities.every((e) => e.hash === null && e.source === "fixture"));
  await assert.rejects(
    a.reads.getTransactionEvidence("0x00"),
    /no blockchain receipts/,
  );
});
test("enrollment, NFT approval, unenrollment and permission removal remain independent", async () => {
  const a = createFixtureAdapters(),
    s = await a.reads.refresh(),
    c = s.curators[0],
    id = 1043n;
  await perform(a, { kind: "enroll", tokenId: id, curatorId: c.key });
  let p = (await a.reads.refresh()).positions.find((p) => p.id === "1043")!;
  assert.equal(p.curator, c.id);
  assert.equal(p.approved, false);
  assert.equal(p.version, "1");
  await perform(a, {
    kind: "approve",
    tokenId: id,
    wallet: c.wallets[0].address,
  });
  await perform(a, { kind: "unenroll", tokenId: id });
  p = (await a.reads.refresh()).positions.find((p) => p.id === "1043")!;
  assert.equal(p.curator, null);
  assert.equal(p.approved, true);
  await perform(a, { kind: "remove-approval", tokenId: id });
  p = (await a.reads.refresh()).positions.find((p) => p.id === "1043")!;
  assert.equal(p.approved, false);
  assert.equal(p.curator, null);
});
test("cancelled/reverted illustrative transactions do not mutate the position", async () => {
  const a = createFixtureAdapters(),
    s = await a.reads.refresh(),
    input = {
      kind: "enroll" as const,
      tokenId: 1043n,
      curatorId: s.curators[0].key,
    };
  const controller = new AbortController();
  const submission = await a.transactions.request(input);
  assert.equal(submission.hash, null);
  const pending = a.transactions.waitForReceipt(
    submission,
    input,
    controller.signal,
  );
  controller.abort();
  await assert.rejects(pending, { name: "AbortError" });
  assert.equal(
    (await a.reads.refresh()).positions.find((p) => p.id === "1043")!.curator,
    null,
  );
});
test("separate adapter instances do not leak fixture state", async () => {
  const a = createFixtureAdapters(),
    b = createFixtureAdapters();
  const snapshot = await a.reads.refresh();
  snapshot.curators[0].name = "Edited copy";
  assert.equal((await b.reads.getCurators())[0].name, "Atlas Liquidity");
});
test("live integration fails closed without reading fallback fixtures", async () => {
  const a = createUnintegratedLiveAdapters();
  await assert.rejects(a.reads.refresh(), { name: "IntegrationRequiredError" });
  await assert.rejects(a.wallet.connect(), {
    name: "IntegrationRequiredError",
  });
  await assert.rejects(
    a.transactions.request({ kind: "unenroll", tokenId: 1n }),
    { name: "IntegrationRequiredError" },
  );
});
test("integer and decimal formatting preserve values beyond Number safe range", () => {
  assert.equal(
    nextEnrollmentVersion("900719925474099312345"),
    "900719925474099312346",
  );
  assert.equal(
    formatUnitsExact(-1000000000000000001n, 18),
    "-1.000000000000000001",
  );
  assert.equal(
    formatUnitsExact(123456789012345678901234567890n, 6),
    "123456789012345678901234.567890",
  );
});
