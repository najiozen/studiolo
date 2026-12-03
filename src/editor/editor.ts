import { css } from "@codemirror/lang-css";
import { html } from "@codemirror/lang-html";
import { javascript } from "@codemirror/lang-javascript";
import { json } from "@codemirror/lang-json";
import { markdown } from "@codemirror/lang-markdown";
import { python } from "@codemirror/lang-python";
import { rust } from "@codemirror/lang-rust";
import { sql } from "@codemirror/lang-sql";
import { xml } from "@codemirror/lang-xml";
import { yaml } from "@codemirror/lang-yaml";
import { Compartment, EditorState, RangeSet, RangeSetBuilder, StateEffect, StateField, type Extension } from "@codemirror/state";
import { oneDark } from "@codemirror/theme-one-dark";
import { Decoration, EditorView, GutterMarker, gutter, keymap, type DecorationSet } from "@codemirror/view";
import { basicSetup } from "codemirror";
import { hataMetni } from "../card/planGorunum";
import { dosyaAgaci, dosyaKaydet, dosyaOku, masaustuMu, type DosyaDugumu, type ProjeKaydi } from "../veri/dosyalar";

function dilEklentisi(yol: string): Extension {
  const ek = yol.split(".").pop()?.toLowerCase() ?? "";
  switch (ek) {
    case "ts":
      return javascript({ typescript: true });
    case "tsx":
      return javascript({ typescript: true, jsx: true });
    case "js":
    case "mjs":
    case "cjs":
      return javascript();
    case "jsx":
      return javascript({ jsx: true });
    case "rs":
      return rust();
    case "css":
    case "scss":
      return css();
    case "html":
    case "htm":
      return html();
    case "json":
      return json();
    case "md":
    case "markdown":
      return markdown();
    case "py":
      return python();
    case "yml":
    case "yaml":
      return yaml();
    case "xml":
    case "svg":
      return xml();
    case "sql":
      return sql();
    default:
      return [];
  }
}

class YesilCubuk extends GutterMarker {
  override elementClass = "cm-yesil-cubuk";
}

const yesilCubuk = new YesilCubuk();
const yesilSatir = Decoration.line({ class: "cm-yesil-satir" });
const ekEtki = StateEffect.define<number[]>();

const ekAlani = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(sus, tr) {
    let sonraki = sus.map(tr.changes);
    for (const etki of tr.effects) {
      if (!etki.is(ekEtki)) {
        continue;
      }
      const b = new RangeSetBuilder<Decoration>();
      for (const n of [...etki.value].sort((sol, sag) => sol - sag)) {
        if (n < 1 || n > tr.state.doc.lines) {
          continue;
        }
        const satir = tr.state.doc.line(n);
        b.add(satir.from, satir.from, yesilSatir);
      }
      sonraki = b.finish();
    }
    return sonraki;
  },
  provide: (alan) => EditorView.decorations.from(alan),
});

const olukAlani = StateField.define<RangeSet<GutterMarker>>({
  create() {
    return RangeSet.empty;
  },
  update(sus, tr) {
    let sonraki = sus.map(tr.changes);
    for (const etki of tr.effects) {
      if (!etki.is(ekEtki)) {
        continue;
      }
      const b = new RangeSetBuilder<GutterMarker>();
      for (const n of [...etki.value].sort((sol, sag) => sol - sag)) {
        if (n < 1 || n > tr.state.doc.lines) {
          continue;
        }
        const satir = tr.state.doc.line(n);
        b.add(satir.from, satir.from, yesilCubuk);
      }
      sonraki = b.finish();
    }
    return sonraki;
  },
});

const yesilHarita = new Map<string, number[]>();

function satirlariKaydet(yol: string, satirlar: number[]) {
  const temiz = yol.replaceAll("\\", "/").replace(/^\/+/, "");
  if (temiz) {
    yesilHarita.set(temiz, satirlar);
  }
}

export function editoruKur(): { bagla: (proje: ProjeKaydi | null) => void; ayrilabilir: () => boolean } {
  const ac = document.querySelector<HTMLButtonElement>("#editor-ac");
  const panel = document.querySelector<HTMLElement>("#editor");
  const agac = document.querySelector<HTMLElement>("#editor-agac");
  const alan = document.querySelector<HTMLElement>("#editor-metin");
  const yolYazi = document.querySelector<HTMLElement>("#editor-yol");
  const kaydetDugme = document.querySelector<HTMLButtonElement>("#editor-kaydet");
  const kapat = document.querySelector<HTMLButtonElement>("#editor-kapat");
  const durum = document.querySelector<HTMLElement>("#editor-durum");
  if (!ac || !panel || !agac || !alan || !yolYazi || !kaydetDugme || !kapat || !durum) {
    throw new Error("Editör öğeleri bulunamadı");
  }

  let proje: ProjeKaydi | null = null;
  let acikYol = "";
  let kayitli = "";
  let crlf = false;
  let yukleniyor = 0;
  let kaydet = () => {};

  const dilBolmesi = new Compartment();
  const duzenBolmesi = new Compartment();
  const view = new EditorView({
    parent: alan,
    state: EditorState.create({
      doc: "",
      extensions: [
        keymap.of([
          {
            key: "Mod-s",
            preventDefault: true,
            run: () => {
              kaydet();
              return true;
            },
          },
        ]),
        basicSetup,
        oneDark,
        ekAlani,
        gutter({ class: "cm-yesil-oluk", markers: (gorunen) => gorunen.state.field(olukAlani) }),
        olukAlani,
        dilBolmesi.of([]),
        duzenBolmesi.of(EditorState.readOnly.of(true)),
        EditorView.updateListener.of((guncelleme) => {
          if (guncelleme.docChanged) {
            kaydetDurumu();
            if (kirli()) {
              durumYaz("");
            }
          }
        }),
        EditorView.theme(
          {
            "&": { height: "100%", backgroundColor: "#1e1e1e" },
            ".cm-gutters": { backgroundColor: "#1e1e1e", color: "#858585", borderRight: "1px solid #2a2a2a" },
            ".cm-activeLineGutter": { backgroundColor: "#252525", color: "#c6c6c6" },
            ".cm-activeLine": { backgroundColor: "#282828" },
            ".cm-yesil-satir": { backgroundColor: "rgba(63, 185, 80, 0.16)" },
            "&.cm-focused": { outline: "none" },
          },
          { dark: true },
        ),
      ],
    }),
  });

  const metin = () => view.state.doc.toString();

  const kirli = () => acikYol !== "" && metin() !== kayitli;

  const durumYaz = (metin: string) => {
    durum.textContent = metin;
  };

  const kaydetDurumu = () => {
    kaydetDugme.disabled = !kirli();
    yolYazi.textContent = acikYol ? (kirli() ? `${acikYol} · kaydedilmedi` : acikYol) : "Dosya seç";
  };

  const ayrilabilir = () => {
    if (!kirli()) {
      return true;
    }
    return window.confirm("Kaydedilmemiş değişiklik var. Yine de geçilsin mi?");
  };

  const metniYaz = (icerik: string, yol: string, yazilabilir: boolean) => {
    const satirlar = yol ? (yesilHarita.get(yol) ?? []) : [];
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: icerik },
      effects: [
        dilBolmesi.reconfigure(yol ? dilEklentisi(yol) : []),
        duzenBolmesi.reconfigure(EditorState.readOnly.of(!yazilabilir)),
        ekEtki.of(satirlar),
      ],
    });
  };

  const dosyayiKapat = () => {
    acikYol = "";
    kayitli = "";
    crlf = false;
    metniYaz("", "", false);
    agac.querySelectorAll("button.secili").forEach((dugme) => dugme.classList.remove("secili"));
    kaydetDurumu();
  };

  kaydet = () => {
    if (!proje || !acikYol || !kirli()) {
      return;
    }
    const gorunen = metin();
    const govde = crlf ? gorunen.replace(/\n/g, "\r\n") : gorunen;
    const yol = acikYol;
    kaydetDugme.disabled = true;
    durumYaz("Kaydediliyor…");
    dosyaKaydet(proje.id, yol, govde)
      .then(() => {
        if (acikYol !== yol) {
          return;
        }
        kayitli = gorunen;
        kaydetDurumu();
        durumYaz("Kaydedildi.");
      })
      .catch((hata: unknown) => {
        kaydetDurumu();
        durumYaz(hataMetni(hata, "Dosya kaydedilemedi."));
      });
  };

  const dosyayiAc = (yol: string) => {
    if (!proje || yol === acikYol) {
      return;
    }
    if (!ayrilabilir()) {
      return;
    }
    const istek = ++yukleniyor;
    durumYaz("Açılıyor…");
    dosyaOku(proje.id, yol)
      .then((metin) => {
        if (istek !== yukleniyor) {
          return;
        }
        crlf = metin.includes("\r\n");
        kayitli = metin.replace(/\r\n/g, "\n");
        acikYol = yol;
        metniYaz(kayitli, yol, true);
        agac.querySelectorAll<HTMLButtonElement>("button[data-yol]").forEach((dugme) => {
          dugme.classList.toggle("secili", dugme.dataset.yol === yol);
        });
        kaydetDurumu();
        durumYaz("");
        view.focus();
      })
      .catch((hata: unknown) => {
        if (istek !== yukleniyor) {
          return;
        }
        durumYaz(hataMetni(hata, "Dosya açılamadı."));
      });
  };

  const dalCiz = (dugumler: DosyaDugumu[], derinlik: number): HTMLElement => {
    const liste = document.createElement("ul");
    if (derinlik > 0) {
      liste.hidden = true;
    }
    for (const dugum of dugumler) {
      const satir = document.createElement("li");
      const dugme = document.createElement("button");
      dugme.type = "button";
      dugme.textContent = dugum.ad;
      dugme.style.paddingLeft = `${8 + derinlik * 12}px`;
      if (dugum.tur === "klasor") {
        dugme.className = "editor-klasor";
        dugme.dataset.yol = dugum.yol;
        const cocuk = dalCiz(dugum.cocuklar, derinlik + 1);
        dugme.addEventListener("click", () => {
          cocuk.hidden = !cocuk.hidden;
          dugme.classList.toggle("acik", !cocuk.hidden);
        });
        satir.append(dugme, cocuk);
      } else {
        dugme.className = "editor-dosya";
        dugme.dataset.yol = dugum.yol;
        dugme.addEventListener("click", () => dosyayiAc(dugum.yol));
        satir.append(dugme);
      }
      liste.append(satir);
    }
    return liste;
  };

  const klasorleriAc = (yol: string) => {
    const parcalar = yol.split("/").filter(Boolean);
    parcalar.pop();
    let birikim = "";
    for (const parca of parcalar) {
      birikim = birikim ? `${birikim}/${parca}` : parca;
      const dugme = Array.from(agac.querySelectorAll<HTMLButtonElement>(".editor-klasor")).find(
        (aday) => aday.dataset.yol === birikim,
      );
      const liste = dugme?.nextElementSibling;
      if (dugme && liste instanceof HTMLElement) {
        liste.hidden = false;
        dugme.classList.add("acik");
      }
    }
  };

  const agaciYukle = (sonra?: string) => {
    agac.replaceChildren();
    dosyayiKapat();
    if (!masaustuMu()) {
      durumYaz("Editör masaüstü pencerede çalışır.");
      return;
    }
    if (!proje) {
      durumYaz("Bir repository aç.");
      return;
    }
    if (proje.tur !== "klasor") {
      durumYaz("Editör yalnız yerel klasörde açılır.");
      return;
    }
    const istek = ++yukleniyor;
    durumYaz("Dosyalar okunuyor…");
    dosyaAgaci(proje.id)
      .then((dugumler) => {
        if (istek !== yukleniyor || panel.hidden) {
          return;
        }
        agac.replaceChildren(dalCiz(dugumler, 0));
        if (sonra) {
          klasorleriAc(sonra);
          dosyayiAc(sonra);
          return;
        }
        durumYaz(dugumler.length === 0 ? "Klasör boş." : "");
      })
      .catch((hata: unknown) => {
        if (istek !== yukleniyor) {
          return;
        }
        durumYaz(hataMetni(hata, "Dosya listesi okunamadı."));
      });
  };

  const acKapat = (istenen?: boolean) => {
    const acilacak = istenen ?? panel.hidden;
    if (!acilacak && !ayrilabilir()) {
      return;
    }
    if (!acilacak) {
      dosyayiKapat();
    }
    panel.hidden = !acilacak;
    ac.classList.toggle("acik", acilacak);
    ac.setAttribute("aria-pressed", acilacak ? "true" : "false");
    if (acilacak) {
      agaciYukle();
    }
  };

  const paneliGoster = () => {
    panel.hidden = false;
    ac.classList.add("acik");
    ac.setAttribute("aria-pressed", "true");
  };

  const disaridanAc = (ham: string) => {
    const parcalar = ham.trim().replaceAll("\\", "/").split("/").filter(Boolean);
    if (parcalar.length === 0 || parcalar.some((parca) => parca === "." || parca === "..")) {
      return;
    }
    const yol = parcalar.join("/");
    if (!panel.hidden && yol === acikYol) {
      view.dispatch({ effects: ekEtki.of(yesilHarita.get(yol) ?? []) });
      view.focus();
      return;
    }
    if (!ayrilabilir()) {
      return;
    }
    paneliGoster();
    if (!masaustuMu() || !proje || proje.tur !== "klasor") {
      agaciYukle();
      return;
    }
    if (agac.querySelector("ul")) {
      klasorleriAc(yol);
      dosyayiAc(yol);
      return;
    }
    agaciYukle(yol);
  };

  window.addEventListener("editor-satirlar", (olay) => {
    const detay = (olay as CustomEvent<{ yol?: string; satirlar?: number[] }>).detail;
    if (detay && typeof detay.yol === "string" && Array.isArray(detay.satirlar)) {
      satirlariKaydet(detay.yol, detay.satirlar);
    }
  });
  window.addEventListener("editor-dosya", (olay) => {
    const detay = (olay as CustomEvent<string | { yol?: string; satirlar?: number[] }>).detail;
    const yol = typeof detay === "string" ? detay : detay?.yol;
    if (typeof yol !== "string") {
      return;
    }
    if (typeof detay !== "string" && Array.isArray(detay?.satirlar)) {
      satirlariKaydet(yol, detay.satirlar);
    }
    disaridanAc(yol);
  });

  ac.addEventListener("click", () => acKapat());
  kapat.addEventListener("click", () => acKapat(false));
  kaydetDugme.addEventListener("click", () => kaydet());

  return {
    ayrilabilir,
    bagla(kayit) {
      if (proje?.id === kayit?.id) {
        proje = kayit;
        return;
      }
      proje = kayit;
      if (!panel.hidden) {
        agaciYukle();
      } else {
        dosyayiKapat();
        agac.replaceChildren();
      }
    },
  };
}
