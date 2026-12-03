export interface Nokta {
  x: number;
  y: number;
}

export interface Cizim {
  ten: string;
  sac: string;
  sacTipi: "kisa" | "atkuyruk" | "kivircik" | "bob" | "topuz" | "kasket";
  ust: string;
  alt: string;
  aksesuar: "yok" | "gozluk" | "kasket";
  boy: number;
  govde: number;
}

export interface KisiKaydi {
  id: string;
  ad: string;
  rol: string;
  ekip: string;
  masa: Nokta;
  gorunum: string;
  cizim: Cizim;
}

export const EKIP_AD: Record<string, string> = {
  yonetim: "Yönetim",
  urun: "Ürün",
  gelistirme: "Geliştirme",
  kalite: "Kalite",
};

export function kadroyuCoz(veri: unknown): KisiKaydi[] {
  if (!Array.isArray(veri)) {
    throw new Error("Kadro listesi bekleniyordu");
  }
  return veri.map((kayit) => {
    if (!kayit || typeof kayit !== "object") {
      throw new Error("Kadro kaydı bozuk");
    }
    const k = kayit as Partial<KisiKaydi>;
    if (!k.id || !k.ad || !k.rol || !k.ekip || !k.masa || !k.gorunum || !k.cizim) {
      throw new Error("Kadro kaydında eksik alan var");
    }
    return k as KisiKaydi;
  });
}

export function ilkAd(ad: string): string {
  return ad.split(" ")[0] ?? ad;
}
