import Phaser from "phaser";

interface Dikdortgen {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Nokta {
  x: number;
  y: number;
}

const UST_CSS = 64;
const ALT_CSS = 112;
const SURUKLE_ESIK = 6;

export class Kamera {
  private readonly scene: Phaser.Scene;
  private readonly cam: Phaser.Cameras.Scene2D.Camera;
  private readonly dunya: Dikdortgen;
  private zoom = 1;
  private hedefZoom = 1;
  private merkez: Nokta;
  private hedefMerkez: Nokta;
  private hiz: Nokta = { x: 0, y: 0 };
  private capa: { dunya: Nokta; ekran: Nokta } | null = null;
  private takip: (() => Nokta | null) | null = null;
  private sag = 0;
  private sagGorunen = 0;
  private sigan = 1;
  private oto = true;
  private suruklendi = false;
  private surukleniyor = false;
  private sonHareket = 0;

  constructor(scene: Phaser.Scene, dunya: Dikdortgen) {
    this.scene = scene;
    this.cam = scene.cameras.main;
    this.dunya = dunya;
    this.merkez = { x: dunya.x + dunya.w / 2, y: dunya.y + dunya.h / 2 };
    this.hedefMerkez = { ...this.merkez };
    this.sigdir(false);
    this.gezintiyiKur();
    scene.scale.on("resize", () => {
      this.siganiHesapla();
      if (this.oto) {
        this.sigdir(false);
      } else {
        this.hedefZoom = Phaser.Math.Clamp(this.hedefZoom, this.minZoom, this.maxZoom);
      }
    });
  }

  private get dpr(): number {
    return window.devicePixelRatio || 1;
  }

  private get minZoom(): number {
    return this.sigan * 0.6;
  }

  private get maxZoom(): number {
    return Math.max(this.sigan * 3.4, 1.9 * this.dpr);
  }

  get olcek(): number {
    return this.dpr / this.zoom;
  }

  private serbestMerkez(sag = this.sagGorunen): Nokta {
    const w = this.cam.width;
    const h = this.cam.height;
    const ust = UST_CSS * this.dpr;
    const alt = ALT_CSS * this.dpr;
    return { x: (w - sag * this.dpr) / 2, y: ust + (h - ust - alt) / 2 };
  }

  private siganiHesapla() {
    const w = this.cam.width - this.sag * this.dpr;
    const h = this.cam.height - (UST_CSS + ALT_CSS) * this.dpr;
    this.sigan = Math.max(0.05, Math.min(w / this.dunya.w, h / this.dunya.h) * 0.98);
  }

  private sinirla(nokta: Nokta): Nokta {
    const pay = 120;
    return {
      x: Phaser.Math.Clamp(nokta.x, this.dunya.x - pay, this.dunya.x + this.dunya.w + pay),
      y: Phaser.Math.Clamp(nokta.y, this.dunya.y - pay, this.dunya.y + this.dunya.h + pay),
    };
  }

  sigdir(animasyon = true) {
    this.siganiHesapla();
    this.oto = true;
    this.takip = null;
    this.capa = null;
    this.hiz = { x: 0, y: 0 };
    this.hedefZoom = this.sigan;
    this.hedefMerkez = { x: this.dunya.x + this.dunya.w / 2, y: this.dunya.y + this.dunya.h / 2 };
    if (!animasyon) {
      this.zoom = this.hedefZoom;
      this.merkez = { ...this.hedefMerkez };
      this.sagGorunen = this.sag;
      this.uygula();
    }
  }

  yakinlastir(carpan: number, ekran?: Nokta) {
    this.oto = false;
    const yeni = Phaser.Math.Clamp(this.hedefZoom * carpan, this.minZoom, this.maxZoom);
    if (ekran && !this.takip) {
      const f = this.serbestMerkez();
      this.capa = {
        ekran,
        dunya: { x: this.merkez.x + (ekran.x - f.x) / this.zoom, y: this.merkez.y + (ekran.y - f.y) / this.zoom },
      };
    } else {
      this.capa = null;
    }
    this.hedefZoom = yeni;
  }

  odakla(konum: () => Nokta | null) {
    this.oto = false;
    this.takip = konum;
    this.capa = null;
    this.hiz = { x: 0, y: 0 };
    this.hedefZoom = Phaser.Math.Clamp(Math.max(this.hedefZoom, this.sigan * 1.9), this.minZoom, this.maxZoom);
  }

  birak() {
    this.takip = null;
  }

  kenarBosluk(sag: number) {
    this.sag = Math.max(0, sag);
    this.siganiHesapla();
    if (this.oto) {
      this.hedefZoom = this.sigan;
    }
  }

  tiklamaGecerli(): boolean {
    return !this.suruklendi;
  }

  private gezintiyiKur() {
    const input = this.scene.input;
    input.mouse?.disableContextMenu();
    input.on("pointerdown", () => {
      this.suruklendi = false;
      this.surukleniyor = true;
      this.hiz = { x: 0, y: 0 };
      this.sonHareket = performance.now();
    });
    input.on("pointermove", (isaret: Phaser.Input.Pointer) => {
      if (!isaret.isDown || !this.surukleniyor) {
        return;
      }
      if (!this.suruklendi && isaret.getDistance() < SURUKLE_ESIK * this.dpr) {
        return;
      }
      if (!this.suruklendi) {
        this.suruklendi = true;
        this.oto = false;
        this.takip = null;
        this.capa = null;
        this.scene.game.canvas.style.cursor = "grabbing";
      }
      const dx = (isaret.x - isaret.prevPosition.x) / this.zoom;
      const dy = (isaret.y - isaret.prevPosition.y) / this.zoom;
      this.merkez = this.sinirla({ x: this.merkez.x - dx, y: this.merkez.y - dy });
      this.hedefMerkez = { ...this.merkez };
      const simdi = performance.now();
      const dt = Math.max(1, simdi - this.sonHareket) / 1000;
      this.sonHareket = simdi;
      this.hiz = { x: this.hiz.x * 0.6 + (-dx / dt) * 0.4, y: this.hiz.y * 0.6 + (-dy / dt) * 0.4 };
    });
    const birakildi = () => {
      if (!this.surukleniyor) {
        return;
      }
      this.surukleniyor = false;
      this.scene.game.canvas.style.cursor = "";
      if (performance.now() - this.sonHareket > 90) {
        this.hiz = { x: 0, y: 0 };
      }
    };
    input.on("pointerup", birakildi);
    input.on("pointerupoutside", birakildi);
    input.on("wheel", (isaret: Phaser.Input.Pointer, _uzerinde: unknown, _dx: number, dy: number) => {
      const carpan = Math.exp(-Phaser.Math.Clamp(dy, -200, 200) * 0.0016);
      this.yakinlastir(carpan, { x: isaret.x, y: isaret.y });
    });
    this.scene.game.canvas.addEventListener("wheel", (olay) => olay.preventDefault(), { passive: false });
  }

  guncelle(dt: number) {
    const k = 1 - Math.exp(-dt * 7.5);
    this.sagGorunen += (this.sag - this.sagGorunen) * k;
    this.zoom = Math.exp(Math.log(this.zoom) + (Math.log(this.hedefZoom) - Math.log(this.zoom)) * k);

    if (this.takip) {
      const hedef = this.takip();
      if (hedef) {
        this.hedefMerkez = hedef;
      }
    }

    if (this.capa) {
      const f = this.serbestMerkez();
      this.merkez = {
        x: this.capa.dunya.x - (this.capa.ekran.x - f.x) / this.zoom,
        y: this.capa.dunya.y - (this.capa.ekran.y - f.y) / this.zoom,
      };
      this.hedefMerkez = { ...this.merkez };
      if (Math.abs(this.zoom - this.hedefZoom) / this.hedefZoom < 0.002) {
        this.capa = null;
      }
    } else if (!this.surukleniyor && (Math.abs(this.hiz.x) > 2 || Math.abs(this.hiz.y) > 2)) {
      this.merkez = this.sinirla({ x: this.merkez.x + this.hiz.x * dt, y: this.merkez.y + this.hiz.y * dt });
      this.hedefMerkez = { ...this.merkez };
      const sonum = Math.exp(-dt * 5);
      this.hiz = { x: this.hiz.x * sonum, y: this.hiz.y * sonum };
    } else if (!this.surukleniyor) {
      this.merkez = {
        x: this.merkez.x + (this.hedefMerkez.x - this.merkez.x) * k,
        y: this.merkez.y + (this.hedefMerkez.y - this.merkez.y) * k,
      };
    }
    this.uygula();
  }

  private uygula() {
    const f = this.serbestMerkez();
    const w = this.cam.width;
    const h = this.cam.height;
    this.cam.setZoom(this.zoom);
    this.cam.scrollX = this.merkez.x - w / 2 - (f.x - w / 2) / this.zoom;
    this.cam.scrollY = this.merkez.y - h / 2 - (f.y - h / 2) / this.zoom;
  }

  ekranaCevir(nokta: Nokta): Nokta {
    const f = this.serbestMerkez();
    return {
      x: (f.x + (nokta.x - this.merkez.x) * this.zoom) / this.dpr,
      y: (f.y + (nokta.y - this.merkez.y) * this.zoom) / this.dpr,
    };
  }
}
