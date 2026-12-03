# Public Sepolia deployment

Ethereum Sepolia, chain **11155111**. Deployment block **12264067**.
Deployed source revision: `92afd1442bea2a78c0bb3281c7c9a97cd66598ae`. All 40 transactions have successful canonical receipts.

## Contracts

| Contract | Address |
|---|---|
| poolManager | [0xe03a1074c86cfedd5c142c4f04f1a1536e203543](https://sepolia.etherscan.io/address/0xe03a1074c86cfedd5c142c4f04f1a1536e203543) |
| positionManager | [0x429ba70129df741b2ca2a85bc3a2a3328e5c09b4](https://sepolia.etherscan.io/address/0x429ba70129df741b2ca2a85bc3a2a3328e5c09b4) |
| permit2 | [0x000000000022d473030f116ddee9f6b43ac78ba3](https://sepolia.etherscan.io/address/0x000000000022d473030f116ddee9f6b43ac78ba3) |
| factory | [0x4e59b44847b379578588920ca78fbf26c0b4956c](https://sepolia.etherscan.io/address/0x4e59b44847b379578588920ca78fbf26c0b4956c) |
| passport | [0xd369d89ba6a7a4cb917414d4175cada8cdf7e5c9](https://sepolia.etherscan.io/address/0xd369d89ba6a7a4cb917414d4175cada8cdf7e5c9) |
| demoDollar | [0x851d63410292c929b7c4001fa752562a091347bb](https://sepolia.etherscan.io/address/0x851d63410292c929b7c4001fa752562a091347bb) |
| demoEther | [0x1d88729d3195fccb2b035fc8753b0e20e1147e44](https://sepolia.etherscan.io/address/0x1d88729d3195fccb2b035fc8753b0e20e1147e44) |
| hook | [0xfc6c96ad1be8e8d41272d7eb05c801672f880f00](https://sepolia.etherscan.io/address/0xfc6c96ad1be8e8d41272d7eb05c801672f880f00) |

Hook permission mask: **0x0f00**. Runtimes, immutable getters, Passport admin/verifier and official infrastructure relationships were checked against the pinned build.
CREATE2 salt: `0x000000000000000000000000000000000000000000000000ca22010000000000`.
Hook initcode hash: `0x1704a943e02a3333da10c71dcd9eee590531741a6ef2782183e0ced7abae8e25`.

## Pool and identities

Pool ID: `0xd89ebeba258c8a33cb5f7f4f9b75a6e1b2681218cfe913d2c4ab59da7008addf`.
PoolKey: currency0 `0x1d88729d3195fccb2b035fc8753b0e20e1147e44`, currency1 `0x851d63410292c929b7c4001fa752562a091347bb`, fee 3000, tick spacing 60, Hook `0xfc6c96ad1be8e8d41272d7eb05c801672f880f00`. Positions use ticks -120 / 120.

| Curator | Registry ID | Identity wallet | Manager |
|---|---|---|---|
| Atlas Liquidity | `0x2d0ea186b7b3af245f343fa8764a4e81fc1597197b38097540feaf028383dae4` | [0xffe02b69fd0ca0895565ee0a55b76936d43518e3](https://sepolia.etherscan.io/address/0xffe02b69fd0ca0895565ee0a55b76936d43518e3) | [0x4ead864dc69d00c0f8e456c1a261e6a50e2f992d](https://sepolia.etherscan.io/address/0x4ead864dc69d00c0f8e456c1a261e6a50e2f992d) |
| Meridian Capital | `0xa679286ab6b0d3088cfc087692e68b3862f7b1efd5c52994cb7b0aef9a0ddf1e` | [0x0fb8fc649898edc3a6e6d20af205b14e97c012f1](https://sepolia.etherscan.io/address/0x0fb8fc649898edc3a6e6d20af205b14e97c012f1) | [0x0fb8fc649898edc3a6e6d20af205b14e97c012f1](https://sepolia.etherscan.io/address/0x0fb8fc649898edc3a6e6d20af205b14e97c012f1) |

Both registry identities are verified. Display names and descriptions remain unverified presentation metadata. Atlas manager membership was independently accepted. Each curator has one genuine add and one remove with strict attribution.

| Position | Canonical NFT ID | Initial state | Mint evidence |
|---|---|---|---|
| atlas | **42893** | Enrolled; separate manager NFT approval | [0xae1dad36673927996ee6c357eb1a4e6b03f0c9dd9340f8b8255264b4a67e056a](https://sepolia.etherscan.io/tx/0xae1dad36673927996ee6c357eb1a4e6b03f0c9dd9340f8b8255264b4a67e056a) |
| meridian | **42894** | Enrolled; separate manager NFT approval | [0x14ad536cbbad35cb43b6fdabec6fe13830d0962c785c868d48a53bea1330f73f](https://sepolia.etherscan.io/tx/0x14ad536cbbad35cb43b6fdabec6fe13830d0962c785c868d48a53bea1330f73f) |
| available | **42895** | Unenrolled and unapproved; reserved for manual demo | [0x48e6e295b41f0efd752d3d691532d4c84b168929e959b578f053016f8bc1e05c](https://sepolia.etherscan.io/tx/0x48e6e295b41f0efd752d3d691532d4c84b168929e959b578f053016f8bc1e05c) |

All three NFTs are owned by the disposable LP `0x863489e1421f1958252db325f3aecb08a143eaf2`. The available NFT is liquid, unenrolled and unapproved, including no broad approval for either manager.

## Actual spending and evidence

Total gas: **38,100,513**. Actual gas expenditure: **0.000000039614299637 Sepolia ETH** (`39614299637` wei), calculated from gasUsed × effectiveGasPrice on each receipt. Reserved ceiling across all transactions: `46343155000000` wei.

All submitted transactions are EIP-1559, chain 11155111, native value zero, maxFeePerGas 1,000,000 wei and maxPriorityFeePerGas 1,000 wei. Before signing, the runner checked that the cap covered twice the latest base fee plus priority and that priority met the RPC suggestion. Gas limits use a 20% estimate buffer and never exceed the approved 16M cap. Spending limits remain 0.01 ETH per transaction and 0.07 ETH aggregate. Future fee adequacy is rechecked, never assumed.

| Role | Address | Gas cost (wei) | Remaining Sepolia ETH |
|---|---|---|---|
| deployer | `0x1a856ec767d1b14ddce31346a604806285b6ccb6` | 31757509617 | 0.029999968242490383 |
| identity | `0xffe02b69fd0ca0895565ee0a55b76936d43518e3` | 633513828 | 0.005999999366486172 |
| lp | `0x863489e1421f1958252db325f3aecb08a143eaf2` | 4410383999 | 0.014999995589616001 |
| manager | `0x4ead864dc69d00c0f8e456c1a261e6a50e2f992d` | 1352749667 | 0.009999998647250333 |
| second | `0x0fb8fc649898edc3a6e6d20af205b14e97c012f1` | 1460142526 | 0.009999998539857474 |

Balances were reconciled against initial balances at audit block **12264188**. They can change after the manual demo.

[manifest.json](manifest.json) records every address, PoolKey, curator/NFT ID, successful transaction and ABI SHA-256. [evidence.json](evidence.json) contains seven actual Hook events: four CURATOR and three LP. All 15 event fields, strict versions, signed deltas and real ERC20 settlement were checked. [deployment-plan.json](deployment-plan.json) preserves the reviewed constructors, nonces, CREATE2/initcode hashes, RPC gas estimates and fresh fee quote. [execution.json](execution.json) contains canonical receipt, EIP-1559 fee and per-account cost evidence. [public-verification.json](public-verification.json) records read-only production-browser acceptance. [SHA256SUMS](SHA256SUMS) covers the public JSON and ABI artifacts.

| Transaction | Evidence | Gas used |
|---|---|---|
| deploy:passport | [0x88707bc5c28dc627c85ade3e6781451b968482892267aeef36ba8ccb3657c1b6](https://sepolia.etherscan.io/tx/0x88707bc5c28dc627c85ade3e6781451b968482892267aeef36ba8ccb3657c1b6) | 10423197 |
| deploy:demoDollar | [0x1060b8f17ccc8a83e0d28f69fe29342c079334d4d0f3e1e718c7c1bdb264096b](https://sepolia.etherscan.io/tx/0x1060b8f17ccc8a83e0d28f69fe29342c079334d4d0f3e1e718c7c1bdb264096b) | 4966811 |
| deploy:demoEther | [0x50beb8a94215cc7e99b836a365522987e76f6cb33e5d27dcbde2922ff1437dd8](https://sepolia.etherscan.io/tx/0x50beb8a94215cc7e99b836a365522987e76f6cb33e5d27dcbde2922ff1437dd8) | 4966799 |
| deploy:hook | [0x96ec350045d9eef3a582240d5b8436b8764ebd21ee9607e085565a83f87bd988](https://sepolia.etherscan.io/tx/0x96ec350045d9eef3a582240d5b8436b8764ebd21ee9607e085565a83f87bd988) | 8881799 |
| initialize:pool | [0xf79389915ab308af793282a878db5a47b150d389b9da7b20d79686c852c3dc09](https://sepolia.etherscan.io/tx/0xf79389915ab308af793282a878db5a47b150d389b9da7b20d79686c852c3dc09) | 133730 |
| register:atlas | [0xb9e8f802bcc3da1d35d5c1584ef0e7dcf3e62b2734b858096f1dd437a2ac2cdf](https://sepolia.etherscan.io/tx/0xb9e8f802bcc3da1d35d5c1584ef0e7dcf3e62b2734b858096f1dd437a2ac2cdf) | 362256 |
| verify:atlas | [0xc0dc267a16d57e3475bfc5258cfd1feb9645a1a1c6018ef7750cc976098cdc34](https://sepolia.etherscan.io/tx/0xc0dc267a16d57e3475bfc5258cfd1feb9645a1a1c6018ef7750cc976098cdc34) | 31734 |
| authorize:atlas | [0xa7aa73c11777ec906493430d811f72dc66921c556e1722e3f2d61184e1201e92](https://sepolia.etherscan.io/tx/0xa7aa73c11777ec906493430d811f72dc66921c556e1722e3f2d61184e1201e92) | 244905 |
| accept:atlas | [0x2e97383208a38ea4110997529b47385c5990b349ab279366c659c720093576f7](https://sepolia.etherscan.io/tx/0x2e97383208a38ea4110997529b47385c5990b349ab279366c659c720093576f7) | 256503 |
| register:meridian | [0x620e8430a9b4844cf4199e736a2c229d14c7a32182c2f6c72fc891d20c5f90d1](https://sepolia.etherscan.io/tx/0x620e8430a9b4844cf4199e736a2c229d14c7a32182c2f6c72fc891d20c5f90d1) | 362256 |
| verify:meridian | [0xeefcde3230f3dd86c4ed2b93340676323615b13c8ca169b366b022b062389fe1](https://sepolia.etherscan.io/tx/0xeefcde3230f3dd86c4ed2b93340676323615b13c8ca169b366b022b062389fe1) | 31734 |
| fund:lp:0x1d88729d3195fccb2b035fc8753b0e20e1147e44 | [0xdc924c332cb8427c0a2ea7352f236cadde33c3b12bf03e152526fa95968ee09c](https://sepolia.etherscan.io/tx/0xdc924c332cb8427c0a2ea7352f236cadde33c3b12bf03e152526fa95968ee09c) | 238375 |
| fund:lp:0x851d63410292c929b7c4001fa752562a091347bb | [0x136696366c0b36b24a60721720c7c90b15e6410a8a2a9385ca398c58109507d2](https://sepolia.etherscan.io/tx/0x136696366c0b36b24a60721720c7c90b15e6410a8a2a9385ca398c58109507d2) | 238375 |
| allowance:lp:0x1d88729d3195fccb2b035fc8753b0e20e1147e44:erc20 | [0x7cd2a5012e2f609f645938113e166e2ac71596deb72fdf747d167d087db4a757](https://sepolia.etherscan.io/tx/0x7cd2a5012e2f609f645938113e166e2ac71596deb72fdf747d167d087db4a757) | 128047 |
| allowance:lp:0x1d88729d3195fccb2b035fc8753b0e20e1147e44:permit2 | [0x761df80e2609fa90d105618d7b8256ee227aa00f6b9b8db5a850d4e025933962](https://sepolia.etherscan.io/tx/0x761df80e2609fa90d105618d7b8256ee227aa00f6b9b8db5a850d4e025933962) | 129658 |
| allowance:lp:0x851d63410292c929b7c4001fa752562a091347bb:erc20 | [0xcc51f0110919c20487cdf5211d9263fee6fed3c29a35dd9c6c5efd536e6e5c84](https://sepolia.etherscan.io/tx/0xcc51f0110919c20487cdf5211d9263fee6fed3c29a35dd9c6c5efd536e6e5c84) | 128047 |
| allowance:lp:0x851d63410292c929b7c4001fa752562a091347bb:permit2 | [0x654d240eaa942e55c36d5a03d06500c6f672b112aeefc36c3fbeb9a31083b008](https://sepolia.etherscan.io/tx/0x654d240eaa942e55c36d5a03d06500c6f672b112aeefc36c3fbeb9a31083b008) | 129646 |
| fund:manager:0x1d88729d3195fccb2b035fc8753b0e20e1147e44 | [0xd4be7e2f68a8620450d88d3ccd766d53caa0e35a2e829e5acf6bf81a0a49f660](https://sepolia.etherscan.io/tx/0xd4be7e2f68a8620450d88d3ccd766d53caa0e35a2e829e5acf6bf81a0a49f660) | 140443 |
| fund:manager:0x851d63410292c929b7c4001fa752562a091347bb | [0xb1cae2898b04d5c14c9fcd85dd9fb7a2fe992b231ca6860f7fca97501fbad049](https://sepolia.etherscan.io/tx/0xb1cae2898b04d5c14c9fcd85dd9fb7a2fe992b231ca6860f7fca97501fbad049) | 140443 |
| allowance:manager:0x1d88729d3195fccb2b035fc8753b0e20e1147e44:erc20 | [0x7682debc2bb3f1e7441809d2d5c0541c028f8826ddecd53f9e6b8d440fd32086](https://sepolia.etherscan.io/tx/0x7682debc2bb3f1e7441809d2d5c0541c028f8826ddecd53f9e6b8d440fd32086) | 128047 |
| allowance:manager:0x1d88729d3195fccb2b035fc8753b0e20e1147e44:permit2 | [0x05ae9262bca5d622ad08069f21c4795126f8e62dced6b18a0a50daf5062c5245](https://sepolia.etherscan.io/tx/0x05ae9262bca5d622ad08069f21c4795126f8e62dced6b18a0a50daf5062c5245) | 129658 |
| allowance:manager:0x851d63410292c929b7c4001fa752562a091347bb:erc20 | [0x2cd38a5c4ea3dda44e373797c42d2c1820b59034219cda4f1182b2bff6bed64c](https://sepolia.etherscan.io/tx/0x2cd38a5c4ea3dda44e373797c42d2c1820b59034219cda4f1182b2bff6bed64c) | 128047 |
| allowance:manager:0x851d63410292c929b7c4001fa752562a091347bb:permit2 | [0xc5a773965cab7c2c154621ae9647902ad50eacd16d79c14d828544d40e018740](https://sepolia.etherscan.io/tx/0xc5a773965cab7c2c154621ae9647902ad50eacd16d79c14d828544d40e018740) | 129646 |
| fund:second:0x1d88729d3195fccb2b035fc8753b0e20e1147e44 | [0xa0e2da4ecabb1604a565295c384c296b33755fe9e13bbb476ce13e12b0aa2610](https://sepolia.etherscan.io/tx/0xa0e2da4ecabb1604a565295c384c296b33755fe9e13bbb476ce13e12b0aa2610) | 140455 |
| fund:second:0x851d63410292c929b7c4001fa752562a091347bb | [0x38c52360f465429f8037f25cf5a454bdc760641292aec05a9dc02ffee909cd62](https://sepolia.etherscan.io/tx/0x38c52360f465429f8037f25cf5a454bdc760641292aec05a9dc02ffee909cd62) | 140455 |
| allowance:second:0x1d88729d3195fccb2b035fc8753b0e20e1147e44:erc20 | [0x43980267f28e65ce6e694ef8a7aa1d3e476d91145a594fe20cffc24c707bab0a](https://sepolia.etherscan.io/tx/0x43980267f28e65ce6e694ef8a7aa1d3e476d91145a594fe20cffc24c707bab0a) | 128047 |
| allowance:second:0x1d88729d3195fccb2b035fc8753b0e20e1147e44:permit2 | [0x41fc6ca59e9b1868ce2e63057b87e0a47b00c04541f15f21bbeaeaa17ebdc0f4](https://sepolia.etherscan.io/tx/0x41fc6ca59e9b1868ce2e63057b87e0a47b00c04541f15f21bbeaeaa17ebdc0f4) | 129658 |
| allowance:second:0x851d63410292c929b7c4001fa752562a091347bb:erc20 | [0x9d24a28e48a03789de8398653a393d25669a669f95f3ae27efe03de37523e7f8](https://sepolia.etherscan.io/tx/0x9d24a28e48a03789de8398653a393d25669a669f95f3ae27efe03de37523e7f8) | 128047 |
| allowance:second:0x851d63410292c929b7c4001fa752562a091347bb:permit2 | [0xfa338bf810aa66a2eddc4d0c88751279dd5b682349b68d5e99af9e84de8941a8](https://sepolia.etherscan.io/tx/0xfa338bf810aa66a2eddc4d0c88751279dd5b682349b68d5e99af9e84de8941a8) | 129646 |
| mint:atlas | [0xae1dad36673927996ee6c357eb1a4e6b03f0c9dd9340f8b8255264b4a67e056a](https://sepolia.etherscan.io/tx/0xae1dad36673927996ee6c357eb1a4e6b03f0c9dd9340f8b8255264b4a67e056a) | 1765575 |
| enroll:atlas | [0xb63c21d7dc66d0731bd5aaec1f8431c06fb7599fe73068fd5ca6dc461c125c1f](https://sepolia.etherscan.io/tx/0xb63c21d7dc66d0731bd5aaec1f8431c06fb7599fe73068fd5ca6dc461c125c1f) | 248467 |
| approve-nft:atlas | [0xfcf15864cb9b4284bc2031855466b387755f8e962ebe182e33463dfc030c6af9](https://sepolia.etherscan.io/tx/0xfcf15864cb9b4284bc2031855466b387755f8e962ebe182e33463dfc030c6af9) | 130296 |
| seed-add:atlas | [0x4ecf9f8617b8121eaa5cdb03537af910902c6cb19fe759a2adbc5fb3ae336b3c](https://sepolia.etherscan.io/tx/0x4ecf9f8617b8121eaa5cdb03537af910902c6cb19fe759a2adbc5fb3ae336b3c) | 300762 |
| seed-remove:atlas | [0x08a09dc9b986f467dc98f3544c5b60f1e5b4329c3c26b773330877d446b160b3](https://sepolia.etherscan.io/tx/0x08a09dc9b986f467dc98f3544c5b60f1e5b4329c3c26b773330877d446b160b3) | 237337 |
| mint:meridian | [0x14ad536cbbad35cb43b6fdabec6fe13830d0962c785c868d48a53bea1330f73f](https://sepolia.etherscan.io/tx/0x14ad536cbbad35cb43b6fdabec6fe13830d0962c785c868d48a53bea1330f73f) | 627369 |
| enroll:meridian | [0x4d24bcb36d592ce42857836df4a1d24fc0471914e87ebc25a06da76d3834a778](https://sepolia.etherscan.io/tx/0x4d24bcb36d592ce42857836df4a1d24fc0471914e87ebc25a06da76d3834a778) | 248467 |
| approve-nft:meridian | [0x242f117e71d76edf4a571bcdb024bcaa63ee6d66440f45cc2bdab9d84d88e088](https://sepolia.etherscan.io/tx/0x242f117e71d76edf4a571bcdb024bcaa63ee6d66440f45cc2bdab9d84d88e088) | 130308 |
| seed-add:meridian | [0x747ae6a7ffbc24551324b48eb91ff1a08f4790b78122cc3a0b02f4818019427e](https://sepolia.etherscan.io/tx/0x747ae6a7ffbc24551324b48eb91ff1a08f4790b78122cc3a0b02f4818019427e) | 300762 |
| seed-remove:meridian | [0x86a05ff536ab5c9bc1afde4df7e42c909d8b871294c7d15df1460628adae72fa](https://sepolia.etherscan.io/tx/0x86a05ff536ab5c9bc1afde4df7e42c909d8b871294c7d15df1460628adae72fa) | 237337 |
| mint:available | [0x48e6e295b41f0efd752d3d691532d4c84b168929e959b578f053016f8bc1e05c](https://sepolia.etherscan.io/tx/0x48e6e295b41f0efd752d3d691532d4c84b168929e959b578f053016f8bc1e05c) | 627369 |

## Verification and remaining manual work

The production frontend was built for Sepolia against these public artifacts. ABI tracing, SHA-256 checks and authenticated endpoint exclusion passed. The production Node API returned genuine project-scoped Sepolia state, both verified curator profiles, all three NFTs, seven Hook events and canonical receipt evidence. Read-only Playwright acceptance rendered all six route types and both profiles, inspected 15 fields, receipt and explorer links, and checked missing-wallet handling. It submitted no transactions.

Runner safety/recovery tests: 15 passing, including EIP-1559 fee rejection and resubmission checks. Root TypeScript and 9 data tests passed; frontend TypeScript and 16 tests passed. The previously verified 94 Solidity regressions and 3 infrastructure fork tests remain applicable because no contract code changed. No new full regression/fork rerun was needed.

Vercel publication, actual MetaMask/Phantom extension prompts, manual acceptance, recording and submission remain the user’s tasks. This repository is ready for Vercel import; no Vercel deployment was performed. See [PUBLIC_DEPLOYMENT.md](../../PUBLIC_DEPLOYMENT.md) for exact configuration, secure LP keystore import and the recording command. The API reconstructs project history in bounded queries; this MVP has no persistent indexer. Permissionless mock demo tokens have no fiat backing. APY, PnL, returns and monetary AUM remain unavailable. Runtime verification is not an assertion of explorer source verification.

The production read backend is explicitly PublicNode, which reconstructed this deployment successfully. The configured Chainstack deployment endpoint returned nested range and archive-plan errors for project-history logs; it remains private and local for signed runner operations. The nested-range handling fix has a focused regression test. No consistency check or project filter was removed.

The production API snapshot completed in **5,898 ms** during public browser acceptance, within its configured 60-second function duration. See [release-checks.json](release-checks.json) for focused checks and secret-exclusion results.
