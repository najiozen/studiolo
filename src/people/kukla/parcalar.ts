import Phaser from "phaser";
import type { Cizim, KisiKaydi } from "../../domain/types";
import { type Ctx, acik, dokuEkle, koyu, saydam, tuvalYap, yuvarlakDikdortgen } from "../../office/dunya/ciz";
import { EKIP_RENK } from "../../office/dunya/mobilya";

export const KAFA_MERKEZ_Y = -19;
export const GOZ_X = 4;
export const GOZ_Y = -18;
export const GOZ_ARA = 7;
export const AGIZ_X = 5;
export const AGIZ_Y = -8;

export interface ParcaAnahtarlari {
  kafaOn: string;
  kafaArka: string;
  govdeOn: string;
  govdeArka: string;
  kol: string;
  kolUzak: string;
  bacak: string;
  bacakUzak: string;
}

function kafaTemel(ctx: Ctx, ten: string) {
  const g = ctx.createRadialGradient(-6, -8, 3, 0, 0, 24);
  g.addColorStop(0, acik(ten, 0.25));
  g.addColorStop(0.7, ten);
  g.addColorStop(1, koyu(ten, 0.86));
  ctx.beginPath();
  ctx.ellipse(0, 0, 21, 20, 0, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = saydam(koyu(ten, 0.6), 0.6);
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

function sacDolgu(ctx: Ctx, sac: string): CanvasGradient {
  const g = ctx.createLinearGradient(-10, -24, 10, 10);
  g.addColorStop(0, acik(sac, 0.22));
  g.addColorStop(0.6, sac);
  g.addColorStop(1, koyu(sac, 0.75));
  return g;
}

function sacKontur(ctx: Ctx, sac: string) {
  ctx.strokeStyle = saydam(koyu(sac, 0.55), 0.7);
  ctx.lineWidth = 1.1;
  ctx.stroke();
}

function sacParlak(ctx: Ctx) {
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(-2, -6, 15, Math.PI * 1.15, Math.PI * 1.45);
  ctx.stroke();
}

function kapakSac(ctx: Ctx, sac: string, kahkul: "sivri" | "yumusak" | "duz") {
  ctx.beginPath();
  ctx.moveTo(-22, 4);
  ctx.bezierCurveTo(-25, -14, -14, -25, 0, -25);
  ctx.bezierCurveTo(15, -25, 25, -15, 22, -4);
  if (kahkul === "sivri") {
    const noktalar = [
      [17, -8],
      [13, -5],
      [9, -10],
      [4, -6],
      [-1, -11],
      [-6, -7],
      [-11, -11],
      [-15, -5],
    ];
    for (const [x, y] of noktalar) {
      ctx.lineTo(x, y);
    }
  } else if (kahkul === "yumusak") {
    ctx.quadraticCurveTo(12, -14, 2, -9);
    ctx.quadraticCurveTo(-8, -6, -14, -9);
  } else {
    ctx.lineTo(21, -6);
    ctx.lineTo(-12, -8);
  }
  ctx.quadraticCurveTo(-18, -4, -19, 4);
  ctx.closePath();
  ctx.fillStyle = sacDolgu(ctx, sac);
  ctx.fill();
  sacKontur(ctx, sac);
}

function sacArkaKatman(ctx: Ctx, stil: Cizim) {
  const sac = stil.sac;
  ctx.fillStyle = sacDolgu(ctx, sac);
  if (stil.sacTipi === "bob") {
    ctx.beginPath();
    ctx.moveTo(-24, 12);
    ctx.bezierCurveTo(-28, -20, -12, -27, 0, -27);
    ctx.bezierCurveTo(14, -27, 28, -20, 24, 12);
    ctx.quadraticCurveTo(12, 16, 8, 10);
    ctx.lineTo(-10, 10);
    ctx.quadraticCurveTo(-16, 16, -24, 12);
    ctx.closePath();
    ctx.fill();
    sacKontur(ctx, sac);
  } else if (stil.sacTipi === "atkuyruk") {
    ctx.save();
    ctx.translate(-20, 2);
    ctx.rotate(0.35);
    ctx.beginPath();
    ctx.ellipse(0, 6, 7, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    sacKontur(ctx, sac);
    ctx.restore();
  } else if (stil.sacTipi === "kivircik") {
    for (let a = 0; a < 14; a += 1) {
      const aci = Math.PI * 0.85 + (a / 13) * Math.PI * 1.3;
      ctx.beginPath();
      ctx.arc(Math.cos(aci) * 20, Math.sin(aci) * 19 - 3, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(-19, 6, 8, 0, Math.PI * 2);
    ctx.fill();
  }
}

function sacOnKatman(ctx: Ctx, stil: Cizim) {
  const sac = stil.sac;
  switch (stil.sacTipi) {
    case "kisa":
      kapakSac(ctx, sac, "sivri");
      ctx.beginPath();
      ctx.ellipse(-17, -2, 6, 10, 0.2, 0, Math.PI * 2);
      ctx.fillStyle = sacDolgu(ctx, sac);
      ctx.fill();
      break;
    case "atkuyruk":
      kapakSac(ctx, sac, "yumusak");
      ctx.fillStyle = EKIP_RENK.urun;
      ctx.beginPath();
      ctx.arc(-19, -4, 3.4, 0, Math.PI * 2);
      ctx.fill();
      break;
    case "kivircik": {
      ctx.fillStyle = sacDolgu(ctx, sac);
      for (let a = 0; a < 11; a += 1) {
        const aci = Math.PI * 1.05 + (a / 10) * Math.PI * 0.95;
        ctx.beginPath();
        ctx.arc(Math.cos(aci) * 16, Math.sin(aci) * 15 - 4, 7.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.ellipse(0, -14, 17, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "bob":
      kapakSac(ctx, sac, "duz");
      ctx.beginPath();
      ctx.ellipse(-18, 2, 6, 11, 0.1, 0, Math.PI * 2);
      ctx.fillStyle = sacDolgu(ctx, sac);
      ctx.fill();
      break;
    case "topuz":
      kapakSac(ctx, sac, "yumusak");
      ctx.beginPath();
      ctx.arc(-3, -26, 9, 0, Math.PI * 2);
      ctx.fillStyle = sacDolgu(ctx, sac);
      ctx.fill();
      sacKontur(ctx, sac);
      ctx.fillStyle = EKIP_RENK.kalite;
      ctx.fillRect(-11, -20, 16, 3);
      break;
    case "kasket":
      kapakSac(ctx, sac, "duz");
      break;
  }
  if (stil.sacTipi !== "kasket") {
    sacParlak(ctx);
  }
}

function kasketCiz(ctx: Ctx, renk: string, on: boolean) {
  ctx.beginPath();
  ctx.ellipse(0, -9, 23, 17, 0, Math.PI, Math.PI * 2);
  ctx.lineTo(23, -7);
  ctx.lineTo(-23, -7);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -26, 0, -7);
  g.addColorStop(0, acik(renk, 0.2));
  g.addColorStop(1, koyu(renk, 0.85));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = saydam(koyu(renk, 0.5), 0.7);
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.fillStyle = koyu(renk, 0.7);
  ctx.fillRect(-23, -9, 46, 3);
  if (on) {
    ctx.beginPath();
    ctx.ellipse(17, -7, 14, 4.2, 0.08, 0, Math.PI * 2);
    ctx.fillStyle = koyu(renk, 0.78);
    ctx.fill();
  }
  ctx.fillStyle = acik(renk, 0.3);
  ctx.beginPath();
  ctx.arc(0, -25, 2.4, 0, Math.PI * 2);
  ctx.fill();
}

export function kafaOnCiz(ctx: Ctx, stil: Cizim) {
  sacArkaKatman(ctx, stil);
  ctx.fillStyle = stil.ten;
  ctx.beginPath();
  ctx.ellipse(-19, 2, 4.5, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  kafaTemel(ctx, stil.ten);
  ctx.fillStyle = "rgba(255,120,130,0.32)";
  ctx.beginPath();
  ctx.ellipse(-7, 8, 4.5, 2.6, 0, 0, Math.PI * 2);
  ctx.ellipse(16, 7, 4, 2.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = saydam(koyu(stil.ten, 0.6), 0.55);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(9, 3);
  ctx.quadraticCurveTo(11, 5, 9, 6);
  ctx.stroke();
  ctx.strokeStyle = koyu(stil.sac, 0.9);
  ctx.lineWidth = 1.8;
  for (const x of [GOZ_X - GOZ_ARA, GOZ_X + GOZ_ARA]) {
    ctx.beginPath();
    ctx.moveTo(x - 3.5, -7);
    ctx.quadraticCurveTo(x, -9.5, x + 3.5, -7.5);
    ctx.stroke();
  }
  sacOnKatman(ctx, stil);
  if (stil.sacTipi === "kasket" || stil.aksesuar === "kasket") {
    kasketCiz(ctx, koyu(stil.ust, 0.95), true);
  }
}

export function kafaArkaCiz(ctx: Ctx, stil: Cizim) {
  const sac = stil.sac;
  ctx.fillStyle = stil.ten;
  for (const x of [-20, 20]) {
    ctx.beginPath();
    ctx.ellipse(x, 2, 4.2, 5.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  kafaTemel(ctx, stil.ten);
  ctx.beginPath();
  const uzun = stil.sacTipi === "bob" ? 14 : 8;
  ctx.moveTo(-22, uzun - 4);
  ctx.bezierCurveTo(-25, -16, -13, -25, 0, -25);
  ctx.bezierCurveTo(13, -25, 25, -16, 22, uzun - 4);
  ctx.quadraticCurveTo(0, uzun + 6, -22, uzun - 4);
  ctx.closePath();
  ctx.fillStyle = sacDolgu(ctx, sac);
  ctx.fill();
  sacKontur(ctx, sac);
  if (stil.sacTipi === "kivircik") {
    ctx.fillStyle = sacDolgu(ctx, sac);
    for (let a = 0; a < 16; a += 1) {
      const aci = (a / 16) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(aci) * 18, Math.sin(aci) * 16 - 4, 7.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (stil.sacTipi === "atkuyruk") {
    ctx.fillStyle = sacDolgu(ctx, sac);
    ctx.beginPath();
    ctx.ellipse(0, 14, 7, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    sacKontur(ctx, sac);
    ctx.fillStyle = EKIP_RENK.urun;
    ctx.fillRect(-4, -2, 8, 4);
  } else if (stil.sacTipi === "topuz") {
    ctx.beginPath();
    ctx.arc(0, -24, 9.5, 0, Math.PI * 2);
    ctx.fillStyle = sacDolgu(ctx, sac);
    ctx.fill();
    sacKontur(ctx, sac);
  }
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, -4, 15, Math.PI * 1.2, Math.PI * 1.6);
  ctx.stroke();
  if (stil.sacTipi === "kasket" || stil.aksesuar === "kasket") {
    kasketCiz(ctx, koyu(stil.ust, 0.95), false);
  }
}

function govdeYolu(ctx: Ctx, en: number) {
  ctx.beginPath();
  ctx.moveTo(-en + 2, -30);
  ctx.quadraticCurveTo(-en - 2, -30, -en - 1, -22);
  ctx.lineTo(-en - 2, -3);
  ctx.quadraticCurveTo(-en - 2, 1, -en + 3, 1);
  ctx.lineTo(en - 3, 1);
  ctx.quadraticCurveTo(en + 2, 1, en + 2, -3);
  ctx.lineTo(en + 1, -22);
  ctx.quadraticCurveTo(en + 2, -30, en - 2, -30);
  ctx.closePath();
}

export function govdeCiz(ctx: Ctx, stil: Cizim, ekip: string, on: boolean) {
  const en = 11 + Math.max(0, stil.govde - 8);
  govdeYolu(ctx, en);
  const g = ctx.createLinearGradient(-en, 0, en, 0);
  g.addColorStop(0, koyu(stil.ust, on ? 0.82 : 0.78));
  g.addColorStop(0.55, stil.ust);
  g.addColorStop(1, acik(stil.ust, 0.12));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = saydam(koyu(stil.ust, 0.5), 0.7);
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.save();
  govdeYolu(ctx, en);
  ctx.clip();
  ctx.fillStyle = stil.alt;
  ctx.fillRect(-en - 3, -5, en * 2 + 6, 7);
  ctx.fillStyle = koyu(stil.alt, 0.7);
  ctx.fillRect(-en - 3, -5, en * 2 + 6, 1.3);
  ctx.restore();
  if (on) {
    ctx.fillStyle = stil.ten;
    ctx.beginPath();
    ctx.moveTo(-3, -30);
    ctx.lineTo(9, -30);
    ctx.lineTo(3, -22);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = acik(stil.ust, 0.35);
    ctx.beginPath();
    ctx.moveTo(-5, -30);
    ctx.lineTo(3, -22);
    ctx.lineTo(-1, -20);
    ctx.closePath();
    ctx.moveTo(11, -30);
    ctx.lineTo(3, -22);
    ctx.lineTo(7, -20);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = saydam(koyu(stil.ust, 0.55), 0.8);
    for (const y of [-17, -11]) {
      ctx.beginPath();
      ctx.arc(3.5, y, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
    const rozet = EKIP_RENK[ekip] ?? "#8d99ae";
    ctx.fillStyle = "#ffffff";
    yuvarlakDikdortgen(ctx, en - 9, -21, 7, 5, 1.5);
    ctx.fill();
    ctx.fillStyle = rozet;
    ctx.fillRect(en - 8, -20, 5, 1.6);
  } else {
    ctx.fillStyle = koyu(stil.ust, 0.85);
    ctx.fillRect(-7, -30, 14, 3);
    ctx.strokeStyle = saydam(koyu(stil.ust, 0.6), 0.5);
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(0, -26);
    ctx.lineTo(0, -7);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  ctx.beginPath();
  ctx.ellipse(en - 4, -22, 3, 6, 0, 0, Math.PI * 2);
  ctx.fill();
}

function kolCiz(ctx: Ctx, stil: Cizim, uzak: boolean) {
  const ust = uzak ? koyu(stil.ust, 0.82) : stil.ust;
  const ten = uzak ? koyu(stil.ten, 0.9) : stil.ten;
  const g = ctx.createLinearGradient(-5, 0, 5, 0);
  g.addColorStop(0, koyu(ust, 0.85));
  g.addColorStop(1, acik(ust, 0.1));
  yuvarlakDikdortgen(ctx, -4.6, -2, 9.2, 21, 4.6);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = saydam(koyu(ust, 0.5), 0.7);
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = koyu(ust, 0.85);
  ctx.fillRect(-4.4, 15, 8.8, 2);
  ctx.beginPath();
  ctx.arc(0, 21, 4.8, 0, Math.PI * 2);
  ctx.fillStyle = ten;
  ctx.fill();
  ctx.strokeStyle = saydam(koyu(ten, 0.6), 0.6);
  ctx.stroke();
}

function bacakCiz(ctx: Ctx, stil: Cizim, uzak: boolean) {
  const alt = uzak ? koyu(stil.alt, 0.8) : stil.alt;
  yuvarlakDikdortgen(ctx, -4.8, -2, 9.6, 21, 4);
  const g = ctx.createLinearGradient(-5, 0, 5, 0);
  g.addColorStop(0, koyu(alt, 0.85));
  g.addColorStop(1, acik(alt, 0.12));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = saydam(koyu(alt, 0.5), 0.7);
  ctx.lineWidth = 1;
  ctx.stroke();
  const ayakkabi = uzak ? "#22232e" : "#30323f";
  ctx.beginPath();
  ctx.ellipse(2.2, 20, 7.2, 4.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = ayakkabi;
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.3)";
  ctx.beginPath();
  ctx.ellipse(4, 18.6, 3, 1.2, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function parcalariHazirla(scene: Phaser.Scene, kisi: KisiKaydi): ParcaAnahtarlari {
  const s = kisi.cizim;
  const on = `${kisi.id}-`;
  const a: ParcaAnahtarlari = {
    kafaOn: dokuEkle(scene, `${on}kafa-on`, 72, 76, 36, 58, (ctx) => {
      ctx.translate(0, KAFA_MERKEZ_Y);
      kafaOnCiz(ctx, s);
    }).anahtar,
    kafaArka: dokuEkle(scene, `${on}kafa-arka`, 72, 76, 36, 58, (ctx) => {
      ctx.translate(0, KAFA_MERKEZ_Y);
      kafaArkaCiz(ctx, s);
    }).anahtar,
    govdeOn: dokuEkle(scene, `${on}govde-on`, 48, 40, 24, 36, (ctx) => govdeCiz(ctx, s, kisi.ekip, true)).anahtar,
    govdeArka: dokuEkle(scene, `${on}govde-arka`, 48, 40, 24, 36, (ctx) => govdeCiz(ctx, s, kisi.ekip, false)).anahtar,
    kol: dokuEkle(scene, `${on}kol`, 18, 34, 9, 5, (ctx) => kolCiz(ctx, s, false)).anahtar,
    kolUzak: dokuEkle(scene, `${on}kol-uzak`, 18, 34, 9, 5, (ctx) => kolCiz(ctx, s, true)).anahtar,
    bacak: dokuEkle(scene, `${on}bacak`, 24, 32, 9, 4, (ctx) => bacakCiz(ctx, s, false)).anahtar,
    bacakUzak: dokuEkle(scene, `${on}bacak-uzak`, 24, 32, 9, 4, (ctx) => bacakCiz(ctx, s, true)).anahtar,
  };
  return a;
}

export function ortakParcalar(scene: Phaser.Scene) {
  dokuEkle(scene, "kukla-gozler", 34, 18, 17, 9, (ctx) => {
    for (const x of [-GOZ_ARA, GOZ_ARA]) {
      ctx.fillStyle = "#2a1d1a";
      ctx.beginPath();
      ctx.ellipse(x, 0, 3.4, 4.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(x - 1.1, -1.7, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.6)";
      ctx.beginPath();
      ctx.arc(x + 1.2, 1.8, 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  dokuEkle(scene, "kukla-gozluk", 44, 18, 20, 9, (ctx) => {
    ctx.strokeStyle = "#263043";
    ctx.lineWidth = 1.6;
    for (const x of [-GOZ_ARA, GOZ_ARA]) {
      ctx.fillStyle = "rgba(200,230,255,0.25)";
      ctx.beginPath();
      ctx.arc(x, 0, 5.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-1.5, -1);
    ctx.quadraticCurveTo(0, -2.5, 1.5, -1);
    ctx.moveTo(-GOZ_ARA - 5.8, -1);
    ctx.lineTo(-GOZ_ARA - 12, -3);
    ctx.stroke();
  });
  dokuEkle(scene, "kukla-agiz", 16, 10, 8, 4, (ctx) => {
    ctx.strokeStyle = "#7a3b32";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-3.5, 0);
    ctx.quadraticCurveTo(0, 3.2, 3.5, 0);
    ctx.stroke();
  });
  dokuEkle(scene, "kukla-agiz-acik", 16, 12, 8, 4, (ctx) => {
    ctx.fillStyle = "#7a2f2a";
    ctx.beginPath();
    ctx.moveTo(-4, -0.5);
    ctx.quadraticCurveTo(0, 7, 4, -0.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#ff8fa3";
    ctx.beginPath();
    ctx.ellipse(0, 3, 2, 1.2, 0, 0, Math.PI * 2);
    ctx.fill();
  });
  dokuEkle(scene, "kukla-golge", 56, 24, 28, 12, (ctx) => {
    ctx.filter = "blur(4px)";
    ctx.fillStyle = "rgba(38,24,52,0.34)";
    ctx.beginPath();
    ctx.ellipse(0, 0, 20, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
  });
  dokuEkle(scene, "kukla-halka", 76, 36, 38, 18, (ctx) => {
    ctx.strokeStyle = "rgba(255,183,3,0.45)";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(0, 0, 28, 12, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "#ffd166";
    ctx.lineWidth = 2.5;
    ctx.stroke();
  });
  dokuEkle(scene, "kukla-kupa", 16, 16, 6, 9, (ctx) => {
    ctx.fillStyle = "#ffffff";
    yuvarlakDikdortgen(ctx, -4.5, -5, 9, 10, 2);
    ctx.fill();
    ctx.strokeStyle = "#c9c9c9";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(5, 0, 2.6, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
    ctx.fillStyle = "#e63946";
    ctx.fillRect(-4.5, -1, 9, 2);
  });
  dokuEkle(scene, "kukla-isteka", 84, 8, 6, 4, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 80, 0);
    g.addColorStop(0, "#5a3825");
    g.addColorStop(0.35, "#c08552");
    g.addColorStop(1, "#f1dca7");
    ctx.strokeStyle = g;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-4, 0);
    ctx.lineTo(76, 0);
    ctx.stroke();
    ctx.strokeStyle = "#3a86ff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(76, 0);
    ctx.lineTo(78, 0);
    ctx.stroke();
  });
}

const portreler = new Map<string, string>();

export function portreUret(kisi: KisiKaydi): string {
  const kayitli = portreler.get(kisi.id);
  if (kayitli) {
    return kayitli;
  }
  const boyut = 96;
  const { tuval, ctx } = tuvalYap(boyut, boyut, 2);
  const renk = EKIP_RENK[kisi.ekip] ?? "#8d99ae";
  const g = ctx.createRadialGradient(40, 30, 6, 48, 48, 60);
  g.addColorStop(0, acik(renk, 0.55));
  g.addColorStop(1, renk);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(48, 48, 48, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(48, 48, 48, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(48, 112);
  ctx.scale(1.55, 1.55);
  govdeCiz(ctx, kisi.cizim, kisi.ekip, true);
  ctx.translate(0, -28 + KAFA_MERKEZ_Y);
  kafaOnCiz(ctx, kisi.cizim);
  ctx.translate(GOZ_X, GOZ_Y - KAFA_MERKEZ_Y);
  for (const x of [-GOZ_ARA, GOZ_ARA]) {
    ctx.fillStyle = "#2a1d1a";
    ctx.beginPath();
    ctx.ellipse(x, 0, 3.4, 4.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(x - 1.1, -1.7, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  if (kisi.cizim.aksesuar === "gozluk") {
    ctx.strokeStyle = "#263043";
    ctx.lineWidth = 1.6;
    for (const x of [-GOZ_ARA, GOZ_ARA]) {
      ctx.beginPath();
      ctx.arc(x, 0, 5.8, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.translate(AGIZ_X - GOZ_X, AGIZ_Y - GOZ_Y);
  ctx.strokeStyle = "#7a3b32";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-3.5, 0);
  ctx.quadraticCurveTo(0, 3.2, 3.5, 0);
  ctx.stroke();
  ctx.restore();
  const url = tuval.toDataURL("image/png");
  portreler.set(kisi.id, url);
  return url;
}
