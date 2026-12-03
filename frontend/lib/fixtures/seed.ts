import type { CuratorView, PositionView, ActivityView } from "@/lib/types";
// Centralized illustrative data. Not a deployment manifest or live chain evidence.
export const hex = (n: bigint | number | string, length = 40) =>
  ("0x" + BigInt(n).toString(16).padStart(length, "0")) as `0x${string}`;
export const alice = hex(63124779283498712908431n);
export const curators: CuratorView[] = [
  {
    id: "atlas",
    name: "Atlas Liquidity",
    tag: "Precision in every position.",
    description:
      "A persistent identity for concentrated liquidity management across supported Uniswap v4 positions.",
    verified: true,
    key: hex(191919191919n, 64),
    registered: "2026-11-24",
    wallets: [
      { address: hex(726329887231n), active: true, since: "2026-11-24" },
      { address: hex(662198722183n), active: true, since: "2026-12-01" },
      {
        address: hex(76823191221n),
        active: false,
        since: "2026-11-24",
        revoked: "2026-12-01",
      },
    ],
    ops: 4,
    adds: 3,
    removes: 1,
    valid: 1,
    historical: 3,
    first: "2026-12-01",
    last: "2026-12-03",
    fees: [
      ["WETH", "0.00016"],
      ["USDC", "0.48"],
    ],
  },
  {
    id: "meridian",
    name: "Meridian Capital",
    tag: "Continuity beyond the wallet.",
    description:
      "Transparent management activity, anchored to one portable curator identity.",
    verified: true,
    key: hex(282828282828n, 64),
    registered: "2026-11-26",
    wallets: [
      { address: hex(998123212213n), active: true, since: "2026-11-26" },
      {
        address: hex(88291382232n),
        active: false,
        since: "2026-11-26",
        revoked: "2026-12-02",
      },
    ],
    ops: 3,
    adds: 1,
    removes: 2,
    valid: 1,
    historical: 2,
    first: "2026-12-01",
    last: "2026-12-02",
    fees: [
      ["WETH", "0.00012"],
      ["USDC", "0.36"],
    ],
  },
];
export const positions: PositionView[] = [
  {
    id: "1042",
    pair: "WETH / USDC",
    pool: hex(141414n, 64),
    owner: alice,
    curator: "atlas",
    version: "2",
    approved: false,
    status: "Enrolled",
    lifecycle: "Active",
    last: "03 Dec 2026",
    fee: "0.30%",
    ticks: [-887220, 887220],
  },
  {
    id: "1043",
    pair: "WETH / USDC",
    pool: hex(141414n, 64),
    owner: alice,
    curator: null,
    version: "0",
    approved: false,
    status: "Available",
    lifecycle: "Active",
    last: "02 Dec 2026",
    fee: "0.30%",
    ticks: [-887220, 887220],
  },
  {
    id: "1044",
    pair: "WETH / USDC",
    pool: hex(141414n, 64),
    owner: alice,
    curator: "meridian",
    version: "1",
    approved: true,
    status: "Enrolled",
    lifecycle: "Active",
    last: "02 Dec 2026",
    fee: "0.30%",
    ticks: [-887220, 887220],
  },
];
export const activities: ActivityView[] = Array.from({ length: 14 }, (_, i) => {
  const curator = i < 4 ? "atlas" : i < 7 ? "meridian" : null;
  const classification = i < 7 ? "CURATOR" : i < 13 ? "LP" : "UNATTRIBUTABLE";
  const add = i < 3 || i === 4 || i === 8 || i === 10 || i === 12;
  return {
    id: i,
    curator,
    classification,
    operation: add ? "Add liquidity" : "Remove liquidity",
    tokenId: String(
      i < 4
        ? [1042, 1043, 1038, 1042][i]
        : i < 7
          ? [1044, 1039, 1044][i - 4]
          : 1042 + (i % 3),
    ),
    operator: curator
      ? curators.find((c) => c.id === curator)!.wallets[0].address
      : classification === "LP"
        ? alice
        : hex(892717372871n),
    timestamp: `2026-12-0${i < 4 ? [3, 2, 1, 1][i] : i < 7 ? [2, 1, 1][i - 4] : 3 - Math.floor(i / 5)}T${String(14 - (i % 5)).padStart(2, "0")}:2${i % 10}:00Z`,
    hash: null,
    positionKey: hex(
      91293122n +
        BigInt(
          i < 4
            ? [1042, 1043, 1038, 1042][i]
            : i < 7
              ? [1044, 1039, 1044][i - 4]
              : 1042 + (i % 3),
        ),
      64,
    ),
    poolId: hex(141414n, 64),
    liquidityDelta: (add ? "" : "-") + "120000000000000000",
    tickLower: -887220,
    tickUpper: 887220,
    enrollmentVersion: curator ? "2" : "0",
    token0Symbol: "WETH",
    token1Symbol: "USDC",
    delta0: add ? "-0.025" : "0.012",
    delta1: add ? "-81.40" : "39.26",
    fees0: "0.00004",
    fees1: "0.12",
    block: String(98 - i),
    logIndex: i % 3,
    hook: hex(776776776n),
    receipt: "Illustrative — no chain receipt",
    source: "fixture",
  };
});
export const faqs: [string, string][] = [
  [
    "What is Curator Passport?",
    "A persistent identity and accountability layer for liquidity curators. It connects authorized wallets and LP-owned positions to authenticated management activity.",
  ],
  [
    "How does the Uniswap v4 Hook work?",
    "For the supported PositionManager execution path, the Hook authenticates operation context and records actual liquidity execution evidence with CURATOR, LP or UNATTRIBUTABLE attribution.",
  ],
  [
    "What does registry verification mean?",
    "A trusted verifier has verified the curator identity in the registry. This is not an endorsement of returns, strategy or investment quality.",
  ],
  [
    "Does enrollment transfer ownership?",
    "No. You retain ownership of your position NFT. Enrollment establishes attribution context. NFT management approval is a separate permission and a separate transaction.",
  ],
  [
    "Can a curator change wallets?",
    "Yes. A request-and-acceptance authorization flow associates new wallets with the same curator identity. Revoked wallets and historical activity remain visible.",
  ],
  [
    "What activity is recorded?",
    "Supported liquidity additions and removals, operator and position context, actual caller token deltas, accrued fees and attribution classification.",
  ],
  [
    "Does Curator Passport measure profitability?",
    "No. Recorded operations and accrued fees are evidence of activity, not comprehensive earnings, PnL, APY or risk-adjusted performance.",
  ],
  [
    "Can liquidity providers exit their positions?",
    "Yes. LP exits remain possible. Unenrollment and removal of NFT management approval are independent actions; changing one does not automatically change the other.",
  ],
];

// Presentation samples belong to this replaceable fixture module, never a profile page.
curators.forEach((c, index) => {
  c.visualLabel = index === 0 ? "ATLAS" : "MERIDIAN";
  c.historicalPositions = [
    {
      id: index === 0 ? "1038" : "1039",
      pair: "WETH / USDC",
      ownerLabel: "Historical owner",
      version: "1",
      valid: false,
      lifecycle: "Closed / burned",
    },
  ];
});
