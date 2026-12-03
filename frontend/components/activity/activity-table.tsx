"use client";
import type { ActivityView } from "@/lib/types";

import { usePassport } from "@/lib/state/passport-provider";
import { short, fmt } from "@/lib/formatters";
import { icon, btn, pill } from "@/components/ui/primitives";
export function ActivityTable({
  items,
  profile = false,
}: {
  items: ActivityView[];
  profile?: boolean;
}) {
  const { state, curators, positions, activities, alice, faqs, cBy, pBy } =
    usePassport();
  return items.length ? (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Operation / position</th>
            {profile ? (
              <>
                <th>Operator</th>
                <th>Caller deltas</th>
                <th>Accrued fees</th>
              </>
            ) : (
              <>
                <th>Classification</th>
                <th>Curator</th>
                <th>Operator</th>
              </>
            )}
            <th>Timestamp (UTC)</th>
            <th>Transaction</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {items.map((a, __index) => (
            <tr key={__index}>
              <td>
                <span className="op-icon">
                  {icon(a.operation === "Add liquidity" ? "plus" : "minus")}
                </span>
                {a.operation}
                <div
                  className="mono muted"
                  style={{
                    paddingLeft: "35px",
                    marginTop: "4px",
                  }}
                >
                  #{a.tokenId}
                </div>
              </td>
              {profile ? (
                <>
                  <td className="mono">{short(a.operator)}</td>
                  <td>
                    <span className="mono">
                      {a.delta0} {a.token0Symbol}
                    </span>
                    <br />
                    <span className="mono muted">
                      {a.delta1} {a.token1Symbol}
                    </span>
                  </td>
                  <td>
                    <span className="mono">
                      {a.fees0} {a.token0Symbol}
                    </span>
                    <br />
                    <span className="mono muted">
                      {a.fees1} {a.token1Symbol}
                    </span>
                  </td>
                </>
              ) : (
                <>
                  <td>{pill(a.classification, a.classification)}</td>
                  <td>
                    {a.curator ? (
                      <a
                        href={"/curators/" + a.curator}
                        data-nav={"/curators/" + a.curator}
                      >
                        {cBy(a.curator).name}
                      </a>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                  <td className="mono">{short(a.operator)}</td>
                </>
              )}
              <td className="timestamp">
                {fmt(a.timestamp).slice(0, 6)}
                <br />
                {a.timestamp.slice(11, 16)}
              </td>
              <td>
                <button
                  className="table-btn mono"
                  data-action={"evidence:" + a.id}
                >
                  {short(a.hash)}
                </button>
              </td>
              <td>
                <button className="table-btn" data-action={"evidence:" + a.id}>
                  Evidence {icon("chevron")}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <div className="empty">
      {icon("activity")}
      <h3>No matching activity</h3>
      <p>Adjust the filters to inspect recorded operations.</p>
      {btn("Reset filters", "clear-activity", "small")}
    </div>
  );
}
