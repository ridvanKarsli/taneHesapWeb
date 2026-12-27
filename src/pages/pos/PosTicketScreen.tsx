import {
  ArrowLeft,
  ArrowRightLeft,
  CheckCircle2,
  Gift,
  Percent,
  Printer,
  Save,
  Split,
  Undo2,
  UsersRound,
  Wallet,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { extractErrorMessage } from "../../api/apiError";
import { posApi } from "../../api/posApi";
import { useAuth } from "../../auth/useAuth";
import { ErrorMessage } from "../../components/ui/AsyncState";
import { Money } from "../../components/ui/Money";
import { useAsyncData } from "../../hooks/useAsyncData";
import { formatTimeOf } from "../../lib/format";
import { PosLineStatus, PosTicketStatus, type PosTicketDto, type PosTicketLineDto } from "../../types/pos";
import { PosBillPrint } from "./PosBillPrint";
import { DiscountDialog, DraftNoteDialog, LineStatusDialog, TicketInfoDialog } from "./PosDialogs";
import { PosMenu } from "./PosMenu";
import { PosOrderPanel } from "./PosOrderPanel";
import { PosPaymentPanel } from "./PosPaymentPanel";
import { PosTransferDialog, type TransferMode } from "./PosTransferDialog";
import { screenTotals } from "./posTotals";
import { usePosWorkspace } from "./posWorkspace";
import { usePosDraft } from "./usePosDraft";

export type PosTicketMode = { kind: "new"; tableId: string | null } | { kind: "existing"; ticketId: string };

type Dialog =
  | { kind: "void" | "gift"; line: PosTicketLineDto }
  | { kind: "discount" | "info" }
  | { kind: "transfer"; mode: TransferMode }
  | { kind: "note"; key: string };

const REFRESH_MS = 5_000;

interface LocationState {
  openPayment?: boolean;
}

/**
 * Adisyon ekranı: solda adisyon (fiş), sağda ürünler ya da ödeme. Yeni masada adisyon ilk "Kaydet"te açılır
 * (boş adisyon kalmaz). Dar ekranda "Ürünler / Adisyon" sekmeleriyle tek sütun.
 */
export function PosTicketScreen({ mode }: { mode: PosTicketMode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { basePath, canManage } = usePosWorkspace();
  const menu = useAsyncData(posApi.getMenu);
  const draft = usePosDraft();
  // Mevcut adisyon sunucudan okunur; yeni masada ilk kayda kadar yoktur (null). Güncellemeler setData ile yazılır.
  const [openedId, setOpenedId] = useState<string | null>(null);
  const ticketId = mode.kind === "existing" ? mode.ticketId : openedId;
  const loaded = useAsyncData(
    () => (ticketId ? posApi.getTicket(ticketId) : Promise.resolve(null)),
    mode.kind === "existing" ? mode.ticketId : "new",
  );
  const ticket = loaded.data;
  const setTicket = loaded.setData;
  const isLoading = mode.kind === "existing" && loaded.isLoading && !loaded.data;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<"order" | "pay">((location.state as LocationState | null)?.openPayment ? "pay" : "order");
  const [mobileTab, setMobileTab] = useState<"menu" | "order">("menu");
  const [selected, setSelected] = useState<PosTicketLineDto | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [closed, setClosed] = useState<{ ticket: PosTicketDto; change: number } | null>(null);
  const tableLookup = useAsyncData(
    () => (mode.kind === "new" && mode.tableId ? posApi.getFloor() : Promise.resolve(null)),
    mode.kind === "new" ? (mode.tableId ?? "quick") : "",
  );

  // Kasa ve çalışanlar aynı adisyonda çalışabilir: sipariş ekranı açıkken ve pencereye dönülünce tazelenir (işlem sırasında değil).
  const reloadTicket = loaded.reload;
  const canRefresh = ticketId !== null && view === "order" && !busy && !dialog && !selected && !closed;
  useEffect(() => {
    if (!canRefresh) return undefined;
    const refresh = () => {
      if (document.visibilityState === "visible") void reloadTicket();
    };
    const timer = window.setInterval(refresh, REFRESH_MS);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [canRefresh, reloadTicket]);

  const totals = useMemo(() => screenTotals(ticket, draft.total), [ticket, draft.total]);

  const heading = useMemo(() => {
    if (ticket) {
      return ticket.tableName ?? "Hızlı satış";
    }
    if (mode.kind === "new" && mode.tableId) {
      const table = tableLookup.data?.areas.flatMap((a) => a.tables.map((t) => ({ ...t, area: a.name }))).find((t) => t.id === mode.tableId);
      return table?.name ?? "Masa";
    }
    return "Hızlı satış";
  }, [ticket, mode, tableLookup.data]);

  const subheading = ticket
    ? `${ticket.areaName ? `${ticket.areaName} · ` : ""}Adisyon #${ticket.number} · ${formatTimeOf(ticket.openedAtUtc)}`
    : "Yeni adisyon — kaydedince açılır";

  function acceptTicket(updated: PosTicketDto) {
    setTicket(updated);
    setSelected(null);
    setDialog(null);
  }

  /** Taslağı kaydeder (yeni masada adisyonu açar). Kaydedilmiş adisyonu döner; hata olursa null. */
  async function save(): Promise<PosTicketDto | null> {
    if (draft.lines.length === 0) return ticket;
    setBusy(true);
    setError(null);
    try {
      const updated = ticket
        ? await posApi.addLines(ticket.id, draft.requestLines)
        : await posApi.openTicket(mode.kind === "new" ? mode.tableId : null, null, draft.requestLines);
      draft.clear();
      setOpenedId(updated.id);
      setTicket(updated);
      return updated;
    } catch (saveError) {
      setError(extractErrorMessage(saveError));
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function saveAndExit() {
    if ((await save()) !== null || draft.lines.length === 0) {
      navigate(basePath);
    }
  }

  async function goToPayment() {
    const saved = await save();
    if (!saved) return;
    setSelected(null);
    setView("pay");
    setMobileTab("menu");
  }

  /** Taslak varsa önce kaydedip sonra diyaloğu açar (işlemler kaydedilmiş adisyon üzerinde çalışır). */
  async function withSaved(open: () => void) {
    const saved = await save();
    if (saved) open();
  }

  async function runOnTicket(action: (t: PosTicketDto) => Promise<PosTicketDto>) {
    if (!ticket) return;
    setBusy(true);
    setError(null);
    try {
      acceptTicket(await action(ticket));
    } catch (actionError) {
      setError(extractErrorMessage(actionError));
    } finally {
      setBusy(false);
    }
  }

  async function printBill() {
    const saved = await save();
    if (!saved) return;
    window.print();
    await runOnTicket((t) => posApi.markBillPrinted(t.id));
  }

  async function closeZeroTicket() {
    await runOnTicket(async (t) => {
      const result = await posApi.close(t.id);
      setClosed({ ticket: result, change: 0 });
      return result;
    });
  }

  function onPaymentChanged(updated: PosTicketDto, change: number) {
    setTicket(updated);
    if (updated.status !== PosTicketStatus.Open) {
      setClosed({ ticket: updated, change });
    }
  }

  if (isLoading) {
    return <div className="pos-fullscreen-message">Adisyon yükleniyor…</div>;
  }

  if (mode.kind === "existing" && !ticket) {
    return (
      <div className="pos-center-card">
        <ErrorMessage message={loaded.error ?? error ?? "Adisyon bulunamadı."} />
        <button type="button" className="ui-button" onClick={() => navigate(basePath)}>
          Masalara dön
        </button>
      </div>
    );
  }

  if (closed) {
    return <ClosedScreen ticket={closed.ticket} change={closed.change} onDone={() => navigate(basePath)} />;
  }

  if (ticket && ticket.status !== PosTicketStatus.Open) {
    return (
      <div className="pos-center-card">
        <h1>Adisyon #{ticket.number} kapanmış</h1>
        <p>Bu adisyon başka bir cihazda ödendi ya da başka bir adisyonla birleştirildi.</p>
        <button
          type="button"
          className="ui-button"
          onClick={() => navigate(ticket.mergedIntoTicketId ? `${basePath}/adisyon/${ticket.mergedIntoTicketId}` : basePath)}
        >
          {ticket.mergedIntoTicketId ? "Birleştirildiği adisyona git" : "Masalara dön"}
        </button>
      </div>
    );
  }

  const hasDraft = draft.lines.length > 0;
  const hasSaved = ticket !== null;
  const canClose = hasSaved && !hasDraft && totals.total === 0;
  const toolsDisabled = (!hasSaved && !hasDraft) || busy;
  const selectedIsActive = selected?.status === PosLineStatus.Active;

  return (
    <div className={`pos-ticket show-${mobileTab}`}>
      <div className="pos-ticket-toolbar">
        <button type="button" className="ui-button ghost" onClick={() => void (hasDraft ? saveAndExit() : navigate(basePath))} disabled={busy}>
          <ArrowLeft size={18} aria-hidden="true" /> {hasDraft ? "Kaydet ve masalara dön" : "Masalar"}
        </button>
        <div className="pos-ticket-tools" role="toolbar" aria-label="Adisyon işlemleri">
          {canManage && (
            <>
          <ToolButton icon={<ArrowRightLeft size={17} />} label="Taşı" disabled={toolsDisabled}
            onClick={() => void withSaved(() => setDialog({ kind: "transfer", mode: "move" }))} />
          <ToolButton icon={<Split size={17} />} label="Böl" disabled={toolsDisabled}
            onClick={() => void withSaved(() => setDialog({ kind: "transfer", mode: "split" }))} />
          <ToolButton icon={<Percent size={17} />} label="İndirim" disabled={toolsDisabled}
            onClick={() => void withSaved(() => setDialog({ kind: "discount" }))} />
            </>
          )}
          <ToolButton icon={<UsersRound size={17} />} label="Kişi / not" disabled={toolsDisabled}
            onClick={() => void withSaved(() => setDialog({ kind: "info" }))} />
          {canManage && <ToolButton icon={<Printer size={17} />} label="Hesap fişi" disabled={toolsDisabled} onClick={() => void printBill()} />}
        </div>
      </div>

      <div className="pos-mobile-tabs" role="tablist" aria-label="Görünüm">
        <button type="button" role="tab" aria-selected={mobileTab === "menu"} className={mobileTab === "menu" ? "active" : ""} onClick={() => setMobileTab("menu")}>
          {view === "pay" ? "Ödeme" : "Ürünler"}
        </button>
        <button type="button" role="tab" aria-selected={mobileTab === "order"} className={mobileTab === "order" ? "active" : ""} onClick={() => setMobileTab("order")}>
          Adisyon · <Money value={totals.paid > 0 ? totals.remaining : totals.total} />
          {hasDraft && <span className="pos-badge">{draft.count}</span>}
        </button>
      </div>

      {error && (
        <div className="pos-ticket-error">
          <ErrorMessage message={error} />
        </div>
      )}

      <PosOrderPanel
        ticket={ticket}
        heading={heading}
        subheading={subheading}
        draft={draft}
        totals={totals}
        selectedLineId={selected?.id ?? null}
        onSelectLine={setSelected}
        onEditDraftNote={(key) => setDialog({ kind: "note", key })}
        readOnly={!canManage}
        lineActions={
          selected && ticket ? (
            selectedIsActive ? (
              <>
                <button type="button" className="ui-button secondary small" onClick={() => setDialog({ kind: "gift", line: selected })}>
                  <Gift size={15} aria-hidden="true" /> İkram
                </button>
                <button type="button" className="ui-button danger-ghost small" onClick={() => setDialog({ kind: "void", line: selected })}>
                  <XCircle size={15} aria-hidden="true" /> İptal
                </button>
              </>
            ) : (
              <button type="button" className="ui-button secondary small" disabled={busy} onClick={() => void runOnTicket((t) => posApi.restoreLine(t.id, selected.id))}>
                <Undo2 size={15} aria-hidden="true" /> {selected.status === PosLineStatus.Gift ? "İkramı geri al" : "İptali geri al"}
              </button>
            )
          ) : null
        }
        footer={
          !canManage ? (
            hasDraft ? (
              <button type="button" className="ui-button pos-pay-button" onClick={() => void save()} disabled={busy}>
                <Save size={20} aria-hidden="true" /> {busy ? "Ekleniyor…" : `Adisyona ekle · ${draft.count} ürün`}
              </button>
            ) : (
              <p className="ui-muted pos-order-hint">Ödeme, iptal, ikram ve indirim kasadan yapılır.</p>
            )
          ) : view === "pay" ? (
            <p className="ui-muted pos-order-hint">Ödeme alınırken kalem eklemek için “Siparişe dön”.</p>
          ) : canClose ? (
            <button type="button" className="ui-button pos-pay-button" onClick={() => void closeZeroTicket()} disabled={busy}>
              <CheckCircle2 size={20} aria-hidden="true" /> Adisyonu kapat
            </button>
          ) : (
            <>
              {hasDraft && (
                <button type="button" className="ui-button secondary" onClick={() => void save()} disabled={busy}>
                  <Save size={18} aria-hidden="true" /> Kaydet
                </button>
              )}
              <button type="button" className="ui-button pos-pay-button" onClick={() => void goToPayment()} disabled={busy || totals.total <= 0}>
                <Wallet size={20} aria-hidden="true" /> Ödeme <Money value={totals.paid > 0 ? totals.remaining : totals.total} />
              </button>
            </>
          )
        }
      />

      <div className="pos-work">
        {view === "pay" && ticket ? (
          <PosPaymentPanel ticket={ticket} onChanged={onPaymentChanged} onBack={() => setView("order")} />
        ) : menu.data ? (
          <PosMenu
            items={menu.data}
            onAdd={(item, size) => {
              draft.add(item, size);
              setSelected(null);
            }}
          />
        ) : menu.error ? (
          <ErrorMessage message={menu.error} />
        ) : (
          <div className="pos-fullscreen-message">Ürünler yükleniyor…</div>
        )}
      </div>

      {ticket && canManage && <PosBillPrint ticket={ticket} totals={totals} businessName={user?.businessName ?? ""} />}

      {dialog?.kind === "void" || dialog?.kind === "gift" ? (
        <LineStatusDialog kind={dialog.kind} ticketId={ticket!.id} line={dialog.line} onClose={() => setDialog(null)} onDone={acceptTicket} />
      ) : null}
      {dialog?.kind === "discount" && ticket && <DiscountDialog ticket={ticket} onClose={() => setDialog(null)} onDone={acceptTicket} />}
      {dialog?.kind === "info" && ticket && <TicketInfoDialog ticket={ticket} onClose={() => setDialog(null)} onDone={acceptTicket} />}
      {dialog?.kind === "note" && (
        <DraftNoteDialog
          title={draft.lines.find((l) => l.key === dialog.key)?.productName ?? ""}
          initial={draft.lines.find((l) => l.key === dialog.key)?.note ?? ""}
          onClose={() => setDialog(null)}
          onSave={(note) => draft.setNote(dialog.key, note)}
        />
      )}
      {dialog?.kind === "transfer" && ticket && (
        <PosTransferDialog
          mode={dialog.mode}
          ticket={ticket}
          onClose={() => setDialog(null)}
          onDone={(result, navigateTo) => {
            setDialog(null);
            if (navigateTo === "target" && result.id !== ticket.id) {
              navigate(`${basePath}/adisyon/${result.id}`);
            } else {
              acceptTicket(result);
            }
          }}
        />
      )}
    </div>
  );
}

function ToolButton({ icon, label, onClick, disabled }: { icon: ReactNode; label: string; onClick: () => void; disabled: boolean }) {
  return (
    <button type="button" className="pos-tool" onClick={onClick} disabled={disabled}>
      <span aria-hidden="true">{icon}</span>
      {label}
    </button>
  );
}

function ClosedScreen({ ticket, change, onDone }: { ticket: PosTicketDto; change: number; onDone: () => void }) {
  return (
    <div className="pos-center-card pos-closed">
      <span className="pos-center-icon success" aria-hidden="true">
        <CheckCircle2 size={34} />
      </span>
      <h1>Adisyon #{ticket.number} kapandı</h1>
      <p>
        {ticket.tableName ?? "Hızlı satış"} · <Money value={ticket.total} />
        {ticket.status === PosTicketStatus.Cancelled && " · satışsız"}
      </p>
      {change > 0 && (
        <div className="pos-change" role="status">
          <span>Para üstü</span>
          <strong>
            <Money value={change} />
          </strong>
        </div>
      )}
      <button type="button" className="ui-button pos-big-button" onClick={onDone} autoFocus>
        Masalara dön
      </button>
    </div>
  );
}
