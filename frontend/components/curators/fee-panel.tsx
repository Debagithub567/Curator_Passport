"use client";
import type { CuratorView } from "@/lib/types";

import { usePassport } from "@/lib/state/passport-provider";
import { pill } from "@/components/ui/primitives";
export function FeePanel({ curator: c }: { curator: CuratorView }) {
  const { state, curators, positions, activities, alice, faqs, cBy, pBy } =
    usePassport();
  return (
    <div
      className="panel"
      style={{
        marginTop: "20px",
      }}
    >
      <div className="panel-header">
        <h3>Recorded accrued fees</h3>
        {pill("Separate token units")}
      </div>
      <p
        style={{
          fontSize: "12px",
        }}
      >
        Accrued-fee evidence attached to recorded operations. Not comprehensive
        earnings.
      </p>
      <div className="fees-row">
        {c.fees.map(([t, v], __index) => (
          <div className="fee-token" key={__index}>
            <span className="mono">{v}</span> <span className="muted">{t}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
