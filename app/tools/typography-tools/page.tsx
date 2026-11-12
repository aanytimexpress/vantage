"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Copy, Type } from "lucide-react";
import { track } from "@/lib/track";
import "../tools.css";

const RATIOS = [
  { v: 1.125, n: "Major second" },
  { v: 1.2, n: "Minor third" },
  { v: 1.25, n: "Major third" },
  { v: 1.333, n: "Perfect fourth" },
  { v: 1.414, n: "Augmented fourth" },
  { v: 1.5, n: "Perfect fifth" },
  { v: 1.618, n: "Golden ratio" },
];
const FONTS = [
  "Inter",
  "Poppins",
  "Montserrat",
  "Playfair Display",
  "Lora",
  "DM Sans",
  "Space Grotesk",
  "Merriweather",
  "Roboto",
  "Hind Siliguri",
];
const PAIRS = [
  ["Playfair Display", "Lora"],
  ["Montserrat", "Merriweather"],
  ["Space Grotesk", "Inter"],
  ["Poppins", "DM Sans"],
  ["Playfair Display", "Inter"],
  ["Montserrat", "Hind Siliguri"],
];
const STEPS = [
  { k: "h1", s: 5 },
  { k: "h2", s: 4 },
  { k: "h3", s: 3 },
  { k: "h4", s: 2 },
  { k: "h5", s: 1 },
  { k: "body", s: 0 },
  { k: "small", s: -1 },
  { k: "caption", s: -2 },
];

// Loads the Google Fonts used on this page (only when this tool is open).
function useFonts(families: string[]) {
  useEffect(() => {
    const id = "tt-fonts";
    const href = `https://fonts.googleapis.com/css2?${[...new Set(families)].map((f) => `family=${f.replace(/ /g, "+")}:wght@400;700`).join("&")}&display=swap`;
    let link = document.getElementById(id) as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement("link");
      link.id = id;
      link.rel = "stylesheet";
      document.head.appendChild(link);
    }
    link.href = href;
  }, [families.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps
}

// Type scale generator with live preview, CSS output and font pairings.
export default function TypographyTools() {
  const [base, setBase] = useState(16);
  const [ratio, setRatio] = useState(1.25);
  const [heading, setHeading] = useState("Poppins");
  const [body, setBody] = useState("Inter");
  const [sample, setSample] = useState(
    "The quick brown fox jumps over the lazy dog",
  );
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    track("typography-tools", "open");
  }, []);
  useFonts([...FONTS]);

  const scale = useMemo(
    () =>
      STEPS.map((step) => {
        const px = Math.round(base * Math.pow(ratio, step.s) * 100) / 100;
        return {
          ...step,
          px,
          rem: Math.round((px / 16) * 1000) / 1000,
          lh: step.s >= 3 ? 1.15 : step.s >= 1 ? 1.25 : 1.6,
        };
      }),
    [base, ratio],
  );
  const css = [
    `:root {`,
    ` --font-heading: '${heading}', sans-serif;`,
    ` --font-body: '${body}', sans-serif;`,
    ...scale.map(
      (s) => ` --text-${s.k}: ${s.rem}rem; /*
${s.px}px */`,
    ),
    `}`,
  ].join("\n");
  return (
    <main className="home">
      <div className="home-wrap tool-page">
        <section className="head">
          <div>
            <p className="crumb">Design Tools</p>
            <h1>
              <Type size={26} aria-hidden="true" /> Typography Tools
            </h1>
            <p>
              Build a harmonious type scale, preview font pairs, and copy
              ready-to-use CSS.
            </p>
          </div>
        </section>
        <div className="tl-layout">
          <aside className="adm-box tl-controls">
            <h2>Settings</h2>
            <label className="tl-row">
              <span>Base size: {base}px</span>
              <input
                type="range"
                min={12}
                max={24}
                value={base}
                onChange={(e) => setBase(Number(e.target.value))}
              />
            </label>
            <label className="tl-row">
              <span>Scale</span>
              <select
                value={ratio}
                onChange={(e) => setRatio(Number(e.target.value))}
              >
                {RATIOS.map((r) => (
                  <option key={r.v} value={r.v}>
                    {r.v} · {r.n}
                  </option>
                ))}
              </select>
            </label>
            <label className="tl-row">
              <span>Heading font</span>
              <select
                value={heading}
                onChange={(e) => setHeading(e.target.value)}
              >
                {FONTS.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            </label>
            <label className="tl-row">
              <span>Body font</span>
              <select value={body} onChange={(e) => setBody(e.target.value)}>
                {FONTS.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            </label>
            <label className="tl-row">
              <span>Sample text</span>
              <input
                type="text"
                value={sample}
                onChange={(e) => setSample(e.target.value)}
              />
            </label>
          </aside>
          <div className="tl-main ct-main">
            <section className="adm-box">
              <h2>Type scale</h2>
              <div className="tt-scale">
                {scale.map((s) => (
                  <div key={s.k} className="tt-step">
                    <span className="tt-meta">
                      <strong>{s.k}</strong>
                      <em>
                        {s.px}px · {s.rem}rem
                      </em>
                    </span>
                    <p
                      style={{
                        fontFamily: `'${s.s >= 1 ? heading : body}', sans-serif`,
                        fontSize: s.px,
                        lineHeight: s.lh,
                        fontWeight: s.s >= 1 ? 700 : 400,
                      }}
                    >
                      {sample}
                    </p>
                  </div>
                ))}
              </div>
            </section>
            <section className="adm-box">
              <div className="tt-css-head">
                <h2>CSS</h2>
                <button
                  className="tl-copy"
                  onClick={() => {
                    navigator.clipboard?.writeText(css);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1200);
                  }}
                >
                  {copied ? <Check size={13} /> : <Copy size={13} />}{" "}
                  {copied ? "Copied" : "Copy CSS"}
                </button>
              </div>
              <pre className="tt-css">{css}</pre>
            </section>
            <section className="adm-box">
              <h2>Font pairings</h2>
              <div className="tt-pairs">
                {PAIRS.map(([h, b]) => (
                  <button
                    key={h + b}
                    className="tt-pair"
                    onClick={() => {
                      setHeading(h);
                      setBody(b);
                    }}
                  >
                    <strong style={{ fontFamily: `'${h}', serif` }}>{h}</strong>
                    <span style={{ fontFamily: `'${b}', sans-serif` }}>
                      with {b}. Good typography makes reading feel effortless.
                    </span>
                    <em>Use this pair</em>
                  </button>
                ))}
              </div>
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}
