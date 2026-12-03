import type { Nokta } from "../domain/types";

export const KAT_W = 24;
export const KAT_H = 25;

export type OdaId = "yonetim" | "toplanti" | "urun" | "koridor" | "gelistirme" | "kalite" | "kafe" | "oyun";
export type ZeminTipi = "parke-koyu" | "parke" | "hali-mavi" | "karo" | "vinil" | "dama" | "hali-turuncu";
export type Aktivite = "kahve" | "tv" | "bilardo";

export type MobilyaId =
  | "sandalye"
  | "kitaplik"
  | "bitki"
  | "bitki-buyuk"
  | "koltuk"
  | "sehpa"
  | "toplanti-masasi"
  | "toplanti-sandalye"
  | "dolap"
  | "sunucu"
  | "tahta-ayak"
  | "tezgah"
  | "kahve-makinesi"
  | "buzdolabi"
  | "su-sebili"
  | "yuvarlak-masa"
  | "tabure"
  | "tv"
  | "puf"
  | "bilardo"
  | "langirt"
  | "lamba";

export type DuvarSusuId = "tahta" | "pano" | "saat" | "tablo" | "asansor";

export interface Oda {
  id: OdaId;
  ad: string;
  x: number;
  y: number;
  w: number;
  h: number;
  zemin: ZeminTipi;
  boya: string;
}

export interface Bolme {
  yon: "yatay" | "dikey";
  sabit: number;
  bas: number;
  son: number;
  kapilar: number[];
}

export interface Karo {
  oda: OdaId;
  yurunur: boolean;
}

export interface Masa {
  kimlik: string;
  x: number;
  y: number;
  yaklasim: Nokta;
}

export interface Yuva {
  aktivite: Aktivite;
  x: number;
  y: number;
  hedef: Nokta;
  otur?: boolean;
}

export interface Esya {
  id: MobilyaId;
  x: number;
  y: number;
  ters?: boolean;
}

export interface Hali {
  x: number;
  y: number;
  w: number;
  d: number;
  renk: string;
  kenar: string;
}

export interface DuvarSusu {
  id: DuvarSusuId;
  duvar: "kuzey" | "bati";
  bas: number;
  son: number;
}

export interface Pencere {
  duvar: "kuzey" | "bati";
  konum: number;
}

export interface Kat {
  genislik: number;
  yukseklik: number;
  odalar: Oda[];
  bolmeler: Bolme[];
  karolar: Karo[];
  masalar: Masa[];
  esyalar: Esya[];
  yuvalar: Yuva[];
  halilar: Hali[];
  duvarSusleri: DuvarSusu[];
  pencereler: Pencere[];
  baslangic: Nokta[];
  kapali: Set<string>;
}

export const AYAK_IZI: Partial<Record<MobilyaId, { w: number; d: number }>> = {
  "toplanti-masasi": { w: 2, d: 1 },
  bilardo: { w: 2, d: 1 },
};

const GECILIR = new Set<MobilyaId>(["sandalye", "toplanti-sandalye", "tabure", "puf"]);

export function ayakIzi(esya: Esya): { w: number; d: number } {
  const iz = AYAK_IZI[esya.id] ?? { w: 1, d: 1 };
  return esya.ters ? { w: iz.d, d: iz.w } : iz;
}

const ODALAR: Oda[] = [
  { id: "yonetim", ad: "Genel Müdür", x: 0, y: 0, w: 7, h: 7, zemin: "parke-koyu", boya: "#eadcc6" },
  { id: "toplanti", ad: "Toplantı", x: 7, y: 0, w: 6, h: 7, zemin: "hali-mavi", boya: "#d6e4f2" },
  { id: "urun", ad: "Ürün Stüdyosu", x: 13, y: 0, w: 11, h: 7, zemin: "parke", boya: "#f4e0d4" },
  { id: "koridor", ad: "", x: 0, y: 7, w: 24, h: 2, zemin: "karo", boya: "#ece5da" },
  { id: "gelistirme", ad: "Geliştirme", x: 0, y: 9, w: 12, h: 7, zemin: "parke", boya: "#d8ead5" },
  { id: "kalite", ad: "Kalite Lab", x: 12, y: 9, w: 12, h: 7, zemin: "vinil", boya: "#e4dcf0" },
  { id: "koridor", ad: "", x: 0, y: 16, w: 24, h: 2, zemin: "karo", boya: "#ece5da" },
  { id: "kafe", ad: "Kafe", x: 0, y: 18, w: 9, h: 7, zemin: "dama", boya: "#f6e6c4" },
  { id: "oyun", ad: "Oyun Salonu", x: 9, y: 18, w: 15, h: 7, zemin: "hali-turuncu", boya: "#f4d3cb" },
];

const BOLMELER: Bolme[] = [
  { yon: "yatay", sabit: 7, bas: 0, son: 23, kapilar: [3, 10, 18] },
  { yon: "yatay", sabit: 9, bas: 0, son: 23, kapilar: [5, 17] },
  { yon: "yatay", sabit: 16, bas: 0, son: 23, kapilar: [6, 18] },
  { yon: "yatay", sabit: 18, bas: 0, son: 23, kapilar: [4, 5, 15, 16] },
  { yon: "dikey", sabit: 7, bas: 0, son: 6, kapilar: [] },
  { yon: "dikey", sabit: 13, bas: 0, son: 6, kapilar: [] },
  { yon: "dikey", sabit: 12, bas: 9, son: 15, kapilar: [] },
  { yon: "dikey", sabit: 9, bas: 18, son: 24, kapilar: [21, 22] },
];

const ESYALAR: Esya[] = [
  { id: "bitki-buyuk", x: 0, y: 0 },
  { id: "kitaplik", x: 1, y: 0 },
  { id: "kitaplik", x: 2, y: 0 },
  { id: "bitki", x: 6, y: 0 },
  { id: "lamba", x: 0, y: 3, ters: true },
  { id: "koltuk", x: 0, y: 4, ters: true },
  { id: "koltuk", x: 0, y: 5, ters: true },
  { id: "sehpa", x: 1, y: 5 },

  { id: "bitki", x: 7, y: 0 },
  { id: "bitki", x: 12, y: 0 },
  { id: "toplanti-masasi", x: 9, y: 3 },
  { id: "toplanti-sandalye", x: 9, y: 2 },
  { id: "toplanti-sandalye", x: 10, y: 2 },
  { id: "toplanti-sandalye", x: 9, y: 4 },
  { id: "toplanti-sandalye", x: 10, y: 4 },
  { id: "toplanti-sandalye", x: 8, y: 3 },
  { id: "toplanti-sandalye", x: 11, y: 3 },

  { id: "dolap", x: 13, y: 0 },
  { id: "kitaplik", x: 14, y: 0 },
  { id: "bitki-buyuk", x: 23, y: 0 },
  { id: "puf", x: 22, y: 4 },
  { id: "puf", x: 22, y: 5 },
  { id: "bitki", x: 13, y: 6 },

  { id: "bitki", x: 0, y: 8, ters: true },
  { id: "su-sebili", x: 12, y: 7 },
  { id: "bitki", x: 23, y: 8 },

  { id: "bitki-buyuk", x: 0, y: 9, ters: true },
  { id: "kitaplik", x: 0, y: 13, ters: true },
  { id: "lamba", x: 0, y: 15, ters: true },
  { id: "tahta-ayak", x: 10, y: 9 },
  { id: "bitki", x: 11, y: 15 },

  { id: "tahta-ayak", x: 13, y: 9 },
  { id: "sunucu", x: 22, y: 9 },
  { id: "sunucu", x: 23, y: 9 },
  { id: "bitki", x: 12, y: 15 },
  { id: "bitki-buyuk", x: 23, y: 15 },

  { id: "buzdolabi", x: 0, y: 18, ters: true },
  { id: "tezgah", x: 0, y: 19, ters: true },
  { id: "kahve-makinesi", x: 0, y: 20, ters: true },
  { id: "tezgah", x: 0, y: 21, ters: true },
  { id: "tezgah", x: 0, y: 22, ters: true },
  { id: "bitki-buyuk", x: 0, y: 24, ters: true },
  { id: "yuvarlak-masa", x: 4, y: 21 },
  { id: "tabure", x: 5, y: 21 },
  { id: "yuvarlak-masa", x: 6, y: 23 },
  { id: "tabure", x: 6, y: 22 },
  { id: "bitki", x: 8, y: 18 },

  { id: "tv", x: 12, y: 18 },
  { id: "puf", x: 11, y: 21 },
  { id: "puf", x: 12, y: 21 },
  { id: "puf", x: 13, y: 21 },
  { id: "bilardo", x: 19, y: 21 },
  { id: "langirt", x: 22, y: 23 },
  { id: "bitki-buyuk", x: 9, y: 18 },
  { id: "bitki", x: 23, y: 18 },
  { id: "lamba", x: 17, y: 18 },
];

const YUVALAR: Yuva[] = [
  { aktivite: "kahve", x: 1, y: 20, hedef: { x: 0, y: 20 } },
  { aktivite: "kahve", x: 3, y: 21, hedef: { x: 4, y: 21 } },
  { aktivite: "kahve", x: 5, y: 23, hedef: { x: 6, y: 23 } },
  { aktivite: "kahve", x: 1, y: 19, hedef: { x: 0, y: 19 } },
  { aktivite: "tv", x: 11, y: 21, hedef: { x: 12, y: 18 }, otur: true },
  { aktivite: "tv", x: 12, y: 21, hedef: { x: 12, y: 18 }, otur: true },
  { aktivite: "tv", x: 13, y: 21, hedef: { x: 12, y: 18 }, otur: true },
  { aktivite: "bilardo", x: 18, y: 21, hedef: { x: 19, y: 21 } },
  { aktivite: "bilardo", x: 21, y: 21, hedef: { x: 20, y: 21 } },
  { aktivite: "bilardo", x: 19, y: 22, hedef: { x: 19, y: 21 } },
  { aktivite: "bilardo", x: 20, y: 20, hedef: { x: 20, y: 21 } },
];

const HALILAR: Hali[] = [
  { x: 1.6, y: 1.4, w: 3.8, d: 3.6, renk: "#a8473f", kenar: "#e9c46a" },
  { x: 14.6, y: 1.4, w: 7.4, d: 3.4, renk: "#e9d8a6", kenar: "#d4876a" },
  { x: 1.2, y: 10.2, w: 8.6, d: 3.4, renk: "#7fb7a4", kenar: "#f1f0e1" },
  { x: 13.8, y: 10.2, w: 7.4, d: 3.4, renk: "#9d8ec7", kenar: "#f1ecfa" },
  { x: 10.3, y: 19.8, w: 4.4, d: 2.6, renk: "#4f86c6", kenar: "#ffd166" },
  { x: 17.4, y: 19.6, w: 4.8, d: 3.0, renk: "#2a9d8f", kenar: "#e9f5db" },
];

const DUVAR_SUSLERI: DuvarSusu[] = [
  { id: "saat", duvar: "kuzey", bas: 1.25, son: 1.75 },
  { id: "tablo", duvar: "kuzey", bas: 2.7, son: 3.5 },
  { id: "tahta", duvar: "kuzey", bas: 8.6, son: 10.4 },
  { id: "pano", duvar: "kuzey", bas: 18.0, son: 19.6 },
  { id: "tablo", duvar: "bati", bas: 1.0, son: 2.0 },
  { id: "pano", duvar: "bati", bas: 9.0, son: 10.3 },
  { id: "asansor", duvar: "bati", bas: 15.75, son: 17.25 },
  { id: "tablo", duvar: "bati", bas: 22.3, son: 23.3 },
];

const PENCERELER: Pencere[] = [
  ...[4, 5, 8, 11, 16, 17, 21, 22].map((konum) => ({ duvar: "kuzey" as const, konum })),
  ...[4, 5, 11, 12, 20, 21].map((konum) => ({ duvar: "bati" as const, konum })),
];

const BASLANGIC: Nokta[] = [
  { x: 0, y: 16 },
  { x: 1, y: 17 },
  { x: 1, y: 16 },
  { x: 0, y: 17 },
  { x: 2, y: 16 },
  { x: 2, y: 17 },
  { x: 3, y: 16 },
  { x: 3, y: 17 },
];

function kenarAnahtari(a: Nokta, b: Nokta): string {
  if (a.y !== b.y) {
    return `y:${a.x},${Math.max(a.y, b.y)}`;
  }
  return `x:${Math.max(a.x, b.x)},${a.y}`;
}

export function kenarKapali(kat: Kat, a: Nokta, b: Nokta): boolean {
  return kat.kapali.has(kenarAnahtari(a, b));
}

export function katPlaniniKur(masalar: { id: string; x: number; y: number }[]): Kat {
  const karolar: Karo[] = Array.from({ length: KAT_W * KAT_H }, () => ({ oda: "koridor" as OdaId, yurunur: true }));
  for (const oda of ODALAR) {
    for (let y = oda.y; y < oda.y + oda.h; y += 1) {
      for (let x = oda.x; x < oda.x + oda.w; x += 1) {
        karolar[y * KAT_W + x] = { oda: oda.id, yurunur: true };
      }
    }
  }

  const kapali = new Set<string>();
  for (const bolme of BOLMELER) {
    for (let i = bolme.bas; i <= bolme.son; i += 1) {
      if (bolme.kapilar.includes(i)) {
        continue;
      }
      kapali.add(bolme.yon === "yatay" ? `y:${i},${bolme.sabit}` : `x:${bolme.sabit},${i}`);
    }
  }

  const engelle = (x: number, y: number, neden: string) => {
    const karo = karolar[y * KAT_W + x];
    if (!karo || x < 0 || y < 0 || x >= KAT_W || y >= KAT_H) {
      throw new Error(`${neden} dışarıda: ${x},${y}`);
    }
    karo.yurunur = false;
  };

  for (const esya of ESYALAR) {
    if (GECILIR.has(esya.id)) {
      continue;
    }
    const iz = ayakIzi(esya);
    for (let j = 0; j < iz.d; j += 1) {
      for (let i = 0; i < iz.w; i += 1) {
        engelle(esya.x + i, esya.y + j, esya.id);
      }
    }
  }

  const masaSonuc: Masa[] = masalar.map((masa) => {
    engelle(masa.x, masa.y, `Masa ${masa.id}`);
    return { kimlik: masa.id, x: masa.x, y: masa.y, yaklasim: { x: masa.x, y: masa.y - 1 } };
  });
  for (const masa of masaSonuc) {
    if (!karolar[masa.yaklasim.y * KAT_W + masa.yaklasim.x]?.yurunur) {
      throw new Error(`Masanın oturağı kapalı: ${masa.kimlik}`);
    }
  }

  return {
    genislik: KAT_W,
    yukseklik: KAT_H,
    odalar: ODALAR,
    bolmeler: BOLMELER,
    karolar,
    masalar: masaSonuc,
    esyalar: ESYALAR,
    yuvalar: YUVALAR,
    halilar: HALILAR,
    duvarSusleri: DUVAR_SUSLERI,
    pencereler: PENCERELER,
    baslangic: BASLANGIC,
    kapali,
  };
}

export function yurunurIzgarasi(kat: Kat): boolean[][] {
  const izgara: boolean[][] = [];
  for (let y = 0; y < kat.yukseklik; y += 1) {
    const satir: boolean[] = [];
    for (let x = 0; x < kat.genislik; x += 1) {
      satir.push(kat.karolar[y * kat.genislik + x]?.yurunur ?? false);
    }
    izgara.push(satir);
  }
  return izgara;
}

export function odaAt(kat: Kat, x: number, y: number): Oda | undefined {
  const karo = kat.karolar[y * kat.genislik + x];
  if (!karo) {
    return undefined;
  }
  return kat.odalar.find((oda) => oda.id === karo.oda && x >= oda.x && x < oda.x + oda.w && y >= oda.y && y < oda.y + oda.h);
}
