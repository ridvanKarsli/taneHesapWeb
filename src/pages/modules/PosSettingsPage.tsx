import { KeyRound, LayoutGrid, Monitor, Pencil, Plus, Power, Rows3, Store } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { extractErrorMessage } from "../../api/apiError";
import { posSettingsApi } from "../../api/posApi";
import { AsyncState, ErrorMessage } from "../../components/ui/AsyncState";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { EntityForm, type FieldDef } from "../../components/ui/EntityForm";
import { formValue, type FormValues } from "../../components/ui/formValues";
import { Modal } from "../../components/ui/Modal";
import { ModalFormButton } from "../../components/ui/ModalFormButton";
import { PageHeader } from "../../components/ui/PageHeader";
import { Section } from "../../components/ui/Section";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { useAsyncData } from "../../hooks/useAsyncData";
import type { DiningAreaDto, DiningTableDto, PosSettingsDto } from "../../types/pos";
import "./modules.css";

/**
 * Kasa ayarları (işletme sahibi): modülü açma, kasa hesabı ve salon/masa düzeni. Kasa hesabıyla giriş yapan cihaz
 * doğrudan tam ekran kasaya açılır. bkz. proje raporu 3.17.
 */
export function PosSettingsPage() {
  const settings = useAsyncData(posSettingsApi.get);
  const layout = useAsyncData(posSettingsApi.getLayout);

  return (
    <div>
      <PageHeader
        actions={
          <Link to="/kasa" className="ui-button">
            <Monitor size={16} aria-hidden="true" /> Kasayı aç
          </Link>
        }
      />
      <AsyncState {...settings}>
        {(s) => (
          <div className="pos-settings">
            <ModuleSection settings={s} onChanged={settings.setData} />
            <CashierSection settings={s} onChanged={settings.setData} />
          </div>
        )}
      </AsyncState>
      <AsyncState {...layout}>{(areas) => <LayoutSection areas={areas} reload={layout.reload} />}</AsyncState>
    </div>
  );
}

// ---------------------------------------------------------------- modül

function ModuleSection({ settings, onChanged }: { settings: PosSettingsDto; onChanged: (s: PosSettingsDto) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    setBusy(true);
    setError(null);
    try {
      onChanged(await posSettingsApi.setEnabled(!settings.isEnabled));
    } catch (toggleError) {
      setError(extractErrorMessage(toggleError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section
      title="Kasa modülü"
      icon={Store}
      actions={settings.isEnabled ? <StatusBadge tone="success">Açık</StatusBadge> : <StatusBadge tone="neutral">Kapalı</StatusBadge>}
    >
      <p className="ui-muted">
        {settings.isEnabled
          ? "Dükkân içi satışlar kasadan anlık gelir: her kapanan adisyon satışa, stok düşümüne ve nakit kasası/banka hesabına işlenir. Gün Sonu'ndaki Kasa Excel yüklemesi kapalıdır; Yemeksepeti ve Trendyol Go dosyaları aynen yüklenir."
          : "Açınca masalardan adisyon alıp ödemeyi kasadan alırsınız; dükkân içi satış için Kasa Excel'i yüklemeye gerek kalmaz."}
      </p>
      {error && <ErrorMessage message={error} />}
      <div className="ui-form-actions">
        <button type="button" className={`ui-button${settings.isEnabled ? " secondary" : ""}`} onClick={() => void toggle()} disabled={busy}>
          <Power size={16} aria-hidden="true" />
          {settings.isEnabled ? "Kasa modülünü kapat" : "Kasa modülünü aç"}
        </button>
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------- kasa hesabı

function CashierSection({ settings, onChanged }: { settings: PosSettingsDto; onChanged: (s: PosSettingsDto) => void }) {
  const account = settings.cashierAccount;
  const fields: FieldDef[] = [
    { name: "username", label: "Kullanıcı adı", required: true, placeholder: "örn. meydan.kasa" },
    {
      name: "password",
      label: account ? "Yeni şifre (değiştirmeyecekseniz boş bırakın)" : "Şifre",
      type: "password",
      required: !account,
    },
    { name: "isActive", label: "Aktif (pasif hesapla kasaya girilemez)", type: "checkbox" },
  ];

  return (
    <Section title="Kasa hesabı" icon={KeyRound}>
      <p className="ui-muted">
        Kasadaki tablet ya da bilgisayar bu kullanıcı adı ve şifreyle giriş yapar ve doğrudan tam ekran kasaya açılır; panelin geri kalanını
        göremez. Tüm kasa işlemleri (iptal, ikram, indirim, ödeme) bu hesap adına ve saatiyle kaydedilir.
      </p>
      {account && (
        <p className="pos-settings-account">
          Mevcut hesap: <strong>{account.username}</strong> {account.isActive ? <StatusBadge tone="success">Aktif</StatusBadge> : <StatusBadge tone="neutral">Pasif</StatusBadge>}
        </p>
      )}
      <EntityForm
        key={account ? `${account.username}-${account.isActive}` : "new"}
        fields={fields}
        initialValues={{ username: account?.username ?? "", password: "", isActive: account?.isActive ?? true }}
        submitLabel={account ? "Kasa hesabını güncelle" : "Kasa hesabını oluştur"}
        onSubmit={async (values) => {
          onChanged(
            await posSettingsApi.saveCashier({
              username: formValue.text(values, "username"),
              password: formValue.optionalText(values, "password"),
              isActive: formValue.bool(values, "isActive"),
            }),
          );
        }}
      />
    </Section>
  );
}

// ---------------------------------------------------------------- salon ve masalar

const areaFields: FieldDef[] = [
  { name: "name", label: "Bölüm adı", required: true, placeholder: "örn. Salon, Bahçe, Teras" },
  { name: "sortOrder", label: "Sıra", type: "number", min: 0 },
  { name: "isActive", label: "Aktif (pasif bölüm kasada görünmez)", type: "checkbox" },
];

function areaRequest(values: FormValues) {
  return { name: formValue.text(values, "name"), sortOrder: formValue.optionalNumber(values, "sortOrder") ?? 0, isActive: formValue.bool(values, "isActive") };
}

function tableFields(areas: DiningAreaDto[]): FieldDef[] {
  return [
    { name: "name", label: "Masa adı", required: true, placeholder: "örn. Masa 7, Bahçe 3, Bar 1" },
    { name: "areaId", label: "Bölüm", type: "select", required: true, options: areas.map((a) => ({ value: a.id, label: a.name })) },
    { name: "sortOrder", label: "Sıra", type: "number", min: 0 },
    { name: "isActive", label: "Aktif (pasif masa kasada görünmez)", type: "checkbox" },
  ];
}

function tableRequest(values: FormValues) {
  return {
    areaId: formValue.text(values, "areaId"),
    name: formValue.text(values, "name"),
    sortOrder: formValue.optionalNumber(values, "sortOrder") ?? 0,
    isActive: formValue.bool(values, "isActive"),
  };
}

type Editing = { kind: "area"; area: DiningAreaDto } | { kind: "table"; table: DiningTableDto } | null;
type Deleting = { kind: "area"; area: DiningAreaDto } | { kind: "table"; table: DiningTableDto } | null;

function LayoutSection({ areas, reload }: { areas: DiningAreaDto[]; reload: () => Promise<void> }) {
  const [editing, setEditing] = useState<Editing>(null);
  const [deleting, setDeleting] = useState<Deleting>(null);
  const tableCount = areas.reduce((sum, a) => sum + a.tables.length, 0);

  return (
    <Section
      title={`Salon ve masalar · ${tableCount} masa`}
      icon={LayoutGrid}
      actions={
        <ModalFormButton
          label="Yeni bölüm"
          fields={areaFields}
          initialValues={{ name: "", sortOrder: String(areas.length + 1), isActive: true }}
          onSubmit={async (values) => {
            await posSettingsApi.createArea(areaRequest(values));
            await reload();
          }}
        />
      }
    >
      {areas.length === 0 ? (
        <p className="ui-muted">Önce bir bölüm ekleyin (örn. Salon), sonra içine masaları toplu olarak açın: “Masa 1–20”.</p>
      ) : (
        <div className="pos-settings-areas">
          {areas.map((area) => (
            <article key={area.id} className={`pos-settings-area${area.isActive ? "" : " inactive"}`}>
              <header>
                <div>
                  <strong>{area.name}</strong>
                  <span className="ui-muted">
                    {area.tables.length} masa{!area.isActive && " · pasif"}
                  </span>
                </div>
                <div className="pos-settings-area-actions">
                  <ModalFormButton
                    label="Toplu masa"
                    title={`${area.name} — toplu masa ekle`}
                    icon={Rows3}
                    buttonClassName="ui-button secondary small"
                    fields={[
                      { name: "prefix", label: "Ad öneki", placeholder: "örn. Masa" },
                      { name: "from", label: "İlk numara", type: "number", required: true, min: 0 },
                      { name: "to", label: "Son numara", type: "number", required: true, min: 0 },
                    ]}
                    initialValues={{ prefix: "Masa", from: String(area.tables.length + 1), to: String(area.tables.length + 10) }}
                    intro={<p className="ui-muted">Aynı adlı masa varsa atlanır. Örn. önek “Masa”, 1–12 → Masa 1 … Masa 12.</p>}
                    submitLabel="Masaları ekle"
                    onSubmit={async (values) => {
                      await posSettingsApi.bulkCreateTables({
                        areaId: area.id,
                        prefix: formValue.text(values, "prefix"),
                        from: formValue.number(values, "from"),
                        to: formValue.number(values, "to"),
                      });
                      await reload();
                    }}
                  />
                  <ModalFormButton
                    label="Masa"
                    title={`${area.name} — yeni masa`}
                    icon={Plus}
                    buttonClassName="ui-button secondary small"
                    fields={tableFields(areas)}
                    initialValues={{ name: "", areaId: area.id, sortOrder: String(area.tables.length + 1), isActive: true }}
                    onSubmit={async (values) => {
                      await posSettingsApi.createTable(tableRequest(values));
                      await reload();
                    }}
                  />
                  <button type="button" className="ui-button ghost small" onClick={() => setEditing({ kind: "area", area })} aria-label={`${area.name} bölümünü düzenle`}>
                    <Pencil size={15} aria-hidden="true" />
                  </button>
                </div>
              </header>
              {area.tables.length === 0 ? (
                <p className="ui-muted">Bu bölümde masa yok.</p>
              ) : (
                <div className="pos-settings-tables">
                  {area.tables.map((table) => (
                    <button
                      key={table.id}
                      type="button"
                      className={`pos-settings-table${table.isActive ? "" : " inactive"}`}
                      onClick={() => setEditing({ kind: "table", table })}
                      title="Düzenle"
                    >
                      {table.name}
                    </button>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {editing?.kind === "area" && (
        <Modal title={`${editing.area.name} — düzenle`} onClose={() => setEditing(null)}>
          <EntityForm
            fields={areaFields}
            initialValues={{ name: editing.area.name, sortOrder: String(editing.area.sortOrder), isActive: editing.area.isActive }}
            submitLabel="Kaydet"
            onCancel={() => setEditing(null)}
            onSubmit={async (values) => {
              await posSettingsApi.updateArea(editing.area.id, areaRequest(values));
              setEditing(null);
              await reload();
            }}
          />
          <div className="pos-settings-danger">
            <button type="button" className="ui-button danger-ghost small" onClick={() => {
              setDeleting({ kind: "area", area: editing.area });
              setEditing(null);
            }}>
              Bölümü sil
            </button>
          </div>
        </Modal>
      )}
      {editing?.kind === "table" && (
        <Modal title={`${editing.table.name} — düzenle`} onClose={() => setEditing(null)}>
          <EntityForm
            fields={tableFields(areas)}
            initialValues={{
              name: editing.table.name,
              areaId: editing.table.areaId,
              sortOrder: String(editing.table.sortOrder),
              isActive: editing.table.isActive,
            }}
            submitLabel="Kaydet"
            onCancel={() => setEditing(null)}
            onSubmit={async (values) => {
              await posSettingsApi.updateTable(editing.table.id, tableRequest(values));
              setEditing(null);
              await reload();
            }}
          />
          <div className="pos-settings-danger">
            <button type="button" className="ui-button danger-ghost small" onClick={() => {
              setDeleting({ kind: "table", table: editing.table });
              setEditing(null);
            }}>
              Masayı sil
            </button>
          </div>
        </Modal>
      )}
      {deleting && (
        <ConfirmDialog
          title={deleting.kind === "area" ? "Bölüm silinsin mi?" : "Masa silinsin mi?"}
          message={
            deleting.kind === "area"
              ? `"${deleting.area.name}" silinecek. İçinde masa varsa önce masaları silin ya da taşıyın.`
              : `"${deleting.table.name}" silinecek. Adisyon geçmişi olan masa silinemez; pasif yapabilirsiniz.`
          }
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            if (deleting.kind === "area") {
              await posSettingsApi.removeArea(deleting.area.id);
            } else {
              await posSettingsApi.removeTable(deleting.table.id);
            }
            await reload();
          }}
        />
      )}
    </Section>
  );
}
