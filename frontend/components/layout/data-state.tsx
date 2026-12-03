"use client";

import { usePassport } from "@/lib/state/passport-provider";
import { btn, heading, icon, notice } from "@/components/ui/primitives";
const states: Record<string, [string, string, string]> = {
  wrong: [
    "Switch to local Ethereum",
    "This deployment uses Anvil, chain ID 31337. Select the supported network to continue.",
    "Use local Ethereum",
  ],
  rpc: [
    "Unable to reach the network",
    "The local Ethereum RPC is unavailable. Start Anvil and confirm the configured RPC URL before retrying.",
    "Retry connection",
  ],
  manifest: [
    "Deployment not configured",
    "The local deployment manifest is missing. Connect the generated manifest and ABI artifacts during integration.",
    "Check again",
  ],
  empty: [
    "Nothing here yet",
    "No supported records are available for this view. Connect a wallet or refresh after supported activity has been recorded.",
    "Refresh data",
  ],
  "no-owned": [
    "No owned positions",
    "This wallet has no supported Uniswap v4 position NFTs. Connect the wallet that owns your positions.",
    "Refresh data",
  ],
  "no-enrolled": [
    "No enrolled positions",
    "Your supported positions have no curator enrollment yet. Choose a verified curator to establish attribution context.",
    "View positions",
  ],
  refresh: [
    "Could not refresh data",
    "The refresh failed. No fixture data is substituted for a failed live read. Retry when the connection is restored.",
    "Retry refresh",
  ],
};
export function DataState() {
  const { state } = usePassport();
  if (state.scenario === "loading")
    return (
      <div className="skeleton-page" aria-label="Loading data">
        <div
          className="skeleton"
          style={{
            width: "40%",
            height: 35,
          }}
        />
        <div
          className="skeleton"
          style={{
            height: 140,
          }}
        />
        <div
          className="skeleton"
          style={{
            height: 230,
          }}
        />
      </div>
    );
  const conf = states[state.scenario] ?? states.empty;
  return (
    <>
      {heading("CONNECTION & DATA", conf[0], conf[1])}
      <div className="empty">
        {icon(state.scenario.startsWith("no-") ? "layers" : "info")}
        <h3>{conf[0]}</h3>
        <p>{conf[1]}</p>
        {btn(conf[2], "reset-state", "primary")}
      </div>
      {notice(
        "This application reads the configured local Ethereum deployment. No fixture fallback is used.",
      )}
    </>
  );
}
