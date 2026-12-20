import { MoonStar } from "lucide-react";
import { useState } from "react";
import { extractErrorMessage } from "../../api/apiError";
import { posApi } from "../../api/posApi";
import { AsyncState, ErrorMessage } from "../../components/ui/AsyncState";
import { Modal } from "../../components/ui/Modal";
import { Money } from "../../components/ui/Money";
import { useAsyncData } from "../../hooks/useAsyncData";
import { formatDate } from "../../lib/format";
import type { PosWorkPeriodDto } from "../../types/pos";

interface PosEndOfDayDialogProps {
  period: PosWorkPeriodDto;
  onClose: () => void;
  onEnded: () => Promise<void>;
}

/** Gün sonu: günün kasa özeti; açık adisyon varsa gün kapatılamaz. */
export function PosEndOfDayDialog({ period, onClose, onEnded }: PosEndOfDayDialogProps) {
  const summary = useAsyncData(() => posApi.getDaySummary(period.businessDate), period.businessDate);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function end() {
    setIsBusy(true);
    setError(null);
    try {
      await posApi.endDay();
      await onEnded();
    } catch (endError) {
      setError(extractErrorMessage(endError));
      setIsBusy(false);
    }
  }

  return (
    <Modal title={`Gün sonu — ${formatDate(period.businessDate)}`} onClose={onClose}>
      <AsyncState {...summary}>
        {(s) => (
          <div className="pos-eod">
            <div className="pos-eod-total">
              <span>Günün tahsilatı</span>
              <strong>
                <Money value={s.total} />
              </strong>
              <small>{s.closedTicketCount} adisyon{s.guestCount > 0 ? ` · ${s.guestCount} kişi` : ""}</small>
            </div>
            <dl className="pos-eod-grid">
              <div>
                <dt>Nakit</dt>
                <dd>
                  <Money value={s.cash} />
                </dd>
              </div>
              <div>
                <dt>Kart</dt>
                <dd>
                  <Money value={s.card} />
                </dd>
              </div>
              <div>
                <dt>İndirim</dt>
                <dd>
                  <Money value={s.discountTotal} />
                </dd>
              </div>
              <div>
                <dt>İkram</dt>
                <dd>
                  <Money value={s.giftTotal} />
                </dd>
              </div>
              <div>
                <dt>İptal</dt>
                <dd>
                  <Money value={s.voidTotal} />
                </dd>
              </div>
            </dl>
            {s.openTicketCount > 0 ? (
              <p className="pos-eod-warning" role="alert">
                {s.openTicketCount} açık adisyon var (<Money value={s.openTicketTotal} />). Günü kapatmak için önce hepsini ödeyin ya da kapatın.
              </p>
            ) : (
              <p className="ui-muted">
                Satışlar, stok düşümü ve kasa/banka kayıtları her adisyon kapandığında işlendi. Kasadaki gerçek nakdi panelde Gün Sonu → Gelir
                doğrulama'dan girebilirsiniz.
              </p>
            )}
            {error && <ErrorMessage message={error} />}
            <div className="ui-form-actions">
              <button type="button" className="ui-button secondary" onClick={onClose} disabled={isBusy}>
                Vazgeç
              </button>
              <button type="button" className="ui-button" onClick={() => void end()} disabled={isBusy || s.openTicketCount > 0}>
                <MoonStar size={16} aria-hidden="true" />
                {isBusy ? "Kapatılıyor…" : "Günü kapat"}
              </button>
            </div>
          </div>
        )}
      </AsyncState>
    </Modal>
  );
}
