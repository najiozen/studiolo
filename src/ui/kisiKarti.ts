import type { KisiHali, OfisKontrol } from "../office/kontrol";
import { halYazisi } from "./dok";

const UST_PAY = 68;
const ALT_PAY = 118;
const KENAR = 12;

export interface KisiKarti {
  durum: (kimlik: string, hal: KisiHali, metin: string | null) => void;
  secimYapildi: () => void;
}

export function kisiKartiKur(kontrol: () => OfisKontrol | null, kapandi: () => void): KisiKarti {
  const kart = document.querySelector<HTMLElement>("#kisi-pencere");
  const durumYazi = document.querySelector<HTMLElement>("#kisi-durum");
  const odakla = document.querySelector<HTMLButtonElement>("#kisi-odakla");
  const oyun = document.querySelector<HTMLElement>("#oyun");
  if (!kart || !durumYazi || !odakla || !oyun) {
    throw new Error("Kişi kartı öğeleri bulunamadı");
  }
  const durumlar = new Map<string, { hal: KisiHali; metin: string | null }>();
  let sonSecim = 0;
  let basilan: { x: number; y: number } | null = null;
  let takipte = false;

  const durumuYaz = () => {
    const kimlik = kart.dataset.kimlik ?? "";
    const kayit = durumlar.get(kimlik) ?? { hal: "bosta" as KisiHali, metin: null };
    durumYazi.dataset.hal = kayit.hal;
    durumYazi.textContent = halYazisi(kayit.hal, kayit.metin);
  };

  const takipYazi = () => {
    odakla.textContent = takipte ? "Takibi bırak" : "Takip et";
    odakla.classList.toggle("acik", takipte);
  };

  const konumla = () => {
    const ofis = kontrol();
    const kimlik = kart.dataset.kimlik;
    if (!kart.hidden && ofis && kimlik) {
      const nokta = ofis.ekranKonumu(kimlik);
      if (nokta) {
        const en = kart.offsetWidth;
        const boy = kart.offsetHeight;
        const sag = document.body.classList.contains("sag-acik")
          ? (document.querySelector<HTMLElement>("#kart")?.getBoundingClientRect().left ?? window.innerWidth)
          : window.innerWidth;
        let x = nokta.x + 44;
        let taraf = "sag";
        if (x + en > sag - KENAR) {
          x = nokta.x - 44 - en;
          taraf = "sol";
        }
        x = Math.max(KENAR, Math.min(x, sag - en - KENAR));
        const y = Math.max(UST_PAY, Math.min(nokta.y - boy * 0.4, window.innerHeight - ALT_PAY - boy));
        kart.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
        kart.dataset.taraf = taraf;
      }
    }
    requestAnimationFrame(konumla);
  };
  requestAnimationFrame(konumla);

  new MutationObserver(() => {
    if (kart.hidden) {
      takipte = false;
      takipYazi();
      kontrol()?.birak();
      kapandi();
    } else {
      durumuYaz();
      kart.classList.remove("giris");
      void kart.offsetWidth;
      kart.classList.add("giris");
    }
  }).observe(kart, { attributes: true, attributeFilter: ["hidden", "data-kimlik"] });

  odakla.addEventListener("click", () => {
    const kimlik = kart.dataset.kimlik;
    const ofis = kontrol();
    if (!kimlik || !ofis) {
      return;
    }
    takipte = !takipte;
    if (takipte) {
      ofis.odakla(kimlik);
    } else {
      ofis.birak();
    }
    takipYazi();
  });

  oyun.addEventListener("pointerdown", (olay) => {
    basilan = { x: olay.clientX, y: olay.clientY };
  });
  oyun.addEventListener("click", (olay) => {
    const kayma = basilan ? Math.hypot(olay.clientX - basilan.x, olay.clientY - basilan.y) : 0;
    if (kayma > 6 || performance.now() - sonSecim < 120 || kart.hidden) {
      return;
    }
    kart.hidden = true;
  });

  return {
    durum(kimlik, hal, metin) {
      durumlar.set(kimlik, { hal, metin });
      if (kart.dataset.kimlik === kimlik) {
        durumuYaz();
      }
    },
    secimYapildi() {
      sonSecim = performance.now();
    },
  };
}
