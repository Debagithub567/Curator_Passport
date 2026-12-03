"use client";
import { networkConfig } from "@/lib/config";
import type { ReactNode } from "react";

import { usePassport } from "@/lib/state/passport-provider";
import { short } from "@/lib/formatters";
import { icon, brand, btn, navbtn } from "@/components/ui/primitives";
import { StateInspector } from "@/components/layout/state-inspector";
import { DataState } from "@/components/layout/data-state";
const navs = [
  ["/curators", "grid", "Discover"],
  ["/compare", "compare", "Compare"],
  ["/positions", "wallet", "My Positions"],
  ["/activity", "activity", "Activity & Evidence"],
];
export function AppShell({
  children: content,
  title,
}: {
  children: ReactNode;
  title: string;
}) {
  const { state, curators, positions, activities, alice, faqs, cBy, pBy } =
    usePassport();
  return (
    <>
      <aside className="sidebar">
        {brand()}
        <div className="eyebrow">WORKSPACE</div>
        <nav className="side-nav">
          {navs.map(([p, i, t], __index) => (
            <a
              href={p}
              data-nav={p}
              className={
                "side-link " + (state.path.startsWith(p) ? "active" : "")
              }
              key={__index}
            >
              {icon(i)}
              <span>{t}</span>
            </a>
          ))}
        </nav>
        <div className="sidebar-foot">
          <a className="back-home" href="/" data-nav="/">
            {icon("back")} Back to website
          </a>
          <div
            style={{
              borderTop: "1px solid #25252a",
              marginTop: "25px",
              paddingTop: "22px",
            }}
          >
            <span
              className="pink"
              style={{
                fontSize: "13px",
              }}
            >
              ✳
            </span>
            <span
              style={{
                fontSize: "11px",
                color: "#92929b",
                marginLeft: "7px",
              }}
            >
              Built on Uniswap v4
            </span>
            <span className="mono">
              {networkConfig.name} · {networkConfig.chainId}
            </span>
            <p>
              Persistent identity.
              <br />
              Verifiable activity.
            </p>
          </div>
        </div>
      </aside>
      <div className="app-main">
        <header className="topbar">
          <button
            className="mobile-menu"
            data-action="menu"
            aria-label="Open navigation"
          >
            {icon("menu")}
          </button>
          <div className="breadcrumbs">
            Workspace{" "}
            <span
              style={{
                margin: "0 12px",
                color: "#444",
              }}
            >
              /
            </span>
            <span>{title}</span>
          </div>
          <div className="top-actions">
            <button className="network" data-action="network">
              <span
                className="dot"
                style={{
                  background: "#b6cad9",
                }}
              ></span>
              {state.network}
            </button>
            <button
              className="icon-btn"
              data-action="refresh"
              aria-label="Refresh data"
            >
              {icon("refresh")}
            </button>
            {btn(
              state.connected ? short(alice) : "Connect Wallet",
              state.connected ? "account" : "connect",
              state.connected ? "" : "primary",
              "wallet",
            )}
          </div>
        </header>
        <div className="app-disclosure">
          <span>
            DESIGN PREVIEW · Illustrative data and wallet actions. No blockchain
            transactions.
          </span>
          <span>
            {networkConfig.name} · Chain {networkConfig.chainId}
          </span>
        </div>
        <main className="page">
          {state.scenario === "normal" ? content : <DataState />}
          {<StateInspector />}
        </main>
      </div>
      {state.compare.length ? (
        <div className="compare-tray">
          <span className="muted tray-label">Compare</span>
          {state.compare.map((id, __index) => (
            <span className="tray-item" key={__index}>
              {cBy(id).name}
              <button
                data-action={"compare:" + id}
                aria-label={"Remove " + cBy(id).name}
              >
                ×
              </button>
            </span>
          ))}
          {navbtn(
            "Compare " + state.compare.length,
            "/compare",
            "primary small",
          )}
        </div>
      ) : (
        ""
      )}
      {state.mobile ? (
        <nav className="mobile-nav-panel">
          {brand()}
          {navs.map(([p, i, t], __index) => (
            <a className="side-link" href={p} data-nav={p} key={__index}>
              {icon(i)}
              <span>{t}</span>
            </a>
          ))}
        </nav>
      ) : (
        ""
      )}
    </>
  );
}
