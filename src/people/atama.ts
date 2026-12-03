import type { Aktivite, Yuva } from "../office/plan";

const SIRA: Aktivite[] = ["kahve", "tv", "bilardo"];

export interface Atama {
  aktivite: Aktivite;
  yuva: Yuva;
}

function anahtar(x: number, y: number): string {
  return `${x},${y}`;
}

export function aktiviteAta(kisiSayisi: number, yuvalar: Yuva[]): Atama[] {
  const kullanilan = new Set<string>();
  const sonuc: Atama[] = [];
  for (let i = 0; i < kisiSayisi; i += 1) {
    const aktivite = SIRA[i % SIRA.length];
    const yuva = yuvalar.find((aday) => aday.aktivite === aktivite && !kullanilan.has(anahtar(aday.x, aday.y)));
    if (!aktivite || !yuva) {
      throw new Error("Aktivite yuvası yetmedi");
    }
    kullanilan.add(anahtar(yuva.x, yuva.y));
    sonuc.push({ aktivite, yuva });
  }
  return sonuc;
}
