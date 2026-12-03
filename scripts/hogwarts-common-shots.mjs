/* global window */
// The four common rooms, each stood in at the same three views worked out
// from the room’s own plan, for the before-and-after pictures of the houses
// lane (docs/superpowers/specs/2026-12-03-hogwarts-houses-design.md):
//   door:   from where you come in, looking across the room at eye height
//   hearth: halfway between the middle and the fire, looking at it
//   up:     in the middle, looking up at the ceiling
// and close-ups of the surfaces (wall, floor, furniture at arm’s length) at
// the room’s own `surfaces` views where it names them. With each picture,
// the frame’s draws and triangles.
//
//   node scripts/hogwarts-common-shots.mjs [room ...]
//
// BASE (a running dev server; started here when unset), TIERS (default high),
// LABEL (a word in each file name: before, after), OUT (default lab/hogwarts-common,
// which git ignores), VIEW (1280x800).
import { chromium } from "playwright-core";
import { mkdirSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { findChromium, launchArgs, angleFor } from "./lib/chromium.mjs";

const ids = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const rooms = ids.length
  ? ids
  : ["gryffindor", "slytherin", "ravenclaw", "hufflepuff"];
const tiers = (process.env.TIERS ?? "high").split(",");
const label = process.env.LABEL ?? "shot";
const out = process.env.OUT ?? "lab/hogwarts-common";
const [vw, vh] = (process.env.VIEW ?? "1280x800").split("x").map(Number);
mkdirSync(out, { recursive: true });

let server = null;
let base = process.env.BASE;
if (!base) {
  const port = 5191;
  server = spawn("npx", ["vite", "--port", String(port), "--strictPort"], {
    stdio: ["ignore", "pipe", "pipe"],
  });
  await new Promise((ok, no) => {
    const t = setTimeout(() => no(new Error("vite did not start")), 60000);
    server.stdout.on(
      "data",
      (b) => String(b).includes("Local") && (clearTimeout(t), ok()),
    );
  });
  base = `http://localhost:${port}`;
}

const wait = (page, ms) => page.waitForTimeout(ms);
const browser = await chromium.launch({
  executablePath: findChromium(),
  args: launchArgs({ angle: angleFor() }),
});
const rows = [];
try {
  for (const tier of tiers) {
    {
      const id = rooms[0];
      const ctx = await browser.newContext({
        viewport: { width: vw, height: vh },
        deviceScaleFactor: 1,
      });
      ctx.setDefaultNavigationTimeout(240000);
      await ctx.addInitScript(
        ([q, house]) => {
          const set = (k, v) => window.localStorage.setItem(k, v);
          set("tp-intro", "1");
          set("tp-3d", "on");
          set("tp-sound", "off");
          set("tp-tour", "skipped");
          set("tp-worlds", JSON.stringify("load"));
          set("tp-software", JSON.stringify("on"));
          set("tp-quality", JSON.stringify(q));
          set(
            "tp-hogwarts",
            JSON.stringify({
              v: 1,
              data: { arrived: 1, house, sorted: 1, password: "Toffee comet" },
            }),
          );
          window.__tpNoShaderChecks = true;
        },
        [tier, id],
      );
      const page = await ctx.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
      await page.goto(`${base}/?quality=${tier}#/hogwarts?at=lawn`, {
        waitUntil: "domcontentloaded",
      });
      await page.waitForFunction(
        () => window.__HOGWARTS__ && window.__RUNTIME__?.status === "on",
        null,
        { timeout: 600000 },
      );
      await wait(page, 4000);
      await page.evaluate(() => {
        const rt = window.__RUNTIME__;
        rt?.quality?.reset?.();
        rt?.quality?.hold?.(36e5);
      });
      for (const id of rooms) {
        const went = await page
          .evaluate((room) => {
            const H = window.__HOGWARTS__;
            if (H.state().room) H.world.out();
            return H.room(room);
          }, id)
          .then(() => true)
          .catch((e) => (console.log("threw", id, String(e).split("\n").slice(0, 3).join(" | ")), false));
        if (!went) continue;
        await page.waitForFunction(
          (room) => window.__HOGWARTS__.state().room === room,
          id,
          { timeout: 240000 },
        );
        await wait(page, 9000);
        if (!(await page.evaluate(() => Boolean(window.__HOGWARTS__.world.rooms.room)))) {
          console.log("lost", id, errors.splice(0));
          continue;
        }
        // the three views, from the room’s plan: its spawn, its Floo, its bounds
        const views = await page.evaluate(() => {
          const r = window.__HOGWARTS__.world.rooms.room;
          const b = r.bounds;
          const c = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
          const floo = r.doors.find((d) => d.id === "floo")?.at ?? c;
          const s = r.spawn.at;
          const v = {
            door: { at: [s[0], 1.6, s[2]], look: [c[0], 1.5, c[1]] },
            hearth: {
              at: [(c[0] + floo[0]) / 2, 1.5, (c[1] + floo[1]) / 2],
              look: [floo[0], 1.3, floo[1]],
            },
            up: { at: [c[0], 1.6, c[1]], look: [c[0] + 0.01, 9, c[1] + 2.5] },
          };
          for (const [k, p] of Object.entries(r.poses ?? {}))
            if (k.startsWith("near")) v[k] = p;
          return v;
        });
        for (const [name, p] of Object.entries(views)) {
          await page.evaluate(({ at, look }) => {
            const o = [0, -2000, 0];
            window.__HOGWARTS__.eye(
              at.map((x, i) => x + o[i]),
              look.map((x, i) => x + o[i]),
            );
          }, p);
          await wait(page, 2500);
          const st = await page.evaluate(() => window.__HOGWARTS__.state());
          const file = `${out}/${label}-${id}-${name}-${tier}.png`;
          await page.screenshot({ path: file });
          rows.push({
            tier,
            room: id,
            view: name,
            draws: st.calls,
            triangles: st.triangles,
            file,
          });
          console.log(tier, id, name, st.calls, st.triangles);
        }
        const info = await page.evaluate(() => window.__HOGWARTS__.info());
        rows.push({ tier, room: id, view: "room", ...info });
        if (errors.length) console.log("errors", id, errors.splice(0));
      }
      await ctx.close();
    }
  }
} finally {
  await browser.close();
  server?.kill();
}
writeFileSync(`${out}/${label}.json`, JSON.stringify(rows, null, 1));
