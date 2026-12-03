# Curator Passport — approved frontend export

Complete Next.js App Router, React and TypeScript frontend, converted from the approved interactive preview. The approved CSS, SVG chart geometry, original logo, cards, responsive breakpoints, navigation and interactions are retained. The removed footer notice stays removed.

This export is a frontend handoff. It does not deploy anything, connect to a blockchain, modify contracts or replace the existing L0–L3 implementation.

## Install and run

Place the complete `frontend/` directory inside the existing Curator Passport repository. Use Node.js 20.9 or later (Node 22 or 24 recommended for this package).

```bash
cd frontend
cp .env.example .env.local
npm ci
npm run dev
```

Open http://localhost:3000. The dev launcher also accepts `--port 3001`; it normalizes optional preview runner flags to Next.js arguments.

```bash
npm run typecheck
npm test
npm run build
npm start
```

`npm ci` installs the exact dependencies from the included lockfile. `typecheck` runs strict TypeScript checking. `test` verifies fixture integrity, permission independence, cancellation, fail-closed live mode and exact integer formatting. `build` produces the production Next.js app. `start` serves that build locally.

## Included routes

| Page | Route | Implementation |
| --- | --- | --- |
| Landing | `/` | `components/landing/landing-page.tsx` |
| Discover | `/curators` | `components/curators/discover-page.tsx` |
| Curator Passport | `/curators/[id]` | `components/curators/profile-page.tsx` |
| Compare | `/compare` | `components/curators/compare-page.tsx` |
| My Positions | `/positions` | `components/positions/positions-page.tsx` |
| Activity & Evidence | `/activity` | `components/activity/activity-page.tsx` |

Profiles resolve structured data by ID; Atlas and Meridian use the same reusable page component. Next.js supplies its standard internal not-found response; no extra product page or separate demo mode is added.

## Review the included behavior

- Discover: search by name/ID, verification filter, sorting, grid/list toggle, comparison tray.
- Profile: overview, wallets, positions and activity tabs; copy IDs; read-only wallet history.
- Compare: replace either curator, compare evidence and token-specific fees, choose an enrollment preference.
- My Positions: connect Alice's illustrative account. Enroll position #1043. NFT approval is a separate review and transaction. Inspect #1042 and #1044 to test permission removal and unenrollment independently.
- Transaction dialogs: awaiting confirmation, pending, success, reject and revert. Reverting or cancelling pending fixture actions leaves state unchanged.
- Activity: classification/operation/curator/position/operator/date/hash filters, all 15 event fields, internal receipt panel.
- Landing: Hook step navigation, FAQ accordions, all CTAs and footer links.
- State inspector: disconnected/connected flows, incorrect network, RPC failure, missing manifest, empty data, no owned positions, no enrolled positions and refresh failure.

Fixtures are centralized in `lib/fixtures/seed.ts`, cloned per adapter instance and kept in memory. Reloading resets the illustrative state. Fixture actions never access a browser wallet, request signatures or generate transaction hashes. Hash filtering is available for the future live adapter; seed records have no hashes and searching a nonempty hash returns no records. Identifier and event values are marked illustrative in the existing preview treatment.

## Project layout

```text
frontend/
├── app/                       # six App Router entry points and root provider
├── components/
│   ├── landing/
│   ├── layout/
│   ├── curators/
│   ├── positions/
│   ├── activity/
│   ├── charts/
│   └── ui/                    # primitives, Lucide renderer, dialogs and modal frame
├── lib/
│   ├── adapters/              # read, wallet and transaction ports; explicit modes
│   ├── fixtures/              # all illustrative records
│   ├── state/                 # application state and semantic actions
│   ├── types/                 # view types and type-only existing L3 contracts
│   ├── formatters/            # bigint-safe formatting
│   └── config.ts
├── public/fonts/              # local Geist/Geist Mono and license
├── styles/globals.css         # approved tokens, styles, motion and breakpoints
├── scripts/dev.mjs
├── tests/adapters.test.ts
├── .env.example
├── .gitignore
├── next.config.ts
├── next-env.d.ts
├── tsconfig.json
├── package.json
├── package-lock.json
├── README.md
├── INTEGRATION.md
└── VERIFICATION.md
```

## Integration status

Read **INTEGRATION.md** before connecting the existing `data/reader.ts`. Live mode intentionally fails closed until real adapters are supplied. No production database, indexer, duplicated reader, deployment addresses, ABIs, private keys or wallet credentials are included. No public deployment was performed for this export.

Financial returns, PnL, APY, drawdown and monetary AUM are not computed. Recorded accrued fees are kept separate by token and are not comprehensive earnings.
