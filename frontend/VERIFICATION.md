# L8 engineering verification — 3 December 2026

Current public release: see the [Sepolia deployment record](../deployments/sepolia/README.md)
and [public browser evidence](../deployments/sepolia/public-verification.json).
The release uses genuine public state and the explicit PublicNode read backend.
Root TypeScript and 9 data tests, 15 runner tests, frontend TypeScript and 16 tests,
production build and packaging passed. Real wallet extension testing remains
manual; use the disposable LP and public NFT **#42895** with the
[public recording instructions](../PUBLIC_DEPLOYMENT.md).

The following L6 results are historical local-Anvil verification, not public
Sepolia transactions or the current manual recording setup.

- All 94 existing Solidity tests pass; three focused Sepolia fork tests passed
  against official infrastructure. The signed runner also passed a latest-state
  fork with a mined Hook, strict activity, 44 successful local transactions and
  repeat initialization without duplicate nonces.
- Root data tests now include indexed shared-PositionManager scoping and bounded
  range splitting. The scoped reader passed against two curators, three real fork
  NFTs with global IDs above 3 and ten Hook records with canonical receipts.
- Root integration passed all five checks on a separate disposable Anvil node.
- All six browser routes and the existing permission/transaction workflow passed
  using a test EIP-1193 provider, including rejection, separate enrollment/approval,
  real add/remove evidence, unenrollment, approval revocation and error states.
- Wallet unit tests cover EIP-6963 discovery, explicit provider selection,
  deduplication, metadata/icon validation, listener isolation, disconnect,
  add/switch fallback and chain-configuration mismatch rejection.
- A clean temporary checkout used fresh root/frontend lockfile installations,
  Sepolia configuration, typechecks, frontend tests and a production build. The
  actual API trace included the marked fork manifest and every SHA-256-checked
  ABI; the server-only test RPC value was absent from client assets.
- Simulation artifacts remain ignored and publication checks reject them. No
  public project contracts, public transaction receipts or hosted URL exist yet.
- Genuine Phantom/MetaMask extension prompts, domain security reputation and
  public Sepolia/HTTPS acceptance remain manual checks after authorized deployment.

See [PUBLIC_DEPLOYMENT.md](../PUBLIC_DEPLOYMENT.md) for setup and the recording flow.
The historical L6 evidence below is explicitly local-chain evidence.

---

# L6 verification — 3 December 2026

## Verified against real local Ethereum

- All six routes rendered in Chromium: landing, discovery, both curator profile
  data paths, comparison, positions and activity/evidence.
- Live baseline: 2 registered/verified curators; 14 Hook events classified as
  7 CURATOR, 6 LP, 1 UNATTRIBUTABLE. Atlas has 5 attributed operations, Meridian 2.
- Actual API data, exact integer serialization, all 15 Hook fields, raw signed
  token amounts, successful canonical receipts and block metadata.
- Profile tabs, curator search, mobile navigation at 390 px, no horizontal page
  overflow in that check, announcement element absent and navigation top at 0 px.
- Missing-provider error, injected test account connection, account changes,
  wrong network and switching back to Anvil.
- NFT #3 enrolled through UI with an actual successful receipt; separate NFT
  approval submitted through UI. Enrollment did not grant approval.
- Actual curator liquidity addition through canonical PositionManager on NFT #3;
  Atlas operations increased **5 → 6**, protocol events **14 → 15**.
- Refresh displayed the new event and actual receipt in the evidence drawer.
- Real removal; frontend unenrollment retained NFT approval; separate approval
  removal; a deliberately mined reverting transaction showed failure, not success.
- Explicit checkbox confirmation for operator-wide revocation, with all-NFT scope.
- Existing runner rejection, wallet rotation and LP exit demonstrations passed.
  Revoked-wallet classification remains covered by the unchanged canonical tests.
- Injected API failure displayed the error state without fixture fallback.
- No unexpected application console errors in the completed browser flow.
- The test restored the clean seed and verified NFT #3 available again.

## Genuine recorded addition

Transaction: `0xbd87cb6b8b15f81dc3a117f72d7d26b6cfa4afd8e9249ee2251560387f153b5a`

| Hook field | Decoded value |
|---|---|
| Curator ID | `0x10ce9687e3a80b2dc98cbe1150052d2cef860c900fe34fa6b55593ae5e6e87d0` |
| Position key | `0x2a3bf0d5abf2c61d6d21cffc28c9d4adba857a10acaf74fea7a21f5e3929439d` |
| Token ID | `3` |
| Operator | `0x976ea74026e726554db657fa54763abd0c3a0aa9` |
| Activity type | `0` — addition |
| Liquidity delta | `10000000000000000` |
| Tick lower / upper | `-120` / `120` |
| Enrollment version | `1` |
| Pool ID | `0x35d35578dd06d3998cc1eef4b14a9546e65f3dd4cc9526ad5ea48b39af64fbe3` |
| Token0 caller delta | `-59817377605097` raw TUSD units |
| Token1 caller delta | `-59817377605097` raw TETH units |
| Token0 / token1 accrued fees | `0` / `0` |
| Attribution | `0` — CURATOR |

Receipt: success, block **101**, log index **1**, actual on-chain timestamp
`2026-12-03T03:37:03Z`. Hook address:
`0x67a2b4561bc4c2f9848257dea717798d118b0f00`.

Additional genuine transaction hashes from the same QA run:

- Enrollment: `0x66fe763a5a3e4727d7a7b1bddb368e1893f405280880ac54507e449e217d2337`
- Separate NFT approval: `0xce0f3167e43aa13536068e6ca86654f398c4478506e19745382c05ec16f11511`
- Removal: `0x3d253f266b99f4c8d2ac5057c12166c7ddd4eb6d6a25c54ba0b852f41f757dde`
- Unenrollment: `0xbe71021c5f8383c678a4418b725589e0b59f7e119c79b18ff9e07270dfc12acc`
- Deliberate mined revert: `0x26a55a461f60c9522cce12915586200f11665f1a372cbf7eaf562ad90a029fc9`
- Approval removal: `0x4c843d759abc405ed2ba72406c897db4ca33915a1b6034ce5d32ee409b8163d2`

These receipts were verified on the test chain **before seed restoration**. They
are not claimed as receipts on the final restored baseline. The generated,
Git-ignored `deployments/local/l6-verification.json` retains the full test event,
receipt, hashes, before/after counts and restoration result.

## Acceptance checks

Root: TypeScript checking, 6 transformation tests, live integration suite,
`forge fmt --check`, `forge build`, `forge build --sizes`, all **94 Solidity tests**,
and `git diff --check`.

Frontend: strict typecheck, all **13 tests** (6 original plus 7 new), production
build and the explicit real-chain Chromium flow in `tests/browser.mjs`.
The same-major targeted `ws` override leaves **zero npm audit vulnerabilities**
in the installed frontend dependency tree.

## Manual check boundary

Browser automation uses a test EIP-1193 bridge to unlocked Anvil accounts. It is
not a MetaMask/Rabby/other extension and does not verify a human confirmation
popup, physical device, or cross-browser matrix.

For an optional Anvil-only extension check, open http://localhost:3001/positions with a compatible extension,
select disposable Alice (`0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc`) on chain 31337,
connect and confirm three owned NFTs with #3 available. Then follow the README
recording sequence and confirm each transaction in the actual extension. This
manual extension check remains separate from the completed automated tests.
