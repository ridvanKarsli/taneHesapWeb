import { Plus, ReceiptText, Users, Zap } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { posApi } from "../../api/posApi";
import { useAuth } from "../../auth/useAuth";
import { ErrorMessage } from "../../components/ui/AsyncState";
import { Modal } from "../../components/ui/Modal";
import { Money } from "../../components/ui/Money";
import { useAsyncData } from "../../hooks/useAsyncData";
import { UserRole } from "../../types/auth";
import type { PosFloorTableDto, PosTicketSummaryDto } from "../../types/pos";
import { elapsedSince } from "./posText";

const QUICK = "quick";
const POLL_MS = 5_000;
const AREA_KEY = "taneHesap.pos.area";

function readStoredArea(): string | null {
  try {
    return window.localStorage.getItem(AREA_KEY);
  } catch {
    return null;
  }
}

function storeArea(id: string) {
  try {
    window.localStorage.setItem(AREA_KEY, id);
  } catch {
    // tarayıcı depolamaya izin vermiyorsa sadece hatırlanmaz
  }
}

type TableState = "free" | "busy" | "bill" | "partial";

function stateOf(tickets: PosTicketSummaryDto[]): TableState {
  if (tickets.length === 0) return "free";
  if (tickets.some((t) => t.billPrinted)) return "bill";
  if (tickets.some((t) => t.remaining < t.total)) return "partial";
  return "busy";
}

const STATE_LABELS: Record<TableState, string> = {
  free: "Boş",
  busy: "Dolu",
  partial: "Kısmen ödendi",
  bill: "Hesap istendi",
};

/** Masa ekranı: bölüm sekmeleri, durum renkli masa kutuları, hızlı satış. Diğer cihazlardaki değişiklikler için 5 sn'de bir yenilenir. */
export function PosFloorScreen({ onPeriodLost }: { onPeriodLost: () => Promise<void> }) {
  const floor = useAsyncData(posApi.getFloor);
  const navigate = useNavigate();
  const { user } = useAuth();
  const [areaId, setAreaId] = useState<string | null>(readStoredArea);
  const [chooser, setChooser] = useState<PosFloorTableDto | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const reload = floor.reload;
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
      if (document.visibilityState === "visible") {
        void reload();
      }
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [reload]);

  const data = floor.data;
  useEffect(() => {
    if (data && data.currentPeriod === null) {
      void onPeriodLost(); // gün başka bir cihazdan kapatıldı
    }
  }, [data, onPeriodLost]);

  const areas = useMemo(() => data?.areas ?? [], [data]);
  const activeArea = areaId === QUICK ? null : (areas.find((a) => a.id === areaId) ?? areas[0] ?? null);
  const showQuick = areaId === QUICK || (areas.length === 0 && data !== null);

  const stats = useMemo(() => {
    const tables = areas.flatMap((a) => a.tables);
    const tickets = [...tables.flatMap((t) => t.tickets), ...(data?.quickTickets ?? [])];
    return {
      busy: tables.filter((t) => t.tickets.length > 0).length,
      tables: tables.length,
      openTotal: tickets.reduce((sum, t) => sum + t.total, 0),
      openCount: tickets.length,
    };
  }, [areas, data]);

  function selectArea(id: string) {
    setAreaId(id);
    storeArea(id);
  }

  function openTable(table: PosFloorTableDto) {
    if (table.tickets.length === 0) {
      navigate(`masa/${table.id}`);
    } else if (table.tickets.length === 1) {
      navigate(`adisyon/${table.tickets[0].id}`);
    } else {
      setChooser(table);
    }
  }

  if (!data) {
    return floor.error ? <ErrorMessage message={floor.error} /> : <div className="pos-fullscreen-message">Masalar yükleniyor…</div>;
  }

  return (
    <div className="pos-floor">
      <div className="pos-floor-toolbar">
        <div className="pos-area-tabs" role="tablist" aria-label="Bölümler">
          {areas.map((area) => {
            const busy = area.tables.filter((t) => t.tickets.length > 0).length;
            const selected = !showQuick && activeArea?.id === area.id;
            return (
              <button
                key={area.id}
                type="button"
                role="tab"
                aria-selected={selected}
                className={`pos-area-tab${selected ? " active" : ""}`}
                onClick={() => selectArea(area.id)}
              >
                {area.name}
                <span className="pos-area-count">
                  {busy}/{area.tables.length}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            role="tab"
            aria-selected={showQuick}
            className={`pos-area-tab${showQuick ? " active" : ""}`}
            onClick={() => selectArea(QUICK)}
          >
            <Zap size={15} aria-hidden="true" /> Hızlı satış
            {data.quickTickets.length > 0 && <span className="pos-area-count">{data.quickTickets.length}</span>}
          </button>
        </div>
        <div className="pos-floor-stats" aria-live="polite">
          <span>
            <strong>{stats.busy}</strong>/{stats.tables} masa dolu
          </span>
          <span>
            Açık adisyon <strong>{stats.openCount}</strong> · <Money value={stats.openTotal} />
          </span>
        </div>
        <button type="button" className="ui-button pos-quick-button" onClick={() => navigate("hizli")}>
          <Plus size={17} aria-hidden="true" /> Hızlı satış
        </button>
      </div>

      {floor.error && <ErrorMessage message={`Bağlantı sorunu: ${floor.error}`} />}

      {areas.length === 0 && <NoTablesNotice isAdmin={user?.role === UserRole.Admin} />}

      {showQuick ? (
        <div className="pos-table-grid">
          <button type="button" className="pos-table new" onClick={() => navigate("hizli")}>
            <Plus size={26} aria-hidden="true" />
            <span className="pos-table-name">Yeni satış</span>
            <span className="pos-table-meta">Masasız, tezgâhtan</span>
          </button>
          {data.quickTickets.map((ticket) => (
            <button key={ticket.id} type="button" className={`pos-table ${stateOf([ticket])}`} onClick={() => navigate(`adisyon/${ticket.id}`)}>
              <span className="pos-table-name">#{ticket.number}</span>
              <TicketFacts tickets={[ticket]} now={now} />
            </button>
          ))}
        </div>
      ) : activeArea ? (
        activeArea.tables.length === 0 ? (
          <EmptyArea isAdmin={user?.role === UserRole.Admin} />
        ) : (
          <div className="pos-table-grid">
            {activeArea.tables.map((table) => {
              const state = stateOf(table.tickets);
              return (
                <button
                  key={table.id}
                  type="button"
                  className={`pos-table ${state}`}
                  onClick={() => openTable(table)}
                  aria-label={`${table.name}, ${STATE_LABELS[state]}`}
                >
                  <span className="pos-table-name">{table.name}</span>
                  {table.tickets.length === 0 ? <span className="pos-table-meta">Boş</span> : <TicketFacts tickets={table.tickets} now={now} />}
                </button>
              );
            })}
          </div>
        )
      ) : (
        <EmptyArea isAdmin={user?.role === UserRole.Admin} />
      )}

      <ul className="pos-legend" aria-label="Masa durumları">
        {(Object.keys(STATE_LABELS) as TableState[]).map((state) => (
          <li key={state}>
            <span className={`pos-legend-dot ${state}`} aria-hidden="true" />
            {STATE_LABELS[state]}
          </li>
        ))}
      </ul>

      {chooser && (
        <Modal title={`${chooser.name} — adisyonlar`} onClose={() => setChooser(null)}>
          <div className="pos-chooser">
            {chooser.tickets.map((ticket) => (
              <button key={ticket.id} type="button" className="pos-chooser-item" onClick={() => navigate(`adisyon/${ticket.id}`)}>
                <ReceiptText size={18} aria-hidden="true" />
                <span>
                  <strong>Adisyon #{ticket.number}</strong>
                  <small>
                    {ticket.itemCount} ürün · {elapsedSince(ticket.openedAtUtc, now)}
                  </small>
                </span>
                <Money value={ticket.total} />
              </button>
            ))}
            <button type="button" className="pos-chooser-item new" onClick={() => navigate(`masa/${chooser.id}`)}>
              <Plus size={18} aria-hidden="true" />
              <span>
                <strong>Yeni adisyon</strong>
                <small>Aynı masada ayrı hesap</small>
              </span>
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function TicketFacts({ tickets, now }: { tickets: PosTicketSummaryDto[]; now: number }) {
  const total = tickets.reduce((sum, t) => sum + t.total, 0);
  const remaining = tickets.reduce((sum, t) => sum + t.remaining, 0);
  const oldest = tickets.reduce((a, b) => (a.openedAtUtc < b.openedAtUtc ? a : b));
  const guests = tickets.reduce((sum, t) => sum + (t.guestCount ?? 0), 0);

  return (
    <>
      <span className="pos-table-total">
        <Money value={total} />
      </span>
      {remaining < total && (
        <span className="pos-table-remaining">
          Kalan <Money value={remaining} />
        </span>
      )}
      <span className="pos-table-meta">
        {elapsedSince(oldest.openedAtUtc, now)}
        {guests > 0 && (
          <>
            {" · "}
            <Users size={12} aria-hidden="true" /> {guests}
          </>
        )}
        {tickets.length > 1 && ` · ${tickets.length} adisyon`}
      </span>
    </>
  );
}

function EmptyArea({ isAdmin }: { isAdmin: boolean }) {
  return (
    <div className="pos-empty">
      <p>Bu bölümde masa yok.</p>
      {isAdmin ? (
        <Link to="/kasa-yonetimi/ayarlar" className="ui-button secondary">
          Masaları tanımla
        </Link>
      ) : (
        <p className="ui-muted">Masalar işletme sahibinin Kasa ayarlarından eklenir. Bu arada Hızlı satış kullanılabilir.</p>
      )}
    </div>
  );
}

/** Hiç bölüm/masa tanımlanmamışsa: masaların nereden ekleneceğini söyler (hızlı satış bu arada kullanılabilir). */
function NoTablesNotice({ isAdmin }: { isAdmin: boolean }) {
  return (
    <div className="pos-notice" role="note">
      <div>
        <strong>Henüz masa tanımlanmadı.</strong>
        <p>
          {isAdmin
            ? "Masaları Kasa Ayarları'ndan ekleyin: önce bir bölüm (örn. Salon), sonra “Toplu masa” ile Masa 1–20. Bu arada hızlı satış yapabilirsiniz."
            : "Masalar işletme sahibinin panelinden eklenir: Kasa → Kasa Ayarları → Salon ve masalar. Bu arada hızlı satış yapabilirsiniz."}
        </p>
      </div>
      {isAdmin && (
        <Link to="/kasa-yonetimi/ayarlar" className="ui-button small">
          Masaları ekle
        </Link>
      )}
    </div>
  );
}
