import Phaser from "phaser";
import type { KisiDurumu } from "../office/kontrol";
import { sayi } from "../office/dunya/ciz";

const YAZI_TIPI = "'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif";
const PAY = 9;
const EN_FAZLA = 190;

function kisalt(metin: string, sinir: number): string {
  const tek = metin.replace(/\s+/g, " ").trim();
  return tek.length > sinir ? `${tek.slice(0, sinir - 1)}…` : tek;
}

export class Etiketler {
  readonly kap: Phaser.GameObjects.Container;
  private readonly isim: Phaser.GameObjects.Container;
  private readonly isimArka: Phaser.GameObjects.Graphics;
  private readonly isimYazi: Phaser.GameObjects.Text;
  private readonly balon: Phaser.GameObjects.Container;
  private readonly balonArka: Phaser.GameObjects.Graphics;
  private readonly baslik: Phaser.GameObjects.Text;
  private readonly govde: Phaser.GameObjects.Text;
  private readonly noktalar: Phaser.GameObjects.Arc[];
  private readonly renk: number;
  private readonly scene: Phaser.Scene;
  private durumMetni = "";
  private hal: KisiDurumu["hal"] | null = null;
  private isimHedef = 0;
  private isimAlfa = 0;
  private zaman = 0;

  constructor(scene: Phaser.Scene, ad: string, renk: string) {
    this.scene = scene;
    this.renk = sayi(renk);
    const cozunurluk = Math.max(2, window.devicePixelRatio * 1.5);

    this.isimArka = scene.add.graphics();
    this.isimYazi = scene.add
      .text(0, 0, ad, { fontFamily: YAZI_TIPI, fontSize: "12px", fontStyle: "bold", color: "#ffffff" })
      .setOrigin(0.5, 0.5)
      .setResolution(cozunurluk);
    const iw = this.isimYazi.width + 22;
    this.isimArka.fillStyle(0x2b2140, 0.86);
    this.isimArka.fillRoundedRect(-iw / 2, -11, iw, 22, 11);
    this.isimArka.fillStyle(this.renk, 1);
    this.isimArka.fillCircle(-iw / 2 + 9, 0, 3.5);
    this.isimYazi.setX(5);
    this.isim = scene.add.container(0, -12, [this.isimArka, this.isimYazi]);
    this.isim.setAlpha(0);

    this.balonArka = scene.add.graphics();
    this.baslik = scene.add
      .text(0, 0, ad, { fontFamily: YAZI_TIPI, fontSize: "11px", fontStyle: "bold", color: Phaser.Display.Color.IntegerToColor(this.renk).rgba })
      .setResolution(cozunurluk);
    this.govde = scene.add
      .text(0, 0, "", {
        fontFamily: YAZI_TIPI,
        fontSize: "13px",
        color: "#2b2433",
        wordWrap: { width: EN_FAZLA, useAdvancedWrap: true },
        maxLines: 2,
        lineSpacing: 1,
      })
      .setResolution(cozunurluk);
    this.noktalar = [0, 1, 2].map((i) => scene.add.circle(i * 8, 0, 2.6, 0x8a7fa3));
    this.balon = scene.add.container(0, 0, [this.balonArka, this.baslik, this.govde, ...this.noktalar]);
    this.balon.setVisible(false);
    this.kap = scene.add.container(0, 0, [this.balon, this.isim]);
    this.kap.setDepth(900000);
  }

  private ciz() {
    const dusunuyor = this.hal === "dusunuyor";
    this.govde.setText(this.durumMetni);
    const noktaEn = dusunuyor ? 26 : 0;
    const icEn = Math.max(this.baslik.width, this.govde.width + noktaEn, 60);
    const en = icEn + PAY * 2;
    const boy = PAY + this.baslik.height + 2 + this.govde.height + PAY;
    const g = this.balonArka;
    g.clear();
    g.fillStyle(0x1e1033, 0.18);
    g.fillRoundedRect(-en / 2 + 1, -boy - 9, en, boy, 12);
    g.fillStyle(0xffffff, 0.97);
    g.fillRoundedRect(-en / 2, -boy - 11, en, boy, 12);
    g.fillTriangle(-7, -12, 7, -12, 0, -2);
    g.fillStyle(this.renk, 1);
    g.fillRoundedRect(-en / 2, -boy - 11, 4, boy, { tl: 12, bl: 12, tr: 0, br: 0 });
    g.lineStyle(1, 0x2b2140, 0.08);
    g.strokeRoundedRect(-en / 2, -boy - 11, en, boy, 12);
    const sol = -en / 2 + PAY + 2;
    this.baslik.setPosition(sol, -boy - 11 + PAY - 2);
    this.govde.setPosition(sol, this.baslik.y + this.baslik.height + 1);
    this.noktalar.forEach((n, i) => {
      n.setVisible(dusunuyor);
      n.setPosition(sol + this.govde.width + 8 + i * 8, this.govde.y + this.govde.height / 2 + 1);
    });
  }

  durum(durum: KisiDurumu | null) {
    if (!durum) {
      if (!this.balon.visible) {
        return;
      }
      this.hal = null;
      this.durumMetni = "";
      this.scene.tweens.killTweensOf(this.balon);
      this.scene.tweens.add({
        targets: this.balon,
        scale: 0.6,
        alpha: 0,
        duration: 160,
        ease: "Quad.easeIn",
        onComplete: () => this.balon.setVisible(false),
      });
      return;
    }
    const metin = kisalt(durum.metin, 64);
    if (metin === this.durumMetni && durum.hal === this.hal && this.balon.visible) {
      return;
    }
    const yeni = !this.balon.visible || this.balon.alpha < 1;
    this.hal = durum.hal;
    this.durumMetni = metin;
    this.ciz();
    this.scene.tweens.killTweensOf(this.balon);
    this.balon.setVisible(true);
    if (yeni) {
      this.balon.setScale(0.5);
      this.balon.setAlpha(0);
      this.scene.tweens.add({ targets: this.balon, scale: 1, alpha: 1, duration: 260, ease: "Back.easeOut" });
    } else {
      this.balon.setScale(1.06);
      this.scene.tweens.add({ targets: this.balon, scale: 1, duration: 180, ease: "Quad.easeOut" });
    }
  }

  isimGoster(acik: boolean) {
    this.isimHedef = acik ? 1 : 0;
  }

  guncelle(x: number, y: number, olcek: number, dt: number) {
    this.zaman += dt;
    this.kap.setPosition(x, y);
    this.kap.setScale(olcek);
    const hedef = this.balon.visible ? 0 : this.isimHedef;
    this.isimAlfa += (hedef - this.isimAlfa) * (1 - Math.exp(-dt * 12));
    this.isim.setAlpha(this.isimAlfa);
    this.isim.y = -12 + (1 - this.isimAlfa) * 6;
    if (this.hal === "dusunuyor") {
      this.noktalar.forEach((n, i) => {
        const f = Math.sin(this.zaman * 6 - i * 0.9);
        n.setAlpha(0.35 + Math.max(0, f) * 0.65);
        n.setScale(0.85 + Math.max(0, f) * 0.3);
      });
    }
  }
}
