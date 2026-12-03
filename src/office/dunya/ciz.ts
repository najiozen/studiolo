import Phaser from "phaser";
import { YARIM_H, YARIM_W } from "../projection";

export const OLCEK = 2;

export type Ctx = CanvasRenderingContext2D;

export interface Nokta2 {
  x: number;
  y: number;
}

export function tuvalYap(w: number, h: number, olcek = OLCEK): { tuval: HTMLCanvasElement; ctx: Ctx } {
  const tuval = document.createElement("canvas");
  tuval.width = Math.max(1, Math.ceil(w * olcek));
  tuval.height = Math.max(1, Math.ceil(h * olcek));
  const ctx = tuval.getContext("2d");
  if (!ctx) {
    throw new Error("Tuval açılamadı");
  }
  ctx.scale(olcek, olcek);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  return { tuval, ctx };
}

function rgb(hex: string): [number, number, number] {
  const n = hex.replace("#", "");
  const tam = n.length === 3 ? n.split("").map((c) => c + c).join("") : n;
  return [parseInt(tam.slice(0, 2), 16), parseInt(tam.slice(2, 4), 16), parseInt(tam.slice(4, 6), 16)];
}

function hexYap(r: number, g: number, b: number): string {
  const k = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${k(r)}${k(g)}${k(b)}`;
}

export function koyu(hex: string, oran: number): string {
  const [r, g, b] = rgb(hex);
  return hexYap(r * oran, g * oran, b * oran);
}

export function acik(hex: string, oran: number): string {
  const [r, g, b] = rgb(hex);
  return hexYap(r + (255 - r) * oran, g + (255 - g) * oran, b + (255 - b) * oran);
}

export function karistir(a: string, b: string, t: number): string {
  const [r1, g1, b1] = rgb(a);
  const [r2, g2, b2] = rgb(b);
  return hexYap(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}

export function saydam(hex: string, alfa: number): string {
  const [r, g, b] = rgb(hex);
  return `rgba(${r},${g},${b},${alfa})`;
}

export function sayi(hex: string): number {
  const [r, g, b] = rgb(hex);
  return (r << 16) | (g << 8) | b;
}

export function rastgele(tohum: number): () => number {
  let a = tohum >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function P(ix: number, iy: number, iz = 0): Nokta2 {
  return { x: (ix - iy) * YARIM_W, y: (ix + iy) * YARIM_H - iz };
}

export function yol(ctx: Ctx, noktalar: Nokta2[]) {
  ctx.beginPath();
  noktalar.forEach((n, i) => (i === 0 ? ctx.moveTo(n.x, n.y) : ctx.lineTo(n.x, n.y)));
  ctx.closePath();
}

export function doldur(ctx: Ctx, noktalar: Nokta2[], dolgu: string | CanvasGradient, kontur?: string, kalinlik = 1) {
  yol(ctx, noktalar);
  ctx.fillStyle = dolgu;
  ctx.fill();
  if (kontur) {
    ctx.strokeStyle = kontur;
    ctx.lineWidth = kalinlik;
    ctx.stroke();
  }
}

function dikeyGradyan(ctx: Ctx, noktalar: Nokta2[], ust: string, alt: string): CanvasGradient {
  const ys = noktalar.map((n) => n.y);
  const g = ctx.createLinearGradient(0, Math.min(...ys), 0, Math.max(...ys));
  g.addColorStop(0, ust);
  g.addColorStop(1, alt);
  return g;
}

export interface KutuSecenek {
  ust?: string;
  kontur?: boolean;
  parlak?: boolean;
}

export function kutu(
  ctx: Ctx,
  x0: number,
  y0: number,
  z0: number,
  w: number,
  d: number,
  h: number,
  renk: string,
  secenek: KutuSecenek = {},
) {
  const z1 = z0 + h;
  const ust = [P(x0, y0, z1), P(x0 + w, y0, z1), P(x0 + w, y0 + d, z1), P(x0, y0 + d, z1)];
  const sol = [P(x0, y0 + d, z0), P(x0 + w, y0 + d, z0), P(x0 + w, y0 + d, z1), P(x0, y0 + d, z1)];
  const sag = [P(x0 + w, y0, z0), P(x0 + w, y0 + d, z0), P(x0 + w, y0 + d, z1), P(x0 + w, y0, z1)];
  doldur(ctx, sol, dikeyGradyan(ctx, sol, acik(renk, 0.04), koyu(renk, 0.9)));
  doldur(ctx, sag, dikeyGradyan(ctx, sag, koyu(renk, 0.84), koyu(renk, 0.74)));
  doldur(ctx, ust, secenek.ust ?? acik(renk, 0.16));
  if (secenek.kontur !== false) {
    const cevre = [P(x0, y0, z1), P(x0 + w, y0, z1), P(x0 + w, y0, z0), P(x0 + w, y0 + d, z0), P(x0, y0 + d, z0), P(x0, y0 + d, z1)];
    yol(ctx, cevre);
    ctx.strokeStyle = saydam(koyu(renk, 0.45), 0.55);
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }
  if (secenek.parlak !== false) {
    ctx.beginPath();
    const a = P(x0, y0 + d, z1);
    const b = P(x0 + w, y0 + d, z1);
    const c = P(x0 + w, y0, z1);
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.strokeStyle = "rgba(255,255,255,0.45)";
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }
}

export function yuz(eksen: "x" | "y", sabit: number, a0: number, a1: number, z0: number, z1: number): Nokta2[] {
  if (eksen === "y") {
    return [P(a0, sabit, z0), P(a1, sabit, z0), P(a1, sabit, z1), P(a0, sabit, z1)];
  }
  return [P(sabit, a0, z0), P(sabit, a1, z0), P(sabit, a1, z1), P(sabit, a0, z1)];
}

export function silindir(ctx: Ctx, ix: number, iy: number, z0: number, r: number, h: number, renk: string, ustRenk?: string) {
  const m = P(ix, iy, z0);
  const ry = r * 0.5;
  const g = ctx.createLinearGradient(m.x - r, 0, m.x + r, 0);
  g.addColorStop(0, acik(renk, 0.12));
  g.addColorStop(0.45, renk);
  g.addColorStop(1, koyu(renk, 0.72));
  ctx.beginPath();
  ctx.moveTo(m.x - r, m.y - h);
  ctx.lineTo(m.x - r, m.y);
  ctx.ellipse(m.x, m.y, r, ry, 0, Math.PI, 0, true);
  ctx.lineTo(m.x + r, m.y - h);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = saydam(koyu(renk, 0.45), 0.5);
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(m.x, m.y - h, r, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = ustRenk ?? acik(renk, 0.2);
  ctx.fill();
  ctx.stroke();
}

export function kure(ctx: Ctx, x: number, y: number, r: number, renk: string, ry = r) {
  const g = ctx.createRadialGradient(x - r * 0.35, y - ry * 0.4, r * 0.1, x, y, r * 1.05);
  g.addColorStop(0, acik(renk, 0.35));
  g.addColorStop(0.6, renk);
  g.addColorStop(1, koyu(renk, 0.7));
  ctx.beginPath();
  ctx.ellipse(x, y, r, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
}

export function golge(ctx: Ctx, x0: number, y0: number, w: number, d: number, alfa = 0.26, bulanik = 5) {
  ctx.save();
  ctx.filter = `blur(${bulanik * OLCEK}px)`;
  doldur(ctx, [P(x0, y0), P(x0 + w, y0), P(x0 + w, y0 + d), P(x0, y0 + d)], `rgba(38,24,52,${alfa})`);
  ctx.restore();
}

export function yuvarlakGolge(ctx: Ctx, x: number, y: number, rx: number, ry: number, alfa = 0.28, bulanik = 4) {
  ctx.save();
  ctx.filter = `blur(${bulanik * OLCEK}px)`;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(38,24,52,${alfa})`;
  ctx.fill();
  ctx.restore();
}

export function yuvarlakDikdortgen(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const k = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.arcTo(x + w, y, x + w, y + h, k);
  ctx.arcTo(x + w, y + h, x, y + h, k);
  ctx.arcTo(x, y + h, x, y, k);
  ctx.arcTo(x, y, x + w, y, k);
  ctx.closePath();
}

export interface DokuBilgi {
  anahtar: string;
  ox: number;
  oy: number;
}

const bilgiler = new Map<string, DokuBilgi>();

export function dokuEkle(
  scene: Phaser.Scene,
  anahtar: string,
  w: number,
  h: number,
  ax: number,
  ay: number,
  ciz: (ctx: Ctx) => void,
  olcek = OLCEK,
): DokuBilgi {
  const bilgi = { anahtar, ox: ax / w, oy: ay / h };
  if (scene.textures.exists(anahtar)) {
    return bilgiler.get(anahtar) ?? bilgi;
  }
  const { tuval, ctx } = tuvalYap(w, h, olcek);
  ctx.translate(ax, ay);
  ciz(ctx);
  scene.textures.addCanvas(anahtar, tuval);
  bilgiler.set(anahtar, bilgi);
  return bilgi;
}

export function resim(scene: Phaser.Scene, x: number, y: number, anahtar: string, ters = false, olcek = OLCEK): Phaser.GameObjects.Image {
  const bilgi = bilgiler.get(anahtar) ?? { anahtar, ox: 0.5, oy: 0.5 };
  const img = scene.add.image(x, y, anahtar);
  img.setScale(1 / olcek);
  img.setFlipX(ters);
  img.setOrigin(ters ? 1 - bilgi.ox : bilgi.ox, bilgi.oy);
  return img;
}
