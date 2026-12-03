import { KAT_H, KAT_W } from "./plan";

export const KARO_W = 96;
export const KARO_H = 48;
export const YARIM_W = KARO_W / 2;
export const YARIM_H = KARO_H / 2;
export const DUVAR_H = 150;
export const DUVAR_KALINLIK = 0.14;
export const KAT_KALINLIK = 26;
export const KENAR = 80;

export const OFSET_X = KAT_H * YARIM_W + KENAR;
export const OFSET_Y = DUVAR_H + YARIM_H + KENAR;
export const DUNYA_W = (KAT_W + KAT_H) * YARIM_W + KENAR * 2;
export const DUNYA_H = OFSET_Y + (KAT_W + KAT_H - 1) * YARIM_H + KAT_KALINLIK + KENAR;

export function karoMerkezi(x: number, y: number): { x: number; y: number } {
  return {
    x: OFSET_X + (x - y) * YARIM_W,
    y: OFSET_Y + (x + y) * YARIM_H,
  };
}

export function ekrandanKaroya(sx: number, sy: number): { x: number; y: number } {
  const u = (sx - OFSET_X) / YARIM_W;
  const v = (sy - OFSET_Y) / YARIM_H;
  return { x: (u + v) / 2, y: (v - u) / 2 };
}
