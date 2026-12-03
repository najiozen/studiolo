import { ilkAd, type KisiKaydi } from "../domain/types";
import type { KisiHali } from "../office/kontrol";
import { portreUret } from "../people/kukla/parcalar";

const HAL_YAZI: Record<KisiHali, string> = {
  bosta: "Boşta",
  yolda: "Masasına gidiyor",
  calisiyor: "Çalışıyor",
  dusunuyor: "Düşünüyor",
};

export interface Dok {
  hal: (kimlik: string, hal: KisiHali, metin: string | null) => void;
  secili: (kimlik: string | null) => void;
}

export function halYazisi(hal: KisiHali, metin: string | null): string {
  return metin && hal !== "bosta" ? metin : HAL_YAZI[hal];
}

export function dokuKur(kadro: KisiKaydi[], tikla: (kimlik: string) => void): Dok {
  const dok = document.querySelector<HTMLElement>("#dok");
  if (!dok) {
    throw new Error("Ekip doku bulunamadı");
  }
  const ogeler = new Map<string, { dugme: HTMLButtonElement; ipucu: HTMLElement }>();
  kadro.forEach((kisi, sira) => {
    const dugme = document.createElement("button");
    dugme.type = "button";
    dugme.className = "dok-kisi";
    dugme.dataset.kimlik = kisi.id;
    dugme.dataset.hal = "bosta";
    dugme.dataset.ekip = kisi.ekip;
    dugme.setAttribute("aria-label", `${kisi.ad}, ${kisi.rol}`);

    const portre = document.createElement("span");
    portre.className = "dok-portre";
    const resim = document.createElement("img");
    resim.src = portreUret(kisi);
    resim.alt = "";
    resim.draggable = false;
    const nokta = document.createElement("span");
    nokta.className = "dok-nokta";
    portre.append(resim, nokta);

    const ad = document.createElement("span");
    ad.className = "dok-ad";
    ad.textContent = ilkAd(kisi.ad);

    const ipucu = document.createElement("span");
    ipucu.className = "dok-ipucu";
    const baslik = document.createElement("strong");
    baslik.textContent = kisi.ad;
    const rol = document.createElement("small");
    rol.textContent = sira < 9 ? `${kisi.rol} · ${sira + 1}` : kisi.rol;
    const durum = document.createElement("span");
    durum.className = "dok-durum";
    durum.textContent = HAL_YAZI.bosta;
    ipucu.append(baslik, rol, durum);

    dugme.append(portre, ad, ipucu);
    dugme.addEventListener("click", () => tikla(kisi.id));
    dok.append(dugme);
    ogeler.set(kisi.id, { dugme, ipucu: durum });
  });

  return {
    hal(kimlik, hal, metin) {
      const oge = ogeler.get(kimlik);
      if (!oge) {
        return;
      }
      if (oge.dugme.dataset.hal !== hal) {
        oge.dugme.dataset.hal = hal;
        oge.dugme.classList.remove("zipla");
        void oge.dugme.offsetWidth;
        oge.dugme.classList.add("zipla");
      }
      oge.ipucu.textContent = halYazisi(hal, metin);
    },
    secili(kimlik) {
      for (const [id, oge] of ogeler) {
        oge.dugme.classList.toggle("secili", id === kimlik);
      }
    },
  };
}
