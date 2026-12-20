import { useCallback, useMemo, useState } from "react";
import type { NewTicketLine, PosMenuItemDto, PosMenuSizeDto } from "../../types/pos";

/** Henüz kaydedilmemiş (adisyona yazılmamış) sipariş kalemi. */
export interface DraftLine {
  key: string;
  dishSizeId: string;
  productName: string;
  sizeName: string;
  unitPrice: number;
  quantity: number;
  note: string | null;
}

let draftSeq = 0;

/**
 * Sipariş taslağı: ürünlere dokundukça kalemler burada birikir, "Kaydet" ile tek istekte adisyona yazılır.
 * Kaydedilmemiş kalem serbestçe artırılır/azaltılır/silinir; kaydedilmiş kalem ise yalnızca gerekçeyle iptal/ikram edilir.
 */
export function usePosDraft() {
  const [lines, setLines] = useState<DraftLine[]>([]);

  const add = useCallback((item: PosMenuItemDto, size: PosMenuSizeDto, quantity = 1) => {
    setLines((current) => {
      const same = current.find((l) => l.dishSizeId === size.id && l.note === null);
      if (same) {
        return current.map((l) => (l === same ? { ...l, quantity: l.quantity + quantity } : l));
      }

      draftSeq += 1;
      return [
        ...current,
        {
          key: `d${draftSeq}`,
          dishSizeId: size.id,
          productName: item.name,
          sizeName: size.name,
          unitPrice: size.salePrice,
          quantity,
          note: null,
        },
      ];
    });
  }, []);

  const changeQuantity = useCallback((key: string, delta: number) => {
    setLines((current) =>
      current.flatMap((l) => {
        if (l.key !== key) return [l];
        const quantity = l.quantity + delta;
        return quantity > 0 ? [{ ...l, quantity: Math.min(quantity, 999) }] : [];
      }),
    );
  }, []);

  const setNote = useCallback((key: string, note: string) => {
    setLines((current) => current.map((l) => (l.key === key ? { ...l, note: note.trim() || null } : l)));
  }, []);

  const remove = useCallback((key: string) => setLines((current) => current.filter((l) => l.key !== key)), []);
  const clear = useCallback(() => setLines([]), []);

  const total = useMemo(() => lines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0), [lines]);
  const count = useMemo(() => lines.reduce((sum, l) => sum + l.quantity, 0), [lines]);
  const requestLines = useMemo<NewTicketLine[]>(
    () => lines.map((l) => ({ dishSizeId: l.dishSizeId, quantity: l.quantity, note: l.note })),
    [lines],
  );

  return { lines, add, changeQuantity, setNote, remove, clear, total, count, requestLines };
}

export type PosDraft = ReturnType<typeof usePosDraft>;
