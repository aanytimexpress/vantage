// Adobe Stock title and keyword generation for the user's own design templates.
export type Mode = "all" | "title" | "keywords";
export type Metadata = {
  templateType: string;
  title: string;
  keywords: string[];
};

export const SYSTEM = `You write Adobe Stock metadata for original graphic design TEMPLATES (not photos) made by the contributor.
Look carefully at the image and work out what it really is: the template type (for example social media post, social media story, business flyer, poster, brochure, business card, presentation slide, landing page, email signature, menu, resume, certificate, invitation, banner, infographic, packaging, t-shirt design, or another kind), its purpose, business niche or industry, main subject, visual elements, layout, colors, typography style, design style and intended use.
Rules that always apply:
- English only. Describe only what the design actually shows or clearly conveys. Never invent details.
- NEVER use a brand, company, product, app, platform or trademark name, in the title or in a keyword. This includes social networks and software (say "social media", "story", "post", "editable", not the app or program name), and celebrity or copyrighted character names. Describe what the design is for in plain words instead.
- No promotional filler ("best", "amazing", "premium quality", "free"), no trending words unrelated to the design.
- Do not add "AI", "generative AI", "AI generated" or similar unless the instructions say the asset was made with generative AI; when they do, those two tags are added automatically, so do not repeat them.
- Answer with JSON only, no markdown, no commentary.`;

const titleRules = `Title rules: one natural English title in Title Case (every word capitalised except short joining words such as a, the, for, with, of, and) that clearly names the template type and the main subject or niche, ideally under 70 characters (never over 200), no repeated words, no keyword stuffing, no trailing period.`;
const keywordRules = `Keyword rules: up to 49 unique keywords (aim for 40-49 when the design supports it). Adobe Stock only accepts SINGLE-WORD keywords: every keyword must be exactly one English word. Never a phrase (write "landing", "page" instead of "landing page"; "design", "template" instead of "design template") and never words glued together (no "designtemplate", "webdesign"). A normal hyphenated word like "e-commerce" counts as one word. The first 10 must be the most important: template type and primary subject first, then niche/industry and intended use. After that: design style, layout, visual elements, colors, typography, themes and audience. Lowercase, no filler words (and, the, for, with, of), no duplicates or near-duplicates (no simple plural/singular pairs), nothing that is not in or clearly conveyed by the design.`;

export function buildPrompt(
  mode: Mode,
  opts: {
    hint?: string;
    aiMade?: boolean;
    currentTitle?: string;
    currentKeywords?: string[];
  },
) {
  const context = [
    opts.hint
      ? `Contributor note about this design (use only if it matches the image): ${opts.hint.slice(0, 300)}`
      : "",
    opts.aiMade
      ? 'This asset was made with generative AI tools. The tags "ai" and "generative ai" are added automatically, so leave them out of your list.'
      : "The asset was not made with generative AI. Do not use any AI-related keywords.",
  ]
    .filter(Boolean)
    .join("\n");
  if (mode === "title")
    return `${context}\n${titleRules}\nThe current keywords are: ${(opts.currentKeywords ?? []).join(", ")}.\nWrite a fresh, better title that differs from "${opts.currentTitle ?? ""}".\nReturn {"template_type": string, "title": string}.`;
  if (mode === "keywords")
    return `${context}\n${keywordRules}\nThe title is: "${opts.currentTitle ?? ""}". Write a fresh keyword list for this design.\nReturn {"template_type": string, "keywords": string[]}.`;
  return `${context}\n${titleRules}\n${keywordRules}\nReturn {"template_type": string, "title": string, "keywords": string[]}.`;
}

const AI_WORDS =
  /^(ai|a\.i\.|ai generated|ai-generated|generative|generative ai|ai art|ai image|artificial intelligence|midjourney|dall-e|stable diffusion)$/i;
// Adobe Stock asks for these two exact tags on assets made with generative AI tools.
export const AI_TAGS = ["ai", "generative ai"];

// Brand, company, product and platform names are trademarks, so they are never allowed in a title or a
// keyword. Matching is on whole words, so ordinary words inside a name (for example "apple" the fruit,
// "visa" the document) are only removed when they really are the name.
const BRANDS = [
  "adobe",
  "photoshop",
  "illustrator",
  "indesign",
  "lightroom",
  "acrobat",
  "coreldraw",
  "corel",
  "canva",
  "figma",
  "sketch app",
  "affinity",
  "procreate",
  "inkscape",
  "microsoft",
  "powerpoint",
  "microsoft word",
  "microsoft excel",
  "office 365",
  "google",
  "gmail",
  "android",
  "apple inc",
  "apple iphone",
  "iphone",
  "ipad",
  "macbook",
  "ios",
  "instagram",
  "facebook",
  "whatsapp",
  "twitter",
  "tiktok",
  "youtube",
  "linkedin",
  "pinterest",
  "snapchat",
  "snapchat chat",
  "threads app",
  "telegram",
  "discord",
  "reddit",
  "tumblr",
  "twitch",
  "netflix",
  "spotify",
  "amazon",
  "ebay",
  "etsy",
  "shopify",
  "alibaba",
  "aliexpress",
  "walmart",
  "ikea",
  "target store",
  "costco",
  "nike",
  "adidas",
  "reebok",
  "gucci",
  "prada",
  "chanel",
  "versace",
  "zara",
  "h&m",
  "uniqlo",
  "levis",
  "levi's",
  "rolex",
  "cartier",
  "coca cola",
  "coca-cola",
  "pepsi",
  "fanta",
  "nestle",
  "starbucks",
  "mcdonalds",
  "mcdonald's",
  "burger king",
  "kfc",
  "subway restaurant",
  "dominos",
  "domino's",
  "pizza hut",
  "dunkin",
  "red bull",
  "heineken",
  "toyota",
  "honda",
  "bmw",
  "mercedes",
  "audi",
  "ferrari",
  "lamborghini",
  "tesla",
  "ford motor",
  "hyundai",
  "kia motors",
  "suzuki",
  "yamaha",
  "samsung",
  "sony",
  "lg electronics",
  "oneplus",
  "huawei",
  "xiaomi",
  "oppo",
  "vivo phone",
  "nokia",
  "intel",
  "nvidia",
  "dell computer",
  "lenovo",
  "asus",
  "acer",
  "canon camera",
  "nikon",
  "gopro",
  "fujifilm",
  "visa card",
  "mastercard",
  "paypal",
  "stripe payments",
  "bkash",
  "nagad",
  "rocket payment",
  "western union",
  "mastercard",
  "american express",
  "disney",
  "pixar",
  "marvel",
  "dc comics",
  "star wars",
  "pokemon",
  "nintendo",
  "playstation",
  "xbox",
  "minecraft",
  "fortnite",
  "barbie",
  "lego",
  "hello kitty",
  "mickey mouse",
  "batman",
  "superman",
  "spiderman",
  "spider-man",
  "harry potter",
  "chatgpt",
  "openai",
  "claude ai",
  "anthropic",
  "gemini ai",
  "copilot",
  "midjourney",
  "dall-e",
  "dalle",
  "stable diffusion",
  "firefly adobe",
  "shutterstock",
  "freepik",
  "envato",
  "getty images",
  "istock",
  "vecteezy",
  "dribbble",
  "behance",
  "wordpress",
  "wix",
  "squarespace",
  "uber",
  "airbnb",
  "zoom meeting",
  "slack",
  "notion app",
  "dropbox",
  "paypal",
];
const brandPatterns = BRANDS.map(
  (b) =>
    new RegExp(
      `(^|[^\\p{L}\\p{N}])${b.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/[\s-]+/g, "[\\s-]+")}($|[^\\p{L}\\p{N}])`,
      "iu",
    ),
);
export const findBrand = (text: string) =>
  BRANDS.find((_, i) => brandPatterns[i].test(text)) ?? null;
// Takes brand names out of a title and tidies up the spacing left behind.
export function stripBrands(title: string) {
  let out = title;
  brandPatterns.forEach((re, i) => {
    for (let n = 0; n < 4 && re.test(out); n++)
      out = out.replace(re, (m, a: string, b: string) => `${a}${b}`);
  });
  return out
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([,.])/g, "$1")
    .replace(/^[\s,.-]+|[\s,.-]+$/g, "")
    .trim();
}
// Title Case for the title: every word starts with a capital, except short joining words, which stay
// lowercase unless they are first or last. Words already written in capitals (PSD, CMYK, 3D) are left alone.
const SMALL = new Set([
  "a",
  "an",
  "the",
  "and",
  "or",
  "nor",
  "but",
  "for",
  "with",
  "of",
  "in",
  "on",
  "at",
  "to",
  "by",
  "from",
  "as",
  "vs",
  "via",
  "per",
]);
// Words that stay in capitals in a design title.
const CAPS = new Set([
  "psd",
  "ai",
  "eps",
  "pdf",
  "jpg",
  "jpeg",
  "png",
  "svg",
  "tiff",
  "cmyk",
  "rgb",
  "dpi",
  "ppi",
  "ui",
  "ux",
  "cv",
  "hd",
  "3d",
  "2d",
  "a3",
  "a4",
  "a5",
  "us",
  "uk",
  "diy",
  "qr",
  "b2b",
  "b2c",
  "faq",
  "id",
  "tv",
  "pos",
]);
const capitalize = (w: string) =>
  w
    .split("-")
    .map((part) =>
      part && /[a-z]/.test(part[0])
        ? part[0].toUpperCase() + part.slice(1)
        : part,
    )
    .join("-");
export function titleCase(title: string) {
  // A title written all in capitals is lowercased first, so it can be cased properly.
  const letters = title.replace(/[^\p{L}]/gu, "");
  const words = (
    letters && letters === letters.toUpperCase() ? title.toLowerCase() : title
  ).split(" ");
  return words
    .map((w, i) => {
      if (!w) return w;
      const bare = w.replace(/[^\p{L}\p{N}-]/gu, "");
      const low = bare.toLowerCase();
      if (CAPS.has(low)) return w.replace(bare, bare.toUpperCase());
      if (
        bare.length > 1 &&
        bare.length <= 5 &&
        bare === bare.toUpperCase() &&
        /\p{L}/u.test(bare)
      )
        return w; // an acronym the AI wrote
      if (i > 0 && i < words.length - 1 && SMALL.has(low))
        return w.toLowerCase();
      return capitalize(/[A-Z].*[A-Z]/.test(bare) ? w : w.toLowerCase());
    })
    .join(" ");
}

// Cleans the model's answer: valid JSON, unique keywords, at most 49, no AI words unless allowed.
export function parseAnswer(text: string, aiMade: boolean): Partial<Metadata> {
  const start = text.indexOf("{"),
    end = text.lastIndexOf("}");
  if (start < 0 || end <= start)
    throw new Error("The AI answer was not in the expected format.");
  const raw = JSON.parse(text.slice(start, end + 1)) as {
    template_type?: unknown;
    title?: unknown;
    keywords?: unknown;
  };
  const out: Partial<Metadata> = {};
  if (typeof raw.template_type === "string")
    out.templateType = raw.template_type.trim().slice(0, 60);
  if (typeof raw.title === "string")
    out.title = titleCase(
      stripBrands(raw.title.replace(/\s+/g, " ").replace(/[.]+$/, "").trim()),
    ).slice(0, 200);
  if (Array.isArray(raw.keywords))
    out.keywords = cleanKeywords(
      raw.keywords.filter((k): k is string => typeof k === "string"),
      aiMade,
    );
  return out;
}

// Adobe Stock keywords must be single words: phrases are split into their words ("landing page" becomes
// "landing", "page"), filler words are dropped, and duplicates or plural/singular pairs are removed.
const STOP = new Set([
  "a",
  "an",
  "and",
  "or",
  "the",
  "of",
  "for",
  "with",
  "to",
  "in",
  "on",
  "at",
  "by",
  "from",
  "as",
  "is",
  "are",
  "your",
  "our",
  "its",
  "this",
  "that",
  "&",
]);
export function cleanKeywords(input: string[], aiMade: boolean, max = 49) {
  const seen = new Set<string>();
  const list: string[] = [];
  // On an AI-made asset the two required tags go in first, as whole tags, and are never split up.
  if (aiMade)
    for (const tag of AI_TAGS) {
      list.push(tag);
      tag.split(" ").forEach((w) => seen.add(w));
      seen.add(tag);
    }
  for (const item of input) {
    if (findBrand(item)) continue; // a brand name, even inside a phrase: drop the whole thing
    for (const raw of item.toLowerCase().split(/[\s_/|+]+/)) {
      const k = raw
        .replace(/[^\p{L}\p{N}-]/gu, "")
        .replace(/^-+|-+$/g, "")
        .slice(0, 40);
      if (!k || (k.length < 2 && !/\d/.test(k)) || STOP.has(k)) continue;
      if (AI_WORDS.test(k) || k === "generated") continue; // the two allowed AI tags are added above
      if (findBrand(k)) continue;
      const forms = [k, k.replace(/s$/, ""), k.replace(/es$/, "")];
      if (forms.some((f) => seen.has(f))) continue;
      forms.forEach((f) => seen.add(f));
      list.push(k);
      if (list.length === max) return list;
    }
  }
  return list;
}
