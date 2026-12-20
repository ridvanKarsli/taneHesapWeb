import { PosDiscountKind, type PosTicketDto } from "../../types/pos";

export interface PosScreenTotals {
  subtotal: number;
  gift: number;
  discount: number;
  total: number;
  paid: number;
  remaining: number;
}

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/**
 * Ekrandaki tutarlar: kaydedilmiş adisyon + henüz kaydedilmemiş taslak. Kural backend'deki `PosTicketTotals` ile
 * aynıdır (indirim ara toplamdan, yüzde indirim yeni ara toplam üzerinden) — kaydedince sunucu aynı sonucu döner.
 */
export function screenTotals(ticket: PosTicketDto | null, draftTotal: number): PosScreenTotals {
  const subtotal = round2((ticket?.subtotal ?? 0) + draftTotal);
  const kind = ticket?.discountKind ?? PosDiscountKind.None;
  const value = ticket?.discountValue ?? 0;
  const discount =
    kind === PosDiscountKind.Percent
      ? Math.min(subtotal, round2((subtotal * value) / 100))
      : kind === PosDiscountKind.Amount
        ? Math.min(subtotal, round2(value))
        : 0;
  const total = round2(subtotal - discount);
  const paid = ticket?.paid ?? 0;
  return { subtotal, gift: ticket?.giftTotal ?? 0, discount, total, paid, remaining: Math.max(0, round2(total - paid)) };
}
