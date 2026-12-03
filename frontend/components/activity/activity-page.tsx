"use client";

import { usePassport } from "@/lib/state/passport-provider";
import { Select } from "@/components/ui/select";
import { icon, pill, metrics, heading } from "@/components/ui/primitives";
import { AppShell } from "@/components/layout/app-shell";
import { ActivityTable } from "@/components/activity/activity-table";
export function ActivityPage() {
  const {
    state,
    summary,
    curators,
    positions,
    activities,
    alice,
    faqs,
    cBy,
    pBy,
  } = usePassport();
  const items = [...activities]
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .filter(
      (a) =>
        (state.activityClass === "all" ||
          a.classification === state.activityClass) &&
        (state.activityOp === "all" || a.operation === state.activityOp) &&
        (state.activityCurator === "all" ||
          a.curator === state.activityCurator) &&
        (!state.activitySearch ||
          (a.hash ?? "")
            .toLowerCase()
            .includes(state.activitySearch.toLowerCase())) &&
        (!state.positionSearch || a.tokenId.includes(state.positionSearch)) &&
        (!state.operatorSearch || a.operator.toLowerCase().includes(state.operatorSearch.toLowerCase())) &&
        (!state.dateFrom || a.timestamp >= state.dateFrom) &&
        (!state.dateTo || a.timestamp.slice(0, 10) <= state.dateTo),
    );
  return (
    <AppShell
      children={
        <>
          {heading(
            "DIRECTLY FROM THE HOOK",
            "Activity & evidence",
            "Inspect authenticated liquidity operations recorded directly by the Curator Passport Hook.",
          )}
          {metrics([
            ["Total recorded activity", summary.activityCount],
            ["CURATOR operations", summary.classifications.CURATOR],
            ["LP operations", summary.classifications.LP],
            ["UNATTRIBUTABLE", summary.classifications.UNATTRIBUTABLE],
          ])}
          <div className="class-info">
            <div>
              {pill("CURATOR", "CURATOR")}
              <p>
                Authenticated activity with a valid curator identity and
                enrollment.
              </p>
            </div>
            <div>
              {pill("LP", "LP")}
              <p>
                Authenticated owner activity that does not qualify as curator
                activity.
              </p>
            </div>
            <div>
              {pill("UNATTRIBUTABLE", "UNATTRIBUTABLE")}
              <p>
                Supported activity without established curator or LP
                attribution.
              </p>
            </div>
          </div>
          <div className="activity-filters">
            <label className="searchbox">
              {icon("search")}
              <input
                id="activity-search"
                type="search"
                value={state.activitySearch}
                data-input="activitySearch"
                placeholder="Search transaction hash"
                aria-label="Search transaction hash"
                onChange={() => {}}
              />
            </label>
            <Select data-change="activityClass" aria-label="Attribution filter">
              {["all", "CURATOR", "LP", "UNATTRIBUTABLE"].map((x, __index) => (
                <option
                  value={x}
                  selected={!!(state.activityClass === x ? "selected" : "")}
                  key={__index}
                >
                  {x === "all" ? "All classifications" : x}
                </option>
              ))}
            </Select>
            <Select data-change="activityOp" aria-label="Operation filter">
              {["all", "Add liquidity", "Remove liquidity"].map(
                (x, __index) => (
                  <option
                    value={x}
                    selected={!!(state.activityOp === x ? "selected" : "")}
                    key={__index}
                  >
                    {x === "all" ? "All operations" : x}
                  </option>
                ),
              )}
            </Select>
          </div>
          <div className="activity-secondary">
            <Select
              data-change="activityCurator"
              aria-label="Filter activity by curator"
            >
              <option value="all">All curators</option>
              {curators.map((c, __index) => (
                <option
                  value={c.id}
                  selected={
                    !!(state.activityCurator === c.id ? "selected" : "")
                  }
                  key={__index}
                >
                  {c.name}
                </option>
              ))}
            </Select>
            <input
              id="position-search"
              className="field-input"
              data-input="positionSearch"
              value={state.positionSearch}
              placeholder="Position ID"
              aria-label="Filter by position ID"
              onChange={() => {}}
            />
            <input
              id="operator-search"
              className="field-input"
              data-input="operatorSearch"
              value={state.operatorSearch}
              placeholder="Operator address"
              aria-label="Filter by operator address"
              onChange={() => {}}
            />
            <input
              className="field-input"
              type="date"
              value={state.dateFrom}
              data-change="dateFrom"
              aria-label="From date"
              onChange={() => {}}
            />
            <input
              className="field-input"
              type="date"
              value={state.dateTo}
              data-change="dateTo"
              aria-label="To date"
              onChange={() => {}}
            />
          </div>
          <div className="result-count">
            {items.length} operation{items.length === 1 ? "" : "s"} ·
            Live Hook logs · Click an operation to inspect all 15 fields
          </div>
          {<ActivityTable items={items} />}
          <div className="evidence-explainer">
            <div className="panel">
              <h3>The supported execution path</h3>
              <div className="execution-path">
                {[
                  "Wallet",
                  "PositionManager",
                  "PoolManager",
                  "Hook",
                  "LiquidityActivity",
                ].map((x, __index) => (
                  <span key={__index}>{x}</span>
                ))}
              </div>
              <p
                style={{
                  marginTop: "16px",
                }}
              >
                Recorded event evidence, through the canonical PositionManager
                path. No additional per-transaction validation telemetry is
                implied.
              </p>
            </div>
            <div className="panel">
              <h3>Reading execution amounts</h3>
              <p>
                Negative caller delta: payment owed to the pool.
                <br />
                Positive caller delta: credit from the pool.
                <br />
                Caller deltas include accrued fees.
                <br />
                <span
                  style={{
                    color: "#c3d8ed",
                  }}
                >
                  Principal delta = caller delta − accrued fees.
                </span>
                <br />
                Token units stay separate. These values are not profit.
              </p>
            </div>
          </div>
        </>
      }
      title={"Activity & Evidence"}
    />
  );
}
