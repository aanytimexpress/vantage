// Guides: practical articles for designers and stock contributors, shown at /guides.
// Each body is plain text: "## " starts a heading, "- " a list item, and a blank line a new paragraph.
// A picture: ![what it shows](/guides/file.webp 1200x675) caption. A link: [text](/address).
// Add a guide here and it shows up on the guides page, in the sitemap and on the related tool pages.

import { EXTRA_GUIDES } from './guides-extra'
import { TEMPLATE_GUIDES } from './guides-templates'

export type Guide = {
  slug: string
  title: string
  description: string
  date: string
  updated?: string // the day the text last really changed
  tools: string[]
  body: string
}

export const GUIDE_AUTHOR = 'Shahadat Hossain Bappi'

export const GUIDES: Guide[] = [
  {
    slug: 'adobe-stock-titles-and-keywords',
    title: 'How to write Adobe Stock titles and keywords that get found',
    description: 'A simple method for writing clear titles and well ordered keywords for photos, vectors and templates on Adobe Stock.',
    date: '2026-12-14',
    tools: ['adobe-stock-metadata-generator'],
    body: `Good metadata is the difference between a file that sells every week and one that nobody ever sees. Buyers on Adobe Stock search with a few plain words, and the search engine matches those words against your title and keywords. If the words are not there, the file does not show up, however good the design is.

## Start with the title

The title is a short, natural description of what the buyer will get. Write it the way a buyer would describe the file to a colleague, not as a list of words. Adobe Stock allows long titles, but a short, clear sentence works best. Aim for roughly 5 to 12 words.

- Say what it is first: "Modern business flyer template", "Fresh green salad in a white bowl".
- Add the most useful detail: the style, the colour or the use, such as "with blue gradient" or "for real estate".
- Leave out words that add nothing, such as "beautiful", "amazing" or "stock image".
- Do not repeat the same word several times to push it up. It looks like spam and can get files rejected.

## Order your keywords by importance

Adobe Stock accepts up to 49 keywords, and the first ten carry the most weight in search. Put the words a buyer is most likely to type at the top, and the supporting words after them.

- Positions 1 to 3: the main subject, for example "flyer", "template", "business".
- Positions 4 to 10: the use and the style, for example "corporate", "marketing", "modern", "minimal".
- After that: colours, layout details, moods and related ideas, for example "blue", "a4", "print", "professional".

Use single words or short phrases that a real person would search for. Mix singular words with a few common plural forms when buyers really use both.

## Describe only what is in the file

Every keyword should be true for the file. A keyword like "people" on a template without people wastes a slot and can lead to a rejection for irrelevant keywords. When in doubt, look at the file again and ask whether a buyer searching for that word would be happy to find it.

## Templates need a few extra words

For design templates, buyers often search by the program and the format. Add words such as the document type (flyer, brochure, resume, social media post), the size (A4, letter, square) and the main editable parts. Keep the program name in the description fields Adobe asks for, and use keywords for what the design is and does.

## Generative AI files

If a file was made with generative AI tools, Adobe asks you to mark it as such when you submit it. Keep the title and keywords factual and do not include the names of real people, brands or artists.

## A quick routine that saves time

- Write the title first, in one sentence.
- Pick the ten most important keywords and put them in order.
- Add up to 30 or so supporting words.
- Read the list once more and remove anything that is not in the file.

The Adobe Stock Metadata Generator on this site follows the same order. It writes a title and up to 40 keywords from a preview of your design, with the most important words first, so you can check and adjust them instead of starting from an empty box.`,
  },
  {
    slug: 'adobe-stock-template-submission-checklist',
    title: 'A checklist before you submit design templates to Adobe Stock',
    description: 'What to check in your files, previews and metadata before uploading templates, so fewer of them come back rejected.',
    date: '2026-12-14',
    updated: '2026-12-28',
    tools: ['adobe-stock-metadata-generator', 'image-resizer'],
    body: `Templates are reviewed by people, and most rejections come from small, avoidable problems. Going through a short checklist before every upload saves days of waiting for a review that ends in a rejection.

## The design file

- Every text layer is live and editable. Text that has been turned into outlines cannot be changed by the buyer.
- Layers and groups have clear names, such as "Headline", "Photo placeholder" or "Background".
- Images used in the design are your own or have a licence that allows them in a template. If you are not sure, use a simple grey placeholder instead.
- Every font comes from Adobe Fonts, so the buyer can activate it. Arial is the only system font that is accepted, and variable fonts are not.
- There are no hidden layers, stray objects outside the artboard or unused swatches.
- The document size and bleed match what the template claims, for example A4 with 3 mm bleed.
- Print templates are CMYK with images at 300 ppi, screen templates are RGB with images at 150 ppi.

## The preview images

- The preview shows the template clearly and is sharp at full size.
- Placeholder photos in the preview are either your own or allowed for previews.
- There are no watermarks, logos of other brands or the names of real companies.
- Thumbnail.jpg is 2048 x 1424 pixels and Preview1.jpg is 2048 pixels wide, both in RGB. The guide on [thumbnail and preview sizes](/guides/adobe-stock-thumbnail-and-preview-sizes) has the details.

## The metadata

- The title describes the template in plain words: what it is, the style and the use.
- Keywords are ordered by importance and describe only what is in the file.
- The category matches the template type.
- The file name is tidy. Many contributors rename the file to match the title so it is easy to find later.

## Your own records

Keep a simple spreadsheet or folder structure with one folder per template: the design file, the previews and a text file with the title and keywords. When a template comes back with a note from the reviewer, you can fix it and resubmit quickly.

## Common reasons for rejection

- Text that is not editable or layers that are merged.
- Low quality or blurry previews.
- Content that looks too similar to many existing templates without adding anything new.
- Trademarked names, logos or recognisable products.
- Keywords that do not match the file.

Treat each rejection as feedback. Fix the issue in the file, update the metadata if needed, and submit again. Over time your acceptance rate goes up, and so do your sales.`,
  },
  {
    slug: 'jpg-png-webp-which-format',
    title: 'JPG, PNG or WebP: which image format should you use?',
    description: 'The differences between JPG, PNG and WebP explained in plain words, with simple rules for photos, graphics and websites.',
    date: '2026-12-14',
    tools: ['image-format-converter', 'image-compressor'],
    body: `Choosing the right image format makes your files smaller, your pages faster and your designs sharper. The three formats you meet most often are JPG, PNG and WebP. Each one is good at different things.

## JPG: best for photos

JPG uses lossy compression. It throws away detail that the eye barely notices, which makes photos much smaller. At a quality setting of around 70 to 85, most photos look the same as the original at a fraction of the size.

- Good for: photos, gradients, complex natural images.
- Not good for: logos, text, sharp lines and anything that needs transparency.
- JPG does not support transparent backgrounds.
- Saving a JPG again and again slowly lowers its quality, so keep an original copy.

## PNG: best for graphics and transparency

PNG uses lossless compression. Nothing is thrown away, so text, icons and flat colours stay perfectly sharp. PNG also supports full transparency.

- Good for: logos, icons, screenshots, illustrations with flat colours, images that need a transparent background.
- Not good for: large photos, which become very heavy as PNG.

## WebP: a modern all-rounder

WebP can be lossy like JPG or lossless like PNG, and it supports transparency in both modes. For the same visual quality, WebP files are usually noticeably smaller than JPG or PNG. All modern browsers display WebP.

- Good for: images on websites, where smaller files mean faster pages.
- Keep in mind: some older programs and some upload forms still expect JPG or PNG. Stock sites, for example, usually ask for JPG previews.

## Simple rules

- A photo for a website: WebP, or JPG if WebP is not accepted.
- A photo for print or a stock upload: JPG at high quality, or the format the site asks for.
- A logo or icon with transparency: PNG, or WebP lossless for the web.
- A screenshot with text: PNG.

## Converting between formats

Converting a JPG to PNG does not bring back detail that the JPG already lost. It only makes the file bigger. Converting from PNG to JPG removes transparency, so the transparent parts become a solid colour, usually white.

The Image Format Converter on this site switches many files between JPG, PNG and WebP at once, right in your browser. Your files are not uploaded anywhere, which keeps client work private.`,
  },
  {
    slug: 'compress-images-without-losing-quality',
    title: 'How to compress images without visible quality loss',
    description: 'Practical settings for making images smaller for websites, email and uploads while keeping them looking sharp.',
    date: '2026-12-14',
    tools: ['image-compressor', 'image-resizer', 'image-format-converter'],
    body: `Large images slow down websites, fill up email inboxes and hit upload limits. The good news is that most images can be made much smaller without anyone noticing a difference. The trick is to remove what is not needed: extra pixels and invisible detail.

## Step 1: use the right size

The biggest saving almost always comes from the pixel size, not the quality setting. A photo from a modern phone can be 4000 pixels wide or more, while most websites never show an image wider than 1600 to 2400 pixels. Halving the width cuts the number of pixels to a quarter.

- For a full-width image on a website, 1920 to 2400 pixels wide is plenty.
- For an image inside an article, 1200 to 1600 pixels is usually enough.
- For a thumbnail, 400 to 800 pixels.

## Step 2: choose a sensible quality

For JPG and lossy WebP, a quality value between 70 and 85 is the sweet spot for most photos. Above that, files grow quickly with little visible gain. Below 60, you may start to see blocky areas in skies and smooth gradients.

- Start at 75 and compare the result with the original at 100 percent zoom.
- If you cannot see a difference, try a little lower. If you can, go a little higher.

## Step 3: pick the best format

Switching a photo from PNG to JPG or WebP often saves more than any other step. Keep PNG for images that need sharp edges or transparency.

## Step 4: check the result

Always look at the compressed image before you use it. Pay attention to:

- Faces and skin, where artefacts are easy to notice.
- Text inside the image, which can become fuzzy.
- Smooth gradients, which can show banding.

## Keep your originals

Compression for the web is a one-way step. Keep the original files in a separate folder so you can export again at a different size or quality later.

## Why compress in the browser?

The Image Compressor on this site works inside your browser. Your files are processed on your own computer and are never uploaded, which is faster for large batches and safer for private or client images. It shows how much space each image saved and lets you download everything as one ZIP.`,
  },
  {
    slug: 'image-sizes-for-web-and-social-media',
    title: 'Image sizes for websites and social media',
    description: 'Common image dimensions for websites, link previews and social media posts, and how to resize many images at once.',
    date: '2026-12-14',
    tools: ['image-resizer', 'image-compressor'],
    body: `Every platform shows images at its own sizes. Uploading an image that is far too large wastes time and storage, and one that is too small looks blurry. These sizes are a good starting point for everyday work.

## Websites

- Full-width hero image: about 1920 to 2400 pixels wide.
- Image inside an article or blog post: about 1200 to 1600 pixels wide.
- Product or card image: about 800 to 1200 pixels wide.
- Link preview image (Open Graph), shown when a page is shared: 1200 x 630 pixels.

## Social media

Platforms change their layouts from time to time, so treat these as safe defaults rather than strict rules.

- Square post: 1080 x 1080 pixels.
- Portrait post: 1080 x 1350 pixels.
- Story or vertical video cover: 1080 x 1920 pixels.
- Video thumbnail in 16:9: 1280 x 720 pixels.
- Shared link image: 1200 x 630 pixels.

## Width, height and aspect ratio

The aspect ratio is the relationship between width and height. A 1080 x 1080 image is 1:1, a 1920 x 1080 image is 16:9 and a 1080 x 1350 image is 4:5. When you fit an image inside a box, the image shrinks until it fits and keeps its proportions. When a platform needs a different ratio, crop first, then resize.

## Resizing many images at once

When you have dozens of product photos or previews to prepare, resizing them one by one is slow. A batch resizer applies the same size to every file in one go.

- Choose a box, for example 1600 x 1600 pixels, and fit every image inside it.
- Use an exact size only when every image already has the right proportions.
- Compress the results if the files are still heavy.

## Avoid upscaling

Making a small image larger cannot add real detail. The result looks soft. If you only have a small image, use it at its natural size or find a larger original.

The Image Resizer on this site resizes many images in one go, by fitting them inside a box, by percentage or to an exact size, right in your browser, and gives you all the results in a single ZIP file.`,
  },
  {
    slug: 'build-a-color-palette',
    title: 'How to build a colour palette for a design project',
    description: 'A step-by-step way to choose brand and layout colours, with HEX, RGB and HSL explained and a quick check for readable contrast.',
    date: '2026-12-14',
    tools: [],
    body: `A good colour palette makes a design feel calm and intentional. A random one makes even a strong layout look messy. You do not need a lot of colours. You need a few that work well together and a clear role for each one.

## Start with one main colour

Choose one colour that carries the personality of the project. It might come from a logo, a product or a photo. This colour will be used for buttons, links and key highlights.

## Add neutrals

Most of any good design is neutral: backgrounds, text and lines. Build a small scale of greys or tinted greys, from a very light background to a very dark text colour. Tinting your greys slightly towards the main colour makes the palette feel connected.

## Add one or two supporting colours

A second colour can mark secondary actions or illustrations. Add colours for success, warning and error states only if your design needs them.

## Use the 60-30-10 idea

A common starting point is to use the dominant colour, usually a neutral, for about 60 percent of the space, a secondary colour for about 30 percent and an accent for about 10 percent. It is not a strict rule, but it helps avoid designs where every colour fights for attention.

## HEX, RGB and HSL

- HEX, such as #5865F2, is the most common way to write colours in design tools and on the web.
- RGB gives the amount of red, green and blue from 0 to 255.
- HSL describes hue, saturation and lightness. It is the easiest format for making lighter and darker versions of the same colour, because you only change the lightness.

## Check contrast for readable text

Text must stand out clearly from its background. The Web Content Accessibility Guidelines recommend a contrast ratio of at least 4.5 to 1 for normal text and 3 to 1 for large text. Light grey text on a white background often fails this test, even when it looks fine on your own screen.

## Test the palette on real layouts

Before you settle on a palette, apply it to a real screen or page with real text. Colours that look good as swatches can feel very different in a full layout.`,
  },
  {
    slug: 'type-scale-and-font-pairing',
    title: 'Type scales and font pairing for clean, readable designs',
    description: 'How to choose font sizes with a type scale, pair two fonts that work together and set line height and line length for easy reading.',
    date: '2026-12-14',
    tools: ['typography-tools'],
    body: `Typography does most of the work in a design. When sizes, spacing and fonts are chosen with care, a page is easy to scan and pleasant to read. When they are chosen at random, it feels cluttered, even if nobody can say why.

## What is a type scale?

A type scale is a set of font sizes that grow by the same ratio. You pick a base size for body text, often 16 pixels on screens, and multiply it by a ratio to get the larger sizes for headings.

- A ratio of 1.25 gives a gentle scale that suits dense interfaces.
- A ratio of 1.333 gives clearer steps for websites and documents.
- A ratio of 1.5 or more gives dramatic headings for posters and landing pages.

Using a scale means every size has a reason, and the hierarchy looks consistent across the whole project.

## Pairing two fonts

Most designs need no more than two typefaces: one for headings and one for body text. Sometimes one family with several weights is enough.

- Pair fonts with clear contrast, such as a serif heading with a sans-serif body, or a geometric display font with a neutral text font.
- Avoid pairing two fonts that are very similar but not the same. The small difference looks like a mistake.
- Check that both fonts have the weights and characters you need, including numbers and punctuation.
- For commercial and stock work, use fonts with a licence that allows it.

## Line height and line length

- Body text usually reads best with a line height of about 1.4 to 1.6 times the font size.
- Headings can use a tighter line height, about 1.1 to 1.3.
- A comfortable line length is about 45 to 75 characters. Very long lines tire the eye, and very short lines break the reading rhythm.

## Hierarchy beyond size

Size is only one tool. Weight, colour, spacing and capital letters also show what is important. A smaller heading in bold with more space above it can be clearer than a huge one.

The Typography Tools on this site build type scales from your base size and ratio and help you try font pairings, so you can copy ready values into your design or code.`,
  },
  {
    slug: 'black-and-white-conversion-tips',
    title: 'Better black and white images: tips for converting colour photos',
    description: 'Why some black and white conversions look flat, how luminance works and how to prepare images for monochrome designs in batches.',
    date: '2026-12-14',
    updated: '2026-12-28',
    tools: ['black-and-white-converter'],
    body: `Black and white images are used everywhere in design: in elegant brochures, newspaper style layouts, mood boards and print jobs that need one colour. A good conversion keeps depth and contrast. A poor one turns a lively photo into a flat grey picture.

## Why simple averages look flat

The easiest way to make a colour pixel grey is to average its red, green and blue values. The result often looks dull, because our eyes are not equally sensitive to every colour. We see green as much brighter than blue of the same strength.

## Luminance: grey the way the eye sees it

Better conversions weight the channels by how bright they look to the eye. A common formula for screens gives green the largest share, red a medium share and blue a small share. Skies stay a natural light grey, leaves keep their detail and skin tones look smooth.

![Six colours in three rows: the original, a plain average and a luminance conversion. In the average row red, green and blue are the same grey.](/guides/average-and-luminance-grey.webp 1600x900) Pure red, green and blue all become the same grey with a plain average. With luminance they stay apart, and yellow stays bright.

For standard screen colours the shares are about 21 percent red, 72 percent green and 7 percent blue. That is why a deep blue turns almost black, and why a green button stays light. If a blue logo disappears after converting, this is the reason, and a lighter blue in the original fixes it.

## Contrast matters more in monochrome

Without colour to separate objects, contrast does the job. Two objects that are clearly different in colour, such as a red apple on green leaves, can end up as the same grey. After converting, check that the main subject still stands out.

- Increase contrast slightly if the image looks flat.
- Look for areas that turned into one large grey patch and adjust them if needed.
- Keep pure white and pure black small, so detail is not lost.

## Prepare images for print

Images for one-colour print should be checked at the size they will be printed. Very fine detail may disappear on rough paper, while strong shapes and clear contrast print well.

## Working in batches

When a whole set of product photos or previews needs to be monochrome, consistency matters. Converting them in one batch with the same settings makes the set look like it belongs together.

The Batch Black and White Converter on this site converts many images at once in your browser and gives you a single ZIP with all the results. Your images never leave your computer.`,
  },
  ...EXTRA_GUIDES,
  ...TEMPLATE_GUIDES,
]

export const guideBySlug = (slug: string) => GUIDES.find(g => g.slug === slug)
// Four guides to read next: about the same tools first, then the ones that follow in the list, so every guide is
// linked from several others.
export function relatedGuides(guide: Guide): Guide[] {
  const at = GUIDES.indexOf(guide), rest = [...GUIDES.slice(at + 1), ...GUIDES.slice(0, at)]
  const near = rest.filter(g => g.tools.some(t => guide.tools.includes(t)))
  return [...near.slice(0, 2), ...rest.filter(g => !near.slice(0, 2).includes(g))].slice(0, 4)
}
export const guidesForTool = (toolId: string) => GUIDES.filter(g => g.tools.includes(toolId))

export type Block = { kind: 'h2'; text: string } | { kind: 'p'; text: string } | { kind: 'ul'; items: string[] } | { kind: 'img'; src: string; alt: string; width: number; height: number; caption: string }

// Turns a guide body into headings, paragraphs and lists.
export function parseBody(body: string): Block[] {
  const blocks: Block[] = []
  for (const chunk of body.split(/\n\s*\n/)) {
    const lines = chunk.split('\n').map(l => l.trim()).filter(Boolean)
    if (!lines.length) continue
    if (lines[0].startsWith('## ')) { blocks.push({ kind: 'h2', text: lines[0].slice(3) }); lines.shift() }
    if (!lines.length) continue
    const img = lines.length === 1 && lines[0].match(/^!\[([^\]]+)\]\((\S+) (\d+)x(\d+)\)\s*(.*)$/)
    if (img) { blocks.push({ kind: 'img', alt: img[1], src: img[2], width: Number(img[3]), height: Number(img[4]), caption: img[5] }); continue }
    if (lines.every(l => l.startsWith('- '))) blocks.push({ kind: 'ul', items: lines.map(l => l.slice(2)) })
    else blocks.push({ kind: 'p', text: lines.join(' ') })
  }
  return blocks
}

export const wordCount = (body: string) => body.split(/\s+/).filter(Boolean).length
