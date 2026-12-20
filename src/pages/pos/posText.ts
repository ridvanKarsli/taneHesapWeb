import type { PosTicketLineDto } from "../../types/pos";

/** "Masa açılalı" süresi: 5 dk, 1 sa 20 dk. */
export function elapsedSince(isoUtc: string, now: number = Date.now()): string {
  const minutes = Math.max(0, Math.floor((now - new Date(isoUtc).getTime()) / 60_000));
  if (minutes < 60) {
    return `${minutes} dk`;
  }

  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} sa` : `${hours} sa ${rest} dk`;
}

/** Ürün adı + boy; tek boylu ürünlerde boy adı "Porsiyon/Standart" gibi tekrar ediyorsa yine yazılır (fişte netlik). */
export function lineTitle(line: Pick<PosTicketLineDto, "productName" | "sizeName">): string {
  return `${line.productName} · ${line.sizeName}`;
}

/** Hızlı seçilen iptal/ikram gerekçeleri — serbest yazı da girilebilir. */
export const VOID_REASONS = ["Yanlış sipariş", "Müşteri vazgeçti", "Ürün bitti", "Geç geldi"];
export const GIFT_REASONS = ["Müdavim", "Gecikme telafisi", "Personel", "Doğum günü"];
export const DISCOUNT_REASONS = ["Öğrenci", "Personel", "Müdavim", "Kampanya"];

/** Nakitte hızlı tutar düğmeleri (banknotlar). */
export const CASH_NOTES = [50, 100, 200, 500, 1000];
