# Export verification — 3 December 2026

## Executed successfully

| Check | Result |
| --- | --- |
| `npm ci --no-audit --no-fund` | Exact lockfile installation succeeded |
| `npm run typecheck` | Strict TypeScript passed; command includes Next route type generation for a fresh extraction |
| `npm test` | 6 passed, 0 failed, 0 skipped |
| `npm run build` | Next.js production compilation, TypeScript and route generation succeeded |
| Route output | `/`, `/curators`, `/curators/[id]`, `/compare`, `/positions`, `/activity` |
| Approved CSS comparison | Byte-for-byte match after excluding only old remote font import/new local font declarations |
| Font and icon assets | Geist/Geist Mono included locally with license; original credential/illustration SVG and Lucide renderer included |
| ZIP inspection | One `frontend/` root; no dependencies, build caches, actual environment files, Git metadata or credentials |

Environment: Node.js 24.22.3, npm 11.19.1, Next.js 16.5.0, React 19.3.1. The clean package install succeeded. The host emitted its own npm proxy/optional esbuild install-script notices; they did not prevent install, typecheck, tests or build.

## Browser checks

All six page types were exercised in the local Next.js frontend, including the dynamic passport. Checked landing appearance against the approved preview, sidebar navigation, curator search, profile wallet tab, comparison replacement, illustrative wallet connection, enrollment review/confirmation/success, separate NFT approval review, rejection, activity classification filtering, all 15 decoded event fields and the internal receipt panel without fabricated hashes.

Checked 390 px mobile landing and navigation drawer, and 768 px tablet discovery using actual page iframes to activate the responsive CSS. Desktop appearance also checked. The temporary responsive QA page is excluded from the archive. No physical-device or cross-browser test matrix was run.

React SVG-property and missing-list-key warnings encountered during conversion were corrected. A browser extension injected a cursor attribute into the document during one development-page load and caused an extension-specific hydration warning; later application diagnostics showed no application error. Next.js smooth-scroll metadata was added without changing the approved CSS. Development UI indicators are disabled; production builds contain no development badge.

## Automated test coverage

1. Central fixture/classification totals and curator operation counts; no fixture transaction hashes.
2. Enrollment and NFT approval remain independent through enrollment, approval, unenrollment and approval removal.
3. Aborted/reverted illustrative waits do not mutate positions.
4. Fixture adapter instances and returned snapshots do not share mutable state.
5. Unintegrated live mode fails closed for reads, wallet and writes.
6. Exact decimal and enrollment-version arithmetic beyond JavaScript's safe integer range.

## Not executed by design

No real wallet connection, signature, RPC access, Solidity test suite, L3 live integration suite, contract simulation, deployment or smart contract mutation was performed. These belong to the separate integration phase. No changes were pushed to the existing GitHub contracts repository, and this export was not publicly deployed.

See INTEGRATION.md for the verified existing reader API mapping, unfinished live adapter work, transaction cancellation caveats and remaining integration tests.
