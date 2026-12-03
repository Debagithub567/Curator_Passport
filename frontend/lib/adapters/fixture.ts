import type { Address, Hash } from "viem";
import type { AdapterBundle } from "./contracts";
import type { ViewSnapshot, PermissionRequest, Submission } from "@/lib/types";
import {
  curators,
  positions,
  activities,
  alice,
  faqs,
} from "@/lib/fixtures/seed";
import { networkConfig } from "@/lib/config";
export function createFixtureAdapters(): AdapterBundle {
  const data: ViewSnapshot = structuredClone({
    curators,
    positions,
    activities,
    alice,
    faqs,
    source: "fixture",
    summary: {
      curatorCount: curators.length,
      verifiedCuratorCount: curators.filter((c) => c.verified).length,
      activityCount: activities.length,
      classifications: {
        CURATOR: activities.filter((a) => a.classification === "CURATOR")
          .length,
        LP: activities.filter((a) => a.classification === "LP").length,
        UNATTRIBUTABLE: activities.filter(
          (a) => a.classification === "UNATTRIBUTABLE",
        ).length,
      },
    },
  });
  const snapshot = () => {
    data.curators.forEach((c) => {
      c.valid = data.positions.filter(
        (p) => p.curator === c.id && p.lifecycle === "Active",
      ).length;
    });
    return structuredClone(data);
  };
  const mutate = (request: PermissionRequest) => {
    const p = data.positions.find((p) => p.id === request.tokenId.toString());
    if (!p) throw new Error("Unknown supported position");
    if (request.kind === "enroll") {
      const c = data.curators.find(
        (c) => c.key === request.curatorId && c.verified,
      );
      if (!c) throw new Error("Verified curator required");
      p.curator = c.id;
      p.version = (BigInt(p.version) + 1n).toString();
      p.status = "Enrolled";
    } else if (request.kind === "unenroll") {
      p.curator = null;
      p.status = "Available";
    } else if (request.kind === "approve") {
      p.approved = true;
      p.approvalWallet = request.wallet;
    } else {
      p.approved = false;
      p.approvalWallet = null;
    }
  };
  return {
    reads: {
      mode: "fixtures",
      getProtocolSummary: async () => snapshot().summary,
      getCurators: async () => snapshot().curators,
      getCuratorProfile: async (id) =>
        snapshot().curators.find((c) => c.id === id || c.key === id) ?? null,
      compareCurators: async (ids) =>
        ids
          .map((id) => snapshot().curators.find((c) => c.id === id)!)
          .filter(Boolean),
      getOwnedPositions: async (owner: Address) =>
        snapshot().positions.filter(
          (p) => p.owner.toLowerCase() === owner.toLowerCase(),
        ),
      getActivityRecords: async () => snapshot().activities,
      getTransactionEvidence: async (_hash: Hash) => {
        throw new Error(
          "Fixtures contain no blockchain receipts or transaction hashes",
        );
      },
      getIllustrativeActivity: async (id) =>
        snapshot().activities.find((a) => a.id === id) ?? null,
      refresh: async () => snapshot(),
    },
    wallet: {
      connect: async () => ({
        address: alice,
        chainId: networkConfig.chainId,
        illustrative: true,
      }),
      disconnect: async () => {},
      switchChain: async (chainId) => {
        if (chainId !== networkConfig.chainId)
          throw new Error("Unsupported preview network");
      },
    },
    transactions: {
      request: async (_input: PermissionRequest): Promise<Submission> => ({
        kind: "illustrative",
        hash: null,
      }),
      waitForReceipt: async (submission, input, signal) => {
        await new Promise<void>((resolve, reject) => {
          if (signal?.aborted) {
            reject(new DOMException("Cancelled", "AbortError"));
            return;
          }
          const timer = setTimeout(resolve, 1500);
          signal?.addEventListener(
            "abort",
            () => {
              clearTimeout(timer);
              reject(new DOMException("Cancelled", "AbortError"));
            },
            { once: true },
          );
        });
        if (submission.kind !== "illustrative")
          throw new Error("Fixture adapter cannot submit a chain transaction");
        mutate(input);
        return { status: "success", hash: null, illustrative: true };
      },
    },
  };
}
