"use client";
import type { PositionView } from "@/lib/types";

import { usePassport } from "@/lib/state/passport-provider";
import { short } from "@/lib/formatters";
import { btn, pill } from "@/components/ui/primitives";
export function PositionCard({ position: p }: { position: PositionView }) {
  const { state, curators, positions, activities, alice, faqs, cBy, pBy } =
    usePassport();
  const c = cBy(p.curator);
  return (
    <article className="position-card">
      <div className="row between">
        <div className="row">
          <div className="token-icons">
            <span className="token">
              {p.pair.startsWith("WETH") ? "♦" : "$"}
            </span>
            <span className="token">$</span>
          </div>
          <div>
            <h3>{p.pair}</h3>
            <span
              className="mono muted"
              style={{
                fontSize: "10px",
              }}
            >
              NFT #{p.id} · {p.fee}
            </span>
          </div>
        </div>
        {pill(p.curator ? "Enrolled" : "Available", p.curator ? "success" : "")}
      </div>
      <div
        style={{
          marginTop: "20px",
        }}
      >
        <div className="details-row">
          <span>Position owner</span>
          <span className="mono">You · {short(alice)}</span>
        </div>
        <div className="details-row">
          <span>Curator</span>
          <span>{c?.name || "No curator selected"}</span>
        </div>
        <div className="details-row">
          <span>Enrollment version</span>
          <span>{p.version ? "v" + p.version : "—"}</span>
        </div>
        <div className="details-row">
          <span>NFT management approval</span>
          <span
            className={p.approved ? "green" : p.curator ? "amber" : "muted"}
          >
            {p.approved
              ? "Approved"
              : p.curator
                ? "Approval required"
                : "Not granted"}
          </span>
        </div>
        <div className="details-row">
          <span>Latest recorded activity</span>
          <span>{p.last}</span>
        </div>
      </div>
      <div className="row between card-bottom">
        {btn("View Position", "position:" + p.id, "ghost small")}
        {btn(
          p.curator
            ? p.approved
              ? "Manage permissions"
              : "Approve management"
            : "Enroll position",
          p.curator
            ? p.approved
              ? "position:" + p.id
              : "approve:" + p.id
            : "enroll:" + p.id,
          p.curator && p.approved ? "small" : "primary small",
        )}
      </div>
    </article>
  );
}
