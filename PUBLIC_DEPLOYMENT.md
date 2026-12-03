# Public deployment and recording handoff

## Current state

The four project contracts are deployed on **Ethereum Sepolia (11155111)** and
the pool, two curators and three NFTs are initialized. See the
[public deployment record](deployments/sepolia/README.md) for actual addresses,
curator IDs, NFT IDs, transaction links and account balances. Actual gas spending
was **0.000000039614299637 Sepolia ETH** across **40** successful transactions.

The available LP NFT **#42895** remains unenrolled and unapproved.
The production build, public API, both profiles, all six route types, 15-field
Hook evidence, canonical receipt and asset packaging checks passed. Automated
browser verification was read-only and did not use real wallet extensions.

The user approved a 16M gas-unit cap after current public estimates exceeded the
original 3M cap. Transactions used EIP-1559 with maxFeePerGas 1,000,000 wei and
maxPriorityFeePerGas 1,000 wei. The runner checked fresh base and priority fees
before each submission, applied 20% gas buffers, and retained **0.01 ETH per
transaction / 0.07 ETH aggregate** spending limits. Preserve the existing ignored
checkpoints; do not recreate wallets, delete state or redeploy confirmed contracts.

GitHub publication is authorized. Vercel publication, real browser-wallet testing,
manual acceptance, recording and hackathon submission are the user's tasks.

## Existing local account setup (reference)

Setup is complete. The commands in this section are initial-setup reference only;
do not regenerate wallets or overwrite the current configuration.

Use five disposable accounts: A deployer/admin/verifier; B first curator identity;
C LP; D first curator manager; E second curator and its own manager. A sixth
account is needed only if E also needs a separate manager. Never use known Anvil
keys on Sepolia or send keys/seed phrases/passwords in chat.

From the repository root:

```sh
mkdir -p "$HOME/.foundry/keystores" "$HOME/.config/curator-passport"
chmod 700 "$HOME/.config/curator-passport"
for label in a b c d e; do
  cast wallet new "$HOME/.foundry/keystores" "curator-$label" --eoa
 done
cp .env.example .env.sepolia.local
cp deployments/sepolia/accounts.example.json deployments/sepolia/accounts.local.json
```

Keep keystore mode `600`. Create password files without putting passwords into
command arguments or shell history:

```sh
python3 - <<'PY'
import getpass, os
from pathlib import Path
folder = Path.home() / '.config/curator-passport'
for label in 'abcde':
    password = getpass.getpass(f'Existing keystore password for {label.upper()}: ')
    path = folder / f'{label}.password'
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    os.chmod(path, 0o600)
    with os.fdopen(fd, 'w') as file:
        file.write(password)
PY
```

Edit `.env.sepolia.local` with the Chainstack HTTPS endpoint and actual file paths,
then load it without printing it:

```sh
set -a
source .env.sepolia.local
set +a
cast wallet address --keystore "$CURATOR_KEYSTORE_DEPLOYER" --password-file "$CURATOR_PASSWORD_FILE_DEPLOYER"
```

Repeat address lookup for B–E and put only the public addresses into
`accounts.local.json`. Fund A 0.03, B 0.005, C 0.015, D 0.01 and E 0.01 Sepolia ETH
as an initial low-fee budget (0.07 total). Recheck actual fees before authorizing.
The measured Cancun fork run used approximately **8.325M gas** for deployment,
initialization and an extra demonstration. That is about 0.00833 ETH at 1 gwei;
These historical fork measurements do not represent current public gas costs; see the actual execution record above.

Account setup and funding are already complete for this deployment. Do not recreate the accounts.

## Reviewed deployment and recovery

The read-only commands below do not sign or broadcast. `plan` resolves the final
CREATE addresses from A's nonce, constructs the final Hook arguments, mines its
salt and checks the target addresses are unused:

```sh
python3 scripts/sepolia.py preflight --accounts deployments/sepolia/accounts.local.json
python3 scripts/sepolia.py plan --accounts deployments/sepolia/accounts.local.json
```

Without separate approval for external bytecode disclosure, the public plan omits
RPC estimates. After that disclosure is approved, rerun `plan` with
`--allow-rpc-bytecode` to estimate the four deployment transactions and enforce
spending caps. No keys or signed transaction are needed for planning. The runner
requires a reviewed plan with estimates before the first deployment and checks
its nonce, fee ceiling, predicted addresses and initcode hashes again.

The four transactions are Passport(verifier=A), DEMO Dollar, DEMO Ether, and
CREATE2 Hook(PoolManager, predicted Passport, official PositionManager). Defaults
are a fixed 1 gwei fee, 3M gas per transaction, 0.01 ETH per-transaction maximum,
0.10 ETH cumulative reserved maximum, two confirmations and a ten-minute timeout.

After the user approves the concrete transaction plan and public spending, run:

```sh
python3 scripts/sepolia.py deploy --accounts deployments/sepolia/accounts.local.json --broadcast --allow-rpc-bytecode
python3 scripts/sepolia.py initialize --accounts deployments/sepolia/accounts.local.json --broadcast --allow-rpc-bytecode
```

Public deployment and initialization have already completed under explicit user authorization. The generic commands above document runner entrypoints; resuming this deployment must also use the EIP-1559 fee and spending flags shown in the recording command below.
See [SEPOLIA.md](SEPOLIA.md) for recovery, limits, account roles and individual
initialization steps. Preserve private checkpoints and resume confirmed work.
Never delete checkpoints to force a fresh deployment.

After public execution, the authoritative project addresses, NFT IDs, hashes,
ABIs and integrity hashes are in `deployments/sepolia/manifest.json` and
`evidence.json`. Review and commit them. Those files now contain genuine public deployment evidence. Official Uniswap addresses are listed in SEPOLIA.md.

## Public data architecture

The existing L3 reader remains the source of metrics. It reads only our Passport
and Hook addresses from the deployment block, discovers NFT IDs from Hook logs
and the verified manifest, and queries indexed Transfer/Approval events only for
those IDs. Operator-wide approvals are queried only for relevant owners. It never
requests the shared PositionManager's entire event history.

Log queries use bounded ranges and split on provider range limits. Rate failures
have bounded retries. Current state is read at a single snapshot block. Canonical
receipt/block checks and exact bigint values remain intact. This is an MVP full
reconstruction of the project's history, not a production-scale indexer.

The API is a Node route importing root `data/`. Concurrent snapshot requests share
one in-flight read; completed snapshots are not served as a server cache. Failed
reads return 503 with a sanitized message, never fixture data or an authenticated
RPC URL. Browser polling remains 15 seconds, with explicit refresh after writes.

`CURATOR_NETWORK=local|sepolia` selects the server deployment. The server validates
the manifest chain. Vercel rejects a Sepolia manifest marked local-only. Public
browser RPC and authenticated server RPC remain separate.

## Vercel settings

The user will import `Debagithub567/Curator_Passport` into Vercel with:

| Setting | Value |
|---|---|
| Framework | Next.js |
| Root Directory | `frontend` |
| Include files outside Root Directory | Enabled |
| Production branch | `main` |
| Node | Supported Node 22 LTS |
| Install | `npm ci --prefix .. && npm ci` |
| Build | `npm run build && npm run check:package` |
| Output Directory | Next.js default |

Set the following in Production and Preview environments:

```text
CURATOR_NETWORK=sepolia
CURATOR_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com
NEXT_PUBLIC_CHAIN_ID=11155111
NEXT_PUBLIC_NETWORK_NAME=Ethereum Sepolia
NEXT_PUBLIC_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com
CURATOR_MANIFEST_PATH=../deployments/sepolia/manifest.json
CURATOR_LOG_BATCH_SIZE=1000
```

The production reader uses the explicitly configured PublicNode endpoint above.
The configured Chainstack plan returned nested log-range and archive-plan errors
for project history; the reader now handles nested range errors, but the plan
restriction remains external. PublicNode passed the complete scoped read. Keep
Chainstack in the ignored local SEPOLIA_RPC_URL for signed runner operations. If
you later use an authenticated read provider, put it only in server-side
CURATOR_RPC_URL (or SEPOLIA_RPC_URL with CURATOR_RPC_URL unset), after verifying
its historical-log support. Never put it in NEXT_PUBLIC_* variables.

Do not set keystore/password variables on Vercel. Do not put Chainstack credentials
in `NEXT_PUBLIC_*`. `.env*`, local checkpoints, dependencies and test artifacts
remain ignored. The Node function reads packaged immutable files; it never writes
deployment artifacts. `next.config.ts` traces root imports and explicitly includes
the selected manifest and ABI JSON files.

`check:package` verifies every traced ABI's SHA-256 and rejects simulation/local
manifests for public publication. The final production build used genuine public deployment artifacts and passed
packaging and client-secret exclusion. No Vercel publication was performed.

GitHub main publication is authorized by the final execution request.
Once connected, main commits trigger Production and other branches can create
Previews; both must use the intended environment and public artifacts.

## Wallet and manual acceptance

Import the disposable LP account locally with MetaMask **Extension**: Add wallet /
Import account → select **JSON File** → choose the encrypted file referenced by
`CURATOR_KEYSTORE_LP` in your local environment → enter its existing keystore
password directly into the extension. Verify the imported address is
`0x863489E1421f1958252DB325F3AeCb08A143Eaf2`, then select Ethereum Sepolia
(chain ID `11155111`) and choose MetaMask in the application's connect dialog.
This uses the encrypted keystore without extracting a private key into a terminal,
clipboard, repository or chat. The keystore password differs from the MetaMask
unlock password. See the [official MetaMask import instructions](https://support.metamask.com/start/use-an-existing-wallet/).
Keep the funding wallet separate; only the disposable LP account is needed for
the enrollment and NFT approval demonstration.

The connect dialog lists detected EIP-6963 Ethereum providers, with a Phantom
namespace and generic legacy fallback where necessary. Discovery deduplicates
provider references and validates metadata; provider icons are rendered as images,
never inserted markup. Account requests, listeners, switching and signing use the
same selected provider. An account, chain or provider change invalidates an
in-progress review. There is no automatic wallet-security override.

Use current Phantom Ethereum with testnet mode enabled, or MetaMask with Sepolia
visible. Test on the actual HTTPS origin after deployment. An injected browser test
bridge does not verify extension prompts or domain reputation. Phantom's Sepolia
support does not imply support for arbitrary custom Anvil networks. If a wallet
rejects network adding/switching, select Sepolia manually and retry. Capture the
exact warning and URL for Phantom support; never disable protections.

Manual public acceptance and recording sequence:

1. **Discover:** load the six routes; search/filter/sort both actual curator IDs;
   check profile tabs, comparison charts and responsive navigation.
2. **Evaluate:** inspect the curator's raw Hook amounts and receipt; follow its
   Sepolia explorer link. Financial metrics remain unavailable, not invented.
3. **Enroll:** connect C, verify the selected wallet and Sepolia network, then
   enroll the actual `available` NFT ID shown in the public manifest. Confirm the
   receipt. Enrollment alone must leave management approval absent.
4. **Approve:** separately approve D for that NFT and confirm its independent
   receipt. Exercise wallet rejection without submitting a transaction.
5. **Execute:** use the exact curator command below with a fresh operation ID.
   Use `--position available --curator atlas` after enrolling that position with
   Atlas and separately approving D. The runner reads its current enrollment and
   receipt-derived NFT ID, so the execution follows the same UI permission flow.
6. **Verify:** refresh Activity & Evidence. Inspect all 15 fields, operator,
   enrollment version, signed token deltas, classification, transaction hash and
   actual Etherscan receipt. Verify the curator's operation count increases.
7. Independently unenroll and remove NFT approval; each must leave the other
   permission unchanged. Verify account changes, wrong-network handling,
   disconnect, loading and RPC-error states.
8. Perform a full LP exit only after recording the live position. Test negative
   strict-intent cases through simulation/fork tests instead of paying for reverts.

Exact curator command after manually enrolling the available NFT with Atlas and separately approving its manager:

```sh
python3 scripts/sepolia.py add --position available --curator atlas \
  --operation-id recording-add-01 --amount 10000000000000000 \
  --accounts deployments/sepolia/accounts.local.json --broadcast --allow-rpc-bytecode \
  --max-gas 16000000 --gas-price-wei 1000000 --priority-fee-wei 1000 \
  --max-tx-wei 10000000000000000 --max-total-wei 70000000000000000
```

Replace `add` with `remove` and use another operation ID for removal. IDs are
resolved from the receipt-derived manifest, never hardcoded to NFT #3.

The automated browser suite covers the same six routes and permission lifecycles
on disposable Anvil, using actual local receipts and an injected test bridge.
Separate fork tests exercise official Sepolia infrastructure, high global NFT IDs,
strict attribution, burn ordering and LP exits. Read-only public acceptance passed.
The final **Discover → Evaluate → Enroll → Approve → Execute → Verify** recording
uses these public artifacts after the user publishes the HTTPS site. NFT #42895
has been preserved for this flow. Real extension prompts remain unverified.

## Reproduce verification

```sh
npm run typecheck
npm test
python3 -m unittest discover -s scripts/tests -v
# New disposable local chain; does not reset the existing demo chain:
python3 scripts/tests/local_smoke.py --acceptance
forge fmt --check
forge build
forge build --sizes
forge test -vv
# Requires an RPC with access to the pinned historical block:
forge test --match-contract CuratorPassportSepoliaTest -vv
# Latest state avoids the public endpoint's older-state archive restriction:
SEPOLIA_FORK_BLOCK=latest python3 scripts/tests/sepolia_fork_smoke.py
cd frontend
npm run typecheck
npm test
npm run build
npm run check:package
```

The local harness runs `npm run test:integration` against its own node and manifest,
then the full browser suite. If the installed Playwright revision has no matching
browser binary, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to an installed compatible
Chromium executable, or install the locked revision's browser locally.

PublicNode served the original pinned fork initially, then rejected older account
state with HTTP 403: `Archive requests require a personal token`. Current-state
reads and a refreshed latest-state fork succeeded. The configured Chainstack endpoint passed current infrastructure reads; current
deployment estimates exceed the previously tested 3M gas-unit cap. For a pinned block,
configure an endpoint whose plan includes the necessary historical state.
