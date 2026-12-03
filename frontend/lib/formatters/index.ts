export const short = (value: string | null | undefined) =>
  value ? value.slice(0, 6) + "…" + value.slice(-4) : "—";
export const fmt = (value: string) =>
  !value || Number.isNaN(Date.parse(value)) ? "—" : new Date(value).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
/** Base-unit amount formatting without Number conversion or precision loss. */
export function formatUnitsExact(value: bigint, decimals: number): string {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 255)
    throw new Error("Invalid token decimals");
  const sign = value < 0n ? "-" : "";
  const digits = (value < 0n ? -value : value)
    .toString()
    .padStart(decimals + 1, "0");
  if (!decimals) return sign + digits;
  return sign + digits.slice(0, -decimals) + "." + digits.slice(-decimals);
}
export const nextEnrollmentVersion = (value: string) =>
  (BigInt(value) + 1n).toString();
