/* global window, document */
// A mended soldier's pass sheet (scripts/preview/trooper-sheet.html): the whole at true height beside the
// game's own, the helmet, chest and hands close beside it, walk and crouch and both hands on the gun. The
// files are none of them in the repository: the mended body and its gun from the library's folder, the
// game's own from the export, each served read-only from here (a static server on PORT, the two folders
// alone) to the page on the dev server, which draws them with the site's own loader. A dev server is
// started if none answers, and stopped after.
//
//   node scripts/troopers/sheet.mjs <kind> <body.glb> <out.png> [--gun <gun.glb>] [--cell 480]
//     (kind: a key of models.json, whose sources are the game's own drawn beside it)
//
//   servedAt(file, roots) → the path a file is served at, or null outside the roots      (pure)

import { createServer } from "node:http";
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { chromium } from "playwright-core";
import { parseArgs } from "../lib/args.mjs";
import { findChromium } from "../lib/chromium.mjs";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const BASE = process.env.BASE ?? "http://127.0.0.1:5188";
const PORT = 5199;
export const ROOTS = {
  game: process.env.BF2_EXTRACT
    ? join(process.env.BF2_EXTRACT, "web")
    : "C:/Users/tilak/Downloads/BF2_Extract/web",
  library: "C:/Users/tilak/characters-library",
};

export function servedAt(file, roots = ROOTS) {
  const f = normalize(file);
  for (const [name, root] of Object.entries(roots)) {
    const rel = relative(normalize(root), f);
    if (
      rel &&
      !rel.startsWith("..") &&
      !rel.includes(`..${sep}`) &&
      !/^[a-z]:/i.test(rel)
    )
      return `/${name}/${rel.split(sep).join("/")}`;
  }
  return null;
}

const TYPES = {
  ".glb": "model/gltf-binary",
  ".png": "image/png",
  ".ktx2": "image/ktx2",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
};

function serve() {
  const server = createServer((req, res) => {
    const [, name, ...rest] = decodeURIComponent(
      new URL(req.url, "http://x").pathname,
    ).split("/");
    const root = ROOTS[name];
    const file = root && normalize(join(root, ...rest));
    if (
      !root ||
      relative(normalize(root), file).startsWith("..") ||
      !existsSync(file) ||
      !statSync(file).isFile()
    ) {
      res.writeHead(404, { "access-control-allow-origin": "*" }).end();
      return;
    }
    res.writeHead(200, {
      "content-type":
        TYPES[extname(file).toLowerCase()] ?? "application/octet-stream",
      "access-control-allow-origin": "*",
    });
    createReadStream(file).pipe(res);
  });
  return new Promise((ok) =>
    server.listen(PORT, "127.0.0.1", () => ok(server)),
  );
}

async function answers(url) {
  try {
    return (await fetch(url)).ok;
  } catch {
    return false;
  }
}

async function devServer() {
  if (await answers(BASE)) return null;
  // (through vite's own API, the site's config as it is, with one folder more allowed: in a worktree the
  // packages are the main checkout's, and KTX2's transcoder is read from there)
  const require = createRequire(import.meta.url);
  const { createServer } = await import("vite");
  const root = join(HERE, "../..");
  const modules = join(require.resolve("vite/package.json"), "..", "..");
  const server = await createServer({
    root,
    configFile: join(root, "vite.config.js"),
    server: {
      port: Number(new URL(BASE).port),
      strictPort: true,
      host: "127.0.0.1",
      fs: { allow: [root, modules] },
    },
    logLevel: "error",
  });
  await server.listen();
  return { kill: () => server.close() };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  const [kind, bodyFile, out] = args._;
  if (!kind || !bodyFile || !out) {
    console.error(
      "usage: node scripts/troopers/sheet.mjs <kind> <body.glb> <out.png> [--gun <gun.glb>] [--cell 480]",
    );
    process.exit(2);
  }
  const spec = JSON.parse(readFileSync(join(HERE, "models.json"), "utf8"))[
    kind
  ];
  const at = (f) => {
    const u = servedAt(f);
    if (!u)
      throw new Error(
        `${f} is under neither ${Object.values(ROOTS).join(" nor ")}`,
      );
    return `http://127.0.0.1:${PORT}${u}`;
  };
  const q = new URLSearchParams({
    body: at(bodyFile),
    src: spec.sources
      .map((s) => at(join(ROOTS.game, "models", `${s}.glb`)))
      .join(","),
    pack: "/models/galaxy/bf2017/clips-humanoid.glb",
    cell: String(args.cell ?? 480),
  });
  if (typeof args.gun === "string") q.set("gun", at(args.gun));
  const files = await serve();
  const vite = await devServer();
  const browser = await chromium.launch({
    executablePath: findChromium(),
    args: [
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
      "--ignore-gpu-blocklist",
    ],
  });
  try {
    const c = Number(args.cell ?? 480);
    const page = await browser.newPage({
      viewport: { width: c * 4, height: c * 5 },
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on(
      "response",
      (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`),
    );
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    // (SHEET_DEBUG=1: everything the page says, as it says it)
    if (process.env.SHEET_DEBUG)
      page.on("console", (m) => console.log("page:", m.type(), m.text()));
    await page.goto(`${BASE}/scripts/preview/trooper-sheet.html?${q}`, {
      waitUntil: "commit",
    }); // (its module awaits every model: the load event waits on it)
    await page
      .waitForFunction(() => window.__done, null, { timeout: 900000 })
      .catch((e) => {
        throw new Error(errors.join("\n") || e.message);
      });
    const labels = JSON.parse(await page.title());
    // (the labels lettered onto the picture by the page's own canvas, after: a 2D layer over the WebGL one)
    await page.evaluate((labels) => {
      const gl = document.querySelector("canvas");
      const two = document.createElement("canvas");
      Object.assign(two, { width: gl.width, height: gl.height });
      const g = two.getContext("2d");
      g.drawImage(gl, 0, 0);
      g.font = "15px sans-serif";
      for (const { x, y, label } of labels) {
        g.fillStyle = "rgba(0,0,0,.55)";
        g.fillRect(x, y, g.measureText(label).width + 12, 22);
        g.fillStyle = "#e8edf2";
        g.fillText(label, x + 6, y + 16);
      }
      gl.replaceWith(two);
    }, labels);
    await (await page.$("canvas")).screenshot({ path: out });
    console.log(
      out,
      labels.length,
      "pictures",
      errors.length
        ? `(${errors.length} page errors: ${errors.join(" | ")})`
        : "",
    );
  } finally {
    await browser.close();
    files.close();
    vite?.kill();
  }
}
