"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Download, Search, X } from "lucide-react";

type Item = { n: number; title: string; file: string; cat: string };

const CATS = [
  { id: "all", name: "All works" },
  { id: "nature", name: "Nature" },
  { id: "ocean", name: "Ocean" },
  { id: "cities", name: "Cities & Travel" },
  { id: "food", name: "Food" },
  { id: "animals", name: "Animals" },
  { id: "seasons", name: "Seasons & Life" },
] as const;

const ITEMS: Item[] = [{"n": 1, "title": "Waterfall in Green Valley", "file": "01-Waterfall-in-Green-Valley.svg", "cat": "nature"}, {"n": 2, "title": "Volcano at Night", "file": "02-Volcano-at-Night.svg", "cat": "nature"}, {"n": 3, "title": "Snowy Mountain Village", "file": "03-Snowy-Mountain-Village.svg", "cat": "nature"}, {"n": 4, "title": "Canyon at Sunset", "file": "04-Canyon-at-Sunset.svg", "cat": "nature"}, {"n": 5, "title": "Lighthouse on Rocky Coast", "file": "05-Lighthouse-on-Rocky-Coast.svg", "cat": "ocean"}, {"n": 6, "title": "Cherry Blossom Park", "file": "06-Cherry-Blossom-Park.svg", "cat": "nature"}, {"n": 7, "title": "Bamboo Forest Path", "file": "07-Bamboo-Forest-Path.svg", "cat": "nature"}, {"n": 8, "title": "Northern Lights over Fjord", "file": "08-Northern-Lights-over-Fjord.svg", "cat": "nature"}, {"n": 9, "title": "Hot Air Balloons over Hills", "file": "09-Hot-Air-Balloons-over-Hills.svg", "cat": "nature"}, {"n": 10, "title": "Camping Under Stars", "file": "10-Camping-Under-Stars.svg", "cat": "nature"}, {"n": 11, "title": "Lavender Field at Dusk", "file": "11-Lavender-Field-at-Dusk.svg", "cat": "nature"}, {"n": 12, "title": "Sunflower Field", "file": "12-Sunflower-Field.svg", "cat": "nature"}, {"n": 13, "title": "Tulip Garden Rows", "file": "13-Tulip-Garden-Rows.svg", "cat": "nature"}, {"n": 14, "title": "Wheat Field Harvest", "file": "14-Wheat-Field-Harvest.svg", "cat": "nature"}, {"n": 15, "title": "Vineyard Hills", "file": "15-Vineyard-Hills.svg", "cat": "nature"}, {"n": 16, "title": "Castle on a Hill", "file": "16-Castle-on-a-Hill.svg", "cat": "nature"}, {"n": 17, "title": "Windmill in Dutch Fields", "file": "17-Windmill-in-Dutch-Fields.svg", "cat": "nature"}, {"n": 18, "title": "Stone Bridge over River", "file": "18-Stone-Bridge-over-River.svg", "cat": "nature"}, {"n": 19, "title": "Mountain Train Journey", "file": "19-Mountain-Train-Journey.svg", "cat": "cities"}, {"n": 20, "title": "Misty Forest Morning", "file": "20-Misty-Forest-Morning.svg", "cat": "nature"}, {"n": 21, "title": "Island Lagoon", "file": "21-Island-Lagoon.svg", "cat": "ocean"}, {"n": 22, "title": "Sailboat at Sunset", "file": "22-Sailboat-at-Sunset.svg", "cat": "ocean"}, {"n": 23, "title": "Koi Pond Garden", "file": "23-Koi-Pond-Garden.svg", "cat": "ocean"}, {"n": 24, "title": "Swan Lake", "file": "24-Swan-Lake.svg", "cat": "ocean"}, {"n": 25, "title": "Tropical Fish School", "file": "25-Tropical-Fish-School.svg", "cat": "ocean"}, {"n": 26, "title": "Whale in Deep Sea", "file": "26-Whale-in-Deep-Sea.svg", "cat": "ocean"}, {"n": 27, "title": "Dolphin Leap", "file": "27-Dolphin-Leap.svg", "cat": "ocean"}, {"n": 28, "title": "Penguin Iceberg Colony", "file": "28-Penguin-Iceberg-Colony.svg", "cat": "ocean"}, {"n": 29, "title": "Sea Turtle Reef", "file": "29-Sea-Turtle-Reef.svg", "cat": "ocean"}, {"n": 30, "title": "Mangrove Forest", "file": "30-Mangrove-Forest.svg", "cat": "ocean"}, {"n": 31, "title": "Eiffel Tower Paris", "file": "31-Eiffel-Tower-Paris.svg", "cat": "cities"}, {"n": 32, "title": "Big Ben London", "file": "32-Big-Ben-London.svg", "cat": "cities"}, {"n": 33, "title": "Santorini White Houses", "file": "33-Santorini-White-Houses.svg", "cat": "cities"}, {"n": 34, "title": "Venice Canal", "file": "34-Venice-Canal.svg", "cat": "cities"}, {"n": 35, "title": "Japanese Pagoda", "file": "35-Japanese-Pagoda.svg", "cat": "cities"}, {"n": 36, "title": "Amsterdam Canal Houses", "file": "36-Amsterdam-Canal-Houses.svg", "cat": "cities"}, {"n": 37, "title": "New York Skyline Night", "file": "37-New-York-Skyline-Night.svg", "cat": "cities"}, {"n": 38, "title": "Golden Gate Bridge", "file": "38-Golden-Gate-Bridge.svg", "cat": "cities"}, {"n": 39, "title": "Desert Oasis", "file": "39-Desert-Oasis.svg", "cat": "nature"}, {"n": 40, "title": "Rice Terraces", "file": "40-Rice-Terraces.svg", "cat": "nature"}, {"n": 41, "title": "Tea Plantation Hills", "file": "41-Tea-Plantation-Hills.svg", "cat": "nature"}, {"n": 42, "title": "Olive Grove", "file": "42-Olive-Grove.svg", "cat": "nature"}, {"n": 43, "title": "Cactus Garden", "file": "43-Cactus-Garden.svg", "cat": "nature"}, {"n": 44, "title": "Snowy Cabin in Woods", "file": "44-Snowy-Cabin-in-Woods.svg", "cat": "nature"}, {"n": 45, "title": "Hot Springs Village", "file": "45-Hot-Springs-Village.svg", "cat": "nature"}, {"n": 46, "title": "Fresh Fruit Basket", "file": "46-Fresh-Fruit-Basket.svg", "cat": "food"}, {"n": 47, "title": "Vegetable Garden Harvest", "file": "47-Vegetable-Garden-Harvest.svg", "cat": "food"}, {"n": 48, "title": "Bakery Bread Still Life", "file": "48-Bakery-Bread-Still-Life.svg", "cat": "food"}, {"n": 49, "title": "Tea Cup and Teapot", "file": "49-Tea-Cup-and-Teapot.svg", "cat": "food"}, {"n": 50, "title": "Citrus Fruits and Juice", "file": "50-Citrus-Fruits-and-Juice.svg", "cat": "food"}, {"n": 51, "title": "Ice Cream Summer Treats", "file": "51-Ice-Cream-Summer-Treats.svg", "cat": "food"}, {"n": 52, "title": "Pizza Flat Lay", "file": "52-Pizza-Flat-Lay.svg", "cat": "food"}, {"n": 53, "title": "Sushi Platter", "file": "53-Sushi-Platter.svg", "cat": "food"}, {"n": 54, "title": "Breakfast Table Spread", "file": "54-Breakfast-Table-Spread.svg", "cat": "food"}, {"n": 55, "title": "Honey and Bees", "file": "55-Honey-and-Bees.svg", "cat": "food"}, {"n": 56, "title": "Lemon Orchard", "file": "56-Lemon-Orchard.svg", "cat": "food"}, {"n": 57, "title": "Avocado Toast Plate", "file": "57-Avocado-Toast-Plate.svg", "cat": "food"}, {"n": 58, "title": "Chocolate Cake Slice", "file": "58-Chocolate-Cake-Slice.svg", "cat": "food"}, {"n": 59, "title": "Pasta Bowl Dinner", "file": "59-Pasta-Bowl-Dinner.svg", "cat": "food"}, {"n": 60, "title": "Farmers Market Stall", "file": "60-Farmers-Market-Stall.svg", "cat": "food"}, {"n": 61, "title": "Flamingo Lagoon", "file": "61-Flamingo-Lagoon.svg", "cat": "animals"}, {"n": 62, "title": "Owl in Oak Tree", "file": "62-Owl-in-Oak-Tree.svg", "cat": "animals"}, {"n": 63, "title": "Red Fox in Snow", "file": "63-Red-Fox-in-Snow.svg", "cat": "animals"}, {"n": 64, "title": "Deer in Meadow", "file": "64-Deer-in-Meadow.svg", "cat": "animals"}, {"n": 65, "title": "Elephant Savanna", "file": "65-Elephant-Savanna.svg", "cat": "animals"}, {"n": 66, "title": "Giraffe Sunset Savanna", "file": "66-Giraffe-Sunset-Savanna.svg", "cat": "animals"}, {"n": 67, "title": "Panda Bamboo Grove", "file": "67-Panda-Bamboo-Grove.svg", "cat": "animals"}, {"n": 68, "title": "Koala Eucalyptus Tree", "file": "68-Koala-Eucalyptus-Tree.svg", "cat": "animals"}, {"n": 69, "title": "Cat on Windowsill", "file": "69-Cat-on-Windowsill.svg", "cat": "animals"}, {"n": 70, "title": "Dog in the Park", "file": "70-Dog-in-the-Park.svg", "cat": "animals"}, {"n": 71, "title": "Butterfly Meadow", "file": "71-Butterfly-Meadow.svg", "cat": "animals"}, {"n": 72, "title": "Fireflies in Night Garden", "file": "72-Fireflies-in-Night-Garden.svg", "cat": "animals"}, {"n": 73, "title": "Hummingbird and Flowers", "file": "73-Hummingbird-and-Flowers.svg", "cat": "animals"}, {"n": 74, "title": "Peacock Display", "file": "74-Peacock-Display.svg", "cat": "animals"}, {"n": 75, "title": "Pond Turtle", "file": "75-Pond-Turtle.svg", "cat": "animals"}, {"n": 76, "title": "Spring Rain Umbrella", "file": "76-Spring-Rain-Umbrella.svg", "cat": "seasons"}, {"n": 77, "title": "Summer Picnic Blanket", "file": "77-Summer-Picnic-Blanket.svg", "cat": "seasons"}, {"n": 78, "title": "Winter Ski Slope", "file": "78-Winter-Ski-Slope.svg", "cat": "seasons"}, {"n": 79, "title": "Christmas Tree and Gifts", "file": "79-Christmas-Tree-and-Gifts.svg", "cat": "seasons"}, {"n": 80, "title": "Halloween Pumpkins", "file": "80-Halloween-Pumpkins.svg", "cat": "seasons"}, {"n": 81, "title": "Easter Eggs Garden", "file": "81-Easter-Eggs-Garden.svg", "cat": "seasons"}, {"n": 82, "title": "Festival Lanterns Night", "file": "82-Festival-Lanterns-Night.svg", "cat": "seasons"}, {"n": 83, "title": "Rainy City Street", "file": "83-Rainy-City-Street.svg", "cat": "seasons"}, {"n": 84, "title": "Snowman in Garden", "file": "84-Snowman-in-Garden.svg", "cat": "seasons"}, {"n": 85, "title": "Harvest Moon Lanterns", "file": "85-Harvest-Moon-Lanterns.svg", "cat": "seasons"}, {"n": 86, "title": "Vintage Bicycle in Park", "file": "86-Vintage-Bicycle-in-Park.svg", "cat": "seasons"}, {"n": 87, "title": "Books and Reading Nook", "file": "87-Books-and-Reading-Nook.svg", "cat": "seasons"}, {"n": 88, "title": "Guitar and Music Notes", "file": "88-Guitar-and-Music-Notes.svg", "cat": "seasons"}, {"n": 89, "title": "Camera Travel Flat Lay", "file": "89-Camera-Travel-Flat-Lay.svg", "cat": "seasons"}, {"n": 90, "title": "Paper Planes in Sky", "file": "90-Paper-Planes-in-Sky.svg", "cat": "seasons"}, {"n": 91, "title": "Kite Flying Day", "file": "91-Kite-Flying-Day.svg", "cat": "seasons"}, {"n": 92, "title": "Ferris Wheel Fairground", "file": "92-Ferris-Wheel-Fairground.svg", "cat": "seasons"}, {"n": 93, "title": "Carousel at Fairground", "file": "93-Carousel-at-Fairground.svg", "cat": "seasons"}, {"n": 94, "title": "Greenhouse Plants", "file": "94-Greenhouse-Plants.svg", "cat": "seasons"}, {"n": 95, "title": "Wind Turbines Green Hills", "file": "95-Wind-Turbines-Green-Hills.svg", "cat": "seasons"}, {"n": 96, "title": "Solar Panels Meadow", "file": "96-Solar-Panels-Meadow.svg", "cat": "seasons"}, {"n": 97, "title": "Rocket Launch", "file": "97-Rocket-Launch.svg", "cat": "seasons"}, {"n": 98, "title": "Comet over Mountains", "file": "98-Comet-over-Mountains.svg", "cat": "seasons"}, {"n": 99, "title": "Underwater Kelp Forest", "file": "99-Underwater-Kelp-Forest.svg", "cat": "nature"}, {"n": 100, "title": "Stargazing Telescope Hill", "file": "100-Stargazing-Telescope-Hill.svg", "cat": "nature"}];

export default function PortfolioGallery() {
  const [cat, setCat] = useState<string>("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<number | null>(null);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return ITEMS.filter(
      (it) =>
        (cat === "all" || it.cat === cat) &&
        (!needle || it.title.toLowerCase().includes(needle)),
    );
  }, [cat, q]);

  const close = useCallback(() => setOpen(null), []);
  const step = useCallback(
    (d: number) => {
      if (open === null) return;
      const i = filtered.findIndex((it) => it.n === open);
      if (i < 0) return;
      const next = filtered[(i + d + filtered.length) % filtered.length];
      setOpen(next.n);
    },
    [open, filtered],
  );

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, close, step]);

  const current = open === null ? null : ITEMS.find((it) => it.n === open) ?? null;
  const pos = current ? filtered.findIndex((it) => it.n === current.n) + 1 : 0;

  return (
    <>
      <div className="pf-toolbar" role="search">
        <label className="pf-search">
          <Search size={15} aria-hidden="true" />
          <span className="sr-only">Search illustrations</span>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by title, e.g. volcano"
            aria-label="Search illustrations by title"
          />
        </label>
        <div className="pf-chips" role="group" aria-label="Filter by theme">
          {CATS.map((c) => {
            const count =
              c.id === "all"
                ? ITEMS.length
                : ITEMS.filter((it) => it.cat === c.id).length;
            return (
              <button
                key={c.id}
                className={`pf-chip${cat === c.id ? " on" : ""}`}
                onClick={() => setCat(c.id)}
                aria-pressed={cat === c.id}
              >
                {c.name} <span>{count}</span>
              </button>
            );
          })}
        </div>
        <p className="pf-count" aria-live="polite">
          Showing {filtered.length} of {ITEMS.length}
        </p>
      </div>

      {filtered.length === 0 ? (
        <p className="pf-empty">
          No illustrations match that search. Try another title or theme.
        </p>
      ) : (
        <div className="pf-grid">
          {filtered.map((it) => (
            <button
              key={it.n}
              className="pf-card"
              onClick={() => setOpen(it.n)}
              aria-label={`${it.title} — open viewer`}
            >
              <img
                src={`/portfolio/${it.file}`}
                alt={it.title}
                loading="lazy"
                decoding="async"
              />
              <span className="pf-card-body">
                <strong>{it.title}</strong>
                <em>
                  No. {String(it.n).padStart(3, "0")} ·{" "}
                  {CATS.find((c) => c.id === it.cat)?.name}
                </em>
              </span>
            </button>
          ))}
        </div>
      )}

      {current && (
        <div
          className="pf-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={current.title}
          onClick={close}
        >
          <div className="pf-lb-in" onClick={(e) => e.stopPropagation()}>
            <img src={`/portfolio/${current.file}`} alt={current.title} />
            <div className="pf-lb-bar">
              <div>
                <strong>{current.title}</strong>
                <em>
                  No. {String(current.n).padStart(3, "0")} of {ITEMS.length}
                  {filtered.length !== ITEMS.length &&
                    ` · ${pos} of ${filtered.length} in this view`}
                  {" · "}
                  {CATS.find((c) => c.id === current.cat)?.name}
                </em>
              </div>
              <div className="pf-lb-actions">
                <button onClick={() => step(-1)} aria-label="Previous illustration">
                  <ArrowLeft size={16} aria-hidden="true" /> Prev
                </button>
                <button onClick={() => step(1)} aria-label="Next illustration">
                  Next <ArrowRight size={16} aria-hidden="true" />
                </button>
                <a
                  className="btn primary sm"
                  href={`/portfolio/${current.file}`}
                  download={current.file}
                >
                  <Download size={15} aria-hidden="true" /> Download SVG
                </a>
                <button onClick={close} aria-label="Close viewer">
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
