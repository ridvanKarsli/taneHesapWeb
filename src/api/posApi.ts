import { toQueryParams } from "./crudApi";
import { httpClient } from "./httpClient";
import type { PaymentMethod } from "../types/enums";
import type {
  BulkCreateTablesRequest,
  DiningAreaDto,
  DiningTableDto,
  NewTicketLine,
  PosDaySummaryDto,
  PosDiscountKind,
  PosFloorDto,
  PosMenuItemDto,
  PosSettingsDto,
  PosStatusDto,
  PosTicketDto,
  PosWorkPeriodDto,
  SaveCashierAccountRequest,
  SaveDiningAreaRequest,
  SaveDiningTableRequest,
  SplitItem,
} from "../types/pos";

/** Uç noktalar: backend `PosController` (`/api/pos`) — kasa hesabı ve işletme sahibi. */
const ticketPath = (id: string) => `/api/pos/tickets/${id}`;

async function post<T>(url: string, body?: unknown): Promise<T> {
  return (await httpClient.post<T>(url, body ?? {})).data;
}

async function put<T>(url: string, body: unknown): Promise<T> {
  return (await httpClient.put<T>(url, body)).data;
}

async function get<T>(url: string, params?: Record<string, string>): Promise<T> {
  return (await httpClient.get<T>(url, { params })).data;
}

/**
 * Kasa ekranının istemcisi. Kasa verisi anlık olmalı (birden fazla cihaz aynı masaya bakar), bu yüzden
 * katalog GET'lerindeki 60 sn önbellek (cachedGet) burada kullanılmaz.
 */
export const posApi = {
  getStatus: () => get<PosStatusDto>("/api/pos/status"),
  startDay: () => post<PosWorkPeriodDto>("/api/pos/work-period/start"),
  endDay: () => post<PosWorkPeriodDto>("/api/pos/work-period/end"),
  getDaySummary: (date: string) => get<PosDaySummaryDto>("/api/pos/day-summary", toQueryParams({ date })),
  getFloor: () => get<PosFloorDto>("/api/pos/floor"),
  getMenu: () => get<PosMenuItemDto[]>("/api/pos/menu"),

  getTicket: (id: string) => get<PosTicketDto>(ticketPath(id)),
  openTicket: (tableId: string | null, guestCount: number | null, lines: NewTicketLine[]) =>
    post<PosTicketDto>("/api/pos/tickets", { tableId, guestCount, lines }),
  addLines: (id: string, lines: NewTicketLine[]) => post<PosTicketDto>(`${ticketPath(id)}/lines`, { lines }),
  voidLine: (id: string, lineId: string, quantity: number, reason: string) =>
    post<PosTicketDto>(`${ticketPath(id)}/lines/${lineId}/void`, { quantity, reason }),
  giftLine: (id: string, lineId: string, quantity: number, reason: string) =>
    post<PosTicketDto>(`${ticketPath(id)}/lines/${lineId}/gift`, { quantity, reason }),
  restoreLine: (id: string, lineId: string) => post<PosTicketDto>(`${ticketPath(id)}/lines/${lineId}/restore`),
  setDiscount: (id: string, kind: PosDiscountKind, value: number, reason: string | null) =>
    put<PosTicketDto>(`${ticketPath(id)}/discount`, { kind, value, reason }),
  updateInfo: (id: string, guestCount: number | null, note: string | null) => put<PosTicketDto>(`${ticketPath(id)}/info`, { guestCount, note }),
  markBillPrinted: (id: string) => post<PosTicketDto>(`${ticketPath(id)}/bill-printed`),
  move: (id: string, tableId: string) => post<PosTicketDto>(`${ticketPath(id)}/move`, { tableId }),
  merge: (id: string, targetTicketId: string) => post<PosTicketDto>(`${ticketPath(id)}/merge`, { targetTicketId }),
  split: (id: string, items: SplitItem[], targetTicketId: string | null, targetTableId: string | null) =>
    post<PosTicketDto>(`${ticketPath(id)}/split`, { items, targetTicketId, targetTableId }),
  addPayment: (id: string, method: PaymentMethod, amount: number, sendToTerminal: boolean) =>
    post<PosTicketDto>(`${ticketPath(id)}/payments`, { method, amount, sendToTerminal }),
  removePayment: async (id: string, paymentId: string) => (await httpClient.delete<PosTicketDto>(`${ticketPath(id)}/payments/${paymentId}`)).data,
  close: (id: string) => post<PosTicketDto>(`${ticketPath(id)}/close`),
};

/** Uç noktalar: backend `PosSettingsController` (`/api/pos-settings`) — yalnızca işletme sahibi. */
export const posSettingsApi = {
  get: () => get<PosSettingsDto>("/api/pos-settings"),
  setEnabled: (isEnabled: boolean) => put<PosSettingsDto>("/api/pos-settings/enabled", { isEnabled }),
  saveCashier: (request: SaveCashierAccountRequest) => put<PosSettingsDto>("/api/pos-settings/cashier", request),
  getLayout: () => get<DiningAreaDto[]>("/api/pos-settings/layout"),
  createArea: (request: SaveDiningAreaRequest) => post<DiningAreaDto>("/api/pos-settings/areas", request),
  updateArea: (id: string, request: SaveDiningAreaRequest) => put<DiningAreaDto>(`/api/pos-settings/areas/${id}`, request),
  removeArea: async (id: string) => {
    await httpClient.delete(`/api/pos-settings/areas/${id}`);
  },
  createTable: (request: SaveDiningTableRequest) => post<DiningTableDto>("/api/pos-settings/tables", request),
  bulkCreateTables: (request: BulkCreateTablesRequest) => post<DiningTableDto[]>("/api/pos-settings/tables/bulk", request),
  updateTable: (id: string, request: SaveDiningTableRequest) => put<DiningTableDto>(`/api/pos-settings/tables/${id}`, request),
  removeTable: async (id: string) => {
    await httpClient.delete(`/api/pos-settings/tables/${id}`);
  },
  getHistory: (fromDate: string, toDate: string) => get<PosTicketDto[]>("/api/pos-settings/tickets", toQueryParams({ fromDate, toDate })),
};
