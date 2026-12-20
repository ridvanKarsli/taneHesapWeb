import { Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Modal } from "../../components/ui/Modal";
import { Money } from "../../components/ui/Money";
import { formatMoney } from "../../lib/format";
import type { PosMenuItemDto, PosMenuSizeDto } from "../../types/pos";

interface PosMenuProps {
  items: PosMenuItemDto[];
  onAdd: (item: PosMenuItemDto, size: PosMenuSizeDto) => void;
}

const normalize = (text: string) => text.toLocaleLowerCase("tr-TR").trim();

function priceLabel(item: PosMenuItemDto): string {
  const prices = item.sizes.map((s) => s.salePrice);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return min === max ? formatMoney(min) : `${formatMoney(min)} – ${formatMoney(max)}`;
}

/**
 * Ürün düğmeleri: solda kategoriler, sağda ürünler; arama tüm kategorilerde. Tek boylu ürün dokununca eklenir,
 * çok boylu üründe boy seçilir.
 */
export function PosMenu({ items, onAdd }: PosMenuProps) {
  const categories = useMemo(() => [...new Set(items.map((i) => i.category))], [items]);
  const [category, setCategory] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [sizePicker, setSizePicker] = useState<PosMenuItemDto | null>(null);

  const activeCategory = category && categories.includes(category) ? category : (categories[0] ?? null);
  const visible = useMemo(() => {
    const q = normalize(query);
    return q ? items.filter((i) => normalize(i.name).includes(q)) : items.filter((i) => i.category === activeCategory);
  }, [items, query, activeCategory]);

  function choose(item: PosMenuItemDto) {
    if (item.sizes.length === 1) {
      onAdd(item, item.sizes[0]);
    } else {
      setSizePicker(item);
    }
  }

  if (items.length === 0) {
    return (
      <div className="pos-empty">
        <p>Satışta ürün yok.</p>
        <p className="ui-muted">Ürünler panelde Mutfak → Ürünler'den eklenir (fiyatı olan aktif boylarıyla).</p>
      </div>
    );
  }

  return (
    <div className="pos-menu">
      <div className="pos-menu-search">
        <Search size={17} aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ürün ara"
          aria-label="Ürün ara"
        />
        {query && (
          <button type="button" onClick={() => setQuery("")} aria-label="Aramayı temizle">
            <X size={16} />
          </button>
        )}
      </div>

      <div className="pos-menu-body">
        <nav className="pos-categories" aria-label="Kategoriler">
          {categories.map((c) => (
            <button
              key={c}
              type="button"
              className={`pos-category${!query && c === activeCategory ? " active" : ""}`}
              onClick={() => {
                setCategory(c);
                setQuery("");
              }}
            >
              {c}
            </button>
          ))}
        </nav>

        <div className="pos-products" role="list">
          {visible.length === 0 && <p className="ui-muted pos-products-empty">“{query}” ile eşleşen ürün yok.</p>}
          {visible.map((item) => (
            <button key={item.dishId} type="button" role="listitem" className="pos-product" onClick={() => choose(item)}>
              <span className="pos-product-name">{item.name}</span>
              {item.sizes.length > 1 && <span className="pos-product-sizes">{item.sizes.length} boy</span>}
              <span className="pos-product-price">{priceLabel(item)}</span>
            </button>
          ))}
        </div>
      </div>

      {sizePicker && (
        <Modal title={sizePicker.name} onClose={() => setSizePicker(null)}>
          <div className="pos-size-grid">
            {sizePicker.sizes.map((size) => (
              <button
                key={size.id}
                type="button"
                className="pos-size"
                onClick={() => {
                  onAdd(sizePicker, size);
                  setSizePicker(null);
                }}
              >
                <span>{size.name}</span>
                <strong>
                  <Money value={size.salePrice} />
                </strong>
              </button>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}
