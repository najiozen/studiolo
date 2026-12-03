import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "vite";

const host = process.env.TAURI_DEV_HOST;

export default defineConfig({
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
  plugins: [
    {
      name: "sirket-dosyalari",
      configureServer(server) {
        server.middlewares.use("/sirket", (req, res, next) => {
          const istenen = decodeURIComponent((req.url ?? "/").split("?")[0]);
          const kok = path.resolve("sirket");
          const hedef = path.resolve(kok, `.${istenen}`);
          const guvenli = hedef === kok || hedef.startsWith(`${kok}${path.sep}`);
          if (!guvenli || !fs.existsSync(hedef) || !fs.statSync(hedef).isFile()) {
            next();
            return;
          }
          const uzanti = path.extname(hedef).toLowerCase();
          const tipler: Record<string, string> = {
            ".json": "application/json; charset=utf-8",
            ".md": "text/markdown; charset=utf-8",
            ".png": "image/png",
            ".jpg": "image/jpeg",
            ".jpeg": "image/jpeg",
            ".webp": "image/webp",
            ".gif": "image/gif",
          };
          const tip = tipler[uzanti] ?? "application/octet-stream";
          res.setHeader("Content-Type", tip);
          fs.createReadStream(hedef).pipe(res);
        });
      },
    },
  ],
});
