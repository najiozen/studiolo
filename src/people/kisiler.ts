import Phaser from "phaser";
import type { KisiKaydi, Nokta } from "../domain/types";
import type { Dunya } from "../office/dunya/kur";
import { EKIP_RENK } from "../office/dunya/mobilya";
import type { KisiDurumu, KisiHali, OfisHareket } from "../office/kontrol";
import type { Ortam } from "../office/ortam";
import { yolBul, yoluSadelestir, type KenarKapali } from "../office/pathfinding";
import { type Aktivite, type Kat, type Masa, type Yuva, kenarKapali, katPlaniniKur, yurunurIzgarasi } from "../office/plan";
import { karoMerkezi } from "../office/projection";
import { aktiviteAta } from "./atama";
import { Etiketler } from "./balon";
import { type Bakis, Kukla } from "./kukla/iskelet";

const HIZ = 2.3;
const KOSE_KESME = 0.24;
const MASA_KAYMA = 0.2;
const SELAM_ARALIK = 9;

type Varis = "aktivite" | "masa";

interface Kisi {
  kayit: KisiKaydi;
  kukla: Kukla;
  etiket: Etiketler;
  tik: Phaser.GameObjects.Zone;
  x: number;
  y: number;
  yol: Nokta[];
  varis: Varis | null;
  aktivite: Aktivite;
  yuva: Yuva;
  masa: Masa | undefined;
  oturuyor: boolean;
  mesgul: boolean;
  durum: KisiDurumu | null;
  sonrakiDegisim: number;
  sonSelam: number;
  bekleme: number;
  sonHal: KisiHali | null;
}

export interface KisiSecenekleri {
  sec: (kimlik: string) => void;
  tiklamaGecerli: () => boolean;
  olcek: () => number;
  haliDegisti: (kimlik: string, hal: KisiHali, metin: string | null) => void;
}

export interface KisilerApi extends OfisHareket {
  guncelle: (dt: number) => void;
  sec: (kimlik: string | null) => void;
  basUstu: (kimlik: string) => { x: number; y: number } | null;
  hal: (kimlik: string) => KisiHali;
}

function anahtar(x: number, y: number): string {
  return `${x},${y}`;
}

function karistir<T>(dizi: T[]): T[] {
  const kopya = [...dizi];
  for (let i = kopya.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [kopya[i], kopya[j]] = [kopya[j] as T, kopya[i] as T];
  }
  return kopya;
}

function bakisBul(dx: number, dy: number): Bakis {
  const sx = dx - dy;
  const sy = dx + dy;
  if (sy >= 0) {
    return sx > 0 ? "se" : "sw";
  }
  return sx > 0 ? "ne" : "nw";
}

export function katVeKadro(kadro: KisiKaydi[]): Kat {
  return katPlaniniKur(kadro.map((kisi) => ({ id: kisi.id, x: kisi.masa.x, y: kisi.masa.y })));
}

export function kisileriYerlestir(
  scene: Phaser.Scene,
  kat: Kat,
  kadro: KisiKaydi[],
  dunya: Dunya,
  ortam: Ortam,
  secenek: KisiSecenekleri,
): KisilerApi {
  const izgara = yurunurIzgarasi(kat);
  const kapali: KenarKapali = (a, b) => kenarKapali(kat, a, b);
  const dolu = new Set<string>();
  const atamalar = aktiviteAta(kadro.length, kat.yuvalar);
  const kisiler: Kisi[] = [];
  let zaman = 0;
  let secili: string | null = null;

  const halHesapla = (kisi: Kisi): KisiHali => {
    if (kisi.durum?.hal === "dusunuyor") {
      return "dusunuyor";
    }
    if (kisi.mesgul) {
      return kisi.oturuyor || kisi.durum ? "calisiyor" : "yolda";
    }
    return "bosta";
  };

  const haliBildir = (kisi: Kisi) => {
    const hal = halHesapla(kisi);
    if (hal === kisi.sonHal && hal !== "calisiyor" && hal !== "dusunuyor") {
      return;
    }
    kisi.sonHal = hal;
    secenek.haliDegisti(kisi.kayit.id, hal, kisi.durum?.metin ?? null);
  };

  const yuruBaslat = (kisi: Kisi, hedef: Nokta, varis: Varis): boolean => {
    const bas = { x: Math.round(kisi.x), y: Math.round(kisi.y) };
    const yol = yolBul(izgara, bas, hedef, kapali);
    if (!yol) {
      return false;
    }
    const sade = yoluSadelestir(izgara, yol, kapali);
    if (kisi.oturuyor) {
      ortam.ekran(kisi.kayit.id, false);
    }
    kisi.oturuyor = false;
    kisi.yol = sade.length > 1 ? sade.slice(1) : [hedef];
    kisi.varis = varis;
    kisi.bekleme = 0;
    kisi.kukla.hal("yuru");
    haliBildir(kisi);
    return true;
  };

  const vardi = (kisi: Kisi) => {
    const varis = kisi.varis;
    kisi.varis = null;
    if (varis === "masa" && kisi.masa) {
      kisi.oturuyor = true;
      kisi.y = kisi.masa.yaklasim.y + MASA_KAYMA;
      kisi.x = kisi.masa.yaklasim.x;
      kisi.kukla.yon("sw");
      kisi.kukla.hal("otur-yaz");
      ortam.ekran(kisi.kayit.id, true);
      haliBildir(kisi);
      return;
    }
    const hedef = kisi.yuva.hedef;
    kisi.kukla.yon(bakisBul(hedef.x - kisi.yuva.x, hedef.y - kisi.yuva.y));
    kisi.kukla.hal(kisi.aktivite);
    kisi.sonrakiDegisim = zaman + Phaser.Math.FloatBetween(9, 16);
    haliBildir(kisi);
  };

  const baskaAktivite = (kisi: Kisi) => {
    const tumu: Aktivite[] = ["kahve", "tv", "bilardo"];
    const adaylar = karistir(tumu.filter((aday) => aday !== kisi.aktivite));
    for (const aktivite of adaylar) {
      const yuva = karistir(kat.yuvalar).find((aday) => aday.aktivite === aktivite && !dolu.has(anahtar(aday.x, aday.y)));
      if (!yuva) {
        continue;
      }
      const eski = kisi.yuva;
      kisi.aktivite = aktivite;
      kisi.yuva = yuva;
      if (yuruBaslat(kisi, yuva, "aktivite")) {
        dolu.delete(anahtar(eski.x, eski.y));
        dolu.add(anahtar(yuva.x, yuva.y));
        return;
      }
      kisi.yuva = eski;
    }
    kisi.sonrakiDegisim = zaman + Phaser.Math.FloatBetween(6, 10);
  };

  kadro.forEach((kayit, sira) => {
    const atama = atamalar[sira];
    const bas = kat.baslangic[sira % kat.baslangic.length];
    if (!atama || !bas) {
      throw new Error(`Başlangıç eksik: ${kayit.id}`);
    }
    const kukla = new Kukla(scene, kayit);
    const etiket = new Etiketler(scene, kayit.ad, EKIP_RENK[kayit.ekip] ?? "#6c63ff");
    const tik = scene.add.zone(0, 0, 44, 92).setInteractive({ useHandCursor: true });
    const kisi: Kisi = {
      kayit,
      kukla,
      etiket,
      tik,
      x: bas.x,
      y: bas.y,
      yol: [],
      varis: null,
      aktivite: atama.aktivite,
      yuva: atama.yuva,
      masa: kat.masalar.find((masa) => masa.kimlik === kayit.id),
      oturuyor: false,
      mesgul: false,
      durum: null,
      sonrakiDegisim: Number.POSITIVE_INFINITY,
      sonSelam: -SELAM_ARALIK,
      bekleme: 0,
      sonHal: null,
    };
    kukla.yon("se");
    kukla.kok.setAlpha(0);
    dolu.add(anahtar(atama.yuva.x, atama.yuva.y));
    tik.on("pointerover", () => {
      kukla.vurgula(true);
      etiket.isimGoster(true);
      if (zaman - kisi.sonSelam > 2.5) {
        kisi.sonSelam = zaman;
        kukla.tepki("elSalla");
      }
    });
    tik.on("pointerout", () => {
      kukla.vurgula(false);
      etiket.isimGoster(kayit.id === secili);
    });
    tik.on("pointerup", () => {
      if (!secenek.tiklamaGecerli()) {
        return;
      }
      kukla.tepki("zipla");
      secenek.sec(kayit.id);
    });
    kisiler.push(kisi);
    scene.time.delayedCall(250 + sira * 420, () => {
      scene.tweens.add({ targets: kukla.kok, alpha: 1, duration: 320 });
      kukla.tepki("zipla");
      scene.time.delayedCall(450, () => {
        if (!kisi.mesgul && !kisi.varis) {
          yuruBaslat(kisi, kisi.yuva, "aktivite");
        }
      });
    });
    haliBildir(kisi);
  });

  for (const [kimlik, masa] of dunya.masalar) {
    masa.gorsel.setInteractive({ useHandCursor: true, pixelPerfect: true, alphaTolerance: 8 });
    masa.gorsel.on("pointerup", () => {
      if (secenek.tiklamaGecerli()) {
        secenek.sec(kimlik);
      }
    });
  }

  const bul = (kimlik: string) => kisiler.find((kisi) => kisi.kayit.id === kimlik);

  const yuruAdim = (kisi: Kisi, dt: number) => {
    let kalan = HIZ * dt;
    const onunde = kisiler.find(
      (diger) =>
        diger !== kisi &&
        diger.varis &&
        kisiler.indexOf(diger) < kisiler.indexOf(kisi) &&
        Math.hypot(diger.x - kisi.x, diger.y - kisi.y) < 0.55,
    );
    if (onunde && kisi.bekleme < 0.7) {
      const hedef = kisi.yol[0];
      if (hedef) {
        const ileri = (onunde.x - kisi.x) * (hedef.x - kisi.x) + (onunde.y - kisi.y) * (hedef.y - kisi.y);
        if (ileri > 0) {
          kisi.bekleme += dt;
          kalan *= 0.25;
        }
      }
    } else if (!onunde) {
      kisi.bekleme = 0;
    }
    kisi.kukla.yuruHizi = kalan / (HIZ * dt || 1);
    while (kalan > 0 && kisi.yol.length > 0) {
      const hedef = kisi.yol[0]!;
      const dx = hedef.x - kisi.x;
      const dy = hedef.y - kisi.y;
      const mesafe = Math.hypot(dx, dy);
      if (mesafe > 0.001) {
        kisi.kukla.yon(bakisBul(dx, dy));
      }
      const kesme = kisi.yol.length > 1 ? KOSE_KESME : 0;
      if (mesafe - kesme <= kalan) {
        if (kesme > 0 && mesafe > kesme) {
          kisi.x += (dx / mesafe) * (mesafe - kesme);
          kisi.y += (dy / mesafe) * (mesafe - kesme);
          kalan -= mesafe - kesme;
        } else if (kesme === 0) {
          kisi.x = hedef.x;
          kisi.y = hedef.y;
          kalan -= mesafe;
        }
        kisi.yol.shift();
        continue;
      }
      kisi.x += (dx / mesafe) * kalan;
      kisi.y += (dy / mesafe) * kalan;
      kalan = 0;
    }
    if (kisi.yol.length === 0) {
      vardi(kisi);
    }
  };

  const selamlas = (kisi: Kisi) => {
    if (!kisi.varis || kisi.mesgul || zaman - kisi.sonSelam < SELAM_ARALIK) {
      return;
    }
    const yakin = kisiler.find(
      (diger) => diger !== kisi && !diger.mesgul && Math.hypot(diger.x - kisi.x, diger.y - kisi.y) < 1.6,
    );
    if (!yakin || zaman - yakin.sonSelam < SELAM_ARALIK) {
      return;
    }
    kisi.sonSelam = zaman;
    yakin.sonSelam = zaman;
    kisi.kukla.tepki("elSalla");
    scene.time.delayedCall(260, () => yakin.kukla.tepki("elSalla"));
  };

  return {
    guncelle(dt: number) {
      zaman += dt;
      const olcek = secenek.olcek();
      for (const kisi of kisiler) {
        if (kisi.varis) {
          yuruAdim(kisi, dt);
          selamlas(kisi);
        } else if (!kisi.mesgul && zaman >= kisi.sonrakiDegisim) {
          baskaAktivite(kisi);
        }
        kisi.kukla.guncelle(dt);
        const yer = karoMerkezi(kisi.x, kisi.y);
        kisi.kukla.konum(yer.x, yer.y);
        const oturma = kisi.oturuyor || (kisi.aktivite === "tv" && !kisi.varis && !kisi.mesgul) ? 10 : 0;
        const tepe = yer.y - kisi.kukla.yukseklik + oturma;
        kisi.tik.setPosition(yer.x, tepe + 46);
        kisi.tik.setDepth(yer.y + 1);
        kisi.etiket.guncelle(yer.x, tepe - 6, olcek, dt);
      }
    },
    sec(kimlik: string | null) {
      secili = kimlik;
      for (const kisi of kisiler) {
        const bu = kisi.kayit.id === kimlik;
        kisi.kukla.sec(bu);
        kisi.etiket.isimGoster(bu);
      }
    },
    basUstu(kimlik: string) {
      const kisi = bul(kimlik);
      if (!kisi) {
        return null;
      }
      const yer = karoMerkezi(kisi.x, kisi.y);
      return { x: yer.x, y: yer.y - kisi.kukla.yukseklik * 0.55 };
    },
    hal(kimlik: string) {
      const kisi = bul(kimlik);
      return kisi ? halHesapla(kisi) : "bosta";
    },
    iseBasla(kimlik: string) {
      const kisi = bul(kimlik);
      if (!kisi || !kisi.masa) {
        return;
      }
      kisi.mesgul = true;
      if (kisi.oturuyor || kisi.varis === "masa") {
        haliBildir(kisi);
        return;
      }
      if (!yuruBaslat(kisi, kisi.masa.yaklasim, "masa")) {
        haliBildir(kisi);
      }
    },
    isiBitir(kimlik: string) {
      const kisi = bul(kimlik);
      if (!kisi) {
        return;
      }
      kisi.mesgul = false;
      kisi.durum = null;
      kisi.etiket.durum(null);
      if (kisi.oturuyor || kisi.varis === "masa") {
        scene.time.delayedCall(Phaser.Math.Between(300, 1200), () => {
          if (!kisi.mesgul) {
            yuruBaslat(kisi, kisi.yuva, "aktivite");
          }
        });
      }
      haliBildir(kisi);
    },
    durum(kimlik: string, durum: KisiDurumu | null) {
      const kisi = bul(kimlik);
      if (!kisi) {
        return;
      }
      kisi.durum = durum;
      kisi.etiket.durum(durum);
      haliBildir(kisi);
    },
  };
}
