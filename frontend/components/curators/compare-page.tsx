"use client";
import type { ReactNode } from "react";
import type { CuratorView } from "@/lib/types";

import { usePassport } from "@/lib/state/passport-provider";
import { fmt } from "@/lib/formatters";
import { Select } from "@/components/ui/select";
import {
  icon,
  avatar,
  btn,
  notice,
  pill,
  heading,
} from "@/components/ui/primitives";
import { ActivityChart } from "@/components/charts/activity-chart";
import { AppShell } from "@/components/layout/app-shell";
export function ComparePage() {
  const { state, curators, positions, activities, alice, faqs, cBy, pBy } =
    usePassport();
  if (curators.length < 2) return <AppShell title="Compare"><div className="empty"><h3>Two registered curators are needed for comparison</h3></div></AppShell>;
  let choices = state.compare.slice();
  if (!choices.length) choices = curators.slice(0, 2).map((c) => c.id);
  if (choices.length === 1)
    choices.push(curators.find((c) => c.id !== choices[0])!.id);
  const [a, b] = choices.map(cBy);
  if (!a || !b) return <AppShell title="Compare"><div className="empty"><h3>Select two registered curators</h3></div></AppShell>;
  const rows: [string, (c: CuratorView) => ReactNode][] = [
    ["Registry verification", (c) => pill(c.verified ? "Verified" : "Not verified", c.verified ? "verified" : "")],
    ["Registration date", (c) => fmt(c.registered)],
    [
      "Active authorized wallets",
      (c) => c.wallets.filter((w) => w.active).length,
    ],
    ["Valid enrolled positions", (c) => c.valid],
    ["Historically managed positions", (c) => c.historical],
    ["Total attributed operations", (c) => c.ops],
    ["Liquidity additions", (c) => c.adds],
    ["Liquidity removals", (c) => c.removes],
    ["First recorded activity", (c) => fmt(c.first)],
    ["Latest recorded activity", (c) => fmt(c.last)],
  ];
  return (
    <AppShell
      children={
        <>
          {heading(
            "A COMMON EVIDENCE STANDARD",
            "Compare curators",
            "Evaluate recorded management activity using a consistent on-chain evidence standard.",
          )}
          <div className="comparison-selectors">
            {[a, b].map((c, i) => (
              <div className="panel" key={i}>
                <div className="row">
                  {avatar(c)}
                  <div>
                    <h3>{c.name}</h3>
                    <span
                      style={{
                        fontSize: "11px",
                        color: "#a9c1d6",
                      }}
                    >
                      {c.verified ? "Registry verified" : "Not verified"}
                    </span>
                  </div>
                </div>
                <Select
                  data-change={"compare-" + i}
                  aria-label={"Replace curator " + (i + 1)}
                >
                  {curators.map((x, __index) => (
                    <option
                      value={x.id}
                      selected={!!(x.id === c.id ? "selected" : "")}
                      key={__index}
                    >
                      {x.name}
                    </option>
                  ))}
                </Select>
                <div
                  style={{
                    marginTop: "17px",
                  }}
                >
                  <a
                    className="table-btn"
                    href={"/curators/" + c.id}
                    data-nav={"/curators/" + c.id}
                  >
                    View Passport {icon("chevron")}
                  </a>
                </div>
              </div>
            ))}
          </div>
          <div className="table-wrap comparison-table">
            <table>
              <thead>
                <tr>
                  <th>Evidence</th>
                  <th>{a.name}</th>
                  <th>{b.name}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(([label, fn], __index) => (
                  <tr key={__index}>
                    <td>{label}</td>
                    <td>{fn(a)}</td>
                    <td>{fn(b)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div
            className="two-cols"
            style={{
              marginTop: "23px",
            }}
          >
            <div className="panel">
              <div className="panel-header">
                <h3>Cumulative recorded activity</h3>
                <small>Recorded events</small>
              </div>
              {<ActivityChart curator={a} compare={true} />}
              <div
                className="row"
                style={{
                  marginTop: "15px",
                  fontSize: "11px",
                }}
              >
                <span className="blue">━ {a.name}</span>
                <span className="muted">┄ {b.name}</span>
              </div>
            </div>
            <div className="panel">
              <h3>Operations, side by side</h3>
              {[a, b].map((c, __index) => (
                <div className="bar-row" key={__index}>
                  <div className="row between">
                    <span>{c.name}</span>
                    <span>{c.ops}</span>
                  </div>
                  <div className="bar">
                    <span
                      style={{
                        width: (c.ops / Math.max(1, a.ops, b.ops)) * 100 + "%",
                      }}
                    ></span>
                  </div>
                  <p
                    style={{
                      fontSize: "11px",
                      marginTop: "9px",
                    }}
                  >
                    {c.adds} addition{c.adds === 1 ? "" : "s"} · {c.removes}{" "}
                    removal{c.removes === 1 ? "" : "s"}
                  </p>
                </div>
              ))}
            </div>
          </div>
          <div
            className="panel"
            style={{
              marginTop: "22px",
            }}
          >
            <h3>Recorded accrued fees by token</h3>
            <div
              className="table-wrap"
              style={{
                border: "0",
                marginTop: "20px",
              }}
            >
              <table>
                <thead>
                  <tr>
                    <th>Token</th>
                    <th>{a.name}</th>
                    <th>{b.name}</th>
                  </tr>
                </thead>
                <tbody>
                  {a.fees.map(([t], i) => (
                    <tr key={i}>
                      <td>{t}</td>
                      <td className="mono">{a.fees[i][1]}</td>
                      <td className="mono">{b.fees[i][1]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p
              style={{
                fontSize: "11px",
                marginTop: "18px",
              }}
            >
              Separate token units. Recorded accrued fees are not comprehensive
              earnings.
            </p>
          </div>
          {notice(
            "Recorded activity describes observable management operations. It does not establish profitability, risk-adjusted returns or curator quality.",
          )}
          <div
            className="row"
            style={{
              justifyContent: "center",
              marginTop: "25px",
            }}
          >
            {btn(
              "Select a curator for enrollment",
              "choose-enrollment",
              "primary",
            )}
          </div>
        </>
      }
      title={"Compare"}
    />
  );
}
