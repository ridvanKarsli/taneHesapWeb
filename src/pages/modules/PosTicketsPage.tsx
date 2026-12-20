import { Banknote, CreditCard, Gift, Percent, ReceiptText, XCircle } from "lucide-react";
import { useMemo, useState } from "react";
import { posSettingsApi } from "../../api/posApi";
import { AsyncState } from "../../components/ui/AsyncState";
import { DataTable } from "../../components/ui/DataTable";
import { DateFilter } from "../../components/ui/DateFilter";
import { Money } from "../../components/ui/Money";
import { PageHeader } from "../../components/ui/PageHeader";
import { Section } from "../../components/ui/Section";
import { StatGrid, StatTile } from "../../components/ui/StatTile";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { useAsyncData } from "../../hooks/useAsyncData";
import { formatDate, formatMoney, formatTimeOf, todayIso } from "../../lib/format";
import { PaymentMethod } from "../../types/enums";
import { POS_TICKET_STATUS_LABELS, PosDiscountKind, PosLineStatus, PosTicketStatus, type PosTicketDto } from "../../types/pos";
import "./modules.css";

const sumPayments = (ticket: PosTicketDto, method: PaymentMethod) =>
  ticket.payments.filter((p) => p.method === method).reduce((sum, p) => sum + p.amount, 0);

/**
 * Kapanmış adisyonlar (işletme sahibi): tahsilat, indirim, ikram ve iptaller — kim değil "ne, ne zaman, neden"
 * (tek kasa hesabı kullanıldığı için). Satır açılınca kalemler ve ödemeler görünür. bkz. proje raporu 3.17.
 */
export function PosTicketsPage() {
  const [range, setRange] = useState({ from: todayIso(), to: todayIso() });
  const tickets = useAsyncData(() => posSettingsApi.getHistory(range.from, range.to), `${range.from}|${range.to}`);

  const stats = useMemo(() => {
    const rows = tickets.data ?? [];
    const paid = rows.filter((t) => t.status === PosTicketStatus.Paid);
    return {
      count: paid.length,
      cash: paid.reduce((sum, t) => sum + sumPayments(t, PaymentMethod.Cash), 0),
      card: paid.reduce((sum, t) => sum + sumPayments(t, PaymentMethod.Card), 0),
      discount: paid.reduce((sum, t) => sum + t.discountAmount, 0),
      gift: paid.reduce((sum, t) => sum + t.giftTotal, 0),
      voided: rows.flatMap((t) => t.lines).filter((l) => l.status === PosLineStatus.Void).reduce((sum, l) => sum + l.amount, 0),
    };
  }, [tickets.data]);

  const exceptions = useMemo(
    () =>
      (tickets.data ?? [])
        .flatMap((t) => t.lines.filter((l) => l.status !== PosLineStatus.Active).map((line) => ({ ticket: t, line })))
        .sort((a, b) => (b.line.statusChangedAtUtc ?? "").localeCompare(a.line.statusChangedAtUtc ?? "")),
    [tickets.data],
  );

  return (
    <div>
      <PageHeader
        actions={
          <div className="ui-toolbar">
            <DateFilter id="pos-from" label="Başlangıç" value={range.from} onChange={(from) => setRange((r) => ({ ...r, from }))} />
            <DateFilter id="pos-to" label="Bitiş" value={range.to} onChange={(to) => setRange((r) => ({ ...r, to }))} />
          </div>
        }
      />

      <StatGrid>
        <StatTile icon={ReceiptText} iconTone="teal" label="Ödenen adisyon" value={String(stats.count)} />
        <StatTile icon={Banknote} iconTone="green" label="Nakit" value={formatMoney(stats.cash)} />
        <StatTile icon={CreditCard} iconTone="blue" label="Kart" value={formatMoney(stats.card)} />
        <StatTile icon={Percent} iconTone="amber" label="İndirim" value={formatMoney(stats.discount)} />
        <StatTile icon={Gift} iconTone="violet" label="İkram" value={formatMoney(stats.gift)} />
        <StatTile icon={XCircle} iconTone="rose" label="İptal" value={formatMoney(stats.voided)} />
      </StatGrid>

      <Section title="Adisyonlar" icon={ReceiptText}>
        <AsyncState {...tickets} isEmpty={(rows) => rows.length === 0} emptyText="Bu aralıkta kapanmış adisyon yok.">
          {(rows) => (
            <DataTable
              rows={rows}
              rowKey={(t) => t.id}
              columns={[
                { header: "No", render: (t) => <span className="ui-cell-strong">#{t.number}</span> },
                { header: "Gün", render: (t) => formatDate(t.businessDate) },
                { header: "Masa", render: (t) => (t.tableName ? `${t.areaName ? `${t.areaName} · ` : ""}${t.tableName}` : "Hızlı satış") },
                {
                  header: "Saat",
                  render: (t) => `${formatTimeOf(t.openedAtUtc)}${t.closedAtUtc ? `–${formatTimeOf(t.closedAtUtc)}` : ""}`,
                },
                { header: "Toplam", align: "right", render: (t) => <Money value={t.total} /> },
                {
                  header: "Ödeme",
                  render: (t) =>
                    [
                      sumPayments(t, PaymentMethod.Cash) > 0 && `Nakit ${formatMoney(sumPayments(t, PaymentMethod.Cash))}`,
                      sumPayments(t, PaymentMethod.Card) > 0 && `Kart ${formatMoney(sumPayments(t, PaymentMethod.Card))}`,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "—",
                },
                {
                  header: "Durum",
                  render: (t) => (
                    <StatusBadge tone={t.status === PosTicketStatus.Paid ? "success" : "neutral"}>{POS_TICKET_STATUS_LABELS[t.status]}</StatusBadge>
                  ),
                },
              ]}
              renderExpanded={(t) => <TicketDetail ticket={t} />}
            />
          )}
        </AsyncState>
      </Section>

      {exceptions.length > 0 && (
        <Section title={`İptal ve ikramlar · ${exceptions.length}`} icon={XCircle}>
          <DataTable
            rows={exceptions}
            rowKey={({ line }) => line.id}
            columns={[
              { header: "Saat", render: ({ line }) => (line.statusChangedAtUtc ? formatTimeOf(line.statusChangedAtUtc) : "—") },
              { header: "Adisyon", render: ({ ticket }) => `#${ticket.number} · ${ticket.tableName ?? "Hızlı satış"}` },
              { header: "Ürün", render: ({ line }) => `${line.quantity}× ${line.productName} ${line.sizeName}` },
              {
                header: "İşlem",
                render: ({ line }) =>
                  line.status === PosLineStatus.Void ? <StatusBadge tone="danger">İptal</StatusBadge> : <StatusBadge tone="success">İkram</StatusBadge>,
              },
              { header: "Neden", render: ({ line }) => line.statusReason ?? "—" },
              { header: "Tutar", align: "right", render: ({ line }) => <Money value={line.amount} /> },
            ]}
          />
        </Section>
      )}
    </div>
  );
}

function TicketDetail({ ticket }: { ticket: PosTicketDto }) {
  return (
    <div className="pos-history-detail">
      <ul>
        {ticket.lines.map((line) => (
          <li key={line.id} className={line.status === PosLineStatus.Active ? "" : "muted"}>
            <span>
              {line.quantity}× {line.productName} {line.sizeName}
              {line.note && <em> · {line.note}</em>}
              {line.status === PosLineStatus.Void && <strong> · İptal ({line.statusReason})</strong>}
              {line.status === PosLineStatus.Gift && <strong> · İkram ({line.statusReason})</strong>}
            </span>
            <Money value={line.amount} />
          </li>
        ))}
      </ul>
      <p>
        Ara toplam <Money value={ticket.subtotal} />
        {ticket.discountAmount > 0 && (
          <>
            {" · İndirim "}
            {ticket.discountKind === PosDiscountKind.Percent && `%${ticket.discountValue} `}−<Money value={ticket.discountAmount} />
            {ticket.discountReason && ` (${ticket.discountReason})`}
          </>
        )}
        {" · Toplam "}
        <Money value={ticket.total} />
        {ticket.guestCount ? ` · ${ticket.guestCount} kişi` : ""}
      </p>
      {ticket.note && <p>Not: {ticket.note}</p>}
    </div>
  );
}
