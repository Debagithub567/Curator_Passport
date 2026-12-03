# Public deployment and recording handoff

## Current state

No project contract has been deployed publicly and no public transaction has been
broadcast by this work. Actual public gas expenditure is **zero**. Do not use
isolated fork addresses/hashes as public evidence.

| Level | Engineering status | External completion |
|---|---|---|
| L8.2A | Official-infrastructure fork compatibility, signed runner, reviewable deployment plan, recovery tests complete | None required |
| L8.2B | Four-contract deployment command prepared | Account/RPC/signers verified; gas-unit cap decision pending |
| L8.3 | Two curators, consent, three NFTs, bounded approvals, strict additions/removals implemented and tested in fork | Public initialization pending |
| L8.4A | Scoped live reads, network selection, bounded log queries, receipt retrieval and API coalescing implemented | Public manifest needed |
| L8.4B | EIP-6963 selection, provider-bound EIP-1193 signing, network support and explorer links implemented | Real Phantom/MetaMask extension test pending |
| L8.5 | Vercel configuration and clean build/asset tracing verified | Public artifacts pending; user handles Vercel publication |
| L8.6 | Local-chain browser and isolated-fork acceptance passed | Genuine public-chain acceptance and recording pending |

The final execution request authorizes deployment, initialization and GitHub main
publication, with aggregate gas spending capped at **0.07 Sepolia ETH**. Account
setup is complete. The configured chain, five local signers, funded balances,
official infrastructure hashes and relationships were verified on 2026-12-03
(block 12264030). No transaction has been signed or broadcast.

**Current blocker: the existing 3M gas-unit limit.** The configured RPC estimates
10,507,088 gas for Passport, 5,007,397 / 5,007,385 for the demo tokens, and
9,025,116 for Hook. Explicit simulations at 2.5M and 3M gas fail as out of gas.
The old Cancun fork gas measurements therefore do not establish the gas required
on the current public network. No cause is inferred from these observations.

A read-only revised plan is saved in the ignored checkpoint. It proposes a 16M
per-transaction gas-unit limit and fixed **1,000,000 wei** fee (0.001 gwei), with
20% gas buffers. The four deployments reserve **0.000035456385 ETH**; the existing
0.01 ETH per-transaction spending cap and the user-required 0.07 ETH cumulative
cap remain unchanged. This gas-unit limit increase requires the user's decision;
it is **not approved by this document**. Never broadcast the revised plan until
that decision arrives. Resume the existing checkpoint instead of deleting it.

The verified balances were A 0.030, B 0.006, C 0.015, D 0.010 and E 0.010 Sepolia
ETH. The replacement LP address is `0x863489E1421f1958252DB325F3AeCb08A143Eaf2`.
The configured endpoint and all keystore/password files remain private and ignored.

## Finish account setup locally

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
current public gas quotes have not yet been obtained.

Tell the agent the path of the local env file after setup; do not paste its contents.

## Review and approve before execution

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

These commands are **prepared instructions, not an approval granted by this document**.
See [SEPOLIA.md](SEPOLIA.md) for recovery, limits, account roles and individual
initialization steps. Preserve private checkpoints and resume confirmed work.
Never delete checkpoints to force a fresh deployment.

After public execution, the authoritative project addresses, NFT IDs, hashes,
ABIs and integrity hashes are in `deployments/sepolia/manifest.json` and
`evidence.json`. Review and commit them. At present those files intentionally do
not exist. Existing official Uniswap addresses are listed in SEPOLIA.md.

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
NEXT_PUBLIC_CHAIN_ID=11155111
NEXT_PUBLIC_NETWORK_NAME=Ethereum Sepolia
NEXT_PUBLIC_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com
CURATOR_MANIFEST_PATH=../deployments/sepolia/manifest.json
SEPOLIA_RPC_URL=<authenticated Chainstack HTTPS endpoint; server only>
CURATOR_LOG_BATCH_SIZE=1000
```

Do not set keystore/password variables on Vercel. Do not put Chainstack credentials
in `NEXT_PUBLIC_*`. `.env*`, local checkpoints, dependencies and test artifacts
remain ignored. The Node function reads packaged immutable files; it never writes
deployment artifacts. `next.config.ts` traces root imports and explicitly includes
the selected manifest and ABI JSON files.

`check:package` verifies every traced ABI's SHA-256 and rejects simulation/local
manifests for public publication. The clean-build test used marked fork artifacts
and a nonfunctional test credential solely to verify packaging and client-secret
exclusion. This is not a deployed public site. No Vercel account access or live URL
was available in this session.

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

Exact existing-position curator command after public approval/setup:

```sh
python3 scripts/sepolia.py add --position available --curator atlas \
  --operation-id recording-add-01 --amount 10000000000000000 \
  --accounts deployments/sepolia/accounts.local.json --broadcast --allow-rpc-bytecode
```

Replace `add` with `remove` and use another operation ID for removal. IDs are
resolved from the receipt-derived manifest, never hardcoded to NFT #3.

The automated browser suite covers the same six routes and permission lifecycles
on disposable Anvil, using actual local receipts and an injected test bridge.
Separate fork tests exercise official Sepolia infrastructure, high global NFT IDs,
strict attribution, burn ordering and LP exits. Genuine public acceptance and the
final **Discover → Evaluate → Enroll → Approve → Execute → Verify** recording
must wait until the public transactions and HTTPS deployment are complete.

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
