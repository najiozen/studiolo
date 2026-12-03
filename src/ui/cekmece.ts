const KART_ANAHTAR = "kart-genislik";
const KART_EN_AZ = 340;
const KART_VARSAYILAN = 420;

function kartSiniri(): number {
  return Math.max(KART_EN_AZ, Math.min(760, window.innerWidth * 0.62));
}

export function kartGenisligi(): number {
  const deger = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--kart-w"));
  return Number.isFinite(deger) ? deger : KART_VARSAYILAN;
}

function kartGenisliginiYaz(en: number) {
  const sinirli = Math.round(Math.max(KART_EN_AZ, Math.min(kartSiniri(), en)));
  document.documentElement.style.setProperty("--kart-w", `${sinirli}px`);
  return sinirli;
}

export function cekmeceKur() {
  const solAc = document.querySelector<HTMLButtonElement>("#sol-ac");
  const perde = document.querySelector<HTMLElement>("#cekmece-perde");
  const tutamak = document.querySelector<HTMLElement>("#kart-tutamak");
  if (!solAc || !perde || !tutamak) {
    throw new Error("Çekmece öğeleri bulunamadı");
  }

  perde.addEventListener("click", () => {
    if (!document.body.classList.contains("sol-kapali")) {
      solAc.click();
    }
  });

  const kayitli = Number(localStorage.getItem(KART_ANAHTAR));
  kartGenisliginiYaz(Number.isFinite(kayitli) && kayitli > 0 ? kayitli : KART_VARSAYILAN);

  let surukle: { x: number; en: number } | null = null;
  tutamak.addEventListener("pointerdown", (olay) => {
    surukle = { x: olay.clientX, en: kartGenisligi() };
    tutamak.setPointerCapture(olay.pointerId);
    document.body.classList.add("boyutlaniyor");
    olay.preventDefault();
  });
  tutamak.addEventListener("pointermove", (olay) => {
    if (!surukle) {
      return;
    }
    kartGenisliginiYaz(surukle.en + (surukle.x - olay.clientX));
    window.dispatchEvent(new Event("yerlesim"));
  });
  const birak = () => {
    if (!surukle) {
      return;
    }
    surukle = null;
    document.body.classList.remove("boyutlaniyor");
    localStorage.setItem(KART_ANAHTAR, String(kartGenisligi()));
  };
  tutamak.addEventListener("pointerup", birak);
  tutamak.addEventListener("pointercancel", birak);
  tutamak.addEventListener("dblclick", () => {
    kartGenisliginiYaz(KART_VARSAYILAN);
    localStorage.setItem(KART_ANAHTAR, String(KART_VARSAYILAN));
    window.dispatchEvent(new Event("yerlesim"));
  });
  window.addEventListener("resize", () => {
    kartGenisliginiYaz(kartGenisligi());
  });
}
