import { Gift, Minus, NotebookPen, Plus, Undo2, Users, XCircle } from "lucide-react";
import type { ReactNode } from "react";
import { Money } from "../../components/ui/Money";
import { formatTimeOf } from "../../lib/format";
import { PosDiscountKind, PosLineStatus, type PosTicketDto, type PosTicketLineDto } from "../../types/pos";
import type { PosScreenTotals } from "./posTotals";
import type { PosDraft } from "./usePosDraft";

interface PosOrderPanelProps {
  ticket: PosTicketDto | null;
  heading: string;
  subheading: string;
  draft: PosDraft;
  totals: PosScreenTotals;
  selectedLineId: string | null;
  onSelectLine: (line: PosTicketLineDto | null) => void;
  onEditDraftNote: (key: string) => void;
  /** Seçili kalem için işlem düğmeleri (iptal, ikram, taşı, geri al). */
  lineActions?: ReactNode;
  footer: ReactNode;
  readOnly?: boolean;
}

/**
 * Adisyon paneli (fiş görünümü): kaydedilmiş kalemler, altında kaydedilmemiş yeni sipariş, en altta tutarlar.
 * Kaydedilmiş kaleme dokunulunca seçilir ve işlemleri açılır; yeni kalemin adedi doğrudan değiştirilir.
 */
export function PosOrderPanel({
  ticket,
  heading,
  subheading,
  draft,
  totals,
  selectedLineId,
  onSelectLine,
  onEditDraftNote,
  lineActions,
  footer,
  readOnly = false,
}: PosOrderPanelProps) {
  const lines = ticket?.lines ?? [];
  const isEmpty = lines.length === 0 && draft.lines.length === 0;

  return (
    <section className="pos-order" aria-label="Adisyon">
      <header className="pos-order-head">
        <div>
          <h2>{heading}</h2>
          <p>{subheading}</p>
        </div>
        {ticket?.guestCount ? (
          <span className="pos-order-guests" title="Kişi sayısı">
            <Users size={14} aria-hidden="true" /> {ticket.guestCount}
          </span>
        ) : null}
      </header>
      {ticket?.note && <p className="pos-order-note">Not: {ticket.note}</p>}

      <div className="pos-order-lines">
        {isEmpty && <p className="pos-order-empty">Ürünlere dokunarak sipariş ekleyin.</p>}

        {lines.length > 0 && (
          <ul className="pos-lines" aria-label="Kaydedilmiş kalemler">
            {lines.map((line) => (
              <SavedLine
                key={line.id}
                line={line}
                selected={line.id === selectedLineId}
                onSelect={() => !readOnly && onSelectLine(line.id === selectedLineId ? null : line)}
              />
            ))}
          </ul>
        )}
        {selectedLineId && lineActions && <div className="pos-line-actions">{lineActions}</div>}

        {draft.lines.length > 0 && (
          <div className="pos-draft">
            <div className="pos-draft-title">
              <span>Yeni sipariş · kaydedilmedi</span>
              <button type="button" className="pos-link-button" onClick={draft.clear}>
                Vazgeç
              </button>
            </div>
            <ul className="pos-lines">
              {draft.lines.map((line) => (
                <li key={line.key} className="pos-line draft">
                  <div className="pos-stepper" role="group" aria-label={`${line.productName} adedi`}>
                    <button type="button" onClick={() => draft.changeQuantity(line.key, -1)} aria-label="Azalt">
                      <Minus size={15} />
                    </button>
                    <span>{line.quantity}</span>
                    <button type="button" onClick={() => draft.changeQuantity(line.key, 1)} aria-label="Artır">
                      <Plus size={15} />
                    </button>
                  </div>
                  <div className="pos-line-main">
                    <span className="pos-line-title">
                      {line.productName} <small>{line.sizeName}</small>
                    </span>
                    {line.note && <span className="pos-line-note">{line.note}</span>}
                  </div>
                  <button type="button" className="pos-line-icon" onClick={() => onEditDraftNote(line.key)} aria-label="Not ekle">
                    <NotebookPen size={15} />
                  </button>
                  <span className="pos-line-amount">
                    <Money value={line.unitPrice * line.quantity} />
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <dl className="pos-totals">
        <div>
          <dt>Ara toplam</dt>
          <dd>
            <Money value={totals.subtotal} />
          </dd>
        </div>
        {totals.gift > 0 && (
          <div className="muted">
            <dt>İkram</dt>
            <dd>
              <Money value={totals.gift} />
            </dd>
          </div>
        )}
        {totals.discount > 0 && (
          <div className="discount">
            <dt>
              İndirim
              {ticket?.discountKind === PosDiscountKind.Percent && ` %${ticket.discountValue}`}
              {ticket?.discountReason && <small> · {ticket.discountReason}</small>}
            </dt>
            <dd>
              −<Money value={totals.discount} />
            </dd>
          </div>
        )}
        {totals.paid > 0 && (
          <div>
            <dt>Ödenen</dt>
            <dd>
              <Money value={totals.paid} />
            </dd>
          </div>
        )}
        <div className="pos-total-due">
          <dt>{totals.paid > 0 ? "Kalan" : "Toplam"}</dt>
          <dd>
            <Money value={totals.paid > 0 ? totals.remaining : totals.total} />
          </dd>
        </div>
      </dl>

      <div className="pos-order-footer">{footer}</div>
    </section>
  );
}

function SavedLine({ line, selected, onSelect }: { line: PosTicketLineDto; selected: boolean; onSelect: () => void }) {
  const isVoid = line.status === PosLineStatus.Void;
  const isGift = line.status === PosLineStatus.Gift;
  const className = ["pos-line", isVoid ? "void" : "", isGift ? "gift" : "", selected ? "selected" : ""].filter(Boolean).join(" ");

  return (
    <li className={className}>
      <button type="button" className="pos-line-button" onClick={onSelect} aria-pressed={selected}>
        <span className="pos-line-qty">{line.quantity}×</span>
        <span className="pos-line-main">
          <span className="pos-line-title">
            {line.productName} <small>{line.sizeName}</small>
          </span>
          {line.note && <span className="pos-line-note">{line.note}</span>}
          {(isVoid || isGift) && (
            <span className={`pos-line-status ${isVoid ? "void" : "gift"}`}>
              {isVoid ? <XCircle size={12} aria-hidden="true" /> : <Gift size={12} aria-hidden="true" />}
              {isVoid ? "İptal" : "İkram"}
              {line.statusReason && ` · ${line.statusReason}`}
              {line.statusChangedAtUtc && ` · ${formatTimeOf(line.statusChangedAtUtc)}`}
            </span>
          )}
        </span>
        <span className="pos-line-amount">
          <Money value={line.amount} />
        </span>
        {(isVoid || isGift) && selected && <Undo2 size={14} className="pos-line-hint" aria-hidden="true" />}
      </button>
    </li>
  );
}
