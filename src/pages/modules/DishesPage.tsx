import { ListChecks, Pencil, Plus, UtensilsCrossed } from "lucide-react";
import { useState } from "react";
import { dishApi, ingredientApi } from "../../api/moduleApis";
import { AsyncState } from "../../components/ui/AsyncState";
import { ConfirmDialog, DeleteButton } from "../../components/ui/ConfirmDialog";
import { DataTable } from "../../components/ui/DataTable";
import { EntityForm } from "../../components/ui/EntityForm";
import { formValue } from "../../components/ui/formValues";
import { Modal } from "../../components/ui/Modal";
import { ModalFormButton } from "../../components/ui/ModalFormButton";
import { Money } from "../../components/ui/Money";
import { PageHeader } from "../../components/ui/PageHeader";
import { Section } from "../../components/ui/Section";
import { ActiveBadge } from "../../components/ui/StatusBadge";
import { useAsyncData } from "../../hooks/useAsyncData";
import { formatNumber } from "../../lib/format";
import type { DishDto, DishSizeDto } from "../../types/dish";
import { DishSizeForm } from "./DishSizeForm";
import "./modules.css";

type SizeDialog = { dish: DishDto; size?: DishSizeDto };

/**
 * Ürün (tabak) ve boy tanımları + reçete; maliyet ve kâr, reçete × güncel malzeme fiyatından
 * backend'de otomatik hesaplanır (bkz. proje raporu 3.3, 3.11).
 */
export function DishesPage() {
  const dishes = useAsyncData(dishApi.getAll);
  const ingredients = useAsyncData(ingredientApi.getAll);
  const [sizeDialog, setSizeDialog] = useState<SizeDialog | null>(null);
  const [openRecipeId, setOpenRecipeId] = useState<string | null>(null);
  const [editingDish, setEditingDish] = useState<DishDto | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ dish: DishDto; size?: DishSizeDto } | null>(null);

  const activeIngredients = (ingredients.data ?? []).filter((i) => i.isActive);

  return (
    <div>
      <PageHeader
        actions={
          <ModalFormButton
            label="Yeni ürün"
            icon={Plus}
            fields={[
              { name: "name", label: "Ürün adı", required: true, placeholder: "örn. Kavurmalı pilav" },
              { name: "category", label: "Kategori (kasada ürün grubu)", placeholder: categoryHint(dishes.data) },
              { name: "description", label: "Açıklama" },
            ]}
            initialValues={{ name: "", category: "", description: "" }}
            submitLabel="Ürün ekle"
            onSubmit={async (values) => {
              const created = await dishApi.create({
                name: formValue.text(values, "name"),
                description: formValue.optionalText(values, "description"),
                category: formValue.optionalText(values, "category"),
              });
              dishes.setData((current) => [...(current ?? []), created]);
            }}
          />
        }
      />

      <AsyncState {...dishes} isEmpty={(rows) => rows.length === 0} emptyText="Henüz ürün yok — sağ üstteki düğmeyle ekleyin.">
        {(rows) =>
          rows.map((dish) => (
            <Section
              key={dish.id}
              title={dish.name}
              icon={UtensilsCrossed}
              actions={
                <div className="ui-form-actions">
                  {!dish.isActive && <ActiveBadge isActive={false} />}
                  <button type="button" className="ui-button secondary small" onClick={() => setEditingDish(dish)}>
                    <Pencil size={14} aria-hidden="true" />
                    Ürünü düzenle
                  </button>
                  <button type="button" className="ui-button small" onClick={() => setSizeDialog({ dish })}>
                    <Plus size={14} aria-hidden="true" />
                    Boy ekle
                  </button>
                  <DeleteButton label="Ürünü sil" onClick={() => setPendingDelete({ dish })} />
                </div>
              }
            >
              {(dish.category || dish.description) && (
                <p className="ui-muted">
                  {dish.category && <strong>{dish.category}</strong>}
                  {dish.category && dish.description && " · "}
                  {dish.description}
                </p>
              )}
              {dish.sizes.length === 0 ? (
                <p className="ui-muted">Bu ürünün henüz boyu yok. Satış yapılabilmesi için en az bir boy ve reçete ekleyin.</p>
              ) : (
                <DataTable
                  rows={dish.sizes}
                  rowKey={(size) => size.id}
                  columns={[
                    { header: "Boy", render: (size) => size.name },
                    { header: "Satış fiyatı", align: "right", render: (size) => <Money value={size.salePrice} /> },
                    { header: "Maliyet", align: "right", render: (size) => <Money value={size.cost} /> },
                    {
                      header: "Kâr",
                      align: "right",
                      render: (size) => (
                        <span className={size.profitMargin < 0 ? "ui-text-negative" : "ui-text-positive"}><Money value={size.profitMargin} /></span>
                      ),
                    },
                    { header: "Durum", render: (size) => <ActiveBadge isActive={size.isActive} /> },
                  ]}
                  rowActions={(size) => (
                    <>
                      <button type="button" className="ui-button secondary small" onClick={() => setOpenRecipeId((id) => (id === size.id ? null : size.id))}>
                        <ListChecks size={14} aria-hidden="true" />
                        Reçete
                      </button>
                      <button type="button" className="ui-button secondary small" onClick={() => setSizeDialog({ dish, size })}>
                        <Pencil size={14} aria-hidden="true" />
                        Düzenle
                      </button>
                      <DeleteButton label="Boyu sil" onClick={() => setPendingDelete({ dish, size })} />
                    </>
                  )}
                  renderExpanded={(size) =>
                    openRecipeId === size.id ? (
                      size.recipeItems.length === 0 ? (
                        <p className="ui-muted">Reçete boş — maliyet 0 görünür.</p>
                      ) : (
                        <DataTable
                          rows={size.recipeItems}
                          rowKey={(item) => item.ingredientId}
                          columns={[
                            { header: "Malzeme", render: (item) => item.ingredientName },
                            { header: "Miktar", align: "right", render: (item) => `${formatNumber(item.quantity)} ${item.unit}` },
                            { header: "Maliyet", align: "right", render: (item) => <Money value={item.lineCost} /> },
                          ]}
                        />
                      )
                    ) : null
                  }
                />
              )}
            </Section>
          ))
        }
      </AsyncState>

      {pendingDelete && (
        <ConfirmDialog
          title={pendingDelete.size ? "Boy silinsin mi?" : "Ürün silinsin mi?"}
          message={
            pendingDelete.size
              ? `"${pendingDelete.dish.name} — ${pendingDelete.size.name}" boyu ve reçetesi silinecek. Satışı yapılmışsa silinemez; pasif yapabilirsiniz.`
              : `"${pendingDelete.dish.name}" ürünü tüm boyları ve reçeteleriyle silinecek. Satışı yapılmışsa silinemez; pasif yapabilirsiniz.`
          }
          onClose={() => setPendingDelete(null)}
          onConfirm={async () => {
            const { dish, size } = pendingDelete;
            if (size) {
              await dishApi.removeSize(dish.id, size.id);
            } else {
              await dishApi.remove(dish.id);
            }
            await dishes.reload();
          }}
        />
      )}

      {editingDish && (
        <Modal title={`${editingDish.name} — düzenle`} onClose={() => setEditingDish(null)}>
          <EntityForm
            fields={[
              { name: "name", label: "Ürün adı", required: true },
              { name: "category", label: "Kategori (kasada ürün grubu)", placeholder: categoryHint(dishes.data) },
              { name: "description", label: "Açıklama" },
              { name: "isActive", label: "Aktif (pasif ürünler satışta ve kasada görünmez)", type: "checkbox" },
            ]}
            initialValues={{
              name: editingDish.name,
              category: editingDish.category ?? "",
              description: editingDish.description ?? "",
              isActive: editingDish.isActive,
            }}
            submitLabel="Kaydet"
            onCancel={() => setEditingDish(null)}
            onSubmit={async (values) => {
              const updated = await dishApi.update(editingDish.id, {
                name: formValue.text(values, "name"),
                description: formValue.optionalText(values, "description"),
                category: formValue.optionalText(values, "category"),
                isActive: formValue.bool(values, "isActive"),
              });
              dishes.setData((current) => current?.map((d) => (d.id === updated.id ? updated : d)) ?? current);
              setEditingDish(null);
            }}
          />
        </Modal>
      )}

      {sizeDialog && (
        <Modal
          title={sizeDialog.size ? `${sizeDialog.dish.name} — ${sizeDialog.size.name}` : `${sizeDialog.dish.name} — yeni boy`}
          onClose={() => setSizeDialog(null)}
        >
          <DishSizeForm
            ingredients={activeIngredients}
            initial={sizeDialog.size}
            onCancel={() => setSizeDialog(null)}
            onSubmit={async (values) => {
              const { dish, size } = sizeDialog;
              if (size) {
                await dishApi.updateSize(dish.id, size.id, values);
              } else {
                await dishApi.addSize(dish.id, { name: values.name, salePrice: values.salePrice, recipeItems: values.recipeItems });
              }
              setSizeDialog(null);
              await dishes.reload();
            }}
          />
        </Modal>
      )}
    </div>
  );
}

/** Kategori alanı için ipucu: mevcut kategorilerden birkaçı (aynı adı yazınca aynı grupta toplanır). */
function categoryHint(dishes: DishDto[] | null): string {
  const names = [...new Set((dishes ?? []).map((d) => d.category).filter((c): c is string => Boolean(c)))];
  return names.length > 0 ? `örn. ${names.slice(0, 3).join(", ")}` : "örn. Pilavlar, İçecekler, Tatlılar";
}
