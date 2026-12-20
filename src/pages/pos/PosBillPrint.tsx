import { createPortal } from "react-dom";
import { formatDate, formatMoney } from "../../lib/format";
import { PosLineStatus, type PosTicketDto } from "../../types/pos";
import type { PosScreenTotals } from "./posTotals";

interface PosBillPrintProps {
  ticket: PosTicketDto;
  totals: PosScreenTotals;
  businessName: string;
}

/**
 * Hesap fişi (80 mm termal yazıcı genişliği): ekranda görünmez, yalnızca yazdırırken basılır (bkz. pos.css @media print).
 * Mali fiş değildir — yasal fiş ÖKC/POS cihazından çıkar.
 */
export function PosBillPrint({ ticket, totals, businessName }: PosBillPrintProps) {
  const now = new Date();
  const sold = ticket.lines.filter((l) => l.status !== PosLineStatus.Void);

  return createPortal(
    <div className="pos-print" aria-hidden="true">
      <h1>{businessName}</h1>
      <p className="pos-print-meta">
        {ticket.tableName ? `${ticket.areaName ? `${ticket.areaName} · ` : ""}${ticket.tableName}` : "Hızlı satış"} · Adisyon #{ticket.number}
        <br />
        {formatDate(ticket.businessDate)} {now.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}
        {ticket.guestCount ? ` · ${ticket.guestCount} kişi` : ""}
      </p>
      <table>
        <tbody>
          {sold.map((line) => (
            <tr key={line.id}>
              <td className="qty">{line.quantity}</td>
              <td>
                {line.productName} {line.sizeName}
                {line.status === PosLineStatus.Gift && " (ikram)"}
              </td>
              <td className="amount">{line.status === PosLineStatus.Gift ? "0,00" : formatMoney(line.amount).replace("₺", "")}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl>
        <div>
          <dt>Ara toplam</dt>
          <dd>{formatMoney(totals.subtotal)}</dd>
        </div>
        {totals.discount > 0 && (
          <div>
            <dt>İndirim</dt>
            <dd>−{formatMoney(totals.discount)}</dd>
          </div>
        )}
        <div className="grand">
          <dt>TOPLAM</dt>
          <dd>{formatMoney(totals.total)}</dd>
        </div>
        {totals.paid > 0 && (
          <>
            <div>
              <dt>Ödenen</dt>
              <dd>{formatMoney(totals.paid)}</dd>
            </div>
            <div>
              <dt>Kalan</dt>
              <dd>{formatMoney(totals.remaining)}</dd>
            </div>
          </>
        )}
      </dl>
      <p className="pos-print-foot">Bilgi fişidir, mali değeri yoktur. Afiyet olsun!</p>
    </div>,
    document.body,
  );
}
