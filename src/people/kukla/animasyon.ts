export type KuklaHal = "bekle" | "yuru" | "otur-yaz" | "kahve" | "tv" | "bilardo";
export type Tepki = "elSalla" | "zipla";

export interface Poz {
  bedenY: number;
  egim: number;
  nefes: number;
  kafaAci: number;
  kafaY: number;
  kolA: number;
  kolO: number;
  bacakA: number;
  bacakO: number;
  bacakBoy: number;
  ziplama: number;
  agizAcik: number;
}

export const DURUS: Poz = {
  bedenY: 0,
  egim: 0,
  nefes: 1,
  kafaAci: 0,
  kafaY: 0,
  kolA: 0.08,
  kolO: -0.08,
  bacakA: 0,
  bacakO: 0,
  bacakBoy: 1,
  ziplama: 0,
  agizAcik: 0,
};

function dongu(t: number, sure: number): number {
  return (t % sure) / sure;
}

function yumusat(a: number, b: number, t: number): number {
  const k = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return k * k * (3 - 2 * k);
}

export function pozHesapla(hal: KuklaHal, t: number, faz: number, tohum: number): Poz {
  const p: Poz = { ...DURUS };
  const nefes = Math.sin(t * 2.2 + tohum);
  p.nefes = 1 + nefes * 0.018;
  p.bedenY = nefes * 0.5;
  switch (hal) {
    case "bekle": {
      p.kolA = 0.08 + Math.sin(t * 1.3 + tohum) * 0.04;
      p.kolO = -0.08 - Math.sin(t * 1.3 + tohum) * 0.04;
      const bakis = dongu(t + tohum * 3, 7);
      p.kafaAci = Math.sin(t * 0.7 + tohum) * 0.04 + (bakis > 0.7 && bakis < 0.85 ? -0.12 : 0);
      break;
    }
    case "yuru": {
      const s = Math.sin(faz);
      p.bacakA = s * 0.55;
      p.bacakO = -s * 0.55;
      p.kolA = -s * 0.5 + 0.05;
      p.kolO = s * 0.5 - 0.05;
      p.bedenY = -Math.abs(Math.cos(faz)) * 3.2;
      p.egim = 0.07;
      p.kafaAci = Math.sin(faz * 2) * 0.03;
      p.nefes = 1 + Math.abs(Math.cos(faz)) * 0.02;
      break;
    }
    case "otur-yaz": {
      p.bedenY = 9;
      p.bacakA = -1.35;
      p.bacakO = -1.35;
      p.bacakBoy = 0.8;
      p.egim = 0.08;
      const ara = dongu(t + tohum * 2, 6.5) > 0.8;
      if (ara) {
        p.kolA = -0.75;
        p.kolO = -0.8;
        p.kafaAci = -0.1;
        p.egim = -0.02;
      } else {
        p.kolA = -1.05 + Math.sin(t * 17) * 0.07;
        p.kolO = -1.1 + Math.sin(t * 17 + 1.7) * 0.07;
        p.kafaAci = Math.sin(t * 1.6) * 0.04 + 0.04;
      }
      break;
    }
    case "kahve": {
      const c = dongu(t + tohum, 5.2);
      const kaldir = yumusat(0.0, 0.18, c) * (1 - yumusat(0.36, 0.52, c));
      p.kolO = -0.55 - kaldir * 1.75;
      p.kolA = 0.06;
      p.kafaAci = -kaldir * 0.14;
      break;
    }
    case "tv": {
      p.bedenY = 12;
      p.bacakA = -1.4;
      p.bacakO = -1.4;
      p.bacakBoy = 0.85;
      p.kolA = -0.65;
      p.kolO = -0.7;
      const c = dongu(t + tohum * 4, 7.5);
      if (c > 0.82) {
        const g = Math.sin((c - 0.82) * 60);
        p.bedenY += -Math.abs(g) * 2.5;
        p.kafaAci = -0.16;
        p.agizAcik = 1;
        p.kolO = -1.3;
      }
      break;
    }
    case "bilardo": {
      const c = dongu(t + tohum, 4.8);
      p.egim = 0.34 * yumusat(0, 0.12, c) * (1 - yumusat(0.78, 0.95, c));
      p.bedenY = 3 * p.egim;
      p.kolA = -1.25 * (p.egim / 0.34) - 0.05;
      const vurus = c > 0.2 && c < 0.75 ? Math.sin((c - 0.2) * 34) : 0;
      p.kolO = -0.55 + vurus * 0.32;
      p.kafaAci = -p.egim * 0.4;
      break;
    }
  }
  return p;
}

export function tepkiUygula(p: Poz, tepki: Tepki, ilerleme: number, t: number) {
  if (tepki === "elSalla") {
    const zarf = Math.min(1, ilerleme * 6, (1 - ilerleme) * 6);
    p.kolO += (-2.7 + Math.sin(t * 15) * 0.38 - p.kolO) * zarf;
    p.kafaAci += 0.08 * zarf;
    p.agizAcik = Math.max(p.agizAcik, zarf > 0.5 ? 1 : 0);
  } else {
    const yukseklik = Math.sin(Math.PI * ilerleme);
    p.ziplama = -yukseklik * 16;
    p.nefes *= ilerleme < 0.12 || ilerleme > 0.88 ? 0.92 : 1.04;
    p.kolA = 0.6 * yukseklik;
    p.kolO = -0.6 * yukseklik;
    p.agizAcik = 1;
  }
}

export function pozKaristir(simdiki: Poz, hedef: Poz, k: number) {
  for (const anahtar of Object.keys(simdiki) as (keyof Poz)[]) {
    simdiki[anahtar] += (hedef[anahtar] - simdiki[anahtar]) * k;
  }
}
