"use client";
import type { ReactNode } from "react";
import type { CuratorView } from "@/lib/types";

import { PassportIcon } from "./icon";
const icons: Record<string, ReactNode> = {
  arrow: <path d="M7 17 17 7M7 7h10v10" />,
  chevron: <path d="m9 5 7 7-7 7" />,
  check: <path d="m5 12 4 4L19 6" />,
  shield: (
    <>
      <path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6z" />
      <path d="m8 12 3 3 5-6" />
    </>
  ),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m16 16 5 5" />
    </>
  ),
  grid: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </>
  ),
  list: <path d="M8 5h13M8 12h13M8 19h13M3 5h.01M3 12h.01M3 19h.01" />,
  compare: <path d="M8 3v18M16 3v18M4 7h8M12 17h8M4 17h4M16 7h4" />,
  wallet: (
    <>
      <rect x="3" y="5" width="18" height="15" rx="3" />
      <path d="M3 8h18M16 12h5v5h-5zM7 5V3h11v2" />
    </>
  ),
  activity: <path d="M2 12h5l3-8 4 16 3-8h5" />,
  copy: (
    <>
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h4" />
    </>
  ),
  refresh: <path d="M20 7a8 8 0 1 0 1 8M20 2v6h-6" />,
  close: <path d="m6 6 12 12M6 18 18 6" />,
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6M12 7h.01" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  code: <path d="m8 7-5 5 5 5M16 7l5 5-5 5M14 3l-4 18" />,
  link: (
    <path d="m10 13 4-4M8 15l-2 2a3 3 0 0 1-4-4l5-5a3 3 0 0 1 4 0M13 16a3 3 0 0 0 4 0l5-5a3 3 0 0 0-4-4l-2 2" />
  ),
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  back: <path d="m14 6-6 6 6 6" />,
  lock: (
    <>
      <rect x="5" y="10" width="14" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </>
  ),
  external: (
    <path d="M14 3h7v7M21 3l-9 9M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5" />
  ),
  layers: <path d="m12 3 10 6-10 6L2 9zM2 14l10 6 10-6M2 18l10 6 10-6" />,
  globe: (
    <>
      <circle cx="12" cy="12" r="9" />
      <ellipse cx="12" cy="12" rx="4" ry="9" />
      <path d="M3 12h18" />
    </>
  ),
};
const icon = (n: string) => <PassportIcon name={n} />;
const mark = (
  <svg viewBox="0 0 34 40" fill="none" aria-hidden="true">
    <path
      d="M5 7 17 2l12 5v21l-12 9-12-9V7Z"
      stroke="currentColor"
      strokeWidth="1.6"
    />
    <path d="m11 13 6-3 6 3v11l-6 5-6-5V13Z" fill="currentColor" />
    <path d="m14 19 2 2 4-5" stroke="#30343a" strokeWidth="1.7" />
  </svg>
);
const brand = () => (
  <a className="brand" href="/" data-nav="/">
    <span className="brandmark">{mark}</span>
    <span>curator passport</span>
  </a>
);
const avatar = (c: CuratorView | undefined, large = false) => (
  <div
    className={
      "avatar " +
      (c?.name === "Meridian Capital" ? "meridian" : "") +
      " " +
      (large ? "large" : "")
    }
  >
    <svg viewBox="0 0 40 40" fill="none" aria-hidden="true">
      {c?.name === "Meridian Capital" ? (
        <>
          <path d="M8 28 20 7l12 21H8Z" stroke="currentColor" strokeWidth="2" />
          <path
            d="M14 28 26 7M11 22h18M17 13l11 20"
            stroke="currentColor"
            strokeWidth="1.5"
          />
        </>
      ) : (
        <>
          <path d="m20 5 14 25H6L20 5Z" stroke="currentColor" strokeWidth="2" />
          <path
            d="m20 14 9 16M15 22h10M20 5v30M6 30l14 5 14-5"
            stroke="currentColor"
            strokeWidth="1.5"
          />
        </>
      )}
    </svg>
  </div>
);
const verified = (isVerified = true) => (
  <span className="pill verified">{icon("shield")} {isVerified ? "Registry verified" : "Not verified"}</span>
);
const btn = (label: ReactNode, action: string, cls = "", ico = "") => (
  <button className={"btn " + cls} data-action={action}>
    {ico ? icon(ico) : ""}
    {label}
  </button>
);
const navbtn = (label: ReactNode, path: string, cls = "") => (
  <a className={"btn " + cls} href={path} data-nav={path}>
    {label}
  </a>
);
const copy = (s: string) => (
  <button className="icon-btn" data-copy={s} aria-label={"Copy " + s}>
    {icon("copy")}
  </button>
);
const notice = (text: ReactNode) => (
  <div className="subtle-note">
    {icon("info")}
    <span>{text}</span>
  </div>
);
const pill = (text: ReactNode, cls = "") => (
  <span className={"pill " + cls}>{text}</span>
);
const spark = (counts: number[] = []) => {
  const max = Math.max(1, ...counts);
  const points = counts.map((n, i) => `${i ? "L" : "M"}${i * 240 / Math.max(1, counts.length - 1)} ${58 - n / max * 53}`).join(" ");
  return <svg className="mini-spark" viewBox="0 0 240 60" preserveAspectRatio="none" aria-label="Cumulative recorded curator operations">
    <path d="M0 58H240M0 30H240M0 2H240" stroke="currentColor" opacity=".12" strokeDasharray="3 4" />
    <path d={points || "M0 58H240"} fill="none" stroke="currentColor" strokeWidth="2" />
  </svg>;
};
const metrics = (items: [string, ReactNode, string?][]) => (
  <div className="metrics">
    {items.map(([label, value, sub = "Live registry & Hook evidence"], __index) => (
      <div className="metric" key={__index}>
        <div className="label">{label}</div>
        <strong>{value}</strong>
        <small>{sub}</small>
      </div>
    ))}
  </div>
);
const heading = (
  tag: string,
  title: string,
  desc: string,
  action: ReactNode = "",
) => (
  <div className={"page-heading " + (action ? "row between" : "")}>
    <div>
      <div className="eyebrow">{tag}</div>
      <h1>{title}</h1>
      <p>{desc}</p>
    </div>
    {action}
  </div>
);
const modalTop = (label: string) => (
  <div className="modal-top">
    <span
      className="eyebrow"
      style={{
        fontSize: "10px",
      }}
    >
      {label}
    </span>
    <button className="icon-btn" data-action="close" aria-label="Close dialog">
      {icon("close")}
    </button>
  </div>
);
function field(label: string, value: unknown, canCopy = false) {
  return (
    <div className="evidence-field" key={label}>
      <span>{label}</span>
      <div className="field-value">
        {String(value ?? "Unavailable")}
      </div>
      {canCopy ? copy(String(value)) : ""}
    </div>
  );
}
export {
  icons,
  icon,
  mark,
  brand,
  avatar,
  verified,
  btn,
  navbtn,
  copy,
  notice,
  pill,
  spark,
  metrics,
  heading,
  modalTop,
  field,
};
