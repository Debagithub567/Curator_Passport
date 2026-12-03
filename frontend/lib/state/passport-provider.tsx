"use client";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type MouseEvent,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import type { Address } from "viem";
import type {
  AppState,
  ViewSnapshot,
  DialogState,
  PermissionRequest,
  Scenario,
} from "@/lib/types";
import { createAdapters, type AdapterBundle } from "@/lib/adapters";
import { dataMode, networkConfig } from "@/lib/config";
import { Dialogs } from "@/components/ui/dialogs";
import { DataState } from "@/components/layout/data-state";
import { Info } from "lucide-react";
const emptySnapshot: ViewSnapshot = {
  curators: [],
  positions: [],
  activities: [],
  alice: "0x0000000000000000000000000000000000000000",
  faqs: [],
  summary: {
    curatorCount: 0,
    verifiedCuratorCount: 0,
    activityCount: 0,
    classifications: { CURATOR: 0, LP: 0, UNATTRIBUTABLE: 0 },
  },
  source: "live",
};
export function usePassport() {
  const value = useContext(PassportContext);
  if (!value) throw new Error("PassportProvider is required");
  return value;
}
function useController(adapters: AdapterBundle) {
  const pathname = usePathname(),
    router = useRouter();
  const [state, setState] = useState<AppState>({
    path: pathname,
    connected: false,
    address: null,
    compare: [],
    profileTab: "Overview",
    search: "",
    verified: "all",
    sort: "operations",
    view: "grid",
    activityClass: "all",
    activityOp: "all",
    activityCurator: "all",
    activitySearch: "",
    positionSearch: "",
    operatorSearch: "",
    dateFrom: "",
    dateTo: "",
    flow: 0,
    network: networkConfig.name,
    scenario: "normal",
    mobile: false,
    drawerTab: "Decoded event",
    preferredCurator: "",
    enrollCurator: "",
    txLabel: "",
  });
  const [snapshot, setSnapshot] = useState<ViewSnapshot>(emptySnapshot),
    [ready, setReady] = useState(false),
    [error, setError] = useState(""),
    [dialog, setDialog] = useState<DialogState | null>(null),
    [toast, setToast] = useState("");
  const request = useRef<PermissionRequest | null>(null),
    cancel = useRef<AbortController | null>(null),
    toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const patch = (value: Partial<AppState>) =>
    setState((s) => ({ ...s, ...value }));
  const notify = (text: string) => {
    setToast(text);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 3000);
  };
  const reload = async () => {
    const next = await adapters.reads.refresh();
    setSnapshot(next);
    return next;
  };
  const closeDialog = () => {
    cancel.current?.abort();
    cancel.current = null;
    setDialog(null);
  };
  useEffect(() => {
    let active = true;
    adapters.reads
      .refresh()
      .then((data) => {
        if (active) {
          setSnapshot(data);
          setReady(true);
        }
      })
      .catch((e) => {
        if (active) {
          setError(e instanceof Error ? e.message : "Data unavailable");
          setReady(true);
        }
      });
    return () => {
      active = false;
      cancel.current?.abort();
      clearTimeout(toastTimer.current);
    };
  }, [adapters]);
  useEffect(() => {
    setState((s) => ({
      ...s,
      path: pathname,
      mobile: false,
      scenario: "normal",
    }));
  }, [pathname]);
  const cBy = (id: string | null | undefined) =>
    snapshot.curators.find((c) => c.id === id || c.key === id)!;
  const pBy = (id: string) => snapshot.positions.find((p) => p.id === id)!;
  const navigate = (path: string) => {
    closeDialog();
    patch({ mobile: false, scenario: "normal", path });
    router.push(path);
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  const startTransaction = (label: string, input: PermissionRequest) => {
    request.current = input;
    patch({ txLabel: label });
    setDialog({ kind: "showTx", stage: "await" });
  };
  const pending = async () => {
    if (!request.current) return;
    const controller = new AbortController();
    cancel.current = controller;
    try {
      const input = request.current;
      const submission = await adapters.transactions.request(input);
      if (controller.signal.aborted) return;
      setDialog({ kind: "showTx", stage: "pending" });
      const receipt = await adapters.transactions.waitForReceipt(
        submission,
        input,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      if (receipt.status === "reverted") {
        setDialog({ kind: "showTx", stage: "reverted" });
        return;
      }
      await reload();
      setDialog({ kind: "showTx", stage: "success" });
    } catch (e) {
      if (controller.signal.aborted) return;
      notify(e instanceof Error ? e.message : "Transaction failed");
      const rejected =
        typeof e === "object" && e !== null && "code" in e && e.code === 4001;
      setDialog({ kind: "showTx", stage: rejected ? "rejected" : "reverted" });
    }
  };
  const inputValue = (id: string) =>
    (document.getElementById(id) as HTMLInputElement | HTMLSelectElement | null)
      ?.value ?? "";
  const checked = (id: string) =>
    (document.getElementById(id) as HTMLInputElement | null)?.checked ?? false;
  const act = async (action: string) => {
    const [type, id, arg] = action.split(":");
    try {
      switch (type) {
        case "close":
          closeDialog();
          break;
        case "connect":
          setDialog({ kind: "connect" });
          break;
        case "wallet-alice": {
          const session = await adapters.wallet.connect();
          patch({ connected: true, address: session.address });
          closeDialog();
          notify(
            session.illustrative
              ? "Illustrative wallet connected"
              : "Wallet connected",
          );
          break;
        }
        case "disconnect":
          await adapters.wallet.disconnect();
          patch({ connected: false, address: null });
          closeDialog();
          notify("Wallet disconnected");
          break;
        case "account":
          setDialog({ kind: "account" });
          break;
        case "go-positions":
          navigate("/positions");
          break;
        case "compare":
          patch({
            compare: state.compare.includes(id)
              ? state.compare.filter((x) => x !== id)
              : state.compare.length < 2
                ? [...state.compare, id]
                : state.compare,
          });
          break;
        case "view":
          patch({ view: id });
          break;
        case "profile-tab":
          patch({ profileTab: id });
          break;
        case "flow":
          patch({ flow: Number(id) });
          break;
        case "menu":
          patch({ mobile: !state.mobile });
          break;
        case "clear-discover":
          patch({ search: "", verified: "all" });
          break;
        case "clear-activity":
          patch({
            activitySearch: "",
            activityClass: "all",
            activityOp: "all",
            activityCurator: "all",
            positionSearch: "",
            operatorSearch: "",
            dateFrom: "",
            dateTo: "",
          });
          break;
        case "wallet-history":
          setDialog({ kind: "walletHistory", id, index: Number(arg) });
          break;
        case "evidence":
          setDialog({ kind: "evidence", id });
          break;
        case "evidence-tab":
          setDialog({ kind: "evidence", id, tab: arg });
          break;
        case "position":
          setDialog({ kind: "positionDetail", id });
          break;
        case "enroll":
          setDialog(
            state.connected
              ? { kind: "enroll", id, step: 1 }
              : { kind: "connect" },
          );
          break;
        case "enroll-review": {
          const curator = inputValue("enroll-curator");
          if (!curator) {
            notify("Select a verified curator");
            break;
          }
          patch({ enrollCurator: curator });
          setDialog({ kind: "enroll", id, step: 2 });
          break;
        }
        case "enroll-confirm":
          if (!checked("enroll-check")) {
            notify("Please acknowledge the enrollment permission");
            break;
          }
          startTransaction("Enroll position #" + id, {
            kind: "enroll",
            tokenId: BigInt(id),
            curatorId: cBy(state.enrollCurator).key,
          });
          break;
        case "approve":
          setDialog(
            state.connected ? { kind: "approval", id } : { kind: "connect" },
          );
          break;
        case "approve-confirm":
          if (!checked("approval-check")) {
            notify("Please acknowledge the NFT management authority");
            break;
          }
          startTransaction("Approve management for #" + id, {
            kind: "approve",
            tokenId: BigInt(id),
            wallet: inputValue("approval-wallet") as Address,
          });
          break;
        case "unenroll":
          setDialog({ kind: "destructive", id, action: "unenroll" });
          break;
        case "revoke":
          setDialog({ kind: "destructive", id, action: "revoke" });
          break;
        case "destructive-confirm":
          startTransaction(
            (arg === "unenroll"
              ? "Unenroll position #"
              : "Remove NFT approval #") + id,
            {
              kind: arg === "unenroll" ? "unenroll" : "remove-approval",
              tokenId: BigInt(id),
            },
          );
          break;
        case "tx-pending":
          await pending();
          break;
        case "tx-reject":
          setDialog({ kind: "showTx", stage: "rejected" });
          break;
        case "tx-revert":
          cancel.current?.abort();
          setDialog({ kind: "showTx", stage: "reverted" });
          break;
        case "tx-done":
          closeDialog();
          break;
        case "choose-enrollment":
          setDialog({ kind: "selectEnrollment" });
          break;
        case "prefer":
          patch({ preferredCurator: id });
          navigate("/positions");
          notify(cBy(id).name + " selected for enrollment");
          break;
        case "refresh":
          patch({ scenario: "loading" });
          try {
            await new Promise((r) => setTimeout(r, 600));
            await reload();
            patch({ scenario: "normal" });
            notify(
              adapters.reads.mode === "fixtures"
                ? "Preview data refreshed · No live RPC connected"
                : "Data refreshed",
            );
          } catch (e) {
            patch({ scenario: "refresh" });
            notify(e instanceof Error ? e.message : "Data refresh failed");
          }
          break;
        case "reset-state":
          await adapters.wallet.switchChain(networkConfig.chainId);
          patch({ scenario: "normal", network: networkConfig.name });
          break;
        case "network":
          setDialog({ kind: "network" });
          break;
      }
    } catch (e) {
      notify(e instanceof Error ? e.message : "Action failed");
    }
  };
  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const link = target.closest<HTMLAnchorElement>("[data-nav]");
    if (link) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      navigate(link.dataset.nav!);
      return;
    }
    const copy = target.closest<HTMLElement>("[data-copy]");
    if (copy) {
      navigator.clipboard
        .writeText(copy.dataset.copy ?? "")
        .then(() => notify("Copied to clipboard"))
        .catch(() =>
          notify("Clipboard unavailable; select the identifier to copy"),
        );
      return;
    }
    const button = target.closest<HTMLElement>("[data-action]");
    if (button) void act(button.dataset.action!);
  };
  const onInput = (e: FormEvent<HTMLDivElement>) => {
    const target = e.target as HTMLInputElement;
    const key = target.dataset.input;
    if (key) patch({ [key]: target.value });
  };
  const onChange = (e: ChangeEvent<HTMLDivElement>) => {
    const target = e.target as unknown as HTMLSelectElement;
    const key = target.dataset.change;
    if (!key) return;
    if (key.startsWith("compare-")) {
      const choices =
        state.compare.length === 2
          ? [...state.compare]
          : snapshot.curators.slice(0, 2).map((c) => c.id);
      const index = Number(key.slice(-1)),
        other = 1 - index;
      if (choices[other] === target.value) choices[other] = choices[index];
      choices[index] = target.value;
      patch({ compare: choices });
    } else patch({ [key]: target.value });
  };
  return {
    ...snapshot,
    state,
    dialog,
    toast,
    ready,
    error,
    adapters,
    cBy,
    pBy,
    closeDialog,
    onClick,
    onChange,
    onInput,
  };
}
type PassportContextValue = ReturnType<typeof useController>;
const PassportContext = createContext<PassportContextValue | null>(null);
export function PassportProvider({ children }: { children: ReactNode }) {
  const [adapters] = useState(createAdapters);
  const controller = useController(adapters);
  return (
    <PassportContext.Provider value={controller}>
      <div
        onClick={controller.onClick}
        onInput={controller.onInput}
        onChange={controller.onChange}
        onKeyDown={(e) => {
          if (e.key === "Escape") controller.closeDialog();
        }}
      >
        {!controller.ready ? (
          <div className="page skeleton-page" aria-label="Loading data">
            <div className="skeleton" style={{ width: "40%", height: 35 }} />
            <div className="skeleton" style={{ height: 140 }} />
            <div className="skeleton" style={{ height: 230 }} />
          </div>
        ) : controller.error ? (
          <main className="page">
            <div className="state-banner">
              <Info className="icon" />
              <h3>Live integration not configured</h3>
              <p>{controller.error}</p>
              <p>No illustrative data has been substituted.</p>
            </div>
          </main>
        ) : (
          children
        )}
        <div id="overlay">
          <Dialogs />
        </div>
        <div
          id="toast"
          role="status"
          className={controller.toast ? "show" : ""}
        >
          {controller.toast}
        </div>
      </div>
    </PassportContext.Provider>
  );
}
