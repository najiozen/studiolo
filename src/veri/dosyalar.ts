import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { kadroyuCoz, type KisiKaydi } from "../domain/types";

export function masaustuMu(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function tauriMi(): boolean {
  return masaustuMu();
}

function masaustuGerek(): void {
  if (!tauriMi()) {
    throw new Error("Bu işlem masaüstü pencerede çalışır.");
  }
}

export interface SoruSecenegi {
  id: string;
  yazi: string;
}

export interface SoruKarti {
  id: string;
  soru: string;
  coklu: boolean;
  secenekler: SoruSecenegi[];
}

export interface PlanAdimi {
  id: string;
  icerik: string;
}

export interface PlanKarti {
  baslik: string;
  ozet: string;
  govde: string;
  adimlar: PlanAdimi[];
}

export interface SoruYaniti {
  secilen: string[];
  diger: string;
}

export interface KonusmaSatiri {
  kim: "sen" | "calisan" | "sistem";
  metin: string;
  gorseller: string[];
  tur?: "mod" | "soru" | "plan" | "ileti";
  detay?: string;
  kimlik?: string;
  sorular?: SoruKarti[];
  cevaplar?: Record<string, SoruYaniti>;
  plan?: PlanKarti;
  durum?: "taslak" | "onaylandi";
}

export type SohbetModu = "agent" | "plan";

const GORSEL_AD = /^gorseller\/[0-9a-f-]{36}\.(png|jpg|webp|gif)$/i;

export interface SrsDurumu {
  durum: "yok" | "taslak" | "onayli";
  metin: string;
}

export async function kadroyuOku(): Promise<KisiKaydi[]> {
  const metin = tauriMi()
    ? await invoke<string>("kadroyu_oku")
    : await (await fetch("/sirket/kadrolar.json")).text();
  return kadroyuCoz(JSON.parse(metin) as unknown);
}

export async function defteriOku(kimlik: string): Promise<string> {
  if (tauriMi()) {
    return invoke<string>("defteri_oku", { kimlik });
  }
  const yanit = await fetch(`/sirket/calisanlar/${kimlik}/defter.md`);
  if (!yanit.ok) {
    throw new Error("Defter okunamadı");
  }
  return yanit.text();
}

export async function konusmayiOku(proje: string): Promise<KonusmaSatiri[]> {
  if (!tauriMi() || !proje) {
    return [];
  }
  const metin = await invoke<string>("konusmayi_oku", { proje });
  const veri = JSON.parse(metin) as unknown;
  if (!Array.isArray(veri)) {
    return [];
  }
  return veri.flatMap((satir): KonusmaSatiri[] => {
    if (!satir || typeof satir !== "object") {
      return [];
    }
    const kayit = satir as Record<string, unknown>;
    if (
      (kayit.kim !== "sen" && kayit.kim !== "calisan" && kayit.kim !== "sistem") ||
      typeof kayit.metin !== "string"
    ) {
      return [];
    }
    return [
      {
        kim: kayit.kim,
        metin: kayit.metin,
        gorseller: gorselleriCoz(kayit.gorseller),
        detay: typeof kayit.detay === "string" ? kayit.detay : undefined,
        kimlik: typeof kayit.kimlik === "string" ? kayit.kimlik : undefined,
        ...yapilandirmayiCoz(kayit),
      },
    ];
  });
}

function yapilandirmayiCoz(kayit: Record<string, unknown>): Pick<KonusmaSatiri, "tur" | "sorular" | "cevaplar" | "plan" | "durum"> {
  const tur =
    kayit.tur === "mod" || kayit.tur === "soru" || kayit.tur === "plan" || kayit.tur === "ileti" ? kayit.tur : undefined;
  const durum = kayit.durum === "taslak" || kayit.durum === "onaylandi" ? kayit.durum : undefined;
  return {
    tur,
    sorular: sorulariCoz(kayit.sorular),
    cevaplar: cevaplariCoz(kayit.cevaplar),
    plan: planiCoz(kayit.plan),
    durum,
  };
}

function sorulariCoz(veri: unknown): SoruKarti[] | undefined {
  if (!Array.isArray(veri)) {
    return undefined;
  }
  const sorular = veri.filter((soru): soru is SoruKarti => {
    if (!soru || typeof soru !== "object") {
      return false;
    }
    const kayit = soru as Partial<SoruKarti>;
    return typeof kayit.id === "string" && typeof kayit.soru === "string" && Array.isArray(kayit.secenekler);
  }).map((soru) => ({
    id: soru.id,
    soru: soru.soru,
    coklu: soru.coklu === true,
    secenekler: soru.secenekler.filter((secenek) => typeof secenek?.id === "string" && typeof secenek?.yazi === "string"),
  }));
  return sorular.length > 0 ? sorular : undefined;
}

function cevaplariCoz(veri: unknown): Record<string, SoruYaniti> | undefined {
  if (!veri || typeof veri !== "object" || Array.isArray(veri)) {
    return undefined;
  }
  const sonuc: Record<string, SoruYaniti> = {};
  for (const [anahtar, deger] of Object.entries(veri as Record<string, unknown>)) {
    if (!deger || typeof deger !== "object" || Array.isArray(deger)) {
      continue;
    }
    const kayit = deger as { secilen?: unknown; diger?: unknown };
    const secilen = Array.isArray(kayit.secilen) ? kayit.secilen.filter((id): id is string => typeof id === "string") : [];
    sonuc[anahtar] = { secilen, diger: typeof kayit.diger === "string" ? kayit.diger : "" };
  }
  return Object.keys(sonuc).length > 0 ? sonuc : undefined;
}

function planiCoz(veri: unknown): PlanKarti | undefined {
  if (!veri || typeof veri !== "object") {
    return undefined;
  }
  const kayit = veri as Partial<PlanKarti>;
  if (typeof kayit.baslik !== "string" || typeof kayit.ozet !== "string" || !Array.isArray(kayit.adimlar)) {
    return undefined;
  }
  const adimlar = kayit.adimlar.filter((adim): adim is PlanAdimi => {
    return !!adim && typeof adim.id === "string" && typeof adim.icerik === "string";
  });
  if (adimlar.length === 0) {
    return undefined;
  }
  return {
    baslik: kayit.baslik,
    ozet: kayit.ozet,
    govde: typeof kayit.govde === "string" ? kayit.govde : "",
    adimlar,
  };
}

function gorselleriCoz(veri: unknown): string[] {
  if (!Array.isArray(veri)) {
    return [];
  }
  return veri.filter((ad): ad is string => typeof ad === "string" && GORSEL_AD.test(ad));
}

export interface ModelSecenegi {
  id: string;
  ad: string;
}

export interface ModelDurumu {
  id: string;
  ad: string;
  secenekler: ModelSecenegi[];
}

export async function modelOku(): Promise<ModelDurumu> {
  masaustuGerek();
  const kayit = JSON.parse(await invoke<string>("model_oku")) as Partial<ModelDurumu>;
  const secenekler = Array.isArray(kayit.secenekler)
    ? kayit.secenekler.filter((oge): oge is ModelSecenegi => Boolean(oge) && typeof oge.id === "string" && typeof oge.ad === "string")
    : [];
  return {
    id: typeof kayit.id === "string" ? kayit.id : "",
    ad: typeof kayit.ad === "string" ? kayit.ad : "Sonnet 5.5",
    secenekler,
  };
}

export async function modelSec(id: string): Promise<void> {
  masaustuGerek();
  await invoke("model_sec", { id });
}

export async function urunGoster(proje: string, odakla: boolean): Promise<string> {
  masaustuGerek();
  return invoke<string>("urun_goster", { proje, odakla });
}

export async function sohbetDurdur(proje: string): Promise<void> {
  masaustuGerek();
  await invoke("sohbet_durdur", { proje });
}

export async function sohbetGonder(
  proje: string,
  metin: string,
  sohbetModu: SohbetModu,
  gorseller: string[],
  soruCevaplari?: string | null,
  planOnay?: boolean,
): Promise<string> {
  masaustuGerek();
  return invoke<string>("sohbet_gonder", {
    proje,
    metin,
    sohbetModu,
    gorseller,
    soruCevaplari: soruCevaplari ?? null,
    planOnay: planOnay ?? false,
  });
}

export async function gorselSec(): Promise<string[]> {
  masaustuGerek();
  const secilen = await open({
    multiple: true,
    title: "Görsel ekle",
    filters: [{ name: "Görsel", extensions: ["png", "jpg", "jpeg", "webp", "gif"] }],
  });
  if (typeof secilen === "string" && secilen) {
    return [secilen];
  }
  if (Array.isArray(secilen)) {
    return secilen.filter((yol): yol is string => typeof yol === "string" && yol.length > 0);
  }
  return [];
}

export async function gorselEkle(proje: string, yollar: string[]): Promise<string[]> {
  masaustuGerek();
  return invoke<string[]>("gorsel_ekle", { proje, yollar });
}

export async function gorselSil(proje: string, ad: string): Promise<void> {
  masaustuGerek();
  await invoke("gorsel_sil", { proje, ad });
}

export async function srsOku(): Promise<SrsDurumu> {
  if (!tauriMi()) {
    return { durum: "yok", metin: "" };
  }
  const metin = await invoke<string>("srs_oku");
  const veri = JSON.parse(metin) as Partial<SrsDurumu>;
  const durum = veri.durum === "taslak" || veri.durum === "onayli" ? veri.durum : "yok";
  return { durum, metin: typeof veri.metin === "string" ? veri.metin : "" };
}

export async function srsOnayla(): Promise<void> {
  masaustuGerek();
  await invoke("srs_onayla");
}

export async function dagitLiderler(): Promise<string[]> {
  masaustuGerek();
  const metin = await invoke<string>("dagit_liderler");
  const veri = JSON.parse(metin) as { liderler?: unknown };
  return dizi(veri.liderler);
}

export async function dagitUzmanlar(lider: string): Promise<string[]> {
  masaustuGerek();
  const metin = await invoke<string>("dagit_uzmanlar", { lider });
  const veri = JSON.parse(metin) as { uzmanlar?: unknown };
  return dizi(veri.uzmanlar);
}

export async function uzmanAnlasin(kimlik: string): Promise<string> {
  masaustuGerek();
  return invoke<string>("uzman_anlasin", { kimlik });
}

export interface ProjeKaydi {
  id: string;
  ad: string;
  klasor: string;
  tur: "klasor" | "ssh" | "ofis";
  ssh: string;
  uzak: string;
  port: number;
}

export interface ProjeListesi {
  secili: string;
  projeler: ProjeKaydi[];
}

function projeKaydiCoz(oge: unknown): ProjeKaydi | null {
  if (!oge || typeof oge !== "object") {
    return null;
  }
  const kayit = oge as Record<string, unknown>;
  if (typeof kayit.id !== "string" || typeof kayit.ad !== "string") {
    return null;
  }
  const tur = kayit.tur === "ssh" ? "ssh" : kayit.tur === "ofis" ? "ofis" : "klasor";
  const klasor = typeof kayit.klasor === "string" ? kayit.klasor : "";
  const ssh = typeof kayit.ssh === "string" ? kayit.ssh : "";
  if (tur !== "ssh" && !klasor) {
    return null;
  }
  if (tur === "ssh" && !ssh) {
    return null;
  }
  return {
    id: kayit.id,
    ad: kayit.ad,
    klasor,
    tur,
    ssh,
    uzak: typeof kayit.uzak === "string" ? kayit.uzak : "",
    port: typeof kayit.port === "number" ? kayit.port : 22,
  };
}

function projeListesiCoz(metin: string): ProjeListesi {
  const veri = JSON.parse(metin) as { secili?: unknown; projeler?: unknown };
  const projeler = Array.isArray(veri.projeler)
    ? veri.projeler.flatMap((oge) => {
        const kayit = projeKaydiCoz(oge);
        return kayit ? [kayit] : [];
      })
    : [];
  return { secili: typeof veri.secili === "string" ? veri.secili : "", projeler };
}

export async function projeleriOku(): Promise<ProjeListesi> {
  if (!tauriMi()) {
    return { secili: "", projeler: [] };
  }
  return projeListesiCoz(await invoke<string>("projeleri_oku"));
}

export async function projeEkle(yol: string): Promise<ProjeListesi> {
  masaustuGerek();
  return projeListesiCoz(await invoke<string>("proje_ekle", { yol }));
}

export async function klasorSec(baslik: string): Promise<string | null> {
  masaustuGerek();
  const secilen = await open({ directory: true, multiple: false, title: baslik });
  return typeof secilen === "string" && secilen ? secilen : null;
}

export async function klasorOlustur(ust: string, ad: string): Promise<ProjeListesi> {
  masaustuGerek();
  return projeListesiCoz(await invoke<string>("klasor_olustur", { ust, ad }));
}

export async function sshBaglan(
  kullanici: string,
  adres: string,
  uzak: string,
  port: number,
): Promise<ProjeListesi> {
  masaustuGerek();
  return projeListesiCoz(await invoke<string>("ssh_baglan", { kullanici, adres, uzak, port }));
}

export async function projeSec(id: string): Promise<ProjeListesi> {
  masaustuGerek();
  return projeListesiCoz(await invoke<string>("proje_sec", { id }));
}

export async function projeKaldir(id: string): Promise<ProjeListesi> {
  masaustuGerek();
  return projeListesiCoz(await invoke<string>("proje_kaldir", { id }));
}

export async function projeOku(): Promise<string> {
  if (!tauriMi()) {
    return "";
  }
  const metin = await invoke<string>("proje_oku");
  const veri = JSON.parse(metin) as { klasor?: unknown };
  return typeof veri.klasor === "string" ? veri.klasor : "";
}

export async function projeKaydet(yol: string): Promise<void> {
  masaustuGerek();
  await invoke("proje_kaydet", { yol });
}

export interface DosyaDugumu {
  ad: string;
  yol: string;
  tur: "dosya" | "klasor";
  cocuklar: DosyaDugumu[];
}

function dugumleriCoz(veri: unknown): DosyaDugumu[] {
  if (!Array.isArray(veri)) {
    return [];
  }
  const liste: DosyaDugumu[] = [];
  for (const oge of veri) {
    if (!oge || typeof oge !== "object") {
      continue;
    }
    const kayit = oge as Record<string, unknown>;
    if (typeof kayit.ad !== "string" || typeof kayit.yol !== "string") {
      continue;
    }
    if (kayit.tur !== "dosya" && kayit.tur !== "klasor") {
      continue;
    }
    liste.push({
      ad: kayit.ad,
      yol: kayit.yol,
      tur: kayit.tur,
      cocuklar: kayit.tur === "klasor" ? dugumleriCoz(kayit.cocuklar) : [],
    });
  }
  return liste;
}

export async function dosyaAgaci(proje: string): Promise<DosyaDugumu[]> {
  masaustuGerek();
  return dugumleriCoz(JSON.parse(await invoke<string>("dosya_agaci", { proje })) as unknown);
}

export async function dosyaOku(proje: string, yol: string): Promise<string> {
  masaustuGerek();
  return invoke<string>("dosya_oku", { proje, yol });
}

export async function dosyaKaydet(proje: string, yol: string, metin: string): Promise<void> {
  masaustuGerek();
  await invoke("dosya_kaydet", { proje, yol, metin });
}

export async function kodYaz(kimlik: string): Promise<string> {
  masaustuGerek();
  return invoke<string>("kod_yaz", { kimlik });
}

export async function sunucuOku(): Promise<{ adres: string; tunel: string }> {
  if (!tauriMi()) {
    return { adres: "", tunel: "" };
  }
  const metin = await invoke<string>("sunucu_oku");
  const veri = JSON.parse(metin) as { adres?: unknown; tunel?: unknown };
  return {
    adres: typeof veri.adres === "string" ? veri.adres : "",
    tunel: typeof veri.tunel === "string" ? veri.tunel : "",
  };
}

export async function sunucuKaydet(adres: string, tunel: string): Promise<void> {
  masaustuGerek();
  await invoke("sunucu_kaydet", { adres, tunel });
}

export async function kaliteNotu(kimlik: string): Promise<string> {
  masaustuGerek();
  return invoke<string>("kalite_notu", { kimlik });
}

export async function sunucuyaAl(): Promise<string> {
  masaustuGerek();
  return invoke<string>("sunucuya_al");
}

function dizi(veri: unknown): string[] {
  if (!Array.isArray(veri)) {
    return [];
  }
  return veri.filter((oge): oge is string => typeof oge === "string");
}
