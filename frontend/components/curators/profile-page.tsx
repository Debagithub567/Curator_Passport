"use client";
import type { ReactNode } from "react";

import { usePassport } from "@/lib/state/passport-provider";
import { short, fmt } from "@/lib/formatters";
import { Select } from "@/components/ui/select";
import {
  icon,
  avatar,
  verified,
  btn,
  navbtn,
  copy,
  notice,
  pill,
} from "@/components/ui/primitives";
import { ActivityChart } from "@/components/charts/activity-chart";
import { AppShell } from "@/components/layout/app-shell";
import { FeePanel } from "@/components/curators/fee-panel";
import { ActivityTable } from "@/components/activity/activity-table";
export function CuratorProfilePage({ id }: { id: string }) {
  const { state, curators, positions, activities, alice, faqs, cBy, pBy } =
    usePassport();
  const c = cBy(id);
  if (!c)
    return (
      <AppShell
        children={
          <div className="empty">
            <h3>Passport not found</h3>
            <p>Select a registered curator to inspect their identity.</p>
            {navbtn("Discover curators", "/curators", "primary")}
          </div>
        }
        title={"Curator Passport"}
      />
    );
  const tab = state.profileTab;
  let content: ReactNode = "";
  if (tab === "Overview")
    content = (
      <>
        <div className="profile-overview-metrics">
          {[
            ["Curator-attributed operations", c.ops],
            ["Liquidity additions", c.adds],
            ["Liquidity removals", c.removes],
            ["Historically managed positions", c.historical],
            ["Valid enrolled positions", c.valid],
            ["Latest activity", fmt(c.last).slice(0, 6)],
          ].map(([l, v], __index) => (
            <div className="panel" key={__index}>
              <span className="label">{l}</span>
              <strong>{v}</strong>
            </div>
          ))}
        </div>
        <div className="two-cols">
          <div className="panel">
            <div className="panel-header">
              <h3>Cumulative activity</h3>
              <small>
                {fmt(c.first).slice(0, 2)}–{fmt(c.last)} · UTC
              </small>
            </div>
            {<ActivityChart curator={c} />}
          </div>
          <div className="panel">
            <div className="panel-header">
              <h3>Operation breakdown</h3>
              {icon("activity")}
            </div>
            <div className="bar-row">
              <div className="row between">
                <span>Additions</span>
                <span>{c.adds}</span>
              </div>
              <div className="bar">
                <span
                  style={{
                    width: (c.adds / c.ops) * 100 + "%",
                  }}
                ></span>
              </div>
            </div>
            <div className="bar-row">
              <div className="row between">
                <span>Removals</span>
                <span>{c.removes}</span>
              </div>
              <div className="bar remove">
                <span
                  style={{
                    width: (c.removes / c.ops) * 100 + "%",
                  }}
                ></span>
              </div>
            </div>
            <p
              style={{
                fontSize: "12px",
                marginTop: "35px",
              }}
            >
              Recorded liquidity operations.
              <br />
              Activity is not a performance measure.
            </p>
          </div>
        </div>
        {<FeePanel curator={c} />}
      </>
    );
  if (tab === "Wallets")
    content = (
      <>
        {notice(
          "A curator can rotate wallets while preserving one identity. Authorization and revocation history remain attached to that identity. These controls are read-only for LPs.",
        )}
        <div
          className="table-wrap"
          style={{
            marginTop: "22px",
          }}
        >
          <table>
            <thead>
              <tr>
                <th>Wallet address</th>
                <th>Status</th>
                <th>Authorized</th>
                <th>Revoked</th>
                <th>Evidence</th>
              </tr>
            </thead>
            <tbody>
              {c.wallets.map((w, i) => (
                <tr key={i}>
                  <td>
                    <div className="row">
                      <span className="mono">{short(w.address)}</span>
                      {copy(w.address)}
                    </div>
                  </td>
                  <td>
                    {pill(
                      w.active ? "Active" : "Revoked",
                      w.active ? "success" : "",
                    )}
                  </td>
                  <td>{fmt(w.since)}</td>
                  <td>{w.revoked ? fmt(w.revoked) : "—"}</td>
                  <td>
                    <button
                      className="table-btn"
                      data-action={"wallet-history:" + c.id + ":" + i}
                    >
                      View history {icon("chevron")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>
    );
  if (tab === "Positions")
    content = (
      <>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Position</th>
                <th>Owner</th>
                <th>Version</th>
                <th>Enrollment</th>
                <th>Lifecycle</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {positions
                .filter((p) => p.curator === id && p.enrollmentValid !== false && p.lifecycle === "Active")
                .map((p, __index) => (
                  <tr key={__index}>
                    <td>
                      #{p.id}
                      <br />
                      <span className="muted">{p.pair}</span>
                    </td>
                    <td className="mono">{short(p.owner)}</td>
                    <td>v{p.version}</td>
                    <td>{pill(p.enrollmentValid ? "Valid" : p.status, p.enrollmentValid ? "success" : "")}</td>
                    <td>{p.lifecycle} NFT</td>
                    <td>
                      <button
                        className="table-btn"
                        data-action={"position:" + p.id}
                      >
                        View position
                      </button>
                    </td>
                  </tr>
                ))}
              {(c.historicalPositions ?? []).map((record) => (
                <tr key={record.id}>
                  <td>
                    #{record.id}
                    <br />
                    <span className="muted">{record.pair}</span>
                  </td>
                  <td className="mono">{record.ownerLabel}</td>
                  <td>v{record.version}</td>
                  <td>
                    {pill(
                      record.valid ? "Valid" : "Invalid",
                      record.valid ? "success" : "",
                    )}
                  </td>
                  <td>{record.lifecycle}</td>
                  <td>
                    <span className="muted">Historical record</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {notice(
          "Only valid enrollments on currently owned, active NFTs count as live positions. Historical and burned records remain distinct.",
        )}
      </>
    );
  if (tab === "Activity")
    content = (
      <>
        <div className="toolbar">
          <Select
            data-change="activityOp"
            aria-label="Filter profile activity by operation"
          >
            <option value="all">All operations</option>
            <option
              value="Add liquidity"
              selected={
                !!(state.activityOp === "Add liquidity" ? "selected" : "")
              }
            >
              Add liquidity
            </option>
            <option
              value="Remove liquidity"
              selected={
                !!(state.activityOp === "Remove liquidity" ? "selected" : "")
              }
            >
              Remove liquidity
            </option>
          </Select>
          {navbtn("Full activity explorer", "/activity", "ghost small")}
        </div>
        {
          <ActivityTable
            items={activities.filter(
              (a) =>
                a.curator === id &&
                (state.activityOp === "all" ||
                  a.operation === state.activityOp),
            )}
            profile={true}
          />
        }
      </>
    );
  return (
    <AppShell
      children={
        <>
          <div
            className="row between"
            style={{
              marginBottom: "23px",
            }}
          >
            <a className="table-btn" href="/curators" data-nav="/curators">
              {icon("back")} All curators
            </a>
            <span
              className="eyebrow"
              style={{
                fontSize: "10px",
              }}
            >
              PERSISTENT IDENTITY
            </span>
          </div>
          <section className="credential">
            <div className="credential-top">
              <div className="eyebrow">
                CURATOR PASSPORT{" "}
                <span
                  style={{
                    opacity: ".45",
                    marginLeft: "12px",
                  }}
                >
                  / ETHEREUM
                </span>
              </div>
              {avatar(c, true)}
            </div>
            <h1>{c.name}</h1>
            <div>{verified(c.verified)}</div>
            <div
              className="row"
              style={{
                marginTop: "18px",
              }}
            >
              <span className="mono">{short(c.key)}</span>
              {copy(c.key)}
            </div>
            <div className="credential-footer">
              <div>
                <small>Registered</small>
                <strong>{fmt(c.registered)}</strong>
              </div>
              <div>
                <small>Active wallets</small>
                <strong>0{c.wallets.filter((w) => w.active).length}</strong>
              </div>
              <div>
                <small>Recorded operations</small>
                <strong>0{c.ops}</strong>
              </div>
              <div>
                <small>Valid enrollments</small>
                <strong>0{c.valid}</strong>
              </div>
            </div>
            <div className="credential-stamp">{icon("shield")}</div>
          </section>
          <div className="profile-actions">
            {btn(
              state.compare.includes(id)
                ? "Added to Compare"
                : "Add to Compare",
              "compare:" + id,
              "small",
              "compare",
            )}
            {btn(
              "View Activity",
              "profile-tab:Activity",
              "ghost small",
              "activity",
            )}
            {navbtn("Manage Enrollment", "/positions", "primary small")}
          </div>
          <div className="tabs">
            {["Overview", "Wallets", "Positions", "Activity"].map(
              (t, __index) => (
                <button
                  data-action={"profile-tab:" + t}
                  className={t === tab ? "active" : ""}
                  key={__index}
                >
                  {t}
                </button>
              ),
            )}
          </div>
          {content}
        </>
      }
      title={"Curator Passport"}
    />
  );
}
