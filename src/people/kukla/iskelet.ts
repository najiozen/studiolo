import Phaser from "phaser";
import type { KisiKaydi } from "../../domain/types";
import { OLCEK, resim } from "../../office/dunya/ciz";
import { DURUS, type KuklaHal, type Poz, type Tepki, pozHesapla, pozKaristir, tepkiUygula } from "./animasyon";
import { AGIZ_X, AGIZ_Y, GOZ_X, GOZ_Y, type ParcaAnahtarlari, ortakParcalar, parcalariHazirla } from "./parcalar";

export type Bakis = "ne" | "nw" | "se" | "sw";

const KALCA_Y = -21;
const OMUZ_Y = -45;
const BOYUN_Y = -47;
const DONUS_SURE = 0.18;
const TEPKI_SURE: Record<Tepki, number> = { elSalla: 1.5, zipla: 0.55 };
const O = 1 / OLCEK;

export const KUKLA_BOY = 96;

export class Kukla {
  readonly kok: Phaser.GameObjects.Container;
  private readonly beden: Phaser.GameObjects.Container;
  private readonly govde: Phaser.GameObjects.Image;
  private readonly kafa: Phaser.GameObjects.Container;
  private readonly kafaResim: Phaser.GameObjects.Image;
  private readonly gozler: Phaser.GameObjects.Image;
  private readonly agiz: Phaser.GameObjects.Image;
  private readonly gozluk: Phaser.GameObjects.Image | null;
  private readonly kolA: Phaser.GameObjects.Container;
  private readonly kolO: Phaser.GameObjects.Container;
  private readonly bacakA: Phaser.GameObjects.Image;
  private readonly bacakO: Phaser.GameObjects.Image;
  private readonly golge: Phaser.GameObjects.Image;
  private readonly halka: Phaser.GameObjects.Image;
  private readonly kupa: Phaser.GameObjects.Image;
  private readonly isteka: Phaser.GameObjects.Image;
  private readonly anahtarlar: ParcaAnahtarlari;
  private readonly boy: number;
  private readonly tohum = Math.random() * 10;

  private onMu = true;
  private isaret = 1;
  private hedefOn = true;
  private hedefIsaret = 1;
  private donus = 1;
  private suankiHal: KuklaHal = "bekle";
  private readonly poz: Poz = { ...DURUS };
  private zaman = Math.random() * 5;
  private faz = 0;
  private tepkiDurum: { tur: Tepki; gecen: number } | null = null;
  private kirpma = 0;
  private sonrakiKirpma = 1 + Math.random() * 3;
  private secili = false;
  private vurgu = 0;
  private vurguHedef = 0;
  yuruHizi = 1;

  constructor(scene: Phaser.Scene, kisi: KisiKaydi) {
    ortakParcalar(scene);
    this.anahtarlar = parcalariHazirla(scene, kisi);
    this.boy = kisi.cizim.boy || 1;
    const a = this.anahtarlar;
    const kolX = 12.5 + Math.max(0, kisi.cizim.govde - 8);

    this.golge = resim(scene, 0, 0, "kukla-golge");
    this.halka = resim(scene, 0, 0, "kukla-halka");
    this.halka.setVisible(false);

    this.bacakA = resim(scene, -5, KALCA_Y, a.bacakUzak);
    this.bacakO = resim(scene, 5, KALCA_Y, a.bacak);
    this.govde = resim(scene, 0, KALCA_Y + 2, a.govdeOn);

    this.kolA = scene.add.container(-kolX, OMUZ_Y, [resim(scene, 0, 0, a.kolUzak)]);
    this.kupa = resim(scene, 2, 21, "kukla-kupa");
    this.isteka = resim(scene, 0, 21, "kukla-isteka");
    this.isteka.setRotation(0.8);
    this.kupa.setVisible(false);
    this.isteka.setVisible(false);
    this.kolO = scene.add.container(kolX, OMUZ_Y, [this.isteka, resim(scene, 0, 0, a.kol), this.kupa]);

    this.kafaResim = resim(scene, 0, 0, a.kafaOn);
    this.gozler = resim(scene, GOZ_X, GOZ_Y, "kukla-gozler");
    this.agiz = resim(scene, AGIZ_X, AGIZ_Y, "kukla-agiz");
    const kafaParcalari: Phaser.GameObjects.GameObject[] = [this.kafaResim, this.gozler, this.agiz];
    this.gozluk = null;
    if (kisi.cizim.aksesuar === "gozluk") {
      this.gozluk = resim(scene, GOZ_X, GOZ_Y, "kukla-gozluk");
      kafaParcalari.push(this.gozluk);
    }
    this.kafa = scene.add.container(0, BOYUN_Y, kafaParcalari);

    this.beden = scene.add.container(0, 0, [this.kolA, this.bacakA, this.bacakO, this.govde, this.kolO, this.kafa]);
    this.beden.setScale(this.boy);
    this.kok = scene.add.container(0, 0, [this.golge, this.halka, this.beden]);
  }

  konum(x: number, y: number, derinlik = y) {
    this.kok.setPosition(x, y);
    this.kok.setDepth(derinlik + 0.5);
  }

  yon(bakis: Bakis) {
    const on = bakis === "se" || bakis === "sw";
    const isaret = bakis === "se" || bakis === "ne" ? 1 : -1;
    if (on === this.hedefOn && isaret === this.hedefIsaret) {
      return;
    }
    this.hedefOn = on;
    this.hedefIsaret = isaret;
    this.donus = 0;
  }

  hal(hal: KuklaHal) {
    if (hal === this.suankiHal) {
      return;
    }
    this.suankiHal = hal;
    this.kupa.setVisible(hal === "kahve");
    this.isteka.setVisible(hal === "bilardo");
  }

  get halAdi(): KuklaHal {
    return this.suankiHal;
  }

  tepki(tur: Tepki) {
    if (this.tepkiDurum && this.tepkiDurum.tur === tur) {
      return;
    }
    this.tepkiDurum = { tur, gecen: 0 };
  }

  sec(secili: boolean) {
    this.secili = secili;
    this.halka.setVisible(secili);
  }

  vurgula(acik: boolean) {
    this.vurguHedef = acik ? 1 : 0;
  }

  get yukseklik(): number {
    return KUKLA_BOY * this.boy;
  }

  guncelle(dt: number) {
    this.zaman += dt;
    if (this.suankiHal === "yuru") {
      this.faz += dt * 10.5 * this.yuruHizi;
    }
    const hedef = pozHesapla(this.suankiHal, this.zaman, this.faz, this.tohum);
    if (this.tepkiDurum) {
      this.tepkiDurum.gecen += dt;
      const sure = TEPKI_SURE[this.tepkiDurum.tur];
      const ilerleme = this.tepkiDurum.gecen / sure;
      if (ilerleme >= 1) {
        this.tepkiDurum = null;
      } else {
        tepkiUygula(hedef, this.tepkiDurum.tur, ilerleme, this.zaman);
      }
    }
    const k = 1 - Math.exp(-dt * (this.suankiHal === "yuru" ? 22 : 12));
    pozKaristir(this.poz, hedef, k);
    if (this.tepkiDurum?.tur === "zipla") {
      this.poz.ziplama = hedef.ziplama;
    }

    if (this.donus < 1) {
      this.donus = Math.min(1, this.donus + dt / DONUS_SURE);
      if (this.donus >= 0.5 && (this.onMu !== this.hedefOn || this.isaret !== this.hedefIsaret)) {
        this.onMu = this.hedefOn;
        this.isaret = this.hedefIsaret;
        const a = this.anahtarlar;
        this.kafaResim.setTexture(this.onMu ? a.kafaOn : a.kafaArka);
        this.govde.setTexture(this.onMu ? a.govdeOn : a.govdeArka);
        this.gozler.setVisible(this.onMu);
        this.agiz.setVisible(this.onMu);
        this.gozluk?.setVisible(this.onMu);
      }
    }
    const donusOlcek = Math.max(0.12, Math.abs(Math.cos(Math.PI * this.donus)));

    this.sonrakiKirpma -= dt;
    if (this.sonrakiKirpma <= 0) {
      this.kirpma = 0.14;
      this.sonrakiKirpma = 2 + Math.random() * 3.5;
    }
    if (this.kirpma > 0) {
      this.kirpma = Math.max(0, this.kirpma - dt);
    }
    const kirp = this.kirpma > 0 ? 1 - Math.sin((1 - this.kirpma / 0.14) * Math.PI) * 0.9 : 1;
    this.gozler.setScale(O, O * kirp);

    this.vurgu += (this.vurguHedef - this.vurgu) * (1 - Math.exp(-dt * 14));
    const buyut = 1 + this.vurgu * 0.06;
    const p = this.poz;
    this.beden.setScale(this.isaret * this.boy * buyut * donusOlcek, this.boy * buyut);
    this.beden.y = p.bedenY + p.ziplama;
    this.beden.rotation = p.egim * this.isaret;
    this.govde.setScale(O, O * p.nefes);
    this.kafa.y = BOYUN_Y + p.kafaY + (1 - p.nefes) * 20;
    this.kafa.rotation = p.kafaAci;
    this.kolA.rotation = p.kolA;
    this.kolO.rotation = p.kolO;
    this.kupa.rotation = -p.kolO;
    this.bacakA.rotation = p.bacakA;
    this.bacakO.rotation = p.bacakO;
    this.bacakA.setScale(O, O * p.bacakBoy);
    this.bacakO.setScale(O, O * p.bacakBoy);
    this.agiz.setTexture(p.agizAcik > 0.5 ? "kukla-agiz-acik" : "kukla-agiz");
    const zipla = Math.min(1, -p.ziplama / 16);
    this.golge.setScale(O * (1 - zipla * 0.35), O * (1 - zipla * 0.35));
    this.golge.setAlpha(1 - zipla * 0.4);
    if (this.secili) {
      const n = Math.sin(this.zaman * 4);
      this.halka.setAlpha(0.65 + n * 0.3);
      this.halka.setScale(O * (1 + n * 0.05));
    }
  }
}
