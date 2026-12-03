export interface KisiDurumu {
  hal: "calisiyor" | "dusunuyor";
  metin: string;
}

export type KisiHali = "bosta" | "yolda" | "calisiyor" | "dusunuyor";

export interface OfisHareket {
  iseBasla: (kimlik: string) => void;
  isiBitir: (kimlik: string) => void;
  durum: (kimlik: string, durum: KisiDurumu | null) => void;
}

export interface EkranNoktasi {
  x: number;
  y: number;
}

export interface OfisKontrol extends OfisHareket {
  odakla: (kimlik: string) => void;
  birak: () => void;
  sec: (kimlik: string | null) => void;
  yakinlastir: (carpan: number) => void;
  sigdir: () => void;
  kenarBosluk: (sag: number) => void;
  ekranKonumu: (kimlik: string) => EkranNoktasi | null;
  hal: (kimlik: string) => KisiHali;
}

export interface OfisOlaylari {
  secildi: (kimlik: string) => void;
  haliDegisti: (kimlik: string, hal: KisiHali, metin: string | null) => void;
}

export function durumKisalt(ad: string, metin: string, sinir = 70): string {
  let tek = metin.replace(/\s+/g, " ").trim();
  const ilk = ad.split(" ")[0] ?? "";
  if (ilk && tek.toLocaleLowerCase("tr").startsWith(`${ilk.toLocaleLowerCase("tr")} `)) {
    tek = tek.slice(ilk.length + 1);
    tek = tek.charAt(0).toLocaleUpperCase("tr") + tek.slice(1);
  }
  return tek.length > sinir ? `${tek.slice(0, sinir - 1)}…` : tek;
}
