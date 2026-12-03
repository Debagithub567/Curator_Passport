"use client";

import { usePassport } from "@/lib/state/passport-provider";
import { Select } from "@/components/ui/select";
export function StateInspector() {
  const { state, curators, positions, activities, alice, faqs, cBy, pBy } =
    usePassport();
  return (
    <div className="view-states">
      <label htmlFor="view-state">PREVIEW STATE INSPECTION</label>
      <Select id="view-state" data-change="scenario">
        {[
          ["normal", "Default experience"],
          ["no-owned", "No owned positions"],
          ["no-enrolled", "No enrolled positions"],
          ["wrong", "Incorrect network"],
          ["rpc", "RPC unavailable"],
          ["manifest", "Manifest missing"],
          ["empty", "Empty data"],
          ["refresh", "Refresh failed"],
        ].map(([v, t], __index) => (
          <option
            value={v}
            selected={!!(state.scenario === v ? "selected" : "")}
            key={__index}
          >
            {t}
          </option>
        ))}
      </Select>
    </div>
  );
}
