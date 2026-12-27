import {
  Building2,
  ChartColumn,
  ChefHat,
  LayoutDashboard,
  MoonStar,
  Store,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { UserRole, type AuthenticatedUser } from "../types/auth";

/** Modül ikonunun zemin tonu (panel kartları ve sayfa başlığında) — bkz. `index.css` `--tone-*`. */
export type NavTone = "saffron" | "green" | "blue" | "rose" | "violet" | "teal" | "amber" | "slate";

/** Bir grup içindeki sekme (alt sayfa). */
export interface NavPage {
  path: string;
  label: string;
  roles: UserRole[];
  /** Sayfa girişinde gösterilen kısa açıklama. */
  description?: string;
  /** Tek sayfalık grupta mobil alt sekme için kısa ad. */
  shortLabel?: string;
  /**
   * Yalnızca bir işletmeye girmiş süper admin görür (rolü o sırada Admin'dir). İşletme sahibinin değiştirmemesi
   * gereken sistem ayarları için (örn. paket servis platformları ve komisyonları). Backend de aynı kuralı uygular.
   */
  actingSuperAdminOnly?: boolean;
  /** Sayfanın kendi alt rotaları var (örn. Masalar → adisyon). */
  hasSubRoutes?: boolean;
}

/**
 * Kenar çubuğundaki bir menü öğesi. Birden fazla görünür sayfası varsa sayfa üstünde sekmeler çıkar;
 * tek sayfası varsa kenar çubuğu doğrudan o sayfanın adıyla ve adresiyle bağlanır.
 */
export interface NavGroup {
  path: string;
  label: string;
  /** Mobil alt sekme çubuğu için kısa ad (verilmezse label). */
  shortLabel?: string;
  icon: LucideIcon;
  tone: NavTone;
  description: string;
  pages: NavPage[];
}

const ALL_ROLES = [UserRole.SuperAdmin, UserRole.Admin, UserRole.Employee];
const ADMIN = [UserRole.Admin];

/**
 * Menü, rota tablosu, sekmeler, sayfa başlıkları ve panel kartları için tek kaynak. Menü bilinçli olarak
 * az sayıda gruptan oluşur; işler grup içinde sekmelere ayrılır (Rıdvan'ın "daha az sayfa, sayfa içinde
 * kategori" isteği). Yeni bir sayfa eklemek = ilgili gruba bir satır + `PAGE_COMPONENTS`'a bir eşleme.
 */
export const NAV_GROUPS: NavGroup[] = [
  {
    path: "/",
    label: "Panel",
    icon: LayoutDashboard,
    tone: "saffron",
    description: "Genel bakış",
    pages: [{ path: "/", label: "Panel", roles: ALL_ROLES }],
  },
  {
    path: "/isletmeler",
    label: "İşletmeler",
    icon: Building2,
    tone: "saffron",
    description: "İşletmeler ve yöneticileri",
    pages: [
      { path: "/isletmeler", label: "İşletmeler", roles: [UserRole.SuperAdmin], description: "Yeni işletme açın ve her işletmeye giriş yapabilecek bir yönetici atayın." },
      { path: "/isletmeler/denetim", label: "Denetim Kayıtları", shortLabel: "Denetim", roles: [UserRole.SuperAdmin], description: "Teknik denetim kaydı (ham eski/yeni değerler). İşletme sahibi Finans → İşlem Geçmişi'ni kullanır." },
    ],
  },
  {
    path: "/gun-sonu",
    label: "Gün Sonu",
    icon: MoonStar,
    tone: "violet",
    description: "Günün Excel'leri ve gelir doğrulama",
    pages: [
      {
        path: "/gun-sonu/satislar",
        label: "Gün Sonu",
        roles: ADMIN,
        description:
          "Günün satışları: dükkân içi kasadan (adisyonlar) ya da Kasa Excel'iyle, Yemeksepeti ve Trendyol Go dosyalarıyla gelir. Ardından kasadaki gerçek nakdi ve POS'taki gerçek kart gelirini girin; kasaya ve banka hesabına gerçek tutar yazılır, fark raporlanır.",
      },
      {
        path: "/gun-sonu/paket-servis",
        label: "Paket Servis",
        roles: ADMIN,
        actingSuperAdminOnly: true,
        description: "Yemeksepeti, Trendyol Go gibi platformlar ve komisyon oranları. Yalnızca süper admin görür ve değiştirir.",
      },
    ],
  },
  {
    path: "/finans",
    label: "Finans",
    icon: Wallet,
    tone: "rose",
    description: "Giderler, kasa, kartlar, işlem geçmişi",
    pages: [
      { path: "/finans/giderler", label: "Giderler", roles: [UserRole.Admin, UserRole.Employee] },
      { path: "/finans/cuzdanim", label: "Cüzdanım", roles: [UserRole.Employee], description: "Çalıştığınız saatlere göre hak edişiniz, size yapılan ödemeler ve kalan bakiyeniz." },
      { path: "/finans/kasa", label: "Kasa", roles: ADMIN, description: "Nakit kasası ve banka hesabı satışlarla artar, giderlerle azalır. Transfer, kart borcu ödemesi ve bakiye ayarı buradan." },
      { path: "/finans/kartlarim", label: "Kartlarım", roles: ADMIN, description: "Kredi kartları ve limitleri. Kartla ödenen giderler limitten düşer; kart borcu Kasa'dan ödenince limit geri açılır." },
      { path: "/finans/duzenli-giderler", label: "Düzenli Giderler", roles: ADMIN, description: "Üstte ödenmemiş dönemler: nereden ödeneceğini seçip “Öde” deyin, listeden çıkar. Altta tanımlar (kira, fatura; “3 ayda bir” gibi serbest periyot)." },
      { path: "/finans/islem-gecmisi", label: "İşlem Geçmişi", roles: ADMIN, description: "Kim, hangi gün ve saatte ne yaptı: gider, satış, kasa (transfer, bakiye ayarı, kart ödemesi), gelir doğrulama, POS komisyonu ve diğer ayarlar. En yeni en üstte." },
    ],
  },
  {
    path: "/mutfak",
    label: "Mutfak ve Stok",
    shortLabel: "Mutfak",
    icon: ChefHat,
    tone: "green",
    description: "Ürünler, malzemeler, stok, tedarikçiler",
    pages: [
      { path: "/mutfak/urunler", label: "Ürünler", roles: ADMIN, description: "Ürün, tabak boyu, reçete ve otomatik maliyet." },
      { path: "/mutfak/malzemeler", label: "Malzemeler", roles: ADMIN, description: "Birim fiyat, minimum stok eşiği ve güncel stok." },
      { path: "/mutfak/stok", label: "Stok Hareketleri", roles: ADMIN, description: "Satıştan otomatik düşüm, sayım düzeltmesi ve fire." },
      { path: "/mutfak/tedarikciler", label: "Tedarikçiler", roles: ADMIN, description: "Alışlar stoğu artırır; ödemeler kasadan düşer ve gider olarak işlenir." },
    ],
  },
  {
    path: "/raporlar",
    label: "Raporlar",
    icon: ChartColumn,
    tone: "blue",
    description: "Dönem ve aylık raporlar",
    pages: [
      { path: "/raporlar/donem", label: "Dönem", roles: ADMIN, description: "Seçili aralıkta gelir-gider, nakit/kart ve kanal kırılımı." },
      { path: "/raporlar/aylik", label: "Aylık", roles: ADMIN, description: "Ay bitince: tabak başı genel maliyet (tüm giderler ÷ tabak) ve malzeme verimliliği (alınan malzeme başına gelir)." },
    ],
  },
  {
    path: "/kasa-yonetimi",
    label: "Kasa",
    icon: Store,
    tone: "teal",
    description: "Masalar, kasa hesabı ve adisyonlar",
    pages: [
      {
        path: "/kasa-yonetimi/masalar",
        label: "Masalar",
        roles: [UserRole.Admin, UserRole.Employee],
        hasSubRoutes: true,
        description: "Masaların anlık durumu. Masaya dokunup ürün ekleyin; ödeme, iptal ve ikram kasadan yapılır.",
      },
      {
        path: "/kasa-yonetimi/ayarlar",
        label: "Kasa Ayarları",
        shortLabel: "Ayarlar",
        roles: ADMIN,
        description:
          "Kasa modülünü açın, kasa hesabının kullanıcı adı ve şifresini belirleyin, salon/bölüm ve masaları tanımlayın. Kasa hesabıyla giriş yapan cihaz doğrudan tam ekran kasaya açılır.",
      },
      {
        path: "/kasa-yonetimi/adisyonlar",
        label: "Adisyonlar",
        roles: ADMIN,
        description: "Kapanmış adisyonlar: ödemeler, indirimler, ikram ve iptaller (ne zaman, neden). Satıra dokununca kalemler açılır.",
      },
    ],
  },
  {
    path: "/calisanlar",
    label: "Çalışanlar",
    icon: Users,
    tone: "slate",
    description: "Çalışan hesapları, saatlik ücret ve cüzdan",
    pages: [{ path: "/calisanlar", label: "Çalışanlar", roles: ADMIN, description: "Çalışan hesapları, saatlik ücret ve cüzdan." }],
  },
];

type Viewer = Pick<AuthenticatedUser, "role" | "isActingAsBusiness">;

/** Sayfa bu kullanıcıya açık mı (rol + süper admine özel sayfalar). Menü, sekmeler ve rota koruması aynı kuralı kullanır. */
export function canSeePage(page: NavPage, viewer: Viewer): boolean {
  return page.roles.includes(viewer.role) && (!page.actingSuperAdminOnly || viewer.isActingAsBusiness);
}

/** Kullanıcının görebildiği gruplar — içindeki sayfalar da süzülmüş olarak. */
export function visibleGroups(viewer: Viewer): NavGroup[] {
  return NAV_GROUPS.map((group) => ({ ...group, pages: group.pages.filter((page) => canSeePage(page, viewer)) })).filter(
    (group) => group.pages.length > 0,
  );
}

export function findNavPage(pathname: string): { group: NavGroup; page: NavPage } | undefined {
  for (const group of NAV_GROUPS) {
    const page = group.pages.find((p) => p.path === pathname);
    if (page) {
      return { group, page };
    }
  }
  return undefined;
}
