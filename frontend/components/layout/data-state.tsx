"use client";

import { networkConfig } from "@/lib/config";
import { usePassport } from "@/lib/state/passport-provider";
import { btn, heading, icon, notice } from "@/components/ui/primitives";
const states: Record<string, [string, string, string]> = {
  wrong: [
    `Switch to ${networkConfig.name}`,
    `This deployment uses ${networkConfig.name}, chain ID ${networkConfig.chainId}. Select the supported network to continue.`,
    `Use ${networkConfig.name}`,
  ],
  rpc: [
    "Unable to reach the network",
    "The configured Ethereum RPC is unavailable. Confirm the connection before retrying.",
    "Retry connection",
  ],
  manifest: [
    "Deployment not configured",
    "The selected deployment manifest is missing. Configure the manifest and ABI artifacts on the server.",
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
        "This application reads the configured Ethereum deployment. No fixture fallback is used.",
      )}
    </>
  );
}
