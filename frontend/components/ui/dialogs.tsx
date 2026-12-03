"use client";
import { networkConfig, explorerLink } from "@/lib/config";
import type { TransactionStage } from "@/lib/types";

import { usePassport } from "@/lib/state/passport-provider";
import { short, fmt } from "@/lib/formatters";
import { Select } from "@/components/ui/select";
import { ModalFrame } from "@/components/ui/modal-frame";
import {
  icon,
  avatar,
  modalTop,
  notice,
  btn,
  copy,
  pill,
  field,
} from "@/components/ui/primitives";
export function Dialogs() {
  const { state, dialog, curators, positions, activities, alice, cBy, pBy, txBusy, txHash, txError, receiptEvidence, walletOptions, deploymentContracts } =
    usePassport();
  if (!dialog) return null;
  function connect() {
    return (
      <ModalFrame drawer={false}>
        {
          <>
            {modalTop("WALLET CONNECTION")}
            <h2>
              Your passport to
              <br />
              more transparency.
            </h2>
            <p>
              Connect a wallet to inspect your positions and manage curator
              permissions.
            </p>
            {walletOptions.map(wallet => <button key={wallet.id} className="wallet-choice"
              data-action={wallet.id === 'injected' ? 'wallet-alice' : `wallet-connect:${wallet.id}`}>
              <span className="connect-symbol" style={{width:43,height:43,borderRadius:12,margin:0}}>
                {wallet.icon ? <img src={wallet.icon} alt="" width={28} height={28} referrerPolicy="no-referrer" /> : icon('wallet')}
              </span>
              <span>{wallet.name}<small>Detected Ethereum provider</small></span>{icon('chevron')}
            </button>)}
            {!walletOptions.length && <p role="status">No compatible Ethereum wallet detected. Install or unlock your wallet, then check again.</p>}
            {btn('Check for wallets', 'wallet-refresh', 'ghost')}
            {notice(
              `Connect a disposable test account on ${networkConfig.name} (chain ${networkConfig.chainId}). Connection alone requests no transaction.`,
            )}
          </>
        }
      </ModalFrame>
    );
  }
  function walletHistory(id: string, i: number) {
    const c = cBy(id),
      w = c.wallets[Number(i)];
    return (
      <ModalFrame drawer={true}>
        {
          <>
            {modalTop("WALLET AUTHORIZATION HISTORY")}
            <h2>
              One wallet.
              <br />A persistent identity.
            </h2>
            <div
              className="row"
              style={{
                marginBottom: "20px",
              }}
            >
              <span className="mono">{short(w.address)}</span>
              {copy(w.address)}
            </div>
            {pill(
              w.active ? "Active authorization" : "Revoked",
              w.active ? "success" : "",
            )}
            <div className="evidence-fields">
              <h3>Authorization history</h3>
              {field("Curator identity", c.name)}
              {field("Request", w.history?.some(h => h.event === "WalletAuthorizationRequested") ? "On-chain authorization request" : "Initial registration")}
              {field("Accepted", fmt(w.since))}
              {field(
                "Revocation",
                w.revoked ? fmt(w.revoked) : "No revocation",
              )}
              {field(
                "Current association",
                w.active ? "Authorized" : "Revoked",
              )}
            </div>
            {notice(
              "Registry history retrieved from live logs. Authorization transactions are separate from liquidity Hook events.",
            )}
            {w.history?.map(h => <div className="evidence-fields" key={h.hash + h.event}>{field(h.event, h.timestamp)}{field("Transaction hash", h.hash, true)}{field("Block", h.block)}</div>)}
            <div className="modal-actions">
              {btn("Done", "close", "primary")}
            </div>
          </>
        }
      </ModalFrame>
    );
  }
  function evidence(id: string, tab = "Decoded event") {
    const a = activities.find((a) => a.id === Number(id))!;
    const c = cBy(a.curator);
    const fields = [
      ["Curator ID", a.curatorId || c?.key || "0x" + "0".repeat(64), true],
      ["Position key", a.positionKey, true],
      ["Token ID", a.tokenId],
      ["Operator", a.operator, true],
      ["Activity type", a.operation],
      ["Liquidity delta", a.liquidityDelta],
      ["Tick lower", a.tickLower],
      ["Tick upper", a.tickUpper],
      ["Enrollment version", a.enrollmentVersion],
      ["Pool ID", a.poolId, true],
      ["Token0 caller delta", (a.rawAmount0 ?? a.delta0) + " raw units · " + a.token0Symbol],
      ["Token1 caller delta", (a.rawAmount1 ?? a.delta1) + " raw units · " + a.token1Symbol],
      ["Token0 accrued fees", (a.rawFees0 ?? a.fees0) + " raw units · " + a.token0Symbol],
      ["Token1 accrued fees", (a.rawFees1 ?? a.fees1) + " raw units · " + a.token1Symbol],
      ["Attribution type", a.classification],
    ];
    return (
      <ModalFrame drawer={true}>
        {
          <>
            {modalTop("HOOK ACTIVITY / ON-CHAIN EVIDENCE")}
            <h2>{a.operation}</h2>
            <div
              className="row between"
              style={{
                margin: "19px 0",
              }}
            >
              {pill(a.classification, a.classification)}
              <span className="mono muted">Position #{a.tokenId}</span>
            </div>
            <p>Inspect the execution record and transaction context.</p>
            <div className="tabs">
              {["Decoded event", "Receipt"].map((t, __index) => (
                <button
                  className={tab === t ? "active" : ""}
                  data-action={"evidence-tab:" + id + ":" + t}
                  key={__index}
                >
                  {t}
                </button>
              ))}
            </div>
            {tab === "Decoded event" ? (
              <>
                <div className="evidence-fields">
                  {fields.map((f) => field(String(f[0]), f[1], Boolean(f[2])))}
                </div>
                <div className="panel">
                  <h3>Caller deltas include accrued fees</h3>
                  <p
                    style={{
                      marginTop: "12px",
                    }}
                  >
                    Negative amounts are owed to the pool; positive amounts are
                    credit from the pool. Principal delta equals caller delta
                    minus accrued fees. Token amounts are separate and are not
                    profit.
                  </p>
                </div>
              </>
            ) : (
              <>
                <div className="evidence-fields">
                  {[
                    [
                      "Transaction hash",
                      a.hash ?? "Unavailable",
                      Boolean(a.hash),
                    ],
                    ["Block number", a.block],
                    ["Log index", a.logIndex],
                    ["Timestamp (UTC)", a.timestamp],
                    ["Receipt status", receiptEvidence?.status ?? "Loading actual receipt"],
                    ["Receipt block hash", receiptEvidence?.blockHash ?? "Unavailable", true],
                    ["Gas used", receiptEvidence?.gasUsed ?? "Unavailable"],
                    ["Hook contract", a.hook, true],
                    ["Network", `${networkConfig.name} · ${networkConfig.chainId}`],
                  ].map((f) => field(String(f[0]), f[1], Boolean(f[2])))}
                </div>
                {a.hash && explorerLink('tx', a.hash) && <p><a href={explorerLink('tx', a.hash)!} target="_blank" rel="noopener noreferrer">View transaction on Sepolia Etherscan</a></p>}
                {a.hook && explorerLink('address', a.hook) && <p><a href={explorerLink('address', a.hook)!} target="_blank" rel="noopener noreferrer">View Hook contract on Sepolia Etherscan</a></p>}
                <div className="panel">
                  <h3>Decoded log inspection</h3>
                  <p
                    style={{
                      marginTop: "12px",
                    }}
                  >
                    LiquidityActivity · 15 decoded fields
                    <br />
                    This receipt was retrieved from the configured Ethereum network and checked against its canonical block.
                  </p>
                </div>
              </>
            )}
            {notice(
              "Actual canonical Hook log and transaction receipt. Raw token amounts are signed base units; token units remain separate.",
            )}
          </>
        }
      </ModalFrame>
    );
  }
  function positionDetail(id: string) {
    const p = pBy(id),
      c = cBy(p.curator);
    return (
      <ModalFrame drawer={true}>
        {
          <>
            {modalTop("POSITION DETAIL")}
            <h2>{p.pair}</h2>
            <div
              className="row between"
              style={{
                margin: "20px 0",
              }}
            >
              <span className="mono">NFT #{p.id}</span>
              {pill(
                p.curator ? "Enrolled" : "Available",
                p.curator ? "success" : "",
              )}
            </div>
            <div className="evidence-fields">
              <h3>Ownership & pool</h3>
              {field("Current owner", p.owner, true)}
              {field("Pool ID", p.pool, true)}
              {field("Fee tier", p.fee)}
              {field("Ticks", p.ticks.join(" to "))}
              {field("Lifecycle", p.lifecycle)}
              <h3>Enrollment & permission</h3>
              {field("Curator", c?.name || "None")}
              {field(
                "Enrollment version",
                p.version ? "v" + p.version : "Not enrolled",
              )}
              {field(
                "Validity",
                p.enrollmentValid ? "Valid owner enrollment" : p.enrollmentReason ?? "Not enrolled",
              )}
              {field(
                "NFT approval",
                p.approved
                  ? "Position approval: " + short(p.approvalWallet) + "; broad operators: " + (p.approvedForAll?.map(short).join(", ") || "none")
                  : "Not granted",
              )}
            </div>
            {state.connected && state.address?.toLowerCase() === p.owner.toLowerCase() && p.lifecycle !== "Burned" && p.supported !== false ? (
              <div className="drawer-position-actions">
                {!p.curator
                  ? btn("Enroll position", "enroll:" + id, "primary small")
                  : btn("Unenroll position", "unenroll:" + id, "danger small")}
                {p.approved
                  ? btn("Remove NFT approval", "revoke:" + id, "danger small")
                  : p.curator
                    ? btn(
                        "Review NFT approval",
                        "approve:" + id,
                        "primary small",
                      )
                    : ""}
              </div>
            ) : (
              notice(
                "Connect a wallet on My Positions to manage owned positions.",
              )
            )}
            {state.address?.toLowerCase() === p.owner.toLowerCase() && p.approvedForAll?.map(operator => <div className="panel" key={operator}><p>Operator {short(operator)} has authority across all your PositionManager NFTs.</p>{btn("Review broad operator revocation", "remove-operator:" + p.id + ":" + operator, "danger small")}</div>)}
            <div className="evidence-fields">
              <h3>Recorded activity</h3>
              {activities
                .filter((a) => a.tokenId === id)
                .slice(0, 4)
                .map((a, __index) => (
                  <div className="permission-row" key={__index}>
                    <span>
                      {a.operation}
                      <br />
                      <small className="muted">{fmt(a.timestamp)}</small>
                    </span>
                    <button
                      className="table-btn"
                      data-action={"evidence:" + a.id}
                    >
                      Evidence {icon("chevron")}
                    </button>
                  </div>
                ))}
            </div>
            {notice(
              "Enrollment and NFT approval are independent. Unenrollment does not revoke NFT approval. LP exits remain possible.",
            )}
          </>
        }
      </ModalFrame>
    );
  }
  function enroll(id: string, step = 1) {
    if (!state.connected) {
      return connect();
    }
    const p = pBy(id);
    return (
      <ModalFrame drawer={false}>
        {
          <>
            {modalTop(
              "ENROLL POSITION / " + (step === 1 ? "SELECT CURATOR" : "REVIEW"),
            )}
            <div className="step-dots">
              <span className="current"></span>
              <span className={step === 2 ? "current" : ""}></span>
            </div>
            <h2>
              {step === 1 ? "Choose a curator." : "Review your enrollment."}
            </h2>
            <p>
              {step === 1
                ? "Associate this owned position with a registry-verified curator."
                : "Create attribution context for this position. You retain ownership of your NFT."}
            </p>
            <div className="review-box">
              <div className="row between">
                <span className="muted">Position</span>
                <span>
                  {p.pair} · #{id}
                </span>
              </div>
              <div className="row between">
                <span className="muted">Owner</span>
                <span>You · {short(alice)}</span>
              </div>
              {step === 1 ? (
                <>
                  <label
                    className="muted"
                    style={{
                      display: "block",
                      fontSize: "12px",
                      marginTop: "13px",
                    }}
                  >
                    Registry-verified curator
                  </label>
                  <Select id="enroll-curator">
                    {curators
                      .filter((c) => c.verified)
                      .map((c, __index) => (
                        <option
                          value={c.id}
                          selected={
                            !!(state.preferredCurator === c.id
                              ? "selected"
                              : "")
                          }
                          key={__index}
                        >
                          {c.name}
                        </option>
                      ))}
                  </Select>
                </>
              ) : (
                <>
                  <div className="row between">
                    <span className="muted">Curator</span>
                    <span>{cBy(state.enrollCurator).name}</span>
                  </div>
                  <div className="row between">
                    <span className="muted">New version</span>
                    <span>v{(BigInt(p.version) + 1n).toString()}</span>
                  </div>
                </>
              )}
            </div>
            {notice(
              "Enrollment does not transfer NFT ownership or automatically grant management permission. NFT approval requires a separate transaction.",
            )}
            {step === 2 ? (
              <label className="checkline">
                <input id="enroll-check" type="checkbox" />I understand that
                this enrollment establishes attribution context only.
              </label>
            ) : (
              ""
            )}
            <div className="modal-actions">
              {btn("Cancel", "close", "ghost")}
              {btn(
                step === 1 ? "Review enrollment" : "Confirm enrollment",
                step === 1 ? "enroll-review:" + id : "enroll-confirm:" + id,
                "primary",
              )}
            </div>
          </>
        }
      </ModalFrame>
    );
  }
  function approval(id: string) {
    const p = pBy(id);
    if (!state.connected) {
      return connect();
    }
    const c = cBy(p.curator);
    return (
      <ModalFrame drawer={false}>
        {
          <>
            {modalTop("SEPARATE NFT MANAGEMENT PERMISSION")}
            <h2>Approve management.</h2>
            <p>
              An NFT approval allows the selected curator wallet to exercise
              PositionManager permissions for this NFT, including liquidity
              changes and potential transfer. Grant it only to a wallet you
              intend to authorize.
            </p>
            <div className="review-box">
              <div className="row between">
                <span className="muted">Position</span>
                <span>
                  #{id} · {p.pair}
                </span>
              </div>
              <div className="row between">
                <span className="muted">Curator</span>
                <span>{c.name}</span>
              </div>
              <label
                style={{
                  display: "block",
                  fontSize: "12px",
                  margin: "14px 0 7px",
                }}
                className="muted"
              >
                Active management wallet
              </label>
              <Select id="approval-wallet">
                {c.wallets
                  .filter((w) => w.active)
                  .map((w, __index) => (
                    <option value={w.address} key={__index}>
                      {short(w.address)}
                    </option>
                  ))}
              </Select>
            </div>
            {notice(
              "This is independent of Passport enrollment. Revoking Passport authorization or unenrolling does not automatically revoke NFT approval.",
            )}
            <label className="checkline">
              <input id="approval-check" type="checkbox" />I understand the
              management authority granted to this wallet.
            </label>
            <div className="modal-actions">
              {btn("Cancel", "close", "ghost")}
              {btn("Confirm NFT approval", "approve-confirm:" + id, "primary")}
            </div>
          </>
        }
      </ModalFrame>
    );
  }
  function destructive(id: string, action: string) {
    const p = pBy(id);
    const broad = action === "broad";
    return (
      <ModalFrame drawer={false}>
        {
          <>
            {modalTop("REVIEW PERMISSION CHANGE")}
            <h2>
              {action === "unenroll"
                ? "Unenroll this position?"
                : broad ? "Revoke this operator everywhere?" : "Remove NFT approval?"}
            </h2>
            <p>
              {action === "unenroll"
                ? "This removes the current Passport enrollment. It does not remove the NFT management approval."
                : broad ? "This revokes the selected operator across ALL your PositionManager NFTs. Position-specific approvals and enrollment remain independent." : "This removes position-specific NFT approval only. Operator-wide approvals, if listed, remain active and need separate explicit revocation. It does not unenroll the position."}
            </p>
            <div className="review-box">
              <div className="row between">
                <span className="muted">Position</span>
                <span>
                  {p.pair} · #{id}
                </span>
              </div>
              <div className="row between">
                <span className="muted">Curator</span>
                <span>{cBy(p.curator)?.name || "Not enrolled"}</span>
              </div>
              <div className="row between">
                <span className="muted">
                  {action === "unenroll"
                    ? "NFT approval after action"
                    : "Enrollment after action"}
                </span>
                <span>
                  {action === "unenroll"
                    ? p.approved
                      ? "Remains approved"
                      : "Not granted"
                    : p.curator
                      ? "Remains enrolled"
                      : "Not enrolled"}
                </span>
              </div>
            </div>
            {broad ? <label className="checkline"><input id="broad-check" type="checkbox" />I authorize revocation across all my PositionManager NFTs for {dialog?.operator}.</label> : null}
            <div className="modal-actions">
              {btn("Cancel", "close", "ghost")}
              {btn(
                action === "unenroll"
                  ? "Confirm unenrollment"
                  : "Remove approval",
                "destructive-confirm:" + id + ":" + action,
                "danger",
              )}
            </div>
          </>
        }
      </ModalFrame>
    );
  }
  function showTx(stage: TransactionStage) {
    const conf = {
      await: [
        "Confirm in your wallet",
        "Submit the request to your connected browser wallet.",
      ],
      pending: [
        "Transaction pending",
        "Waiting for a successful on-chain transaction receipt.",
      ],
      success: [
        "Action confirmed",
        "The transaction receipt reports success. Position data has been refreshed.",
      ],
      rejected: [
        "Request rejected",
        "The wallet request was declined. No successful transaction was recorded.",
      ],
      reverted: [
        "Transaction reverted",
        "The request failed or its transaction reverted. Inspect the message before retrying.",
      ],
    }[stage];
    return (
      <ModalFrame drawer={false}>
        {
          <>
            {modalTop("ON-CHAIN TRANSACTION")}
            <div className="tx-status">
              <div className="tx-icon">
                {stage === "pending" ? (
                  <span className="spinner"></span>
                ) : (
                  icon(
                    stage === "success"
                      ? "check"
                      : stage === "await"
                        ? "wallet"
                        : "info",
                  )
                )}
              </div>
              <h2
                style={{
                  fontSize: "27px",
                }}
              >
                {conf[0]}
              </h2>
              <p
                style={{
                  fontSize: "13px",
                  lineHeight: "1.8",
                }}
              >
                {conf[1]}
              </p>
              <div className="progress-list">
                <div className="row done">
                  {icon("check")} {state.txLabel}
                </div>
                <div className={"row " + (stage !== "await" ? "done" : "")}>
                  {icon(stage === "await" ? "wallet" : "check")} Wallet
                  confirmation
                </div>
                <div className={"row " + (stage === "success" ? "done" : "")}>
                  {icon(stage === "success" ? "check" : "activity")} Update
                  position state
                </div>
              </div>
            </div>
            {notice(
              "Your browser wallet authorizes the transaction. Success is shown only after a successful receipt. Closing this dialog does not cancel a submitted transaction.",
            )}
            {txHash ? <div className="evidence-fields">{field("Transaction hash", txHash, true)}
            {txHash && explorerLink('tx', txHash) && <p><a href={explorerLink('tx', txHash)!} target="_blank" rel="noopener noreferrer">View transaction on Sepolia Etherscan</a></p>}</div> : null}
            {txError ? notice(txError) : null}
            <div className="modal-actions">
              {stage === "await" ? (
                <>
                  {!txBusy ? btn("Cancel", "close", "ghost") : null}
                  <button className="btn primary" data-action="tx-pending" disabled={txBusy}>{txBusy ? "Waiting for wallet…" : "Submit to wallet"}</button>
                </>
              ) : stage === "pending" ? (
                <span className="muted">Confirmation in progress…</span>
              ) : (
                btn("Done", "tx-done", "primary")
              )}
            </div>
          </>
        }
      </ModalFrame>
    );
  }
  function selectEnrollment() {
    return (
      <ModalFrame drawer={false}>
        {
          <>
            {modalTop("CHOOSE A CURATOR")}
            <h2>Start with an identity.</h2>
            <p>
              Choose a curator, then select an owned position on My Positions.
            </p>
            {curators.map((c, __index) => (
              <button
                className="wallet-choice"
                data-action={"prefer:" + c.id}
                key={__index}
              >
                {avatar(c)}
                <span>
                  {c.name}
                  <small>Registry verified</small>
                </span>
                {icon("chevron")}
              </button>
            ))}
          </>
        }
      </ModalFrame>
    );
  }
  function account() {
    return (
      <ModalFrame drawer={false}>
        {
          <>
            {modalTop("CONNECTED WALLET")}
            <h2>Connected wallet</h2>
            <div className="row">
              <span className="mono">{short(alice)}</span>
              {copy(alice)}
            </div>
            <p
              style={{
                marginTop: "20px",
              }}
            >
              Local test account · Chain {state.walletChainId ?? "unknown"}
            </p>
            {notice(
              "Connected through your injected Ethereum wallet. Disconnect ends the application session without locking your wallet.",
            )}
            <div className="modal-actions">
              {btn("Disconnect", "disconnect", "ghost")}
              {btn("View positions", "go-positions", "primary")}
            </div>
          </>
        }
      </ModalFrame>
    );
  }
  switch (dialog.kind) {
    case "connect":
      return connect();
    case "walletHistory":
      return walletHistory(dialog.id!, dialog.index ?? 0);
    case "evidence":
      return evidence(dialog.id!, dialog.tab);
    case "positionDetail":
      return positionDetail(dialog.id!);
    case "enroll":
      return enroll(dialog.id!, dialog.step);
    case "approval":
      return approval(dialog.id!);
    case "destructive":
      return destructive(dialog.id!, dialog.action!);
    case "showTx":
      return showTx(dialog.stage ?? "await");
    case "selectEnrollment":
      return selectEnrollment();
    case "account":
      return account();
    case "network":
      return (
        <ModalFrame>
          {modalTop("SUPPORTED NETWORK")}
          <h2>{state.network}</h2>
          <p>
            This deployment uses {networkConfig.name}, chain ID {networkConfig.chainId}. Connect a disposable test wallet to submit transactions.
          </p>
          <div className="review-box">
            {field("Network", state.network)}
            {field("Chain ID", networkConfig.chainId)}
            {field("Explorer", networkConfig.explorerUrl ?? "Internal receipt inspection")}
            {Object.entries(deploymentContracts ?? {}).map(([name, address]) => <div key={name}>
              {field(name, address, true)}
              {explorerLink('address', address) && <a href={explorerLink('address', address)!} target="_blank" rel="noopener noreferrer">View {name} on Sepolia Etherscan</a>}
            </div>)}
          </div>
          <div className="modal-actions">{btn(`Switch to ${networkConfig.name}`, "reset-state", "primary")}{btn("Done", "close", "ghost")}</div>
        </ModalFrame>
      );
  }
}
