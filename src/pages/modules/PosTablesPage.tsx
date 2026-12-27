import { Monitor, Settings } from "lucide-react";
import { useEffect } from "react";
import { Link } from "react-router-dom";
import { posApi } from "../../api/posApi";
import { useAuth } from "../../auth/useAuth";
import { AsyncState } from "../../components/ui/AsyncState";
import { PageHeader } from "../../components/ui/PageHeader";
import { Section } from "../../components/ui/Section";
import { useAsyncData } from "../../hooks/useAsyncData";
import { UserRole } from "../../types/auth";
import { PosRoutes } from "../pos/PosRoutes";
import { PosWorkspaceContext, type PosWorkspace } from "../pos/posWorkspace";
import "../pos/pos.css";

const STATUS_POLL_MS = 10_000;
const WORKSPACE: PosWorkspace = { basePath: "/kasa-yonetimi/masalar", canManage: false };

/**
 * Paneldeki "Masalar" (çalışan ve işletme sahibi): kasanın masa durumu ve adisyona ürün ekleme. Kasadaki ekranların
 * aynısıdır; ödeme, iptal/ikram, indirim ve taşıma burada yoktur (sunucu da çalışana kapatır). bkz. proje raporu 3.17.
 */
export function PosTablesPage() {
  const { user } = useAuth();
  const status = useAsyncData(posApi.getStatus);
  const isReady = Boolean(status.data?.isEnabled && status.data.currentPeriod);
  const isAdmin = user?.role === UserRole.Admin;

  // Kasada gün başlatılınca sayfa kendiliğinden masalara geçer.
  const reload = status.reload;
  useEffect(() => {
    if (isReady) return undefined;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void reload();
    }, STATUS_POLL_MS);
    return () => window.clearInterval(timer);
  }, [isReady, reload]);

  return (
    <div>
      <PageHeader
        actions={
          isAdmin &&
          status.data?.isEnabled && (
            <Link to="/kasa" className="ui-button secondary">
              <Monitor size={16} aria-hidden="true" /> Kasayı aç
            </Link>
          )
        }
      />
      <AsyncState data={status.data} error={status.data ? null : status.error} isLoading={status.isLoading}>
        {({ isEnabled, currentPeriod }) => {
          if (!isEnabled) return <ModuleClosed isAdmin={isAdmin} />;
          if (!currentPeriod) return <DayNotStarted />;
          return (
            <PosWorkspaceContext.Provider value={WORKSPACE}>
              <div className="pos-embedded">
                <PosRoutes onPeriodLost={status.reload} />
              </div>
            </PosWorkspaceContext.Provider>
          );
        }}
      </AsyncState>
    </div>
  );
}

function DayNotStarted() {
  return (
    <Section title="Kasada gün başlatılmadı">
      <p className="ui-muted">Kasada “Günü başlat”a basılınca masalar burada görünür.</p>
    </Section>
  );
}

function ModuleClosed({ isAdmin }: { isAdmin: boolean }) {
  return (
    <Section title="Kasa modülü kapalı">
      <p className="ui-muted">
        {isAdmin ? "Kasa Ayarları'ndan modülü açınca masalar burada görünür." : "İşletme sahibi kasa modülünü açınca masalar burada görünür."}
      </p>
      {isAdmin && (
        <Link to="/kasa-yonetimi/ayarlar" className="ui-button">
          <Settings size={16} aria-hidden="true" /> Kasa Ayarları
        </Link>
      )}
    </Section>
  );
}
