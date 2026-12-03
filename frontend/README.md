# Curator Passport frontend

The approved six-page Next.js application connects to the existing L3 reader and
the selected local Anvil or Sepolia deployment. Layouts, styles, assets and responsive breakpoints are
preserved. The landing announcement strip is removed. Application reads are live;
fixtures are isolated to tests and there is no demo-mode toggle or fallback.

## Start locally

Prerequisites: Node.js 22+, npm, Python 3.9+, Foundry v1.10.0 and recursively
initialized Git submodules. Run root `npm ci` as well as frontend `npm ci` because
the server bridge imports the root L3 package.

```sh
# repository root
npm ci
python3 scripts/local_demo.py start
```

Keep Anvil running. In another terminal, from the repository root:

```sh
# For a new node only. Do not recreate a healthy in-use demo unnecessarily.
python3 scripts/local_demo.py recreate
python3 scripts/local_demo.py verify
cd frontend
npm ci
npm run dev -- --port 3001
```

Open **http://localhost:3001**. Development and production use webpack to resolve
the existing L3 TypeScript modules' `.js` import convention.

```sh
# frontend/
npm run typecheck
npm test
npm run build
npm start -- --port 3001
```

Stop the development server before starting production on the same port. Anvil
must remain running for both. Configuration defaults need no environment file.
Optional server-only `CURATOR_MANIFEST_PATH` is relative to frontend's cwd and
`CURATOR_RPC_URL` overrides its endpoint. Public `NEXT_PUBLIC_RPC_URL` must point
to the same local chain for browser simulations/receipts. Never use credentialed
endpoints in public environment variables. See `.env.example`.

## Browser wallet

Use a compatible injected EIP-1193 Ethereum wallet, for example a browser wallet
that supports adding a custom network. Configure:

- Network: Local Ethereum
- RPC: `http://127.0.0.1:8545`
- Chain ID: `31337`
- Currency: ETH
- Explorer: leave blank; use the internal receipt drawer.

Import the disposable Anvil account numbered **2** (third default account) using
its key from your local Anvil account output. Do not put that key in this app,
repository or chat. Verify the resulting Alice address is
`0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc`. Other roles and the current Atlas
manager are public addresses in `deployments/local/manifest.json`. Do not use a
personal or funded mainnet account for this local demonstration.

The app connects the account actually selected by the wallet, not a hardcoded LP.
Account/network changes update the session. A wrong network blocks writes and
provides a switch action; unsupported wallets may require manual network setup.
Disconnect ends the app session; it does not lock or uninstall the wallet.
If a wallet retains pending nonce history after Anvil recreation, clear its local
activity/nonce cache before recording. Reconnect after a full browser reload.

## Recording sequence

Start from the clean seed: two curators, 98 recorded runner transactions and 14
Hook events (7 CURATOR / 6 LP / 1 UNATTRIBUTABLE).

1. Show Discover, Atlas's passport and its historical wallet rotation evidence.
2. On My Positions, connect Alice and select NFT **#3**.
3. Select **Atlas Liquidity**, review enrollment, acknowledge it, submit and
   confirm in the browser wallet. Wait for the successful receipt.
4. Separately choose **Approve management**. Select the active Atlas manager
   listed in the manifest (the default choice), acknowledge the authority, submit
   and confirm this second transaction.
5. From a terminal at the repository root:

   ```sh
   python3 scripts/local_demo.py add --curator atlas --token-id 3
   ```

6. Refresh the app. Atlas's attributed operation count increases from **5 to 6**.
   Activity & Evidence shows a new CURATOR addition for NFT #3. Inspect its
   transaction hash, all 15 decoded fields and actual receipt.
7. Optional real removal:

   ```sh
   python3 scripts/local_demo.py remove --curator atlas --token-id 3
   ```

8. Show unenrollment and NFT approval removal as independent actions. Removing
   position-specific approval leaves any broad operator approval intact. Broad
   revocation requires a separate explicit confirmation covering all NFTs.

Existing script commands `reject`, `rotate`, `exit` and `verify` remain available.
Rotation updates the seeded main NFT's approval; an additional enrolled NFT needs
its own new manager approval afterward. Always use the manifest's current manager.
`--token-id` accepts only positive IDs on `add`/`remove`; it does not enroll or
approve a position and uses its actual current enrollment version.

## Tests and actual verification boundaries

`npm test` runs the six original fixture tests and focused live adapter/provider
checks. `npm run test:browser` requires an already running frontend, a clean local
seed and Playwright Chromium (`npx playwright install chromium`). Set
`E2E_BASE_URL` if using another frontend port. An existing compatible executable
can be selected with `PLAYWRIGHT_CHROMIUM_EXECUTABLE`.

Browser QA submits real local transactions through an **automated EIP-1193 test
bridge to Anvil's unlocked accounts**. It does not use a real wallet extension or
verify a human confirmation popup. The test checks the six pages, permissions,
new Hook evidence and failure cases, then recreates the seed in `finally`. Run it
sequentially with other blockchain tests/demo commands. Its generated receipt and
event report is `deployments/local/l6-verification.json`, ignored by Git; those
recorded test receipts belong to the pre-reset chain run.

See [INTEGRATION.md](INTEGRATION.md) for the server/client boundary and
[VERIFICATION.md](VERIFICATION.md) for results and remaining manual checks.

## Troubleshooting

- **Live data unavailable:** start Anvil, run root `local_demo.py verify`, and
  confirm the manifest and ABI paths. Retry; fixtures are never substituted.
- **Stale deployment:** intentionally recreate the local environment, then refresh.
  The API reloads the manifest for every request.
- **No owned positions:** select the actual LP account. Burned NFTs are historical
  records and are excluded from My Positions.
- **Approval rejected:** enroll with a verified curator first and choose a currently
  authorized member of that curator. Enrollment alone grants no NFT permission.
- **Transaction error:** inspect the visible wallet/revert message. A mined failure
  never shows success. Closing a dialog does not cancel a submitted transaction.
- **Confirmed but refresh failed:** the transaction is still confirmed. Restore
  RPC connectivity and refresh before another action.

This remains the documented hackathon scope: trusted registry verification,
ERC20-only canonical PositionManager, a public Sepolia deployment and no production indexer.
Recorded token deltas/fees are execution evidence, not profit, APY or monetary AUM.

## Sepolia and Vercel

The actual public deployment is initialized. See the [deployment record](../deployments/sepolia/README.md)
for addresses, NFT IDs, receipt evidence and costs. The manual demonstration uses
LP NFT **#42895**, which remains unenrolled and unapproved.

For a local frontend reading the public chain, no Anvil or local deployment is needed:

```sh
# after npm ci in both repository root and frontend/
cd frontend
export CURATOR_NETWORK=sepolia
export CURATOR_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com
export NEXT_PUBLIC_CHAIN_ID=11155111
export NEXT_PUBLIC_NETWORK_NAME='Ethereum Sepolia'
export NEXT_PUBLIC_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com
export CURATOR_MANIFEST_PATH=../deployments/sepolia/manifest.json
export CURATOR_LOG_BATCH_SIZE=1000
npm run dev -- --port 3001
```

PublicNode passed the full live scoped read. The configured Chainstack plan
rejected historical project logs, so keep that endpoint private and local for
signed runner operations. An authenticated read backend can be configured later
only after verifying the required historical-log access.

[Public deployment handoff](../PUBLIC_DEPLOYMENT.md) contains exact Vercel settings,
server/public environment boundaries, account setup and manual testing. The API
traces the selected manifest and integrity-checked ABIs; public build packaging is
gated by `npm run check:package`. Do not publish marked fork artifacts.

Wallets use detected EIP-6963 providers and the existing EIP-1193/Viem adapter.
Actual Phantom/MetaMask extension verification remains manual. The approved
layouts and styles are preserved.
