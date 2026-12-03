import Phaser from "phaser";
import { kartiKur } from "./card/panel";
import { OfficeScene } from "./office/OfficeScene";
import type { OfisKontrol, OfisOlaylari } from "./office/kontrol";
import { portreUret } from "./people/kukla/parcalar";
import { pencereCubugunuKur } from "./pencere";
import { cekmeceKur, kartGenisligi } from "./ui/cekmece";
import { dokuKur } from "./ui/dok";
import { kisayollariKur } from "./ui/kisayollar";
import { kisiKartiKur } from "./ui/kisiKarti";
import { kadroyuOku, masaustuMu } from "./veri/dosyalar";
import "./styles.css";

function hataGoster(metin: string) {
  const p = document.createElement("p");
  p.id = "hata";
  p.textContent = metin;
  document.body.append(p);
}

function oyunBoyutu(kutu: HTMLElement) {
  const dpr = window.devicePixelRatio || 1;
  return {
    dpr,
    w: Math.max(1, Math.round((kutu.clientWidth || window.innerWidth) * dpr)),
    h: Math.max(1, Math.round((kutu.clientHeight || window.innerHeight) * dpr)),
  };
}

async function baslat() {
  if (masaustuMu()) {
    document.body.classList.add("masaustu");
  }
  pencereCubugunuKur();
  cekmeceKur();
  const kadro = await kadroyuOku();
  let kontrol: OfisKontrol | null = null;

  const kart = kartiKur(kadro, {
    iseBasla: (kimlik) => kontrol?.iseBasla(kimlik),
    isiBitir: (kimlik) => kontrol?.isiBitir(kimlik),
    durum: (kimlik, durum) => kontrol?.durum(kimlik, durum),
  });
  const mudur = kadro.find((kisi) => kisi.id === "genel-mudur");
  const kartPortre = document.querySelector<HTMLImageElement>("#kart-portre");
  if (mudur && kartPortre) {
    kartPortre.src = portreUret(mudur);
  }

  const kisiKarti = kisiKartiKur(
    () => kontrol,
    () => {
      kontrol?.sec(null);
      dok.secili(null);
    },
  );
  const sec = (kimlik: string) => {
    kisiKarti.secimYapildi();
    kart.ac(kimlik);
    kontrol?.sec(kimlik);
    dok.secili(kimlik);
  };
  const odakla = (kimlik: string) => {
    sec(kimlik);
    kontrol?.odakla(kimlik);
  };
  const dok = dokuKur(kadro, odakla);
  kisayollariKur(kadro, {
    odakla,
    yakinlastir: (carpan) => kontrol?.yakinlastir(carpan),
    sigdir: () => kontrol?.sigdir(),
  });
  document.querySelector("#kamera-dugmeler")?.addEventListener("click", (olay) => {
    const tur = (olay.target as HTMLElement).closest<HTMLButtonElement>("button")?.dataset.kamera;
    if (tur === "yakin") {
      kontrol?.yakinlastir(1.3);
    } else if (tur === "uzak") {
      kontrol?.yakinlastir(1 / 1.3);
    } else if (tur === "sigdir") {
      kontrol?.sigdir();
    }
  });

  const olaylar: OfisOlaylari = {
    secildi: sec,
    haliDegisti: (kimlik, hal, metin) => {
      dok.hal(kimlik, hal, metin);
      kisiKarti.durum(kimlik, hal, metin);
    },
  };

  const kutu = document.querySelector<HTMLElement>("#oyun");
  if (!kutu) {
    throw new Error("Oyun alanı bulunamadı");
  }
  const boyut = oyunBoyutu(kutu);
  const oyun = new Phaser.Game({
    type: Phaser.AUTO,
    parent: kutu,
    transparent: true,
    banner: false,
    antialias: true,
    pixelArt: false,
    roundPixels: false,
    scale: {
      mode: Phaser.Scale.NONE,
      width: boyut.w,
      height: boyut.h,
      zoom: 1 / boyut.dpr,
    },
    scene: [],
  });

  const kenarBoslugu = () => {
    const sag = document.body.classList.contains("sag-acik") && window.innerWidth > 720 ? kartGenisligi() + 24 : 0;
    kontrol?.kenarBosluk(sag);
  };
  const boyutla = () => {
    const yeni = oyunBoyutu(kutu);
    oyun.scale.setZoom(1 / yeni.dpr);
    oyun.scale.resize(yeni.w, yeni.h);
    kenarBoslugu();
  };
  window.addEventListener("resize", boyutla);
  window.addEventListener("yerlesim", kenarBoslugu);

  oyun.scene.add("ofis", OfficeScene, true, {
    kadro,
    olaylar,
    hazir: (yeni: OfisKontrol) => {
      kontrol = yeni;
      kenarBoslugu();
      document.querySelector("#durum")?.classList.add("gizli");
      window.setTimeout(() => document.querySelector("#durum")?.remove(), 600);
    },
  });
}

baslat().catch((err: unknown) => {
  document.querySelector("#durum")?.remove();
  hataGoster(err instanceof Error ? err.message : "Ofis açılamadı");
});
