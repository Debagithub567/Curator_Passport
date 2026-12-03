"use client";

import { PositionCard } from "@/components/positions/position-card";
import { usePassport } from "@/lib/state/passport-provider";
import { short } from "@/lib/formatters";
import {
  icon,
  btn,
  notice,
  metrics,
  heading,
} from "@/components/ui/primitives";
import { AppShell } from "@/components/layout/app-shell";
export function PositionsPage() {
  const { state, curators, positions, activities, alice, faqs, cBy, pBy } =
    usePassport();
  const owned = positions.filter(p => state.address && p.owner.toLowerCase() === state.address.toLowerCase() && p.lifecycle === "Active" && p.supported !== false);
  return (
    <AppShell
      children={
        <>
          {heading(
            "YOUR LIQUIDITY WORKSPACE",
            "My positions",
            "Inspect supported positions you own and manage curator enrollment and NFT permissions.",
          )}
          {!state.connected ? (
            <div className="connect-card">
              <div className="empty">
                <div className="connect-symbol">{icon("wallet")}</div>
                <div
                  className="eyebrow"
                  style={{
                    marginBottom: "18px",
                  }}
                >
                  OWNERSHIP STAYS WITH YOU
                </div>
                <h3
                  style={{
                    fontSize: "31px",
                  }}
                >
                  Your liquidity. Your control.
                </h3>
                <p>
                  Connect a wallet to view supported Uniswap v4 positions,
                  enroll a curator and manage permissions independently.
                </p>
                {btn("Connect Wallet", "connect", "primary", "wallet")}
                <div
                  className="preview-note"
                  style={{
                    marginTop: "20px",
                  }}
                >
                  Injected wallet · Wallet confirmation required for transactions
                </div>
              </div>
            </div>
          ) : (
            <>
              {metrics([
                ["Owned supported positions", owned.length],
                [
                  "Enrolled positions",
                  owned.filter((p) => p.curator).length,
                ],
                [
                  "Available positions",
                  owned.filter((p) => !p.curator).length,
                ],
                [
                  "Management approved",
                  owned.filter((p) => p.approved).length,
                ],
              ])}
              <div
                className="row between"
                style={{
                  marginBottom: "22px",
                }}
              >
                <span
                  className="muted"
                  style={{
                    fontSize: "12px",
                  }}
                >
                  Supported active NFTs · {short(alice)}
                </span>
                {btn("Disconnect", "disconnect", "ghost small")}
              </div>
              {!owned.length ? <div className="empty"><h3>No owned supported positions</h3><p>Connect the wallet that owns the local position NFTs.</p></div> : null}
              <div className="positions-grid">
                {owned.map((p) => (
                  <PositionCard key={p.id} position={p} />
                ))}
              </div>
              {notice(
                "Enrollment does not transfer ownership or grant NFT approval. Unenrollment and removal of applicable NFT approval are separate actions. Removing either permission does not automatically remove the other.",
              )}
            </>
          )}
        </>
      }
      title={"My Positions"}
    />
  );
}
