import type { Metadata } from "next";
import PortfolioGallery from "./gallery";
import "./portfolio.css";

export const metadata: Metadata = {
  title: "Portfolio",
  description:
    "100 original flat-vector illustrations — landscapes, ocean, cities, food, animals and seasons. Browse the gallery and download any SVG.",
};

export default function PortfolioPage() {
  return (
    <main className="wrap pf">
      <header className="pf-hero">
        <p className="pf-kicker">Illustration portfolio</p>
        <h1>
          100 flat-vector <span>illustrations</span>
        </h1>
        <p className="pf-lead">
          Landscapes, ocean, cities, food, animals and seasons — drawn as
          clean, editable flat-vector artwork. Browse the gallery and download
          any illustration as an SVG.
        </p>
        <dl className="pf-stats">
          <div>
            <dd>100</dd>
            <dt>illustrations</dt>
          </div>
          <div>
            <dd>6</dd>
            <dt>themes</dt>
          </div>
          <div>
            <dd>1920 &times; 1280</dd>
            <dt>editable SVG</dt>
          </div>
        </dl>
      </header>
      <PortfolioGallery />
      <p className="pf-note">
        Every illustration is original flat-vector artwork made for this site.
        The SVGs are fully editable — open one in any vector editor to change
        colours, shapes or size.
      </p>
    </main>
  );
}
