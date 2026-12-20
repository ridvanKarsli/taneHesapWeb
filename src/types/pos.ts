import type { PaymentMethod } from "./enums";

/**
 * Kasa (adisyon) modülü — backend `TaneHesap.Application.Pos.PosDtos` ve `Domain.Enums` ile birebir eşleşir.
 * bkz. proje raporu 3.17.
 */

export const PosTicketStatus = { Open: 0, Paid: 1, Merged: 2, Cancelled: 3 } as const;
export type PosTicketStatus = (typeof PosTicketStatus)[keyof typeof PosTicketStatus];
export const POS_TICKET_STATUS_LABELS: Record<PosTicketStatus, string> = {
  [PosTicketStatus.Open]: "Açık",
  [PosTicketStatus.Paid]: "Ödendi",
  [PosTicketStatus.Merged]: "Birleştirildi",
  [PosTicketStatus.Cancelled]: "Satışsız kapandı",
};

export const PosLineStatus = { Active: 0, Void: 1, Gift: 2 } as const;
export type PosLineStatus = (typeof PosLineStatus)[keyof typeof PosLineStatus];

export const PosDiscountKind = { None: 0, Percent: 1, Amount: 2 } as const;
export type PosDiscountKind = (typeof PosDiscountKind)[keyof typeof PosDiscountKind];

// ---------- Yönetim ----------

export interface PosCashierAccountDto {
  userId: string;
  username: string;
  isActive: boolean;
}

export interface PosSettingsDto {
  isEnabled: boolean;
  cashierAccount: PosCashierAccountDto | null;
}

export interface SaveCashierAccountRequest {
  username: string;
  password: string | null;
  isActive: boolean;
}

export interface DiningTableDto {
  id: string;
  areaId: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
}

export interface DiningAreaDto {
  id: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
  tables: DiningTableDto[];
}

export interface SaveDiningAreaRequest {
  name: string;
  sortOrder: number;
  isActive: boolean;
}

export interface SaveDiningTableRequest {
  areaId: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
}

export interface BulkCreateTablesRequest {
  areaId: string;
  prefix: string;
  from: number;
  to: number;
}

// ---------- Gün başı / gün sonu ----------

export interface PosWorkPeriodDto {
  id: string;
  businessDate: string;
  startedAtUtc: string;
  endedAtUtc: string | null;
}

export interface PosStatusDto {
  isEnabled: boolean;
  currentPeriod: PosWorkPeriodDto | null;
  today: string;
}

export interface PosDaySummaryDto {
  date: string;
  isPeriodOpen: boolean;
  openTicketCount: number;
  openTicketTotal: number;
  closedTicketCount: number;
  cash: number;
  card: number;
  total: number;
  discountTotal: number;
  giftTotal: number;
  voidTotal: number;
  guestCount: number;
}

// ---------- Masa ekranı ve menü ----------

export interface PosTicketSummaryDto {
  id: string;
  number: number;
  tableId: string | null;
  total: number;
  remaining: number;
  itemCount: number;
  openedAtUtc: string;
  billPrinted: boolean;
  guestCount: number | null;
}

export interface PosFloorTableDto {
  id: string;
  name: string;
  tickets: PosTicketSummaryDto[];
}

export interface PosFloorAreaDto {
  id: string;
  name: string;
  tables: PosFloorTableDto[];
}

export interface PosFloorDto {
  currentPeriod: PosWorkPeriodDto | null;
  areas: PosFloorAreaDto[];
  quickTickets: PosTicketSummaryDto[];
}

export interface PosMenuSizeDto {
  id: string;
  name: string;
  salePrice: number;
}

export interface PosMenuItemDto {
  dishId: string;
  name: string;
  category: string;
  sizes: PosMenuSizeDto[];
}

// ---------- Adisyon ----------

export interface PosTicketLineDto {
  id: string;
  dishSizeId: string;
  productName: string;
  sizeName: string;
  unitPrice: number;
  quantity: number;
  amount: number;
  note: string | null;
  status: PosLineStatus;
  statusReason: string | null;
  createdAtUtc: string;
  statusChangedAtUtc: string | null;
}

export interface PosTicketPaymentDto {
  id: string;
  method: PaymentMethod;
  amount: number;
  terminalReference: string | null;
  createdAtUtc: string;
}

export interface PosTicketDto {
  id: string;
  number: number;
  status: PosTicketStatus;
  tableId: string | null;
  tableName: string | null;
  areaName: string | null;
  guestCount: number | null;
  note: string | null;
  discountKind: PosDiscountKind;
  discountValue: number;
  discountReason: string | null;
  subtotal: number;
  giftTotal: number;
  discountAmount: number;
  total: number;
  paid: number;
  remaining: number;
  businessDate: string;
  openedAtUtc: string;
  closedAtUtc: string | null;
  billPrintedAtUtc: string | null;
  mergedIntoTicketId: string | null;
  lines: PosTicketLineDto[];
  payments: PosTicketPaymentDto[];
}

export interface NewTicketLine {
  dishSizeId: string;
  quantity: number;
  note: string | null;
}

export interface SplitItem {
  lineId: string;
  quantity: number;
}
