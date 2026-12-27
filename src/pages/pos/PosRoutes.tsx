import { Navigate, Route, Routes, useParams } from "react-router-dom";
import { PosFloorScreen } from "./PosFloorScreen";
import { PosTicketScreen } from "./PosTicketScreen";
import { usePosWorkspace } from "./posWorkspace";

/** Masa ekranı ve adisyon rotaları (kasada /kasa/*, panelde /kasa-yonetimi/masalar/*). */
export function PosRoutes({ onPeriodLost }: { onPeriodLost: () => Promise<void> }) {
  const { basePath } = usePosWorkspace();
  return (
    <Routes>
      <Route index element={<PosFloorScreen onPeriodLost={onPeriodLost} />} />
      <Route path="masa/:tableId" element={<NewTicketRoute />} />
      <Route path="hizli" element={<PosTicketScreen key="quick" mode={{ kind: "new", tableId: null }} />} />
      <Route path="adisyon/:ticketId" element={<ExistingTicketRoute />} />
      <Route path="*" element={<Navigate to={basePath} replace />} />
    </Routes>
  );
}

function NewTicketRoute() {
  const { tableId } = useParams();
  return <PosTicketScreen key={`new-${tableId}`} mode={{ kind: "new", tableId: tableId ?? null }} />;
}

function ExistingTicketRoute() {
  const { ticketId } = useParams();
  const { basePath } = usePosWorkspace();
  return ticketId ? <PosTicketScreen key={ticketId} mode={{ kind: "existing", ticketId }} /> : <Navigate to={basePath} replace />;
}
