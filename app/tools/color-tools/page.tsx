"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Copy, Pipette } from "lucide-react";
import { track } from "@/lib/track";
import "../tools.css";

type RGB = { r: number; g: number; b: number };
const clamp = (n: number, a = 0, b = 255) => Math.min(b, Math.max(a, n));
const toHex = ({ r, g, b }: RGB) =>
  "#" +
  [r, g, b]
    .map((v) => Math.round(clamp(v)).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
function parseHex(value: string): RGB | null {
  const m = value
    .trim()
    .replace("#", "")
    .match(/^([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return null;
  const h =
    m[1].length === 3
      ? m[1]
          .split("")
          .map((c) => c + c)
          .join("")
      : m[1];
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  };
}
function toHsl({ r, g, b }: RGB) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b),
    l = (max + min) / 2;
  let h = 0,
    s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h =
      max === r
        ? (g - b) / d + (g < b ? 6 : 0)
        : max === g
          ? (b - r) / d + 2
          : (r - g) / d + 4;
    h *= 60;
  }
  return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
}
function fromHsl(h: number, s: number, l: number): RGB {
  s /= 100;
  l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) =>
    l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return { r: f(0) * 255, g: f(8) * 255, b: f(4) * 255 };
}
const lum = ({ r, g, b }: RGB) => {
  const c = [r, g, b].map((v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contrast = (a: RGB, b: RGB) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

function Swatch({ hex, label }: { hex: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      className="ct-swatch"
      onClick={() => {
        navigator.clipboard?.writeText(hex);
        setDone(true);
        setTimeout(() => setDone(false), 1200);
      }}
      title={`Copy ${hex}`}
    >
      <span style={{ background: hex }} />
      <strong>{done ? "Copied" : hex}</strong>
      {label && <em>{label}</em>}
    </button>
  );
}
function CopyRow({ label, value }: { label: string; value: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="ct-code">
      <span>{label}</span>
      <code>{value}</code>
      <button
        className="tl-copy"
        onClick={() => {
          navigator.clipboard?.writeText(value);
          setDone(true);
          setTimeout(() => setDone(false), 1200);
        }}
      >
        {done ? <Check size={13} /> : <Copy size={13} />}{" "}
        {done ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

// Color converter, shades, harmonies and a WCAG contrast checker. All in the browser.
export default function ColorTools() {
  const [hex, setHex] = useState("#6D78FF");
  const [text, setText] = useState("#FFFFFF");
  const [draft, setDraft] = useState("#6D78FF");
  useEffect(() => {
    track("color-tools", "open");
  }, []);
  const rgb = parseHex(hex) ?? { r: 109, g: 120, b: 255 };
  const hsl = toHsl(rgb);
  const textRgb = parseHex(text) ?? { r: 255, g: 255, b: 255 };
  const ratio = contrast(rgb, textRgb);

  const shades = useMemo(
    () =>
      [95, 88, 78, 66, 55, 45, 36, 27, 18, 10].map((l) => ({
        hex: toHex(fromHsl(hsl.h, hsl.s, l)),
      })),
    [hsl.h, hsl.s],
  );
  const harmonies = useMemo(() => {
    const at = (d: number) =>
      toHex(fromHsl((hsl.h + d + 360) % 360, hsl.s, hsl.l));
    return [
      { name: "Complementary", colors: [hex.toUpperCase(), at(180)] },
      { name: "Analogous", colors: [at(-30), hex.toUpperCase(), at(30)] },
      { name: "Triadic", colors: [hex.toUpperCase(), at(120), at(240)] },
      {
        name: "Split complementary",
        colors: [hex.toUpperCase(), at(150), at(210)],
      },
    ];
  }, [hex, hsl.h, hsl.s, hsl.l]);

  const set = (value: string) => {
    setDraft(value);
    const p = parseHex(value);
    if (p) setHex(toHex(p));
  };
  const pick = async () => {
    const Dropper = (
      window as unknown as {
        EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> };
      }
    ).EyeDropper;
    if (!Dropper) return;
    try {
      const r = await new Dropper().open();
      set(r.sRGBHex);
    } catch {}
  };
  const grade = (min: number) => (ratio >= min ? "pass" : "fail");

  return (
    <main className="home">
      <div className="home-wrap tool-page">
        <section className="head">
          <div>
            <p className="crumb">Design Tools</p>
            <h1>
              <Pipette size={26} aria-hidden="true" /> Color Tools
            </h1>
            <p>
              Convert colors, build shades and palettes, and check text
              contrast. Click any swatch to copy it.
            </p>
          </div>
        </section>
        <div className="tl-layout">
          <aside className="adm-box tl-controls">
            <h2>Your color</h2>
            <div className="ct-big" style={{ background: hex }} />
            <div className="ct-pick">
              <input
                type="color"
                value={hex}
                onChange={(e) => set(e.target.value)}
                aria-label="Pick a color"
              />
              <input
                type="text"
                value={draft}
                onChange={(e) => set(e.target.value)}
                aria-label="Hex color"
                spellCheck={false}
              />
              {typeof window !== "undefined" && "EyeDropper" in window && (
                <button
                  className="tl-copy"
                  onClick={pick}
                  title="Pick a color from the screen"
                >
                  <Pipette size={14} />
                </button>
              )}
            </div>
            <CopyRow label="HEX" value={hex.toUpperCase()} />
            <CopyRow label="RGB" value={`rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`} />
            <CopyRow
              label="HSL"
              value={`hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`}
            />
          </aside>
          <div className="tl-main ct-main">
            <section className="adm-box">
              <h2>Shades and tints</h2>
              <div className="ct-row ct-shades">
                {shades.map((s, i) => (
                  <Swatch
                    key={i}
                    hex={s.hex}
                    label={String(
                      [50, 100, 200, 300, 400, 500, 600, 700, 800, 900][i],
                    )}
                  />
                ))}
              </div>
            </section>
            <section className="adm-box">
              <h2>Color harmonies</h2>
              <div className="ct-harm">
                {harmonies.map((h) => (
                  <div key={h.name}>
                    <p>{h.name}</p>
                    <div className="ct-row">
                      {h.colors.map((c, i) => (
                        <Swatch key={i} hex={c} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
            <section className="adm-box">
              <h2>Contrast checker</h2>
              <div className="ct-contrast">
                <div
                  className="ct-sample"
                  style={{ background: hex, color: text }}
                >
                  <strong>Sample heading</strong>
                  <span>Body text looks like this on your color.</span>
                </div>
                <div className="ct-result">
                  <label className="tl-row">
                    <span>Text color</span>
                    <div className="ct-pick">
                      <input
                        type="color"
                        value={parseHex(text) ? toHex(textRgb) : "#ffffff"}
                        onChange={(e) => setText(e.target.value)}
                        aria-label="Pick text color"
                      />
                      <input
                        type="text"
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        aria-label="Text hex color"
                        spellCheck={false}
                      />
                    </div>
                  </label>
                  <p className="ct-ratio">{ratio.toFixed(2)}: 1</p>
                  <ul className="ct-grades">
                    <li className={grade(4.5)}>
                      AA normal text{ratio >= 4.5 ? "passes" : "fails"}
                    </li>
                    <li className={grade(3)}>
                      AA large text{ratio >= 3 ? "passes" : "fails"}
                    </li>
                    <li className={grade(7)}>
                      AAA normal text{ratio >= 7 ? "passes" : "fails"}
                    </li>
                  </ul>
                  <div className="adm-actions">
                    <button
                      className="tl-copy"
                      onClick={() => setText("#FFFFFF")}
                    >
                      White text
                    </button>
                    <button
                      className="tl-copy"
                      onClick={() => setText("#000000")}
                    >
                      Black text
                    </button>
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}
