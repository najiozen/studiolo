import type { KisiKaydi } from "../domain/types";

interface KisayolEylemleri {
  odakla: (kimlik: string) => void;
  yakinlastir: (carpan: number) => void;
  sigdir: () => void;
}

function yaziAlani(hedef: EventTarget | null): boolean {
  const oge = hedef as HTMLElement | null;
  if (!oge) {
    return false;
  }
  return oge.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(oge.tagName) || Boolean(oge.closest(".cm-editor"));
}

function tikla(secici: string) {
  document.querySelector<HTMLButtonElement>(secici)?.click();
}

export function kisayollariKur(kadro: KisiKaydi[], eylemler: KisayolEylemleri) {
  document.addEventListener("keydown", (olay) => {
    const ctrl = olay.ctrlKey || olay.metaKey;
    if (ctrl && !olay.shiftKey && !olay.altKey) {
      const tus = olay.key.toLowerCase();
      if (tus === "b") {
        olay.preventDefault();
        tikla("#sol-ac");
        return;
      }
      if (tus === "l") {
        olay.preventDefault();
        tikla("#sohbet-ac");
        if (!document.body.classList.contains("sag-acik")) {
          return;
        }
        document.querySelector<HTMLTextAreaElement>("#konusma-yazi")?.focus();
        return;
      }
      if (tus === "e") {
        olay.preventDefault();
        tikla("#editor-ac");
        return;
      }
    }
    if (olay.key === "Escape" && !document.querySelector<HTMLElement>("#editor")?.hidden) {
      const menuAcik = document.querySelector("#mod-menu:not([hidden]), #model-menu:not([hidden])");
      if (!menuAcik) {
        tikla("#editor-kapat");
      }
      return;
    }
    if (ctrl || olay.altKey || yaziAlani(olay.target) || !document.querySelector<HTMLElement>("#editor")?.hidden) {
      return;
    }
    if (/^[1-9]$/.test(olay.key)) {
      const kisi = kadro[Number(olay.key) - 1];
      if (kisi) {
        eylemler.odakla(kisi.id);
      }
      return;
    }
    if (olay.key === "+" || olay.key === "=") {
      eylemler.yakinlastir(1.25);
    } else if (olay.key === "-" || olay.key === "_") {
      eylemler.yakinlastir(0.8);
    } else if (olay.key === "0") {
      eylemler.sigdir();
    }
  });
}
