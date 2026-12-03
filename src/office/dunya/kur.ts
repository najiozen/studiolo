import Phaser from "phaser";
import type { KisiKaydi } from "../../domain/types";
import { karoMerkezi } from "../projection";
import { ayakIzi, type Kat } from "../plan";
import { type Nokta2, resim } from "./ciz";
import { isikHuzmeleri } from "./isik";
import { KAHVE_BUHAR, bolmeDokusu, masaDokusu, mobilyaDokusu, sandalyeDokusu } from "./mobilya";
import { zeminiPisir } from "./zemin";

export interface Yerlesik {
  x: number;
  y: number;
  ters: boolean;
  derinlik: number;
}

export interface Dunya {
  masalar: Map<string, Yerlesik & { gorsel: Phaser.GameObjects.Image }>;
  bitkiler: Phaser.GameObjects.Image[];
  buharlar: Nokta2[];
  tvler: Yerlesik[];
  sunucular: Yerlesik[];
  isik: Phaser.GameObjects.Image;
}

const GECILIR_DERINLIK = new Set(["sandalye", "toplanti-sandalye", "tabure", "puf"]);

export function dunyayiKur(scene: Phaser.Scene, kat: Kat, kadro: KisiKaydi[]): Dunya {
  zeminiPisir(scene, kat);

  const bolme = bolmeDokusu(scene);
  for (const b of kat.bolmeler) {
    for (let i = b.bas; i <= b.son; i += 1) {
      if (b.kapilar.includes(i)) {
        continue;
      }
      const yer = b.yon === "yatay" ? karoMerkezi(i, b.sabit) : karoMerkezi(b.sabit, i);
      const img = resim(scene, yer.x, yer.y, bolme, b.yon === "dikey");
      img.setDepth(yer.y - 12);
    }
  }

  const dunya: Dunya = {
    masalar: new Map(),
    bitkiler: [],
    buharlar: [],
    tvler: [],
    sunucular: [],
    isik: isikHuzmeleri(scene, kat),
  };

  kat.esyalar.forEach((esya, sira) => {
    const yer = karoMerkezi(esya.x, esya.y);
    const ters = Boolean(esya.ters);
    const img = resim(scene, yer.x, yer.y, mobilyaDokusu(scene, esya.id, sira), ters);
    const iz = ayakIzi(esya);
    const on = karoMerkezi(esya.x + iz.w - 1, esya.y + iz.d - 1);
    const derinlik = GECILIR_DERINLIK.has(esya.id) ? yer.y - 3 : on.y;
    img.setDepth(derinlik);
    const kayit = { x: yer.x, y: yer.y, ters, derinlik };
    if (esya.id === "bitki" || esya.id === "bitki-buyuk") {
      dunya.bitkiler.push(img);
    } else if (esya.id === "kahve-makinesi") {
      dunya.buharlar.push({ x: yer.x + (ters ? -KAHVE_BUHAR.x : KAHVE_BUHAR.x), y: yer.y + KAHVE_BUHAR.y });
    } else if (esya.id === "tv") {
      dunya.tvler.push(kayit);
    } else if (esya.id === "sunucu") {
      dunya.sunucular.push(kayit);
    }
  });

  for (const masa of kat.masalar) {
    const ekip = kadro.find((kisi) => kisi.id === masa.kimlik)?.ekip ?? "";
    const yer = karoMerkezi(masa.x, masa.y);
    const oturak = karoMerkezi(masa.yaklasim.x, masa.yaklasim.y);
    const sandalye = resim(scene, oturak.x, oturak.y, sandalyeDokusu(scene, ekip));
    sandalye.setDepth(oturak.y - 3);
    const gorsel = resim(scene, yer.x, yer.y, masaDokusu(scene, ekip));
    gorsel.setDepth(yer.y);
    dunya.masalar.set(masa.kimlik, { x: yer.x, y: yer.y, ters: false, derinlik: yer.y, gorsel });
  }

  return dunya;
}
