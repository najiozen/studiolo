import Phaser from "phaser";
import { type Dunya } from "./dunya/kur";
import { dokuEkle, doldur, resim, yuvarlakDikdortgen } from "./dunya/ciz";
import { KOD_CIKIS, LAPTOP_ISIK, SUNUCU_LED, TV_EKRAN } from "./dunya/mobilya";

export interface Ortam {
  ekran: (kimlik: string, acik: boolean) => void;
}

function dokulariHazirla(scene: Phaser.Scene) {
  dokuEkle(
    scene,
    "parcacik-buhar",
    32,
    32,
    16,
    16,
    (ctx) => {
      const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 16);
      g.addColorStop(0, "rgba(255,255,255,0.9)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(-16, -16, 32, 32);
    },
    1,
  );
  dokuEkle(
    scene,
    "parcacik-kod",
    22,
    12,
    11,
    6,
    (ctx) => {
      ctx.fillStyle = "rgba(255,255,255,0.95)";
      yuvarlakDikdortgen(ctx, -11, -6, 22, 12, 4);
      ctx.fill();
      ctx.fillStyle = "rgba(40,50,80,0.55)";
      ctx.fillRect(-7, -3, 9, 1.6);
      ctx.fillRect(-7, 1, 13, 1.6);
    },
    1,
  );
  dokuEkle(
    scene,
    "isik-yuvarlak",
    64,
    64,
    32,
    32,
    (ctx) => {
      const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 32);
      g.addColorStop(0, "rgba(255,255,255,0.85)");
      g.addColorStop(0.4, "rgba(255,255,255,0.35)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(-32, -32, 64, 64);
    },
    1,
  );
  const xs = TV_EKRAN.map((n) => n.x);
  const ys = TV_EKRAN.map((n) => n.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  dokuEkle(scene, "tv-ekran", Math.max(...xs) - minX, Math.max(...ys) - minY, -minX, -minY, (ctx) => {
    const g = ctx.createLinearGradient(minX, minY, Math.max(...xs), Math.max(...ys));
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(1, "rgba(255,255,255,0.55)");
    doldur(ctx, TV_EKRAN, g);
  });
}

export function ortamiKur(scene: Phaser.Scene, dunya: Dunya): Ortam {
  dokulariHazirla(scene);

  for (const yer of dunya.buharlar) {
    scene.add
      .particles(yer.x, yer.y, "parcacik-buhar", {
        speedY: { min: -16, max: -26 },
        speedX: { min: -5, max: 5 },
        lifespan: 2200,
        scale: { start: 0.2, end: 0.75 },
        alpha: { start: 0.5, end: 0 },
        frequency: 360,
      })
      .setDepth(yer.y + 200);
  }

  for (const bitki of dunya.bitkiler) {
    scene.tweens.add({
      targets: bitki,
      angle: { from: -1.1, to: 1.1 },
      duration: Phaser.Math.Between(2400, 3800),
      delay: Phaser.Math.Between(0, 1500),
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });
  }

  const tvRenk = [0x7bdff2, 0xb2f7ef, 0xf7d6e0, 0xf2b5d4, 0xffd166, 0x90be6d];
  for (const tv of dunya.tvler) {
    const ekran = resim(scene, tv.x, tv.y, "tv-ekran", tv.ters);
    ekran.setDepth(tv.derinlik + 0.5);
    ekran.setAlpha(0.75);
    const parilti = scene.add.image(tv.x, tv.y + 30, "isik-yuvarlak");
    parilti.setScale(3.4, 1.6);
    parilti.setBlendMode(Phaser.BlendModes.ADD);
    parilti.setDepth(tv.derinlik + 1);
    parilti.setAlpha(0.18);
    scene.time.addEvent({
      delay: 650,
      loop: true,
      callback: () => {
        const renk = tvRenk[Phaser.Math.Between(0, tvRenk.length - 1)];
        ekran.setTint(renk);
        parilti.setTint(renk);
        ekran.setAlpha(Phaser.Math.FloatBetween(0.62, 0.86));
      },
    });
  }

  for (const sunucu of dunya.sunucular) {
    for (const nokta of SUNUCU_LED) {
      const led = scene.add.image(sunucu.x + (sunucu.ters ? -nokta.x : nokta.x), sunucu.y + nokta.y, "isik-yuvarlak");
      led.setScale(0.09);
      led.setBlendMode(Phaser.BlendModes.ADD);
      led.setTint(Math.random() > 0.3 ? 0x80ed99 : 0x4cc9f0);
      led.setDepth(sunucu.derinlik + 0.5);
      scene.time.addEvent({
        delay: Phaser.Math.Between(180, 900),
        loop: true,
        callback: () => led.setAlpha(Math.random() > 0.35 ? 1 : 0.15),
      });
    }
  }

  scene.tweens.add({
    targets: dunya.isik,
    alpha: { from: 0.55, to: 0.85 },
    duration: 5200,
    yoyo: true,
    repeat: -1,
    ease: "Sine.easeInOut",
  });

  const ekranlar = new Map<string, { isik: Phaser.GameObjects.Image; kod: Phaser.GameObjects.Particles.ParticleEmitter; tween?: Phaser.Tweens.Tween }>();
  for (const [kimlik, masa] of dunya.masalar) {
    const isik = scene.add.image(masa.x + LAPTOP_ISIK.x, masa.y + LAPTOP_ISIK.y - 10, "isik-yuvarlak");
    isik.setScale(1.5, 1.1);
    isik.setTint(0x7fdcff);
    isik.setBlendMode(Phaser.BlendModes.ADD);
    isik.setAlpha(0);
    isik.setDepth(masa.derinlik + 0.6);
    const kod = scene.add.particles(masa.x + KOD_CIKIS.x, masa.y + KOD_CIKIS.y - 30, "parcacik-kod", {
      speedY: { min: -18, max: -30 },
      speedX: { min: -10, max: 10 },
      lifespan: 1800,
      scale: { start: 0.55, end: 0.85 },
      alpha: { start: 0.95, end: 0 },
      tint: [0x4cc9f0, 0x80ed99, 0xffd166, 0xff8fab, 0xcdb4db],
      frequency: 520,
      emitting: false,
    });
    kod.setDepth(masa.derinlik + 300);
    ekranlar.set(kimlik, { isik, kod });
  }

  return {
    ekran(kimlik, acik) {
      const kayit = ekranlar.get(kimlik);
      if (!kayit) {
        return;
      }
      kayit.tween?.stop();
      if (acik) {
        kayit.kod.start();
        kayit.tween = scene.tweens.add({
          targets: kayit.isik,
          alpha: { from: 0.35, to: 0.7 },
          duration: 900,
          yoyo: true,
          repeat: -1,
          ease: "Sine.easeInOut",
        });
      } else {
        kayit.kod.stop();
        kayit.tween = scene.tweens.add({ targets: kayit.isik, alpha: 0, duration: 400 });
      }
    },
  };
}
