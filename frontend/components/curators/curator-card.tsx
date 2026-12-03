"use client";
import type { CuratorView } from "@/lib/types";

import { usePassport } from "@/lib/state/passport-provider";
import { short, fmt } from "@/lib/formatters";
import {
  avatar,
  verified,
  btn,
  navbtn,
  copy,
  pill,
  spark,
} from "@/components/ui/primitives";
export function CuratorCard({
  curator: c,
  landing = false,
}: {
  curator: CuratorView;
  landing?: boolean;
}) {
  const { state, curators, positions, activities, alice, faqs, cBy, pBy } =
    usePassport();
  const selected = state.compare.includes(c.id);
  return (
    <article className="curator-card">
      <div className={"curator-cover " + (c.name === "Meridian Capital" ? "meridian" : "atlas")}>
        <span className="cover-label">
          PERSISTENT IDENTITY / {c.visualLabel ?? c.name.toUpperCase()}
        </span>
        <div className="cover-lines"></div>
      </div>
      <div className="curator-body">
        {avatar(c)}
        <div className="row between curator-title">
          <h3>{c.name}</h3>
          {verified(c.verified)}
        </div>
        <p>{c.tag}</p>
        <div
          className="row"
          style={{
            marginTop: "15px",
          }}
        >
          <span className="mono muted">{short(c.key)}</span>
          {copy(c.key)}
        </div>
        <div className="curator-metrics">
          <div>
            <strong>{c.wallets.filter((w) => w.active).length}</strong>
            <small>Active wallets</small>
          </div>
          <div>
            <strong>{c.valid}</strong>
            <small>Valid enrollments</small>
          </div>
          <div>
            <strong>{c.ops}</strong>
            <small>Curator operations</small>
          </div>
        </div>
        <div className="spark-wrap">
          {spark(activities.filter(a => a.curator === c.id && a.classification === "CURATOR").map((_, i) => i + 1))}
          <span>
            {c.adds} addition{c.adds === 1 ? "" : "s"} · {c.removes} removal
            {c.removes === 1 ? "" : "s"}
            <br />
            Latest {fmt(c.last)}
          </span>
        </div>
        <div className="row between card-bottom">
          {navbtn("View Passport", "/curators/" + c.id, "primary small")}
          {landing
            ? pill("On-chain identity")
            : btn(
                selected ? "Selected" : "Compare",
                "compare:" + c.id,
                "ghost small",
                selected ? "check" : "plus",
              )}
        </div>
      </div>
    </article>
  );
}
