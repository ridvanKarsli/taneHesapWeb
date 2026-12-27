import { createContext, useContext } from "react";

export interface PosWorkspace {
  /** Masa ekranının adresi; adisyondan buraya dönülür. */
  basePath: string;
  /** Ödeme, iptal/ikram, indirim, taşıma ve hesap fişi (kasa). false: yalnızca masaları görür ve ürün ekler. */
  canManage: boolean;
}

/** Aynı masa/adisyon ekranları tam ekran kasada ve paneldeki "Masalar" sayfasında kullanılır; fark burada verilir. */
export const PosWorkspaceContext = createContext<PosWorkspace>({ basePath: "/kasa", canManage: true });

export const usePosWorkspace = (): PosWorkspace => useContext(PosWorkspaceContext);
