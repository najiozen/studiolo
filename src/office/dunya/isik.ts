import Phaser from "phaser";
import { DUNYA_H, DUNYA_W, karoMerkezi } from "../projection";
import type { Kat } from "../plan";
import { type Nokta2, doldur, tuvalYap } from "./ciz";

const ISIK_OLCEK = 0.5;

export function isikHuzmeleri(scene: Phaser.Scene, kat: Kat): Phaser.GameObjects.Image {
  const { tuval, ctx } = tuvalYap(DUNYA_W, DUNYA_H, ISIK_OLCEK);
  ctx.filter = `blur(${8 * ISIK_OLCEK}px)`;
  for (const p of kat.pencereler) {
    const u0 = p.konum - 0.36;
    const u1 = p.konum + 0.36;
    const duvar = (u: number): Nokta2 => {
      const n = p.duvar === "kuzey" ? karoMerkezi(u, -0.5) : karoMerkezi(-0.5, u);
      return { x: n.x, y: n.y - 128 };
    };
    const zemin = (u: number): Nokta2 => (p.duvar === "kuzey" ? karoMerkezi(u + 0.7, 2.4) : karoMerkezi(2.4, u + 0.7));
    const a = duvar((u0 + u1) / 2);
    const b = zemin((u0 + u1) / 2);
    const g = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
    g.addColorStop(0, "rgba(255,246,220,0.32)");
    g.addColorStop(1, "rgba(255,246,220,0.02)");
    doldur(ctx, [duvar(u0), duvar(u1), zemin(u1), zemin(u0)], g);
  }
  scene.textures.addCanvas("isik-huzmesi", tuval);
  const img = scene.add.image(0, 0, "isik-huzmesi");
  img.setOrigin(0, 0);
  img.setScale(1 / ISIK_OLCEK);
  img.setBlendMode(Phaser.BlendModes.ADD);
  img.setDepth(60000);
  img.setAlpha(0.7);
  return img;
}
