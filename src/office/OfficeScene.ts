import Phaser from "phaser";
import type { KisiKaydi } from "../domain/types";
import { katVeKadro, kisileriYerlestir, type KisilerApi } from "../people/kisiler";
import { dunyayiKur } from "./dunya/kur";
import { Kamera } from "./kamera";
import type { OfisKontrol, OfisOlaylari } from "./kontrol";
import { ortamiKur } from "./ortam";
import { DUNYA_H, DUNYA_W } from "./projection";

interface SahneVerisi {
  kadro: KisiKaydi[];
  olaylar: OfisOlaylari;
  hazir: (kontrol: OfisKontrol) => void;
}

export class OfficeScene extends Phaser.Scene {
  private kadro: KisiKaydi[] = [];
  private olaylar!: OfisOlaylari;
  private hazir: (kontrol: OfisKontrol) => void = () => {};
  private kamera!: Kamera;
  private kisiler!: KisilerApi;

  constructor() {
    super("ofis");
  }

  init(veri: SahneVerisi) {
    this.kadro = veri.kadro;
    this.olaylar = veri.olaylar;
    this.hazir = veri.hazir;
  }

  create() {
    const kat = katVeKadro(this.kadro);
    const dunya = dunyayiKur(this, kat, this.kadro);
    const ortam = ortamiKur(this, dunya);
    this.kamera = new Kamera(this, { x: 0, y: 0, w: DUNYA_W, h: DUNYA_H });
    this.kisiler = kisileriYerlestir(this, kat, this.kadro, dunya, ortam, {
      sec: (kimlik) => this.olaylar.secildi(kimlik),
      tiklamaGecerli: () => this.kamera.tiklamaGecerli(),
      olcek: () => Math.min(this.kamera.olcek, 2.6),
      haliDegisti: (kimlik, hal, metin) => this.olaylar.haliDegisti(kimlik, hal, metin),
    });
    const kisiler = this.kisiler;
    const kamera = this.kamera;
    this.hazir({
      iseBasla: (kimlik) => kisiler.iseBasla(kimlik),
      isiBitir: (kimlik) => kisiler.isiBitir(kimlik),
      durum: (kimlik, durum) => kisiler.durum(kimlik, durum),
      odakla: (kimlik) => kamera.odakla(() => kisiler.basUstu(kimlik)),
      birak: () => kamera.birak(),
      sec: (kimlik) => kisiler.sec(kimlik),
      yakinlastir: (carpan) => kamera.yakinlastir(carpan),
      sigdir: () => kamera.sigdir(),
      kenarBosluk: (sag) => kamera.kenarBosluk(sag),
      ekranKonumu: (kimlik) => {
        const nokta = kisiler.basUstu(kimlik);
        return nokta ? kamera.ekranaCevir(nokta) : null;
      },
      hal: (kimlik) => kisiler.hal(kimlik),
    });
  }

  update(_zaman: number, fark: number) {
    const dt = Math.min(fark / 1000, 0.05);
    this.kamera.guncelle(dt);
    this.kisiler.guncelle(dt);
  }
}
