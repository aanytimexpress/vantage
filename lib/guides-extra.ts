import type { Guide } from './guides'

// More guides, shown after the first set. Same body format as lib/guides.ts.
export const EXTRA_GUIDES: Guide[] = [
  {
    slug: 'rgb-vs-cmyk',
    title: 'RGB or CMYK: which colour mode to use for screen and print',
    description: 'What RGB and CMYK really are, when to use each one, and how to avoid dull or shifted colours when a design goes to print.',
    date: '2026-12-14',
    tools: [],
    body: `Every design ends up either on a screen or on paper, and the two show colour in completely different ways. Choosing the right colour mode at the start of a project saves a lot of disappointment later, when bright colours on the monitor come back from the printer looking flat.

## How screens make colour

Screens mix light. Each pixel has a red, a green and a blue part, and mixing them at full strength gives white. This is the RGB model. Because it starts from black and adds light, RGB can show very bright, saturated colours, such as electric blues and neon greens.

## How printers make colour

Printers put ink on white paper. Ink absorbs light, so the more ink you add, the darker the result. Most printing uses four inks: cyan, magenta, yellow and black, known as CMYK. The black ink (the K) is there because mixing the three colours never gives a clean, deep black and wastes ink.

The range of colours that CMYK can reproduce is smaller than the range RGB can show. Very bright RGB colours have no exact CMYK match, so they are pulled in to the closest printable colour. That is why a vivid screen design can look dull on paper.

## Which mode to choose

- Websites, apps, social media, video and presentations: RGB.
- Flyers, brochures, business cards, posters, packaging and anything that goes to a print shop: CMYK, unless the printer tells you otherwise.
- Design templates sold online: follow the platform's rules and state the colour mode in the description, so buyers know what they get. A print template is usually built in CMYK, a social media template in RGB.

## Converting without surprises

If you must move a design from RGB to CMYK, do it before you fine-tune the colours, not at the very end. After converting, look again at the brightest colours, gradients and skin tones, and adjust any that went muddy.

- Turn on a soft proof or a CMYK preview in your design app to see roughly how colours will print.
- Avoid very saturated RGB greens, blues and oranges in print work. Pick slightly calmer versions that print well.
- Ask the print shop which colour profile they want. Many use a standard profile and will happily tell you.

## Rich black and text

For large black areas in print, many designers use a rich black, which adds some cyan, magenta and yellow under the black ink for a deeper tone. Small text should stay in plain black ink only. If small text is built from four inks, any tiny misalignment on the press makes it look blurry, with coloured edges.

## Colour codes you will meet

- HEX codes like #1E88E5 and RGB values describe screen colours.
- CMYK values are percentages of each ink, for example 80, 40, 0, 0.
- Spot colours, such as Pantone inks, are special premixed inks used when a brand colour must match exactly.

For print work, treat the screen values as a starting point and check the final colours in CMYK before sending files to the printer.`,
  },
  {
    slug: 'bleed-trim-and-safe-area',
    title: 'Bleed, trim and safe area: setting up print files correctly',
    description: 'A simple explanation of bleed, trim lines and the safe area, with the usual sizes, so your printed designs have no white edges or cut-off text.',
    date: '2026-12-14',
    tools: [],
    body: `A print shop does not print your flyer on a sheet that is exactly the size of the flyer. It prints on larger sheets and then cuts them down. The cutting is very accurate, but never perfect. Bleed, trim and safe area are the three simple ideas that make sure small cutting differences never show.

## Trim size

The trim size is the final size of the printed piece, for example A4 (210 x 297 mm) or US Letter (8.5 x 11 inches). Your document or artboard should be set to the trim size.

## Bleed

Bleed is extra artwork that runs past the trim line on every side. If a background colour or photo should reach the edge of the page, it must extend into the bleed. When the sheet is cut a little off, the blade still cuts through artwork instead of leaving a thin white line.

- A common bleed is 3 mm on each side in metric countries.
- In the US, 0.125 inch (one eighth of an inch) is common.
- Always check what your printer asks for. Some ask for more, for example on thick card or large formats.

So an A4 flyer with 3 mm bleed is really a file of 216 x 303 mm, with the trim lines marking the A4 area inside.

## Safe area

The safe area is a margin inside the trim line where nothing important should go. Text, logos, phone numbers and faces should stay inside it, so they are never cut or squeezed against the edge. A safe margin of about 3 to 5 mm is common for small items like business cards, and more for larger pages such as brochures, where 10 mm or more looks better anyway.

## Setting it up in your design app

Most design apps let you set bleed when you create a new document. In Adobe Illustrator and InDesign, the bleed appears as a red line outside the artboard or page. Extend background colours and images to that red line. Add guides for the safe area, or draw a temporary rectangle that you hide before exporting.

## Exporting a print ready PDF

- Export a PDF using a print preset, such as PDF/X, if your printer asks for it.
- Turn on "Use document bleed settings" or the equivalent, so the bleed is included.
- Add crop marks only if your printer wants them.
- Embed or outline fonts, according to the printer's instructions, so the text looks the same on their computer.
- Use images with enough resolution for the printed size.

## Common mistakes

- Backgrounds that stop exactly at the trim line. After cutting, a thin white edge can appear.
- Text placed right against the edge, which looks cramped or gets cut.
- Borders drawn very close to the trim line. Small cutting differences make them look uneven, so keep borders well inside the safe area or avoid them.
- Forgetting to tell buyers of a print template what size and bleed the file uses.

For design templates, write the trim size and bleed in the description or a short help file. Buyers then know the file is ready for their print shop, which reduces questions and refund requests.`,
  },
  {
    slug: 'dpi-ppi-and-image-resolution',
    title: 'DPI, PPI and resolution: how many pixels you need for print and screen',
    description: 'A practical guide to image resolution: what PPI and DPI mean, the simple formula for print sizes, and why 72 DPI does not matter on screens.',
    date: '2026-12-14',
    tools: ['image-resizer'],
    body: `Resolution is one of the most confusing topics in design, mostly because the same words are used for different things. Once you know the one formula that matters, it becomes simple.

## Pixels are what count

A digital image is a grid of pixels, for example 3000 x 2000 pixels. That pixel size is the real information in the file. Everything else, such as DPI or PPI settings, only tells a program how large to print those pixels.

## PPI and DPI

- PPI (pixels per inch) describes how many image pixels are placed in one inch of the printed page.
- DPI (dots per inch) strictly describes how many ink dots a printer puts down, but in everyday use people say DPI when they mean PPI.

When a print shop asks for "300 DPI", they mean that the image should have about 300 pixels for every inch of its printed size.

## The formula

Pixels needed = printed size in inches x PPI.

- A 4 x 6 inch photo at 300 PPI needs 1200 x 1800 pixels.
- An A4 page (8.27 x 11.69 inches) at 300 PPI needs about 2480 x 3508 pixels.
- A poster seen from a few metres away can use less, often 150 PPI, because nobody looks at it from up close.

To find the largest good print size of a photo, divide its pixels by the PPI you want. A 3000 pixel wide image prints 10 inches wide at 300 PPI, or 20 inches wide at 150 PPI.

## Screens ignore the PPI setting

On websites and social media, only the pixel size matters. An image that is 1200 pixels wide shows the same whether the file says 72 PPI or 300 PPI. The old rule of saving web images at 72 DPI makes no difference to how they look. What matters is choosing a sensible pixel size and compressing the file well.

Modern phones and laptops have high density screens, so an image shown 600 pixels wide on the page looks sharper if the file itself is about 1200 pixels wide.

## Making images larger does not add detail

Enlarging an image in an editor creates new pixels by guessing between the old ones. The file gets bigger, but no real detail is added, and the result looks soft. It is always better to start from an image that is large enough. Making an image smaller, on the other hand, is safe and usually makes it look sharper.

## Vectors have no resolution

Logos, icons and illustrations made as vectors in Illustrator are described with shapes, not pixels. They can be printed at any size without losing quality. Photos placed inside a vector design still have a fixed number of pixels, so check them separately.

## Quick checklist

- For print, check the pixel size against the printed size at 300 PPI (or what your printer asks for).
- For web, choose a pixel width that fits the layout, roughly twice the displayed width for sharp screens.
- Never enlarge small images to reach a number. Find a larger original instead.

The Image Resizer on this site changes the pixel size of many images at once, and the Image Compressor makes them lighter for the web. Both work in your browser, so your files are not uploaded.`,
  },
  {
    slug: 'vector-vs-raster',
    title: 'Vector or raster: choosing the right kind of image for the job',
    description: 'The difference between vector and raster graphics, which file formats belong to each, and when to use them in logos, templates, photos and web design.',
    date: '2026-12-14',
    tools: ['image-format-converter'],
    body: `Every image you work with is either a raster image made of pixels or a vector image made of shapes. Knowing which is which helps you pick the right app, the right file format and the right way to deliver work to clients or stock sites.

## Raster images

A raster image is a grid of coloured pixels. Photos from a camera or phone are raster images, and so are screenshots and most images on websites.

- Strengths: they capture fine detail, soft gradients and real textures, which is why every photo is raster.
- Weaknesses: they have a fixed size. Enlarging them makes them blurry or blocky.
- Common formats: JPG, PNG, WebP, GIF, TIFF and PSD.
- Typical apps: Photoshop, Affinity Photo, GIMP and most phone editors.

## Vector images

A vector image is described with points, lines, curves and fills. The computer redraws these shapes at whatever size you need, so the edges stay perfectly sharp.

- Strengths: endless scaling, small files for simple artwork, and easy editing of colours and shapes.
- Weaknesses: not suited to photographic detail. Very complex vector art can become heavy and slow.
- Common formats: AI, EPS, SVG and PDF (a PDF can hold both).
- Typical apps: Illustrator, Affinity Designer, Inkscape and Figma.

## Which one to use

- Logos and brand marks: always design them as vectors, so they work on a business card and on a billboard.
- Icons and simple illustrations: vectors, exported as SVG for the web or PNG when a platform needs pixels.
- Photos: raster. Edit them in a photo editor and export as JPG or WebP for the web.
- Flyers, posters and templates: usually built in a vector or layout app, with raster photos placed inside.
- Screenshots and images with sharp text: raster, saved as PNG to keep the text crisp.

## Converting between them

Turning a vector into a raster image is easy: you export it at the pixel size you need. Going the other way is harder. Image tracing tools can turn simple artwork into vector shapes, but the result usually needs cleaning by hand, and photos do not trace well at all. If a client only has a small JPG of their logo, redrawing it as a vector is often the best long-term fix.

## Delivering files

- Give clients the vector source (AI, EPS, SVG or PDF) for logos and illustrations, plus PNG versions for everyday use.
- Give photos as high quality JPG files, and keep the original files safe.
- For stock vector submissions, follow the platform's file rules carefully, for example for file version and preview size.

The Image Format Converter on this site switches raster images between JPG, PNG and WebP in your browser. Vector files should be exported from the app you designed them in.`,
  },
  {
    slug: 'colour-contrast-and-readable-text',
    title: 'Colour contrast and readable text: simple rules that work',
    description: 'How to choose text and background colours that everyone can read, using the WCAG contrast ratios and a few practical checks.',
    date: '2026-12-14',
    tools: ['typography-tools'],
    body: `A design can look beautiful and still be hard to read. Light grey text on white, or red text on green, is a struggle for many people, especially on a phone in sunlight or for readers with low vision or colour blindness. Good contrast is one of the easiest ways to make any design better.

## What contrast ratio means

Contrast ratio compares the lightness of two colours. It goes from 1:1 (the same colour, no contrast) to 21:1 (pure black on pure white). The Web Content Accessibility Guidelines (WCAG) give clear minimums that are useful for all kinds of design, not only websites.

- Normal text: at least 4.5:1.
- Large text: at least 3:1. Large means about 18 point regular or 14 point bold and above.
- Icons, input borders and other important graphics: at least 3:1 against what is next to them.
- For a stricter level, WCAG asks for 7:1 for normal text and 4.5:1 for large text.

## Practical choices

- Dark text on a light background is the most comfortable for long reading. Very dark grey (for example #222) on white is softer than pure black and still has excellent contrast.
- Light grey text for small notes often fails. Check it before using it.
- Brand colours are often too light for text. Use the brand colour for buttons and shapes, and a darker shade of it for text.
- Text over photos needs help: a dark overlay, a solid panel behind the text, or a part of the photo that is calm and even.

## Do not rely on colour alone

About one in twelve men and a smaller share of women have some form of colour vision deficiency, most often difficulty telling red from green. If a chart uses only red and green to show bad and good, or a form marks errors only in red, some readers will miss the meaning.

- Add labels, icons or patterns next to colours.
- Underline links in body text, or make them clearly different in weight.
- Check charts and maps in a greyscale preview. If the meaning disappears, add another clue.

## Type size and spacing matter too

Contrast works together with size. Thin fonts at small sizes look lighter than their colour suggests, so give them more contrast or a heavier weight. Generous line spacing, around 1.4 to 1.6 times the font size for body text, and lines of about 50 to 75 characters make reading easier.

## A quick routine

- Pick your text and background colours first, and check their contrast ratio.
- Check secondary text, captions, buttons and placeholder text, which are usually the weak spots.
- Look at the design on a phone, at lower brightness, and in greyscale.

The Typography Tools on this site help you choose a clear type scale, so headings and body text stay easy to read.`,
  },
  {
    slug: 'layout-grids-and-alignment',
    title: 'Layout grids and alignment: making designs look organised',
    description: 'How columns, margins, gutters and a baseline make flyers, social posts and web pages look calm and professional, with easy starting grids.',
    date: '2026-12-14',
    tools: ['typography-tools'],
    body: `When a design looks messy but you cannot say why, the cause is often alignment. Elements sit slightly off from each other, margins change from side to side, and spacing feels random. A simple grid fixes this, and it also makes designing faster because many decisions are already made.

## The parts of a grid

- Margins: the empty space around the edge of the page or screen.
- Columns: vertical areas where text and images sit.
- Gutters: the gaps between columns.
- Rows or a baseline grid: horizontal lines that help keep vertical spacing consistent.

## Starting grids that work

- Social media square post: wide margins of about 6 to 8 percent of the width, and two or three columns for text and shapes.
- A4 or Letter flyer: margins of 12 to 15 mm, and a 6 or 12 column grid. Twelve columns are flexible because they split into halves, thirds and quarters.
- Web pages: a 12 column grid with a maximum content width, and a 4 column grid on phones.

## Spacing scale

Choose a small set of spacing values and use only those, for example 4, 8, 16, 24, 32 and 48 pixels. Related items sit close together, and separate groups get more space between them. This one habit makes layouts look organised, because the eye can see which items belong together.

## Alignment tips

- Pick one main alignment, usually left, and stick to it. Centred text works for short headings and posters but is hard to read in long paragraphs.
- Align the edges of text boxes, images and buttons to the same column lines.
- Line up text by its baseline when two text blocks sit side by side.
- Optical alignment: round shapes and letters like O can look slightly smaller than square ones of the same size. It is fine to nudge them a little so they look aligned.

## Breaking the grid on purpose

Once a layout follows a grid, a single element that breaks it, such as a large photo that runs off the edge or a tilted sticker, draws strong attention. This only works when everything else is orderly, so use it for the one thing you want people to notice.

## Grids in design templates

Buyers of templates replace your text and images with their own. A clear grid helps them: when every block sits on the same columns, their new content still looks aligned. Name your layers clearly and keep text in proper text boxes, so editing is easy.

## A quick check

- Turn on guides or a grid overlay and look for anything that almost lines up but not quite.
- Check that margins are equal on all sides, or deliberately different.
- Squint at the design. Groups of related items should stand out clearly from each other.

The Typography Tools on this site build a type scale that fits nicely with a spacing system, so your text sizes and spacing follow the same rhythm.`,
  },
  {
    slug: 'editable-templates-in-illustrator',
    title: 'How to build editable templates in Illustrator that buyers love',
    description: 'Practical steps for organising layers, text, colours and fonts in Illustrator templates, so buyers can edit them quickly without breaking the design.',
    date: '2026-12-14',
    updated: '2026-12-28',
    tools: ['adobe-stock-metadata-generator'],
    body: `A good template is not only a good design. It is a file that a buyer can open, understand and change in a few minutes. Most complaints about templates come from messy files: missing fonts, text that turned into shapes, or hundreds of unnamed layers. These habits make your Illustrator templates easy to use.

## Plan the artboards

- Set each artboard to the real final size, for example A4 or 1080 x 1080 pixels, and name the artboards.
- Use the right colour mode: CMYK for print templates and RGB for screen templates.
- For print, set up bleed in the document settings and extend backgrounds into it.

## Keep text editable

Buyers want to type their own words. Keep all text as live text, not outlines. Use area type (text inside a box) for paragraphs, so new text wraps neatly, and point type for short headings.

- Use paragraph and character styles for headings, body text and captions, so a buyer can change a font in one place.
- Avoid stretching text with the scale tool. Change the font size instead, so the numbers stay clean.
- Round font sizes to whole numbers. Odd sizes like 37.98 point look careless when buyers open the file.

## Fonts

Fonts are the most common problem. A buyer who does not have your font sees a substitute, and the design falls apart.

- For Adobe Stock, use fonts from Adobe Fonts only. Every Creative Cloud user can switch them on. Arial is the one system font that is accepted, and variable fonts are not.
- For other shops, choose fonts with an open licence and list every one, with a link, in a help file or the description. An Adobe Stock ZIP may not contain a help file.
- Do not include font files in the download unless the font licence clearly allows it.

## Layers and groups

- Put the design into a few clearly named layers, for example Text, Images, Shapes and Background.
- Group related items, such as a heading with its underline, and name the groups.
- Delete hidden, empty and unused layers before saving.
- Lock the background and decorative layers that buyers rarely need to change.

## Images and placeholders

If your design shows photos, use clear placeholders that buyers can replace easily, such as a shape used as a clipping mask. Do not include photos you do not have the right to share. Many stock sites ask you to leave placeholder areas empty or use images you made yourself.

## Colours

Save the main colours as global swatches in a named colour group. When a buyer edits a global swatch, every object using it changes at once, which makes recolouring the whole template quick.

## Before you submit

- Open the file on a clean computer or user account to check for missing fonts and links.
- Run a document check for empty text frames, stray points and unused swatches.
- Check text boxes for overflow, shown as a small red plus sign.
- Write clear, true titles and keywords for the template.

The Adobe Stock Metadata Generator on this site writes titles and keywords for design templates in batches, and the Batch tool fills the Adobe Stock template CSV from your folder. Together with a clean file, they make submitting a whole set much faster. For the exact save settings, read [Illustrator templates for Adobe Stock](/guides/illustrator-ait-settings-for-adobe-stock).`,
  },
  {
    slug: 'why-stock-files-get-rejected',
    title: 'Why stock files get rejected, and how to avoid the common reasons',
    description: 'The most common reasons photos, vectors and templates are rejected by stock sites, from quality problems to trademarks and keywords, with simple fixes.',
    date: '2026-12-14',
    tools: ['adobe-stock-metadata-generator', 'image-compressor'],
    body: `Every stock contributor gets rejections. Most of them fall into a few groups, and almost all can be avoided with a short check before upload. Each stock site has its own detailed rules, so always read the current contributor guidelines of the site you upload to. The points below apply to most of them.

## Technical quality

- Focus: the main subject must be sharp. Check photos at 100 percent zoom, not only the small preview.
- Noise and artefacts: heavy grain, strong JPG compression, banding in skies and over-sharpened edges are frequent reasons.
- Exposure: blown-out highlights or crushed shadows without a creative reason.
- Size: files below the minimum pixel size of the site are refused. Do not enlarge small images to pass the limit, because the loss of quality is easy to see.

## Vectors and templates

- Stray points, open paths and hidden objects left in the file.
- Text that is missing because a font was not handled as the site requires.
- Templates that do not open correctly, or that are not really editable.
- Preview images that do not match the file, or that hide important parts.

## Intellectual property

This group causes many rejections and can also lead to account problems, so take it seriously.

- Logos, brand names and trademarks: remove them from products, clothes, screens and signs.
- Recognisable buildings, artworks and designs that may be protected.
- People who can be recognised need a signed model release. Private property may need a property release.
- Copying another artist's style or work too closely.

## Similar submissions

Uploading many almost identical files, such as the same scene with tiny changes, is often rejected as spam. Pick the best few versions and make the others clearly different in angle, colour or content.

## Titles and keywords

- Keywords that do not describe the file, added only to appear in more searches.
- Brand names or artist names in titles and keywords.
- Repeating the same word many times.

Write titles that describe exactly what the buyer gets, and put the most important keywords first.

## Generative AI content

Most stock sites that accept AI-made content ask contributors to label it when uploading and to avoid real people, brands and other artists' work in prompts and results. Read the current rules of each site, because they change.

## A routine before every upload

- Look at every file at full size.
- Remove logos and trademarks, and collect releases for people and property.
- Clean vector files and test templates.
- Write true, well ordered titles and keywords.
- Keep a short note of each rejection reason, so you can spot patterns in your own work.

The Adobe Stock Metadata Generator on this site helps with titles and keywords, and the Image Compressor helps you make lighter preview images. Neither tool replaces your own final check, but together they save time on every batch.`,
  },
]
