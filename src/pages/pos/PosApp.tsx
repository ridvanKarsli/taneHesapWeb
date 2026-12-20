import { CalendarCheck2, LayoutDashboard, LockKeyhole, LogOut, Moon, Sun, Wheat } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, Navigate, Route, Routes, useParams } from "react-router-dom";
import { extractErrorMessage } from "../../api/apiError";
import { posApi } from "../../api/posApi";
import { useAuth } from "../../auth/useAuth";
import { ErrorMessage } from "../../components/ui/AsyncState";
import { useAsyncData } from "../../hooks/useAsyncData";
import { formatDate } from "../../lib/format";
import { useTheme } from "../../theme/useTheme";
import { UserRole } from "../../types/auth";
import type { PosWorkPeriodDto } from "../../types/pos";
import { PosEndOfDayDialog } from "./PosEndOfDayDialog";
import { PosFloorScreen } from "./PosFloorScreen";
import { PosTicketScreen } from "./PosTicketScreen";
import "./pos.css";

/**
 * Tam ekran kasa (/kasa). Kasa hesabı yalnızca burayı görür; işletme sahibi de panelden açabilir.
 * Akış: gün başlat → masalar → adisyon (sipariş, iptal/ikram/indirim, taşıma/bölme) → ödeme → gün sonu.
 * bkz. proje raporu 3.17.
 */
export function PosApp() {
  const status = useAsyncData(posApi.getStatus);

  if (status.isLoading && !status.data) {
    return <div className="pos-fullscreen-message">Kasa açılıyor…</div>;
  }

  if (status.error || !status.data) {
    return (
      <div className="pos-fullscreen-message">
        <ErrorMessage message={status.error ?? "Kasa açılamadı."} />
        <button type="button" className="ui-button" onClick={() => void status.reload()}>
          Tekrar dene
        </button>
      </div>
    );
  }

  const period = status.data.currentPeriod;

  return (
    <div className="pos-app">
      <PosTopBar period={period} onDayEnded={status.reload} />
      <main className="pos-main">
        {!status.data.isEnabled ? (
          <PosClosedModule />
        ) : !period ? (
          <PosStartDay today={status.data.today} onStarted={status.reload} />
        ) : (
          <Routes>
            <Route index element={<PosFloorScreen onPeriodLost={status.reload} />} />
            <Route path="masa/:tableId" element={<NewTicketRoute />} />
            <Route path="hizli" element={<PosTicketScreen key="quick" mode={{ kind: "new", tableId: null }} />} />
            <Route path="adisyon/:ticketId" element={<ExistingTicketRoute />} />
            <Route path="*" element={<Navigate to="/kasa" replace />} />
          </Routes>
        )}
      </main>
    </div>
  );
}

function NewTicketRoute() {
  const { tableId } = useParams();
  return <PosTicketScreen key={`new-${tableId}`} mode={{ kind: "new", tableId: tableId ?? null }} />;
}

function ExistingTicketRoute() {
  const { ticketId } = useParams();
  return ticketId ? <PosTicketScreen key={ticketId} mode={{ kind: "existing", ticketId }} /> : <Navigate to="/kasa" replace />;
}

function useClock(): string {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  return now.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
}

function PosTopBar({ period, onDayEnded }: { period: PosWorkPeriodDto | null; onDayEnded: () => Promise<void> }) {
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const clock = useClock();
  const [isEnding, setIsEnding] = useState(false);

  return (
    <header className="pos-topbar">
      <Link to="/kasa" className="pos-brand" aria-label="Masalar">
        <span className="pos-brand-mark" aria-hidden="true">
          <Wheat size={18} />
        </span>
        <span className="pos-brand-text">
          <strong>{user?.businessName ?? "Kasa"}</strong>
          <span>Kasa</span>
        </span>
      </Link>

      <div className="pos-topbar-center">
        {period ? (
          <span className="pos-day-pill open">
            <CalendarCheck2 size={15} aria-hidden="true" /> Gün açık · {formatDate(period.businessDate)}
          </span>
        ) : (
          <span className="pos-day-pill">Gün kapalı</span>
        )}
      </div>

      <div className="pos-topbar-actions">
        <span className="pos-clock" aria-label="Saat">
          {clock}
        </span>
        {period && (
          <button type="button" className="pos-top-button" onClick={() => setIsEnding(true)}>
            Gün sonu
          </button>
        )}
        <button type="button" className="pos-icon-button" onClick={toggle} aria-label={theme === "dark" ? "Açık tema" : "Koyu tema"}>
          {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        {user?.role === UserRole.Admin && (
          <Link to="/" className="pos-icon-button" aria-label="Yönetim paneline dön" title="Yönetim paneline dön">
            <LayoutDashboard size={18} />
          </Link>
        )}
        <button type="button" className="pos-icon-button" onClick={() => void logout()} aria-label="Kasadan çık" title="Kasadan çık">
          <LogOut size={18} />
        </button>
      </div>

      {isEnding && period && (
        <PosEndOfDayDialog
          period={period}
          onClose={() => setIsEnding(false)}
          onEnded={async () => {
            setIsEnding(false);
            await onDayEnded();
          }}
        />
      )}
    </header>
  );
}

function PosStartDay({ today, onStarted }: { today: string; onStarted: () => Promise<void> }) {
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setIsBusy(true);
    setError(null);
    try {
      await posApi.startDay();
      await onStarted();
    } catch (startError) {
      setError(extractErrorMessage(startError));
      setIsBusy(false);
    }
  }

  return (
    <div className="pos-center-card">
      <span className="pos-center-icon" aria-hidden="true">
        <CalendarCheck2 size={30} />
      </span>
      <h1>Gün başlatılmadı</h1>
      <p>
        {formatDate(today)} için satışa başlamak üzere günü açın. Gün içinde kapanan her adisyon bu güne yazılır; gece yarısından sonra
        kapananlar da.
      </p>
      {error && <ErrorMessage message={error} />}
      <button type="button" className="ui-button pos-big-button" onClick={() => void start()} disabled={isBusy}>
        {isBusy ? "Başlatılıyor…" : "Günü başlat"}
      </button>
    </div>
  );
}

function PosClosedModule() {
  const { user } = useAuth();
  return (
    <div className="pos-center-card">
      <span className="pos-center-icon muted" aria-hidden="true">
        <LockKeyhole size={30} />
      </span>
      <h1>Kasa modülü kapalı</h1>
      <p>
        {user?.role === UserRole.Admin
          ? "Kasa ayarlarından modülü açın; masaları ve kasa hesabını da oradan tanımlarsınız."
          : "İşletme sahibi kasa modülünü açtığında satışa başlayabilirsiniz."}
      </p>
      {user?.role === UserRole.Admin && (
        <Link to="/kasa-yonetimi/ayarlar" className="ui-button">
          Kasa ayarlarına git
        </Link>
      )}
    </div>
  );
}
