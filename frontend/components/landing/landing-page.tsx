"use client";

import { usePassport } from "@/lib/state/passport-provider";
import { short } from "@/lib/formatters";
import {
  icon,
  mark,
  brand,
  avatar,
  verified,
  navbtn,
  pill,
  spark,
} from "@/components/ui/primitives";
import { CuratorCard } from "@/components/curators/curator-card";
const flowNames = [
    "Authorized wallet",
    "PositionManager",
    "PoolManager",
    "Passport Hook",
    "Activity evidence",
  ],
  flowCopy = [
    "The operator uses an authorized wallet associated with a persistent curator identity. Wallet authorization uses request and acceptance.",
    "The supported path uses the canonical Uniswap v4 PositionManager. NFT ownership and management approval are separate from enrollment.",
    "PoolManager executes the liquidity change. The recorded caller token deltas reflect actual execution, including accrued fees.",
    "The Hook checks identity and enrollment context, then classifies supported activity as CURATOR, LP or UNATTRIBUTABLE.",
    "The LiquidityActivity event preserves execution context and token deltas. Inspect decoded fields and receipt metadata in the evidence view.",
  ];
export function LandingPage() {
  const { state, curators, positions, activities, alice, faqs, cBy, pBy } =
    usePassport();
  if (!curators.length || !positions.length) return <main className="page"><h1>Curator Passport</h1><p>No registered curators yet.</p>{navbtn("Open workspace", "/curators", "primary")}</main>;
  return (
    <>
      <div className="nav-line">
        <nav className="landing-nav">
          {brand()}
          <div className="nav-links">
            <a href="#product">Product</a>
            <a href="#how-it-works">How it works</a>
            <a href="#resources">Resources</a>
          </div>
          <div className="row">
            <a
              className="btn ghost small"
              href="https://github.com/Debagithub567/Curator_Passport"
              target="_blank"
              rel="noopener"
            >
              GitHub {icon("external")}
            </a>
            {navbtn("Launch App", "/curators", "primary small")}
          </div>
        </nav>
      </div>
      <main className="landing-content">
        <section className="hero">
          <div className="hero-copy">
            <div className="eyebrow">
              ETHEREUM{" "}
              <span
                style={{
                  padding: "0 9px",
                  color: "#555",
                }}
              >
                /
              </span>{" "}
              UNISWAP V4
            </div>
            <h1>
              Trust the evidence.
              <br />
              <span>Not the promise.</span>
            </h1>
            <p>
              Know who manages your liquidity. Discover curators through
              persistent identity and verifiable activity, built directly into
              Uniswap v4.
            </p>
            <div className="hero-actions">
              <a
                className="btn primary hero-cta"
                href="/curators"
                data-nav="/curators"
              >
                <span className="arrow-circle">{icon("arrow")}</span>Explore
                Curators
              </a>
              <a className="btn" href="#how-it-works">
                How it works
              </a>
            </div>
            <div className="ecosystem">
              <span className="row">
                <span className="eth">♦</span> Ethereum
              </span>
              <span
                style={{
                  color: "#35353c",
                }}
              >
                |
              </span>
              <span>
                <span className="pink">✳</span> Uniswap v4
              </span>
              <span
                style={{
                  color: "#35353c",
                }}
              >
                |
              </span>
              <span>Non-custodial</span>
            </div>
          </div>
          <div className="hero-art" aria-label="Decorative product illustration using current registry statistics">
            <div className="float-card float-one">
              <div className="row between">
                <span
                  className="eyebrow"
                  style={{
                    fontSize: "9px",
                  }}
                >
                  Wallet association
                </span>
                {icon("link")}
              </div>
              <div
                className="row"
                style={{
                  marginTop: "12px",
                }}
              >
                <span className="dot"></span>
                <span className="mono">
                  {short(curators[0].wallets[0].address)}
                </span>
              </div>
              <p
                style={{
                  marginTop: "8px",
                }}
              >
                Authorized. One identity.
              </p>
            </div>
            <div className="passport-visual">
              <div className="passport-top">
                <span className="row">{icon("shield")} CURATOR PASSPORT</span>
                <span>ETH / V4</span>
              </div>
              <div className="passport-inner">
                <div className="row">
                  {avatar(curators[0])}
                  <div>
                    <h3>{curators[0].name}</h3>
                    <span
                      style={{
                        fontSize: "11px",
                        color: "#788893",
                      }}
                    >
                      Persistent curator identity
                    </span>
                  </div>
                </div>
                <div
                  style={{
                    marginTop: "18px",
                  }}
                >
                  {verified(curators[0]?.verified)}
                </div>
                <div className="passport-metrics">
                  <div>
                    <strong>
                      {String(
                        curators[0].wallets.filter((w) => w.active).length,
                      ).padStart(2, "0")}
                    </strong>
                    <small>Authorized wallets</small>
                  </div>
                  <div>
                    <strong>{String(curators[0].ops).padStart(2, "0")}</strong>
                    <small>Recorded operations</small>
                  </div>
                  <div>
                    <strong>
                      {String(curators[0].valid).padStart(2, "0")}
                    </strong>
                    <small>Valid enrollment</small>
                  </div>
                </div>
              </div>
              <div className="pass-foot">
                <span>IDENTITY THAT OUTLASTS THE WALLET</span>
                {icon("globe")}
              </div>
            </div>
            <div className="float-card float-two">
              <div className="row between">
                <span
                  className="eyebrow"
                  style={{
                    fontSize: "9px",
                  }}
                >
                  Liquidity activity
                </span>
                {pill("CURATOR", "CURATOR")}
              </div>
              <div
                className="row between"
                style={{
                  marginTop: "14px",
                }}
              >
                <span
                  style={{
                    fontSize: "15px",
                  }}
                >
                  {icon("plus")} Add liquidity
                </span>
                <span className="mono muted">#{positions[0].id}</span>
              </div>
              <div
                className="row between"
                style={{
                  marginTop: "13px",
                  paddingTop: "11px",
                  borderTop: "1px solid #ffffff14",
                }}
              >
                <span
                  style={{
                    fontSize: "10px",
                    color: "#999",
                  }}
                >
                  Authenticated by the Hook
                </span>
                {icon("shield")}
              </div>
            </div>
            <div className="float-card float-three">
              <span
                className="eyebrow"
                style={{
                  fontSize: "10px",
                }}
              >
                Recorded activity
              </span>
              {spark(activities.filter(a => a.classification === "CURATOR" && a.curator === curators[0].id).map((_, i) => i + 1))}
            </div>
            <div className="hero-caption">
              DECORATIVE PRODUCT ILLUSTRATION · LIVE REGISTRY COUNTS
            </div>
          </div>
        </section>
        <section className="section grid-texture" id="product" aria-label="Product illustrations, not transaction evidence">
          <div className="section-intro">
            <div>
              <div className="eyebrow">IDENTITY MEETS ACCOUNTABILITY</div>
              <h2>
                Know who manages
                <br />
                your liquidity.
              </h2>
            </div>
            <p>
              A wallet is an address. A passport is a history.
              <br />
              Connect the identity, the permission and the operation — in one
              verifiable record.
            </p>
          </div>
          <div className="bento">
            <article className="bento-card white tall">
              <div
                className="eyebrow"
                style={{
                  color: "#777",
                  marginBottom: "24px",
                }}
              >
                ONE IDENTITY
              </div>
              <h3>
                Wallets change.
                <br />
                Identity stays.
              </h3>
              <p>
                Persistent curator credentials that carry history across
                authorized wallets.
              </p>
              <div className="identity-weave">
                {avatar(curators[0])}
                <span className="dash"></span>
                {icon("wallet")}
                <span className="dash"></span>
                {icon("wallet")}
              </div>
            </article>
            <article className="bento-card ice wide tall">
              <div className="row between">
                <div
                  className="eyebrow"
                  style={{
                    color: "#5b7389",
                  }}
                >
                  ACTUAL EXECUTION. LASTING EVIDENCE.
                </div>
                {icon("activity")}
              </div>
              <h3
                style={{
                  fontSize: "35px",
                  marginTop: "27px",
                  maxWidth: "360px",
                }}
              >
                Every operation
                <br />
                tells a story.
              </h3>
              <p>
                The Hook records authentic execution context. Inspect the
                operator, position and token deltas.
              </p>
              <div className="mini-ui feature-bottom">
                <div className="row between">
                  <span>Add liquidity · #{positions[0].id}</span>
                  <span
                    style={{
                      color: "#437e61",
                    }}
                  >
                    CURATOR
                  </span>
                </div>
                <div
                  className="row between"
                  style={{
                    color: "#7b8791",
                  }}
                >
                  <span>Illustrative caller WETH delta</span>
                  <span className="mono">−0.025 WETH · illustration</span>
                </div>
              </div>
            </article>
            <article className="bento-card">
              <div
                className="row between"
                style={{
                  marginBottom: "30px",
                }}
              >
                {icon("link")}
                <span
                  className="eyebrow"
                  style={{
                    fontSize: "10px",
                  }}
                >
                  AUTHORIZATION
                </span>
              </div>
              <h3>
                Not just a wallet.
                <br />
                An association.
              </h3>
              <p>
                Wallet ownership accepted through a request-and-acceptance flow.
              </p>
              <div className="orbit"></div>
            </article>
            <article className="bento-card">
              <div
                className="row between"
                style={{
                  marginBottom: "30px",
                }}
              >
                {icon("layers")}
                <span
                  className="eyebrow"
                  style={{
                    fontSize: "10px",
                  }}
                >
                  POSITION CONTEXT
                </span>
              </div>
              <h3>
                Accountability at
                <br />
                position level.
              </h3>
              <p>
                Connect each LP-owned position to its curator and enrollment
                version.
              </p>
              <div className="mini-ui feature-bottom">
                <div className="row between">
                  <span className="mono">NFT #{positions[0].id}</span>
                  {pill("Enrolled")}
                </div>
              </div>
            </article>
            <article className="bento-card white">
              <div
                className="row between"
                style={{
                  marginBottom: "30px",
                }}
              >
                {icon("lock")}
                <span
                  className="eyebrow"
                  style={{
                    color: "#777",
                    fontSize: "10px",
                  }}
                >
                  LP CONTROL
                </span>
              </div>
              <h3>
                Your position.
                <br />
                Your permission.
              </h3>
              <p>
                Retain NFT ownership. Manage enrollment and NFT approval
                independently.
              </p>
              <div className="mini-ui feature-bottom">
                <div className="row between">
                  <span>NFT owner</span>
                  <strong>You</strong>
                </div>
              </div>
            </article>
          </div>
        </section>
        <section className="section" id="how-it-works">
          <div className="section-intro">
            <div>
              <div className="eyebrow">
                ACCOUNTABILITY, IN THE EXECUTION PATH
              </div>
              <h2>
                From an action
                <br />
                to on-chain evidence.
              </h2>
            </div>
            <p>
              The supported Uniswap v4 path.
              <br />
              Follow how a liquidity operation becomes an authenticated record.
            </p>
          </div>
          <div className="flow-steps">
            {flowNames.map((s, i) => (
              <button
                className={"flow-step " + (i === state.flow ? "active" : "")}
                data-action={"flow:" + i}
                key={i}
              >
                {icon(["wallet", "layers", "globe", "shield", "activity"][i])}
                <small>
                  {i === 3 ? "AUTHENTICATE & CLASSIFY" : "SUPPORTED EXECUTION"}
                </small>
                <strong>{s}</strong>
              </button>
            ))}
          </div>
          <div id="flow-description" className="flow-description">
            {flowCopy[state.flow]}
          </div>
          <div className="class-legend">
            {pill("CURATOR", "CURATOR")}
            {pill("LP", "LP")}
            {pill("UNATTRIBUTABLE", "UNATTRIBUTABLE")}
            <a
              className="table-btn"
              href="/activity"
              data-nav="/activity"
              style={{
                marginLeft: "auto",
              }}
            >
              Inspect the evidence {icon("chevron")}
            </a>
          </div>
        </section>
        <section className="section">
          <div className="section-intro">
            <div>
              <div className="eyebrow">DISCOVERY, GROUNDED IN EVIDENCE</div>
              <h2>
                Meet the identity
                <br />
                behind the activity.
              </h2>
            </div>
            <div>
              <p
                style={{
                  marginBottom: "18px",
                }}
              >
                Explore wallet associations and recorded operations through a
                common standard.
              </p>
              {navbtn("Discover all curators", "/curators", "small")}
            </div>
          </div>
          <div className="curator-grid">
            {curators.map((c, __index) => (
              <CuratorCard curator={c} landing={true} key={__index} />
            ))}
          </div>
          <div
            className="preview-note"
            style={{
              marginTop: "18px",
            }}
          >
            Live registry identities and recorded Hook activity. Display names are unverified presentation metadata.
          </div>
        </section>
        <section className="section control-section">
          <div>
            <div className="eyebrow">BUILT AROUND THE LP</div>
            <h2>
              Liquidity is yours.
              <br />
              Control should be, too.
            </h2>
            <p>
              Enrollment creates attribution context. NFT approval grants a
              separate management permission. You choose both — and keep
              ownership of your position.
            </p>
            <div
              style={{
                marginTop: "25px",
              }}
            >
              {navbtn("Manage my positions", "/positions", "primary")}
            </div>
          </div>
          <div className="permission-preview">
            <div className="row between">
              <h3
                style={{
                  fontSize: "20px",
                }}
              >
                Position #{positions[0].id}
              </h3>
              {icon("lock")}
            </div>
            <div className="permission-row">
              <div>
                NFT ownership<p>Owner · {short(positions[0].owner)}</p>
              </div>
              {pill("Retained", "success")}
            </div>
            <div className="permission-row">
              <div>
                Passport enrollment
                <p>
                  {curators[0].name} · Version {positions[0].version}
                </p>
              </div>
              {pill("Active", "success")}
            </div>
            <div className="permission-row">
              <div>
                NFT management approval<p>A separate LP decision</p>
              </div>
              {pill(positions[0].approved ? "Approved" : "Not granted")}
            </div>
            <p
              style={{
                fontSize: "11px",
                marginTop: "18px",
                lineHeight: "1.7",
              }}
            >
              Revoking Passport authorization does not revoke NFT approval. LP
              exits remain possible.
            </p>
          </div>
        </section>
        <section className="section faq" id="resources">
          <div>
            <div className="eyebrow">A LITTLE MORE CLARITY</div>
            <h2>
              Good questions.
              <br />
              Clear answers.
            </h2>
            <p>
              Understand the identity, the Hook
              <br />
              and the control you keep.
            </p>
          </div>
          <div className="faq-list">
            {faqs.map(([q, a], __index) => (
              <details key={__index}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
        <section className="closing">
          <div
            className="eyebrow"
            style={{
              marginBottom: "25px",
            }}
          >
            ACCOUNTABILITY, BUILT INTO LIQUIDITY
          </div>
          <h2>
            Liquidity management
            <br />
            deserves accountability.
          </h2>
          <a
            className="btn primary hero-cta"
            href="/curators"
            data-nav="/curators"
          >
            <span className="arrow-circle">{icon("arrow")}</span>Explore
            Curators
          </a>
        </section>
        <footer>
          <div className="footer">
            <div className="footer-brand">
              <div className="dimensional-logo">{mark}</div>
              <h3>
                One identity.
                <br />A verifiable story.
              </h3>
            </div>
            <div className="footer-card">
              <h3>Product</h3>
              <a href="/curators" data-nav="/curators">
                Discover curators
              </a>
              <a href="/compare" data-nav="/compare">
                Compare curators
              </a>
              <a href="/positions" data-nav="/positions">
                My positions
              </a>
              <a href="/activity" data-nav="/activity">
                Activity & evidence
              </a>
            </div>
            <div className="footer-card">
              <h3>Resources</h3>
              <a href="#how-it-works">How the Hook works</a>
              <a
                href="https://github.com/Debagithub567/Curator_Passport"
                target="_blank"
                rel="noopener"
              >
                GitHub repository {icon("external")}
              </a>
              <p
                style={{
                  fontSize: "12px",
                  marginTop: "25px",
                  lineHeight: "1.8",
                }}
              >
                Built on Ethereum and Uniswap v4.
                <br />
                Persistent identity. Authenticated activity.
                <br />
                LP ownership, preserved.
              </p>
            </div>
          </div>
          <div className="footer-bottom">
            <span>© 2026 Curator Passport</span>
          </div>
        </footer>
      </main>
    </>
  );
}
