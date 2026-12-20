import { ArrowLeft, Banknote, CreditCard, Delete, Loader2, X } from "lucide-react";
import { useState } from "react";
import { extractErrorMessage } from "../../api/apiError";
import { posApi } from "../../api/posApi";
import { ErrorMessage } from "../../components/ui/AsyncState";
import { Money } from "../../components/ui/Money";
import { formatMoney, formatTimeOf } from "../../lib/format";
import { PaymentMethod } from "../../types/enums";
import type { PosTicketDto } from "../../types/pos";
import { CASH_NOTES } from "./posText";

interface PosPaymentPanelProps {
  ticket: PosTicketDto;
  onChanged: (ticket: PosTicketDto, change: number) => void;
  onBack: () => void;
}

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const KEYS = ["7", "8", "9", "4", "5", "6", "1", "2", "3", "00", "0", ","];

/** Girilen metni (Türkçe ondalık virgül) sayıya çevirir; boşsa null. */
function parseEntry(entry: string): number | null {
  if (!entry) return null;
  const value = Number(entry.replace(",", "."));
  return Number.isFinite(value) ? round2(value) : null;
}

/**
 * Ödeme: tuş takımıyla tutar (boşsa kalanın tamamı), banknot ve "kişi başı böl" kısayolları; nakitte para üstü
 * hesaplanır, kart "POS'a gönder" ile alınır (cihaz entegrasyonu gelene kadar tutar cihaza elle girilir, ödeme onaylı sayılır).
 * Kalan sıfırlanınca adisyon kapanır.
 */
export function PosPaymentPanel({ ticket, onChanged, onBack }: PosPaymentPanelProps) {
  const [entry, setEntry] = useState("");
  const [busy, setBusy] = useState<"cash" | "card" | "remove" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const remaining = ticket.remaining;
  const entered = parseEntry(entry);
  const amount = entered ?? remaining;
  const change = round2(Math.max(0, amount - remaining));

  function press(key: string) {
    setError(null);
    setEntry((current) => {
      if (key === ",") return current.includes(",") ? current : `${current || "0"},`;
      const next = current === "0" ? key : current + key;
      const [, decimals] = next.split(",");
      return decimals && decimals.length > 2 ? current : next.slice(0, 9);
    });
  }

  function addNote(note: number) {
    setError(null);
    setEntry((current) => String(round2((parseEntry(current) ?? 0) + note)).replace(".", ","));
  }

  function splitBy(people: number) {
    setError(null);
    setEntry(String(round2(remaining / people)).replace(".", ","));
  }

  async function pay(method: PaymentMethod) {
    if (amount <= 0) {
      setError("Tutar girin.");
      return;
    }

    if (method === PaymentMethod.Card && amount > remaining) {
      setError(`Kartta tutar kalanı (${formatMoney(remaining)}) aşamaz.`);
      return;
    }

    setBusy(method === PaymentMethod.Cash ? "cash" : "card");
    setError(null);
    try {
      const payAmount = Math.min(amount, remaining);
      const updated = await posApi.addPayment(ticket.id, method, payAmount, method === PaymentMethod.Card);
      setEntry("");
      onChanged(updated, method === PaymentMethod.Cash ? change : 0);
    } catch (payError) {
      setError(extractErrorMessage(payError));
    } finally {
      setBusy(null);
    }
  }

  async function removePayment(paymentId: string) {
    setBusy("remove");
    setError(null);
    try {
      onChanged(await posApi.removePayment(ticket.id, paymentId), 0);
    } catch (removeError) {
      setError(extractErrorMessage(removeError));
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="pos-pay" aria-label="Ödeme">
      <div className="pos-pay-head">
        <button type="button" className="ui-button ghost" onClick={onBack} disabled={busy !== null}>
          <ArrowLeft size={18} aria-hidden="true" /> Siparişe dön
        </button>
        <div className="pos-pay-due">
          <span>Kalan</span>
          <strong>
            <Money value={remaining} />
          </strong>
        </div>
      </div>

      <div className="pos-pay-body">
        <div className="pos-pay-entry">
          <div className={`pos-pay-display${entered === null ? " placeholder" : ""}`} aria-live="polite">
            <span>Alınan</span>
            <strong>{entered === null ? formatMoney(remaining) : `₺${entry}`}</strong>
            {change > 0 && (
              <em>
                Para üstü <Money value={change} />
              </em>
            )}
          </div>

          <div className="pos-keypad">
            {KEYS.map((key) => (
              <button key={key} type="button" onClick={() => press(key)}>
                {key}
              </button>
            ))}
            <button type="button" className="wide" onClick={() => setEntry("")} aria-label="Temizle">
              Tamamı
            </button>
            <button type="button" onClick={() => setEntry((c) => c.slice(0, -1))} aria-label="Sil">
              <Delete size={20} />
            </button>
          </div>
        </div>

        <div className="pos-pay-side">
          <div className="pos-pay-shortcuts" aria-label="Banknotlar">
            {CASH_NOTES.map((note) => (
              <button key={note} type="button" onClick={() => addNote(note)}>
                +{note}
              </button>
            ))}
          </div>
          <div className="pos-pay-shortcuts split" aria-label="Kişi başı böl">
            {[2, 3, 4, 5].map((people) => (
              <button key={people} type="button" onClick={() => splitBy(people)}>
                ÷{people} kişi
              </button>
            ))}
          </div>

          <button type="button" className="pos-pay-method cash" onClick={() => void pay(PaymentMethod.Cash)} disabled={busy !== null}>
            {busy === "cash" ? <Loader2 className="spin" size={22} /> : <Banknote size={22} aria-hidden="true" />}
            <span>
              <strong>Nakit</strong>
              <small>{formatMoney(Math.min(amount, remaining))} kasaya</small>
            </span>
          </button>
          <button type="button" className="pos-pay-method card" onClick={() => void pay(PaymentMethod.Card)} disabled={busy !== null}>
            {busy === "card" ? <Loader2 className="spin" size={22} /> : <CreditCard size={22} aria-hidden="true" />}
            <span>
              <strong>{busy === "card" ? "POS bekleniyor…" : "Kart — POS'a gönder"}</strong>
              <small>{formatMoney(Math.min(amount, remaining))}</small>
            </span>
          </button>

          {error && <ErrorMessage message={error} />}

          {ticket.payments.length > 0 && (
            <ul className="pos-pay-list" aria-label="Alınan ödemeler">
              {ticket.payments.map((payment) => (
                <li key={payment.id}>
                  {payment.method === PaymentMethod.Cash ? <Banknote size={16} aria-hidden="true" /> : <CreditCard size={16} aria-hidden="true" />}
                  <span>
                    {payment.method === PaymentMethod.Cash ? "Nakit" : "Kart"} · {formatTimeOf(payment.createdAtUtc)}
                  </span>
                  <Money value={payment.amount} />
                  <button
                    type="button"
                    className="pos-line-icon"
                    onClick={() => void removePayment(payment.id)}
                    disabled={busy !== null}
                    aria-label="Ödemeyi geri al"
                    title="Ödemeyi geri al"
                  >
                    <X size={15} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
