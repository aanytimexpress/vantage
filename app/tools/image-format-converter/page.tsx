"use client";

import { useState } from "react";
import BatchImageTool from "@/components/BatchImageTool";
import "../tools.css";

const FORMATS = [
  { type: "image/jpeg", label: "JPG" },
  { type: "image/png", label: "PNG" },
  { type: "image/webp", label: "WebP" },
];

// Switch many images between JPG, PNG and WebP.
export default function FormatConverter() {
  const [type, setType] = useState("image/webp");
  const [quality, setQuality] = useState(90);
  return (
    <BatchImageTool
      tool="image-format-converter"
      icon="RefreshCcw"
      title="Image Format Converter"
      suffix=""
      zipLabel={`Converted-to-${FORMATS.find((f) => f.type === type)?.label}`}
      intro="Convert many images to JPG, PNG or WebP at once."
      job={() => ({ type, quality: quality / 100 })}
      controls={
        <>
          <div className="tl-row">
            <span>Convert to</span>
            <div className="tl-seg">
              {FORMATS.map((f) => (
                <button
                  key={f.type}
                  className={type === f.type ? "on" : ""}
                  onClick={() => setType(f.type)}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <em>
              {type === "image/jpeg"
                ? "JPG has no transparency, so transparent areas become white."
                : type === "image/png"
                  ? "PNG is lossless and keeps transparency, but files are larger."
                  : "WebP keeps transparency and is usually the smallest."}
            </em>
          </div>
          {type !== "image/png" && (
            <label className="tl-row">
              <span>Quality: {quality}%</span>
              <input
                type="range"
                min={40}
                max={100}
                value={quality}
                onChange={(e) => setQuality(Number(e.target.value))}
              />
            </label>
          )}
        </>
      }
    />
  );
}
