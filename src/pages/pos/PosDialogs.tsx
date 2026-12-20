import { Gift, Minus, Percent, Plus, XCircle } from "lucide-react";
import { useState, type ReactNode } from "react";
import { extractErrorMessage } from "../../api/apiError";
import { posApi } from "../../api/posApi";
import { ErrorMessage } from "../../components/ui/AsyncState";
import { Modal } from "../../components/ui/Modal";
import { Money } from "../../components/ui/Money";
import { formatMoney } from "../../lib/format";
import { PosDiscountKind, type PosTicketDto, type PosTicketLineDto } from "../../types/pos";
import { DISCOUNT_REASONS, GIFT_REASONS, VOID_REASONS, lineTitle } from "./posText";

/** Diyaloglardaki tek bir sunucu işlemi: meşgul/hata durumu tek yerde. */
function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run<T>(action: () => Promise<T>): Promise<T | null> {
    setBusy(true);
    setError(null);
    try {
      return await action();
    } catch (actionError) {
      setError(extractErrorMessage(actionError));
      return null;
    } finally {
      setBusy(false);
    }
  }

  return { busy, error, setError, run };
}

export function Stepper({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (v: number) => void; label: string }) {
  return (
    <div className="pos-stepper large" role="group" aria-label={label}>
      <button type="button" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label="Azalt">
        <Minus size={18} />
      </button>
      <span>{value}</span>
      <button type="button" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label="Artır">
        <Plus size={18} />
      </button>
    </div>
  );
}

function ReasonPicker({ reasons, value, onChange, placeholder }: { reasons: string[]; value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="pos-reason">
      <div className="pos-chips" role="group" aria-label="Hazır gerekçeler">
        {reasons.map((reason) => (
          <button key={reason} type="button" className={`pos-chip${value === reason ? " active" : ""}`} onClick={() => onChange(reason)}>
            {reason}
          </button>
        ))}
      </div>
      <input className="ui-input" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} maxLength={200} />
    </div>
  );
}

function DialogActions({ children, onClose, busy }: { children: ReactNode; onClose: () => void; busy: boolean }) {
  return (
    <div className="ui-form-actions">
      <button type="button" className="ui-button secondary" onClick={onClose} disabled={busy}>
        Vazgeç
      </button>
      {children}
    </div>
  );
}

// ---------------------------------------------------------------- iptal / ikram

interface LineStatusDialogProps {
  kind: "void" | "gift";
  ticketId: string;
  line: PosTicketLineDto;
  onClose: () => void;
  onDone: (ticket: PosTicketDto) => void;
}

/** Kaydedilmiş kalemin (bir kısmının) iptali ya da ikramı; gerekçe zorunlu ve kayıt altında. */
export function LineStatusDialog({ kind, ticketId, line, onClose, onDone }: LineStatusDialogProps) {
  const [quantity, setQuantity] = useState(line.quantity);
  const [reason, setReason] = useState("");
  const action = useAction();
  const isVoid = kind === "void";

  async function confirm() {
    if (!reason.trim()) {
      action.setError(isVoid ? "İptal nedenini seçin ya da yazın." : "İkram nedenini seçin ya da yazın.");
      return;
    }

    const updated = await action.run(() =>
      isVoid ? posApi.voidLine(ticketId, line.id, quantity, reason.trim()) : posApi.giftLine(ticketId, line.id, quantity, reason.trim()),
    );
    if (updated) onDone(updated);
  }

  return (
    <Modal title={isVoid ? "Kalemi iptal et" : "İkram et"} onClose={onClose}>
      <div className="pos-dialog">
        <p className="pos-dialog-lead">
          <strong>{lineTitle(line)}</strong> · {formatMoney(line.unitPrice)}
        </p>
        <p className="ui-muted">
          {isVoid
            ? "İptal edilen kalem satışa ve stoğa girmez; kim, ne zaman, neden iptal etti kayıt altında kalır."
            : "İkram stoktan düşer ama ciroya girmez; gün sonu raporunda ayrıca görünür."}
        </p>
        {line.quantity > 1 && (
          <div className="pos-dialog-row">
            <span>Adet</span>
            <Stepper value={quantity} min={1} max={line.quantity} onChange={setQuantity} label="Adet" />
            <span className="pos-dialog-amount">
              <Money value={line.unitPrice * quantity} />
            </span>
          </div>
        )}
        <ReasonPicker
          reasons={isVoid ? VOID_REASONS : GIFT_REASONS}
          value={reason}
          onChange={setReason}
          placeholder={isVoid ? "İptal nedeni" : "İkram nedeni"}
        />
        {action.error && <ErrorMessage message={action.error} />}
        <DialogActions onClose={onClose} busy={action.busy}>
          <button type="button" className={`ui-button${isVoid ? " danger" : ""}`} onClick={() => void confirm()} disabled={action.busy}>
            {isVoid ? <XCircle size={16} aria-hidden="true" /> : <Gift size={16} aria-hidden="true" />}
            {isVoid ? `${quantity} adet iptal et` : `${quantity} adet ikram et`}
          </button>
        </DialogActions>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- indirim

const PERCENT_CHIPS = [5, 10, 15, 20, 25, 50];

export function DiscountDialog({ ticket, onClose, onDone }: { ticket: PosTicketDto; onClose: () => void; onDone: (t: PosTicketDto) => void }) {
  const [kind, setKind] = useState<PosDiscountKind>(ticket.discountKind === PosDiscountKind.Amount ? PosDiscountKind.Amount : PosDiscountKind.Percent);
  const [value, setValue] = useState(ticket.discountKind === PosDiscountKind.None ? "" : String(ticket.discountValue).replace(".", ","));
  const [reason, setReason] = useState(ticket.discountReason ?? "");
  const action = useAction();

  const numeric = Number(value.replace(",", "."));
  const preview =
    kind === PosDiscountKind.Percent
      ? Math.min(ticket.subtotal, Math.round(ticket.subtotal * numeric) / 100)
      : Math.min(ticket.subtotal, Number.isFinite(numeric) ? numeric : 0);

  async function apply(nextKind: PosDiscountKind) {
    if (nextKind !== PosDiscountKind.None && !(numeric > 0)) {
      action.setError("İndirim değeri girin.");
      return;
    }

    const updated = await action.run(() =>
      posApi.setDiscount(ticket.id, nextKind, nextKind === PosDiscountKind.None ? 0 : numeric, reason.trim() || null),
    );
    if (updated) onDone(updated);
  }

  return (
    <Modal title="Adisyona indirim" onClose={onClose}>
      <div className="pos-dialog">
        <div className="pos-segment" role="tablist" aria-label="İndirim türü">
          <button type="button" role="tab" aria-selected={kind === PosDiscountKind.Percent} className={kind === PosDiscountKind.Percent ? "active" : ""} onClick={() => setKind(PosDiscountKind.Percent)}>
            <Percent size={15} aria-hidden="true" /> Yüzde
          </button>
          <button type="button" role="tab" aria-selected={kind === PosDiscountKind.Amount} className={kind === PosDiscountKind.Amount ? "active" : ""} onClick={() => setKind(PosDiscountKind.Amount)}>
            ₺ Tutar
          </button>
        </div>
        {kind === PosDiscountKind.Percent && (
          <div className="pos-chips" role="group" aria-label="Hazır yüzdeler">
            {PERCENT_CHIPS.map((p) => (
              <button key={p} type="button" className={`pos-chip${numeric === p ? " active" : ""}`} onClick={() => setValue(String(p))}>
                %{p}
              </button>
            ))}
          </div>
        )}
        <label className="pos-field">
          <span>{kind === PosDiscountKind.Percent ? "Yüzde" : "Tutar (₺)"}</span>
          <input
            className="ui-input"
            inputMode="decimal"
            value={value}
            onChange={(e) => setValue(e.target.value.replace(/[^\d,.]/g, ""))}
            placeholder={kind === PosDiscountKind.Percent ? "örn. 10" : "örn. 50"}
            aria-label={kind === PosDiscountKind.Percent ? "İndirim yüzdesi" : "İndirim tutarı"}
          />
        </label>
        <p className="pos-dialog-row muted">
          <span>Ara toplam</span>
          <Money value={ticket.subtotal} />
          <span>İndirim</span>
          <strong>
            −<Money value={preview > 0 ? preview : 0} />
          </strong>
        </p>
        <ReasonPicker reasons={DISCOUNT_REASONS} value={reason} onChange={setReason} placeholder="Neden (opsiyonel)" />
        {action.error && <ErrorMessage message={action.error} />}
        <DialogActions onClose={onClose} busy={action.busy}>
          {ticket.discountKind !== PosDiscountKind.None && (
            <button type="button" className="ui-button secondary" onClick={() => void apply(PosDiscountKind.None)} disabled={action.busy}>
              İndirimi kaldır
            </button>
          )}
          <button type="button" className="ui-button" onClick={() => void apply(kind)} disabled={action.busy}>
            İndirimi uygula
          </button>
        </DialogActions>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- kişi sayısı ve not

export function TicketInfoDialog({ ticket, onClose, onDone }: { ticket: PosTicketDto; onClose: () => void; onDone: (t: PosTicketDto) => void }) {
  const [guests, setGuests] = useState(ticket.guestCount ?? 0);
  const [note, setNote] = useState(ticket.note ?? "");
  const action = useAction();

  async function save() {
    const updated = await action.run(() => posApi.updateInfo(ticket.id, guests > 0 ? guests : null, note.trim() || null));
    if (updated) onDone(updated);
  }

  return (
    <Modal title="Kişi sayısı ve not" onClose={onClose}>
      <div className="pos-dialog">
        <div className="pos-dialog-row">
          <span>Kişi sayısı</span>
          <Stepper value={guests} min={0} max={99} onChange={setGuests} label="Kişi sayısı" />
        </div>
        <label className="pos-field">
          <span>Adisyon notu</span>
          <textarea className="ui-input" rows={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="örn. Doğum günü masası" />
        </label>
        {action.error && <ErrorMessage message={action.error} />}
        <DialogActions onClose={onClose} busy={action.busy}>
          <button type="button" className="ui-button" onClick={() => void save()} disabled={action.busy}>
            Kaydet
          </button>
        </DialogActions>
      </div>
    </Modal>
  );
}

const NOTE_CHIPS = ["Az", "Bol", "Acısız", "Soğansız", "Paket", "Ayrı tabak"];

/** Kaydedilmemiş kaleme not (mutfak için): "Az pilav", "Soğansız"… */
export function DraftNoteDialog({ title, initial, onClose, onSave }: { title: string; initial: string; onClose: () => void; onSave: (note: string) => void }) {
  const [note, setNote] = useState(initial);
  return (
    <Modal title={`Not — ${title}`} onClose={onClose}>
      <div className="pos-dialog">
        <div className="pos-chips" role="group" aria-label="Hazır notlar">
          {NOTE_CHIPS.map((chip) => (
            <button key={chip} type="button" className="pos-chip" onClick={() => setNote((n) => (n ? `${n}, ${chip.toLocaleLowerCase("tr-TR")}` : chip))}>
              {chip}
            </button>
          ))}
        </div>
        <input className="ui-input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="Not" aria-label="Not" autoFocus />
        <DialogActions onClose={onClose} busy={false}>
          <button
            type="button"
            className="ui-button"
            onClick={() => {
              onSave(note);
              onClose();
            }}
          >
            Kaydet
          </button>
        </DialogActions>
      </div>
    </Modal>
  );
}
