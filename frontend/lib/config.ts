export const networkConfig = {
  chainId: Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? 31337),
  name: process.env.NEXT_PUBLIC_NETWORK_NAME ?? "Local Ethereum",
  rpcUrl: process.env.NEXT_PUBLIC_RPC_URL ?? "http://127.0.0.1:8545",
} as const;
export const dataMode = process.env.NEXT_PUBLIC_DATA_MODE ?? "fixtures";
if (!["fixtures", "live"].includes(dataMode))
  throw new Error("NEXT_PUBLIC_DATA_MODE must be fixtures or live");
