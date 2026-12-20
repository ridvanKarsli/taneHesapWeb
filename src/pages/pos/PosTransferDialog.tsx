import { ArrowRightLeft, Combine, Plus, Split } from "lucide-react";
import { useMemo, useState } from "react";
import { extractErrorMessage } from "../../api/apiError";
import { posApi } from "../../api/posApi";
import { AsyncState, ErrorMessage } from "../../components/ui/AsyncState";
import { Modal } from "../../components/ui/Modal";
import { Money } from "../../components/ui/Money";
import { useAsyncData } from "../../hooks/useAsyncData";
import { PosLineStatus, type PosFloorTableDto, type PosTicketDto, type SplitItem } from "../../types/pos";
import { Stepper } from "./PosDialogs";
import { lineTitle } from "./posText";

export type TransferMode = "move" | "split";

interface PosTransferDialogProps {
  mode: TransferMode;
  ticket: PosTicketDto;
  onClose: () => void;
  /** Taşıma: aynı adisyon (yeni masada); birleştirme/bölme: hedef adisyon. */
  onDone: (result: PosTicketDto, navigateTo: "same" | "target") => void;
}

/**
 * Masa taşıma / birleştirme ve adisyon bölme. Bölmede önce kalemler ve adetleri seçilir; sonra hedef: bu masada yeni
 * adisyon, başka bir masa (yeni adisyon) ya da o masadaki bir adisyon. Taşımada dolu masa seçilirse "ayrı adisyon
 * olarak taşı" ya da "birleştir" sorulur.
 */
export function PosTransferDialog({ mode, ticket, onClose, onDone }: PosTransferDialogProps) {
  const floor = useAsyncData(posApi.getFloor);
  const activeLines = useMemo(() => ticket.lines.filter((l) => l.status === PosLineStatus.Active), [ticket]);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [step, setStep] = useState<"items" | "target">(mode === "split" ? "items" : "target");
  const [pickedTable, setPickedTable] = useState<PosFloorTableDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const items: SplitItem[] = Object.entries(quantities)
    .filter(([, q]) => q > 0)
    .map(([lineId, quantity]) => ({ lineId, quantity }));
  const selectedAmount = activeLines.reduce((sum, l) => sum + (quantities[l.id] ?? 0) * l.unitPrice, 0);

  async function run(action: () => Promise<PosTicketDto>, navigateTo: "same" | "target") {
    setBusy(true);
    setError(null);
    try {
      onDone(await action(), navigateTo);
    } catch (actionError) {
      setError(extractErrorMessage(actionError));
      setBusy(false);
    }
  }

  // Hedef seçenekleri
  const toNewTicket = (tableId: string | null) =>
    mode === "split"
      ? run(() => posApi.split(ticket.id, items, null, tableId), "target")
      : run(() => posApi.move(ticket.id, tableId!), "same");
  const toTicket = (targetId: string) =>
    mode === "split" ? run(() => posApi.split(ticket.id, items, targetId, null), "target") : run(() => posApi.merge(ticket.id, targetId), "target");

  function pickTable(table: PosFloorTableDto) {
    const others = table.tickets.filter((t) => t.id !== ticket.id);
    if (others.length === 0) {
      if (mode === "move" && table.id === ticket.tableId) return; // zaten bu masada
      void toNewTicket(table.id);
    } else {
      setPickedTable(table);
    }
  }

  const title = mode === "split" ? "Adisyonu böl" : "Masayı taşı / birleştir";

  return (
    <Modal title={title} onClose={onClose} wide>
      <div className="pos-dialog">
        {step === "items" ? (
          <>
            <p className="ui-muted">Taşınacak kalemleri ve adetlerini seçin. Seçilenler yeni (ya da seçeceğiniz) adisyona geçer; ayrı ödenebilir.</p>
            <ul className="pos-split-list">
              {activeLines.map((line) => (
                <li key={line.id}>
                  <span className="pos-line-title">
                    {lineTitle(line)} <small>{line.quantity} adet</small>
                  </span>
                  <Stepper
                    value={quantities[line.id] ?? 0}
                    min={0}
                    max={line.quantity}
                    onChange={(v) => setQuantities((q) => ({ ...q, [line.id]: v }))}
                    label={`${line.productName} taşınacak adet`}
                  />
                </li>
              ))}
            </ul>
            <div className="pos-dialog-row">
              <button
                type="button"
                className="pos-link-button"
                onClick={() => setQuantities(Object.fromEntries(activeLines.map((l) => [l.id, l.quantity])))}
              >
                Tümünü seç
              </button>
              <span className="pos-dialog-amount">
                Seçilen: <Money value={selectedAmount} />
              </span>
            </div>
            <div className="ui-form-actions">
              <button type="button" className="ui-button secondary" onClick={onClose}>
                Vazgeç
              </button>
              <button type="button" className="ui-button" disabled={items.length === 0} onClick={() => setStep("target")}>
                <Split size={16} aria-hidden="true" /> Nereye?
              </button>
            </div>
          </>
        ) : pickedTable ? (
          <>
            <p className="pos-dialog-lead">
              <strong>{pickedTable.name}</strong> dolu. Ne yapılsın?
            </p>
            <div className="pos-chooser">
              {!(mode === "move" && pickedTable.id === ticket.tableId) && (
                <button type="button" className="pos-chooser-item" disabled={busy} onClick={() => void toNewTicket(pickedTable.id)}>
                  <Plus size={18} aria-hidden="true" />
                  <span>
                    <strong>{mode === "split" ? "Bu masada yeni adisyona" : "Ayrı adisyon olarak taşı"}</strong>
                    <small>Hesaplar ayrı kalır</small>
                  </span>
                </button>
              )}
              {pickedTable.tickets
                .filter((t) => t.id !== ticket.id)
                .map((target) => (
                  <button key={target.id} type="button" className="pos-chooser-item" disabled={busy} onClick={() => void toTicket(target.id)}>
                    <Combine size={18} aria-hidden="true" />
                    <span>
                      <strong>Adisyon #{target.number} ile birleştir</strong>
                      <small>{target.itemCount} ürün</small>
                    </span>
                    <Money value={target.total} />
                  </button>
                ))}
            </div>
            {error && <ErrorMessage message={error} />}
            <div className="ui-form-actions">
              <button type="button" className="ui-button secondary" onClick={() => setPickedTable(null)} disabled={busy}>
                Geri
              </button>
            </div>
          </>
        ) : (
          <>
            {mode === "split" && (
              <div className="pos-chooser">
                <button type="button" className="pos-chooser-item" disabled={busy} onClick={() => void toNewTicket(ticket.tableId)}>
                  <Split size={18} aria-hidden="true" />
                  <span>
                    <strong>{ticket.tableName ? `${ticket.tableName} — yeni adisyon` : "Yeni hızlı satış adisyonu"}</strong>
                    <small>Seçilen kalemler ayrı hesap olur</small>
                  </span>
                  <Money value={selectedAmount} />
                </button>
              </div>
            )}
            <p className="pos-dialog-lead">
              <ArrowRightLeft size={16} aria-hidden="true" /> {mode === "split" ? "ya da başka bir masa seçin" : "Hedef masayı seçin"}
            </p>
            <AsyncState {...floor}>
              {(data) => (
                <div className="pos-transfer-areas">
                  {data.areas.map((area) => (
                    <div key={area.id}>
                      <h3>{area.name}</h3>
                      <div className="pos-table-grid compact">
                        {area.tables.map((table) => {
                          const isCurrent = table.id === ticket.tableId;
                          const busyTable = table.tickets.some((t) => t.id !== ticket.id);
                          return (
                            <button
                              key={table.id}
                              type="button"
                              className={`pos-table ${busyTable ? "busy" : "free"}${isCurrent ? " current" : ""}`}
                              disabled={busy || (mode === "move" && isCurrent && !busyTable)}
                              onClick={() => pickTable(table)}
                            >
                              <span className="pos-table-name">{table.name}</span>
                              <span className="pos-table-meta">{isCurrent ? "Şu an burada" : busyTable ? `${table.tickets.length} adisyon` : "Boş"}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </AsyncState>
            {error && <ErrorMessage message={error} />}
            <div className="ui-form-actions">
              <button type="button" className="ui-button secondary" onClick={mode === "split" ? () => setStep("items") : onClose} disabled={busy}>
                {mode === "split" ? "Geri" : "Vazgeç"}
              </button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
