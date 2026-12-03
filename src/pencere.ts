import { getCurrentWindow } from "@tauri-apps/api/window";
import { masaustuMu } from "./veri/dosyalar";

export function pencereCubugunuKur() {
  const kucult = document.querySelector<HTMLButtonElement>("#pencere-kucult");
  const buyut = document.querySelector<HTMLButtonElement>("#pencere-buyut");
  const kapat = document.querySelector<HTMLButtonElement>("#pencere-kapat");
  if (!kucult || !buyut || !kapat || !masaustuMu()) {
    return;
  }
  const pencere = getCurrentWindow();
  const buyukluk = () => {
    void pencere.isMaximized().then((buyuk) => {
      buyut.classList.toggle("buyuk", buyuk);
      buyut.title = buyuk ? "Önceki boyuta getir" : "Büyüt";
    });
  };
  kucult.addEventListener("click", () => {
    void pencere.minimize();
  });
  buyut.addEventListener("click", () => {
    void pencere.toggleMaximize().then(buyukluk);
  });
  kapat.addEventListener("click", () => {
    void pencere.close();
  });
  void pencere.onResized(buyukluk);
  buyukluk();
}
