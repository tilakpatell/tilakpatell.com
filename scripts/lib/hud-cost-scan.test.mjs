import { describe, expect, it } from "vitest";
import {
  FILES,
  scanText,
  scan,
  blurOf,
  fadeOf,
  lineOf,
} from "./hud-cost-scan.mjs";

const css = `/* a comment: filter: blur(4px); will-change: transform; */
.mark {
  will-change: transform;
  filter: drop-shadow(0 0 3px #000);
  box-shadow: 0 1px 0 rgba(0,0,0,.4), 0 0 12px rgba(0,0,0,.5);
}
.ring { mask: radial-gradient(circle, transparent 60%, #000 61%); -webkit-mask: radial-gradient(circle, transparent 60%, #000 61%); background: conic-gradient(red 0 30%, transparent 0); }
.wash { mix-blend-mode: screen; backdrop-filter: blur(6px); }
.blink { animation: blink 0.8s steps(2) infinite; }
.pulse { animation-name: p; animation-iteration-count: infinite; }
.once { animation: in 200ms ease-out; }
.big { zoom: var(--hud-zoom); }
.dim { opacity: 0.4; color: rgba(255, 255, 255, 0.5); }
.gone { opacity: 0; }
.read { opacity: 0.6; color: rgb(255 255 255 / 0.3); }
.flat { box-shadow: 0 1px 0 #000; text-shadow: none; }
a:hover { color: red; }
`;

describe("what the scan counts in a sheet", () => {
  const found = scanText("x.css", css);
  const kinds = (k) => found.filter((f) => f.kind === k);

  it("leaves comments out and keeps the lines where they were", () => {
    expect(kinds("will-change").map((f) => f.line)).toEqual([3]);
    expect(kinds("filter").map((f) => f.line)).toEqual([4]);
  });
  it("counts a shadow only when it is blurred, and says by how much", () => {
    expect(kinds("shadow-blur")).toHaveLength(1);
    expect(kinds("shadow-blur")[0]).toMatchObject({ line: 5, detail: "12px" });
  });
  it("counts a mask once a rule, its prefixed twin left out", () => {
    expect(kinds("mask")).toHaveLength(1);
    expect(kinds("mask")[0].line).toBe(7);
  });
  it("counts gradients wherever they are drawn, the prefixed twin left out", () => {
    expect(kinds("gradient").map((f) => f.detail)).toEqual([
      "radial-gradient",
      "conic-gradient",
    ]);
  });
  it("counts blends, backdrop blurs, zoom", () => {
    expect(kinds("mix-blend-mode")).toHaveLength(1);
    expect(kinds("backdrop-filter")).toHaveLength(1);
    expect(kinds("zoom").map((f) => f.line)).toEqual([12]);
  });
  it("counts only the animations that never end", () => {
    expect(kinds("infinite-animation").map((f) => f.line)).toEqual([9, 10]);
  });
  it("counts text faded below 0.55, not hidden and not readable", () => {
    expect(kinds("fade").map((f) => [f.line, f.detail])).toEqual([
      [13, "opacity 0.4"],
      [13, "color alpha 0.5"],
      [15, "color alpha 0.3"],
    ]);
  });
  it("names the rule a smell is in", () => {
    expect(kinds("zoom")[0].selector).toBe(".big");
    expect(kinds("fade")[0].selector).toBe(".dim");
  });
  it("takes no selector for a declaration", () => {
    expect(found.some((f) => f.selector === "a" || f.line === 17)).toBe(false);
  });
});

describe("what the scan counts in a component", () => {
  const jsx = `// filter: blur(2px) in a comment
export const A = () => <div style={{ willChange: 'transform', filter: 'drop-shadow(0 0 4px #000)', opacity: 0.3 }} />;
el.style.boxShadow = '0 0 8px red';
el.style.setProperty('mix-blend-mode', 'screen');
const list = items.filter((x) => x);
`;
  const found = scanText("A.jsx", jsx);
  it("reads inline styles and style writes, in camel case", () => {
    expect(found.map((f) => [f.line, f.kind])).toEqual([
      [2, "will-change"],
      [2, "filter"],
      [2, "fade"],
      [3, "shadow-blur"],
      [4, "mix-blend-mode"],
    ]);
  });
});

describe("the pieces", () => {
  it("reads a shadow’s blur", () => {
    expect(blurOf("0 0 12px rgba(0,0,0,.5)")).toBe(12);
    expect(blurOf("inset 0 1px 0 #fff")).toBe(0);
    expect(blurOf("0 0 0.4em var(--x)")).toBeCloseTo(0.4);
    expect(blurOf("none")).toBe(0);
  });
  it("reads a fade", () => {
    expect(fadeOf("opacity", "0.4")).toBe("opacity 0.4");
    expect(fadeOf("opacity", ".54")).toBe("opacity 0.54");
    expect(fadeOf("opacity", "0")).toBe(null);
    expect(fadeOf("opacity", "var(--a)")).toBe(null);
    expect(fadeOf("color", "rgba(0,0,0,0.2)")).toBe("color alpha 0.2");
    expect(fadeOf("color", "hsl(0 0% 100% / 40%)")).toBe("color alpha 0.4");
    expect(fadeOf("color", "rgba(0,0,0,0.9)")).toBe(null);
  });
  it("turns an offset into a line", () => {
    expect(lineOf("a\nb\nc", 0)).toBe(1);
    expect(lineOf("a\nb\nc", 2)).toBe(2);
    expect(lineOf("a\nb\nc", 4)).toBe(3);
  });
});

describe("the table and the totals", () => {
  it("names every file once, with what it is", () => {
    const paths = FILES.map((f) => f.path);
    expect(new Set(paths).size).toBe(paths.length);
    for (const f of FILES) expect(f.what).toBeTruthy();
    expect(paths).toContain("src/runtime/hud/flight/flight.css");
    expect(paths).toContain("src/components/universe/ride/GunnerHud.jsx");
  });
  it("sums by kind and by file", () => {
    const r = scan([
      { path: "x.css", text: css },
      { path: "y.css", text: ".a{will-change:opacity}" },
    ]);
    expect(r.byKind["will-change"]).toBe(2);
    expect(r.byFile["y.css"]).toEqual({ "will-change": 1 });
    expect(r.findings.length).toBe(
      Object.values(r.byKind).reduce((a, b) => a + b, 0),
    );
  });
});
