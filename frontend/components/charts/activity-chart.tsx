"use client";
import type { CuratorView } from "@/lib/types";

import { usePassport } from "@/lib/state/passport-provider";
export function ActivityChart({
  curator: c,
  compare = false,
}: {
  curator: CuratorView;
  compare?: boolean;
}) {
  const { state, curators, positions, activities, alice, faqs, cBy, pBy } =
    usePassport();
  const other = curators.find((x) => x.id !== c.id) ?? c;
  const scale = Math.max(1, c.ops, compare ? other.ops : c.ops);
  const days = [
    ...new Set(activities.map((a) => a.timestamp.slice(0, 10))),
  ].sort();
  const path = (who: CuratorView) => {
    let cumulative = 0;
    return days
      .map((day, index) => {
        cumulative += activities.filter(
          (a) => a.classification === "CURATOR" && a.curator === who.id && a.timestamp.slice(0, 10) === day,
        ).length;
        return `${index ? "L" : "M"}${days.length === 1 ? 580 : index * (560 / Math.max(1, days.length - 1)) + 20} ${180 - (cumulative / scale) * 155}`;
      })
      .join(" ");
  };
  const d = path(c);
  return (
    <>
      <div className="chart-count">
        {c.ops}
        {compare ? " / " + other.ops : ""} <small>recorded operations</small>
      </div>
      <svg
        className="chart"
        viewBox="0 0 600 190"
        preserveAspectRatio="none"
        role="img"
        aria-label="Cumulative operations from recorded curator events"
      >
        <defs>
          <linearGradient id="chartfill" x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="#bdd7ed" stopOpacity=".12" />
            <stop offset="1" stopColor="#bdd7ed" stopOpacity="0" />
          </linearGradient>
        </defs>
        <g className="chart-grid">
          <line x1="0" x2="600" y1="30" y2="30" />
          <line x1="0" x2="600" y1="80" y2="80" />
          <line x1="0" x2="600" y1="130" y2="130" />
          <line x1="0" x2="600" y1="180" y2="180" />
        </g>
        <path d={d + "L580 190H20Z"} fill="url(#chartfill)" />
        <path d={d} fill="none" stroke="#c4dbef" strokeWidth="2" />
        {compare ? (
          <path
            d={path(other)}
            fill="none"
            stroke="#8a9099"
            strokeWidth="2"
            strokeDasharray="5 5"
          />
        ) : (
          ""
        )}
      </svg>
      <div className="chart-labels">
        <span>
          {days[0]
            ? new Date(days[0]).toLocaleDateString("en-GB", {
                day: "2-digit",
                month: "short",
                timeZone: "UTC",
              })
            : "—"}
        </span>
        <span>
          {days.length > 2
            ? new Date(days[Math.floor(days.length / 2)]).toLocaleDateString(
                "en-GB",
                { day: "2-digit", month: "short", timeZone: "UTC" },
              )
            : ""}
        </span>
        <span>
          {days.length
            ? new Date(days[days.length - 1]).toLocaleDateString("en-GB", {
                day: "2-digit",
                month: "short",
                year: "numeric",
                timeZone: "UTC",
              })
            : "—"}
        </span>
      </div>
    </>
  );
}
