"use client";

import { usePassport } from "@/lib/state/passport-provider";
import { Select } from "@/components/ui/select";
import {
  icon,
  btn,
  notice,
  metrics,
  heading,
} from "@/components/ui/primitives";
import { CuratorCard } from "@/components/curators/curator-card";
import { AppShell } from "@/components/layout/app-shell";
export function DiscoverPage() {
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
  const q = state.search.toLowerCase();
  let items = curators.filter(
    (c) =>
      (c.name.toLowerCase().includes(q) || c.key.toLowerCase().includes(q)) &&
      (state.verified === "all" ||
        (state.verified === "verified") === c.verified),
  );
  items.sort(
    state.sort === "latest"
      ? (a, b) => b.last.localeCompare(a.last)
      : (a, b) => b.ops - a.ops,
  );
  return (
    <AppShell
      children={
        <>
          {heading(
            "CURATOR REGISTRY",
            "Discover curators",
            "Explore persistent curator identities and their recorded liquidity management activity.",
          )}
          {metrics([
            ["Registered curators", summary.curatorCount],
            ["Registry-verified", summary.verifiedCuratorCount],
            ["Liquidity operations", summary.activityCount],
            ["Curator-attributed", summary.classifications.CURATOR],
          ])}
          <div className="toolbar">
            <label className="searchbox">
              {icon("search")}
              <input
                id="curator-search"
                type="search"
                placeholder="Search by curator name or ID"
                value={state.search}
                data-input="search"
                aria-label="Search curators"
                onChange={() => {}}
              />
            </label>
            <Select data-change="verified" aria-label="Verification filter">
              <option
                value="all"
                selected={!!(state.verified === "all" ? "selected" : "")}
              >
                All verification
              </option>
              <option
                value="verified"
                selected={!!(state.verified === "verified" ? "selected" : "")}
              >
                Registry verified
              </option>
              <option
                value="unverified"
                selected={!!(state.verified === "unverified" ? "selected" : "")}
              >
                Not verified
              </option>
            </Select>
            <Select data-change="sort" aria-label="Sort curators">
              <option
                value="operations"
                selected={!!(state.sort === "operations" ? "selected" : "")}
              >
                Most operations
              </option>
              <option
                value="latest"
                selected={!!(state.sort === "latest" ? "selected" : "")}
              >
                Latest activity
              </option>
            </Select>
            <div className="segmented">
              <button
                data-action="view:grid"
                aria-label="Grid view"
                className={state.view === "grid" ? "active" : ""}
              >
                {icon("grid")}
              </button>
              <button
                data-action="view:list"
                aria-label="List view"
                className={state.view === "list" ? "active" : ""}
              >
                {icon("list")}
              </button>
            </div>
          </div>
          <div className="result-count">
            {items.length} curator{items.length !== 1 ? "s" : ""} · Registry
            state & Hook evidence
          </div>
          {items.length ? (
            <div
              className={
                "curator-grid " + (state.view === "list" ? "list-view" : "")
              }
            >
              {items.map((c, __index) => (
                <CuratorCard curator={c} key={__index} />
              ))}
            </div>
          ) : (
            <div className="empty">
              {icon("search")}
              <h3>No matching curators</h3>
              <p>
                Try another name or persistent ID, or adjust the verification
                filter.
              </p>
              {btn("Clear filters", "clear-discover", "small")}
            </div>
          )}
          {notice(
            "Profiles combine registry state and authenticated Hook evidence. Activity counts describe observable management operations; they do not establish profitability or curator quality.",
          )}
        </>
      }
      title={"Discover"}
    />
  );
}
