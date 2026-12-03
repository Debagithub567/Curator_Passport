# Sepolia deployment and recovery

Public deployment and initialization are complete on Ethereum Sepolia. See the
[public deployment record](deployments/sepolia/README.md) for actual contracts,
PoolKey, curator IDs, NFT IDs, genuine transaction evidence and gas expenditure.
[PUBLIC_DEPLOYMENT.md](PUBLIC_DEPLOYMENT.md) contains Vercel and wallet handoff.
The existing private checkpoint is authoritative for recovery; never delete it or
redeploy confirmed contracts. Vercel publication and real extension testing remain
manual. Public bytecode estimation, the 16M gas-unit cap and deployment spending
were explicitly authorized. No mainnet transactions were submitted.

## Verified infrastructure

Ethereum Sepolia, chain ID **11155111**, fork block **12262297**.

| Contract | Address | Runtime keccak256 |
|---|---|---|
| PoolManager | `0xE03A1074c86CFeDd5C142C4F04F1a1536e203543` | `0x09930125a49f5b95caf8052991cc14d1240dca8b43f42b899115b86867e4bce1` |
| PositionManager | `0x429ba70129df741B2Ca2a85BC3A2a3328e5c09b4` | `0xcffd746f78c2b50aafd19076bbe9c48f14446e5248fc5d76b9b4896610e51aab` |
| Permit2 | `0x000000000022D473030F116dDEE9F6B43aC78BA3` | `0x96d9f5c3f0fb0423426b7f970186235b7347027f4e5c19c40c412b7d97fc3751` |
| CREATE2 proxy | `0x4e59b44847b379578588920cA78FbF26c0B4956C` | `0x2fa86add0aed31f33a762c9d88e807c475bd51d0f52bd0955754b2608f7e4989` |

Sources: [Uniswap deployment registry](https://github.com/Uniswap/contracts/blob/main/deployments/11155111.md),
[deterministic proxy source and deployment](https://github.com/Arachnid/deterministic-deployment-proxy).
The runner compares the entire 69-byte proxy runtime as well as its hash.
It checks every infrastructure code hash and PositionManager's `poolManager()` /
`permit2()` relationships before any execution. Changed infrastructure stops the runner.

`test/CuratorPassportSepolia.t.sol` executes against the deployed contracts, using
the existing default Passport/Hook artifacts and a Hook actually deployed through
the existing factory in Forge's isolated EVM. It verifies:

- Callback ABI tuple compatibility, `0x0f00` permissions and Hook immutable getters.
- Pool initialization; mint ownership already visible inside callbacks; NFT IDs
  extracted from Transfer logs, not read from `nextTokenId()`.
- Registration, verification, authorization request and target acceptance.
- Enrollment does not grant NFT approval; an unapproved curator cannot operate.
- Strict add/remove attribution including all 15 fields, token-ID salts,
  direct-wallet `msgSender()` context and actual token settlement.
- Exact wrapped Hook errors for stale/revoked intent; ordinary LP exit still works.
- Burn destroys ownership before callbacks; strict burn intent rolls back,
  ordinary burn succeeds with UNATTRIBUTABLE classification.

Local source pins are v4-core `59d3ecf…` and v4-periphery `c6e4754…`. Compatibility
is established for the exercised ERC20/direct-wallet path, not bytecode equality
with all functions in the newer pinned periphery. No alternate Uniswap contracts
or changes to finalized Passport/Hook contracts are needed.

## Accounts and safe setup

Use Python 3.11+, the repository's installed Foundry (`forge`, `cast`, `anvil`),
and disposable EOA accounts with no mainnet assets. Keep these accounts dedicated
to this runner so unrelated transactions cannot consume checkpoint nonces.

| Config role | Account | Operations |
|---|---|---|
| `deployer` | A | Deployments, admin, verifier, pool initialization, mint demo tokens |
| `identity` | B | First curator registration and manager authorization request |
| `lp` | C | ERC20/Permit2 approvals, NFT mint, enrollment, separate NFT approval, exit |
| `manager` | D | Accept first curator invitation; approvals and liquidity operations |
| `second` | E | Second curator registration and self-management |

**One additional account E is sufficient for two curators.** Registration itself
authorizes E, so no self-invitation is needed. B and D belong to the first curator;
E belongs to the second. To give the second curator a separate manager, add a sixth
role/account and change its `managerRole`. Configuration rejects overlapping
membership between curators and known default Anvil addresses.

Create encrypted keystores with hidden password prompts. Never use `cast wallet
new` without a directory: that prints an unencrypted private key. For example:

```sh
mkdir -p "$HOME/.foundry/keystores"
cast wallet new "$HOME/.foundry/keystores" curator-a --eoa
```

Repeat for B–E. Store each password in a separate file outside this repository
with mode `600`, preferably in a private temporary directory deleted after use.
Enter passwords locally using a hidden prompt or password-manager integration;
do not place them in shell command arguments/history. The runner accepts only
encrypted keystore paths and password-file paths, verifies file permissions and
that the decrypted address matches the role, and suppresses signing-tool output
on failure. Raw keys and signed transactions are never written to manifests.

Set these variables in the local shell or an ignored, locally sourced env file:

| Variable | Value |
|---|---|
| `SEPOLIA_RPC_URL` | Your private HTTPS Sepolia read/broadcast endpoint |
| `CURATOR_KEYSTORE_DEPLOYER` | Absolute path to A's encrypted keystore |
| `CURATOR_PASSWORD_FILE_DEPLOYER` | Absolute path to A's password file |
| `CURATOR_KEYSTORE_IDENTITY` / `CURATOR_PASSWORD_FILE_IDENTITY` | B's paths |
| `CURATOR_KEYSTORE_LP` / `CURATOR_PASSWORD_FILE_LP` | C's paths |
| `CURATOR_KEYSTORE_MANAGER` / `CURATOR_PASSWORD_FILE_MANAGER` | D's paths |
| `CURATOR_KEYSTORE_SECOND` / `CURATOR_PASSWORD_FILE_SECOND` | E's paths |

There are no frontend environment variables in this milestone. Do not use
`NEXT_PUBLIC_*` for any of these secrets. The public manifest contains a fixed
credential-free public RPC URL, never the configured server RPC endpoint.

Copy `deployments/sepolia/accounts.example.json` to the ignored
`deployments/sepolia/accounts.local.json` and replace all placeholder addresses
with actual public addresses. Only roles and curator presentation metadata belong
in this JSON. Keystore locations/passwords/RPC credentials do not.

## Read-only preflight and tests

Run from the repository root. Preflight needs public addresses but no keystores,
passwords, bytecode-upload consent or broadcast permission:

```sh
forge build
python3 scripts/sepolia.py preflight --accounts deployments/sepolia/accounts.local.json
python3 -m unittest discover -s scripts/tests -v
forge test --match-contract CuratorPassportSepoliaTest -vv
python3 scripts/tests/sepolia_fork_smoke.py
python3 scripts/tests/local_smoke.py
forge test --no-match-contract CuratorPassportSepoliaTest
```

The Solidity fork tests require `SEPOLIA_RPC_URL`; without it they explicitly skip.
Optional `SEPOLIA_FORK_BLOCK` overrides their default pinned block.

Use `SEPOLIA_FORK_BLOCK=latest` for the signed smoke test when the pinned historical block requires archival access. The signed smoke test creates a NEW Anvil fork on an ephemeral loopback port,
uses random temporary encrypted keystores, and deletes all keys/artifacts on exit.
A local proxy prevents upstream submission, estimation and `eth_call`; only
public state reads reach Sepolia. The test funds only its child fork, never the
public chain or existing demo node. It repeats initialization to verify no
additional nonces are consumed and exercises strict activity, revocation and LP
exit. `local_smoke.py` tests the unchanged local runner on another fresh node,
with a temporary manifest; it never resets/reuses the existing demo chain.

## Deployment — only after L8.2B approval

These are prepared execution commands, **not authorization to run them now**:

```sh
python3 scripts/sepolia.py plan \
  --accounts deployments/sepolia/accounts.local.json \
  --allow-rpc-bytecode

python3 scripts/sepolia.py deploy \
  --accounts deployments/sepolia/accounts.local.json \
  --broadcast --allow-rpc-bytecode

python3 scripts/sepolia.py initialize \
  --accounts deployments/sepolia/accounts.local.json \
  --broadcast --allow-rpc-bytecode
```

`deploy` creates Passport with A as admin/verifier, two clearly named DEMO ERC20s,
and the mined CREATE2 Hook. It verifies deployed runtimes, permission mask,
immutable getters, admin and verifier before exporting public artifacts.

`initialize` performs these checkpointed steps:

1. Initialize the sorted demo-token pool at sqrt price `2**96`, fee 3000,
   tick spacing 60 and ticks -120/120.
2. Register/verify both identities; request and accept D's membership.
3. Mint 1000 of each DEMO token to C, D and E.
4. Each payer approves 100 tokens to Permit2 and separately approves 100 tokens
   through Permit2 to PositionManager with a seven-day expiration.
5. C mints a position for each curator, enrolls it, and separately approves
   the selected manager. Each manager adds/removes actual liquidity with strict
   `(curatorId, enrollmentVersion)` Hook intent.
6. C mints an additional funded position named `available`, left unenrolled and
   without manager approval for the recorded UI demonstration.

The immutable full pool key is verified on-chain through initialization and the
Hook's successful execution. Actual IDs are recovered from successful mint
receipts; they are not assumed to be 1/2/3. The isolated run produced IDs
42829/42830/42831, which are **not public project deployments or fixed config**.

Further curator activity (use a new operation ID for each intended action):

```sh
python3 scripts/sepolia.py add --position atlas --curator atlas \
  --operation-id recording-add-01 --amount 10000000000000000 \
  --accounts deployments/sepolia/accounts.local.json --broadcast --allow-rpc-bytecode

python3 scripts/sepolia.py remove --position atlas --curator atlas \
  --operation-id recording-remove-01 --amount 10000000000000000 \
  --accounts deployments/sepolia/accounts.local.json --broadcast --allow-rpc-bytecode

python3 scripts/sepolia.py exit --position atlas --curator atlas \
  --operation-id recording-exit-01 \
  --accounts deployments/sepolia/accounts.local.json --broadcast --allow-rpc-bytecode
```

`exit` removes the position's full liquidity as C, with empty Hook intent. It
retains NFT ownership; it does not unenroll or revoke approval. Run it after the
recording steps that need a live position. Choose `meridian` to operate as E.
Liquidity amounts are integer liquidity units, not ERC20 token units.

Each operation quotes principal from current pool sqrt price and exact TickMath
endpoints. Default slippage is 100 bps (configurable 1–500), with a fresh 600-second
deadline (60–1800 allowed). Bounds are finite for additions and meaningful minima
for removals; no delta-derived mint actions are used. Receipt evidence checks
both execution deltas against actual ERC20 settlement and the current enrollment
version at the execution block.

## Limits, confirmations and recovery

Defaults: two confirmations, 600-second receipt timeout, fixed legacy gas price
1 gwei, 20% estimated gas margin, 3M gas per transaction, 0.01 ETH maximum reserved
cost per transaction and 0.10 ETH cumulative reserved cost. All transactions send
zero native value. Override explicitly using:

- `--gas-price-wei`, `--max-gas`, `--max-tx-wei`, `--max-total-wei`
- `--confirmations`, `--timeout`, `--poll-seconds`
- `--slippage-bps`, `--deadline-seconds`

The fee is explicit and fixed, not an automatic fee escalator. If it is below the
current base fee or a provider minimum, the runner stops or times out. Inspect
privately before changing limits. The public deployment used explicit overrides: `--max-gas 16000000`,
`--gas-price-wei 1000000 --priority-fee-wei 1000`,
`--max-tx-wei 10000000000000000 --max-total-wei 70000000000000000`.
With `--priority-fee-wei`, gas-price is the EIP-1559 maximum fee, and the runner
requires it to cover twice the current base fee plus priority; priority must meet
the current RPC suggestion. Fees are rechecked before signing/resubmission.
Reservations always use gas limit times maximum fee, not the lower effective fee.

Checkpoint file: ignored `deployments/.sepolia-state/state.json`, mode 600, with
an exclusive process lock. Back it up privately; **do not delete it to retry**.
It contains unsigned transaction plans, nonce, expected hash and confirmed
receipts, but no key/password/endpoint/raw signed transaction. Artifact hashes
and account configuration are frozen after deployment begins.

Repeat the identical command/operation ID after interruption. A checkpoint is
saved before submission. A mined transaction is recovered by hash; a missing
submission can only be re-signed with the identical nonce and expected hash.
A changed intent, consumed nonce, changed code, receipt mismatch, stale deadline,
failed simulation or failed receipt stops execution. It never silently sends a
replacement deployment or retries a reverted transaction under a new nonce.

On a real revert, gas was spent and the failed checkpoint remains. Diagnose the
failure before continuing. For a failed nondeployment activity, use a fresh
operation ID after diagnosis. For a failed deployment/initialization step, stop
for an explicit recovery review; this MVP does not automate arbitrary repair.
Expired Permit2 allowances likewise need explicit renewal, not a fresh seed.

Public outputs, intended for later review/commit:
`deployments/sepolia/manifest.json`, `abis/*.json`, `evidence.json`. They contain
public addresses, ABI hashes, successful/failed mined receipt metadata and Hook
evidence, never operational secrets. Fork-generated copies are temporary and
must not be committed as public deployment evidence.

## Measured isolated costs and funding

One successful signed run on the pinned Sepolia state with explicit **Cancun**
execution rules measured approximately:

| Phase | Gas |
|---|---:|
| Four deployments | 4,265,286 |
| Initialization: two curators, three NFTs, four curator operations | 3,451,907 |
| Extra add/remove, revocation and owner exit | 607,622 |
| Total (44 transactions) | 8,324,815 |

Calldata addresses/salts and hardfork gas schedules can change these values.
The installed Anvil's unqualified default rules gave substantially higher
creation estimates; the reproducible smoke test explicitly selects Cancun,
matching the project build. These are local simulation costs, **not verified
current public Sepolia gas quotes**. Fresh public estimates remain mandatory
before deployment and still obey all spending caps; do not raise caps merely to
make an unexplained estimate pass.

At 1 gwei the measured total is about **0.00833 Sepolia ETH**, with about
**0.0101 ETH** reserved including gas margins. At 10 gwei the same gas is about
**0.0833 ETH**, exceeding the default cumulative reservation cap once buffers
are included. An explicit larger ceiling is necessary in that scenario.

Suggested initial funding for a low-fee run: A **0.03**, B **0.005**, C **0.015**,
D **0.01**, E **0.01** Sepolia ETH (**0.07 total**). This leaves room for the
recording; keep access to more faucet ETH if current estimates are materially
higher. Recheck actual balances and fee conditions before authorization.

## Execution checkpoint — complete

Account mapping, encrypted signers, funding, official infrastructure, concrete
estimates and explicit spending authorization were verified. The authorized 16M
gas cap and EIP-1559 fee checks enabled successful deployment and initialization.
All 40 canonical receipts, actual costs and remaining balances are in the
[execution record](deployments/sepolia/execution.json). The available NFT #42895
was preserved. Public API/browser acceptance and production packaging passed.

The verified production reader uses PublicNode. The configured Chainstack plan
rejected historical project logs; keep its authenticated endpoint private for
local signed runner use. Vercel publication and actual extension testing remain
manual. No database, extra backend or finalized contract changes were introduced.
