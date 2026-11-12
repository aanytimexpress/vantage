"use client";

import { useState } from "react";
import BatchImageTool from "@/components/BatchImageTool";
import "../tools.css";

// Resize many images at once: by percentage, to fit a box, or to exact pixels.
export default function ImageResizer() {
  const [mode, setMode] = useState<"percent" | "fit" | "exact">("fit");
  const [percent, setPercent] = useState(50);
  const [width, setWidth] = useState(1920);
  const [height, setHeight] = useState(1080);
  const [quality, setQuality] = useState(90);
  const valid =
    mode === "percent"
      ? percent >= 1 && percent <= 400
      : width >= 1 && height >= 1 && width <= 16000 && height <= 16000;
  return (
    <BatchImageTool
      tool="image-resizer"
      icon="Scaling"
      title="Image Resizer"
      suffix="-resized"
      zipLabel="Resized-Images"
      ready={valid}
      intro="Resize many images to the same size in one go."
      job={(file) => ({
        type: file.type,
        quality: quality / 100,
        ...(mode === "percent"
          ? { scale: percent / 100 }
          : mode === "fit"
            ? { maxWidth: width, maxHeight: height }
            : { maxWidth: width, maxHeight: height, exact: true }),
      })}
      controls={
        <>
          <div className="tl-row">
            <span>Resize by</span>
            <div className="tl-seg">
              <button
                className={mode === "fit" ? "on" : ""}
                onClick={() => setMode("fit")}
              >
                Fit inside
              </button>
              <button
                className={mode === "percent" ? "on" : ""}
                onClick={() => setMode("percent")}
              >
                Percent
              </button>
              <button
                className={mode === "exact" ? "on" : ""}
                onClick={() => setMode("exact")}
              >
                Exact
              </button>
            </div>
          </div>
          {mode === "percent" ? (
            <label className="tl-row">
              <span>Size: {percent}%</span>
              <input
                type="range"
                min={5}
                max={200}
                step={5}
                value={percent}
                onChange={(e) => setPercent(Number(e.target.value))}
              />
            </label>
          ) : (
            <div className="tl-two">
              <label className="tl-row">
                <span>Width (px)</span>
                <input
                  type="number"
                  min={1}
                  max={16000}
                  value={width}
                  onChange={(e) => setWidth(Number(e.target.value))}
                />
              </label>
              <label className="tl-row">
                <span>Height (px)</span>
                <input
                  type="number"
                  min={1}
                  max={16000}
                  value={height}
                  onChange={(e) => setHeight(Number(e.target.value))}
                />
              </label>
            </div>
          )}
          <p className="adm-hint">
            {mode === "fit"
              ? "Each image shrinks to fit inside this box and keeps its shape. Smaller images are not enlarged."
              : mode === "exact"
                ? "Every image becomes exactly this size. Images with a different shape will be stretched."
                : "Every image is scaled by the same amount."}
          </p>
          <label className="tl-row">
            <span>Quality: {quality}%</span>
            <input
              type="range"
              min={40}
              max={100}
              value={quality}
              onChange={(e) => setQuality(Number(e.target.value))}
            />
            <em>Applies to JPG and WebP. PNG stays lossless.</em>
          </label>
        </>
      }
    />
  );
}
