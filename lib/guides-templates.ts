import type { Guide } from './guides'

// Guides about Adobe Stock templates, written from the rules our own File Review page checks (lib/file-review).
export const TEMPLATE_GUIDES: Guide[] = [
  {
    slug: 'adobe-stock-thumbnail-and-preview-sizes',
    title: 'Thumbnail.jpg and Preview1.jpg for Adobe Stock templates: sizes, names and mistakes',
    description: 'The exact sizes, file names and settings for the two pictures inside an Adobe Stock template ZIP, and the small mistakes that send a finished template back.',
    date: '2026-12-28',
    tools: [],
    body: `An Adobe Stock template is not sent as one file. It is a ZIP with the template and two pictures: a thumbnail and a preview. The design can be perfect and the package can still come back because of one of those two pictures. We pack templates every week, and these are the numbers and names we check each time.

![Thumbnail.jpg is 2048 by 1424 pixels. Preview1.jpg is 2048 pixels wide and between 1536 and 6144 pixels high.](/guides/thumbnail-preview-sizes.webp 1600x900) Both pictures share the width of 2048 pixels. Only the height is different.

## The numbers

- Thumbnail.jpg: exactly 2048 x 1424 pixels.
- Preview1.jpg: 2048 pixels wide, and 1536 to 6144 pixels high.
- Both: JPG, RGB colour, at least 72 ppi saved in the file.

The thumbnail is what buyers see in search results, so it has one fixed shape. The preview can be tall because it often shows every page of the template, one under the other.

## The names

The names have to be exactly Thumbnail.jpg and Preview1.jpg, with those capital letters. These do not count as the same name:

- thumbnail.jpg or THUMBNAIL.JPG
- Thumbnail.jpeg
- Preview.jpg or Preview 1.jpg
- Thumbnail.jpg.jpg, which happens when Windows hides the file ending and you type it again

If you work on Windows, turn on "File name extensions" in the View menu of the file explorer. You then see the whole name and the double ending cannot hide.

## What goes in the ZIP

![A correct ZIP has three files: the template, Thumbnail.jpg and Preview1.jpg. Fonts, links and notes do not belong in it.](/guides/template-zip-contents.webp 1600x900) One template, two pictures, nothing else.

- One template file: .ait for Illustrator, .indt for InDesign or .psdt for Photoshop, up to 500 MB.
- Thumbnail.jpg and Preview1.jpg next to it, not in a folder of their own.
- No fonts, no text files, no linked images, no second template.

Programs like to add files you never see. A Mac puts a folder called __MACOSX and a file called .DS_Store in the ZIP, and InDesign packages come with a Links folder and a PDF. Open the finished ZIP once and look inside before you upload it.

## Mistakes we see again and again

- The preview was exported in CMYK, because the template is a print design. The template stays CMYK, but both pictures must be RGB.
- The picture is a PNG that was renamed to .jpg. It has to be saved as a JPG. Changing the ending changes nothing inside the file.
- The preview is too tall, because it shows 20 pages at full width. Show fewer pages, or place them in two columns.
- A real year on the cover, such as 2026. Adobe asks for 20XX, so the template does not look old next January.
- A brand name on a phone, laptop or social media icon in the mock-up. Check the pictures for logos as carefully as the design.
- A spelling mistake in a headline. Reviewers read the preview first.

## How to export them

In Illustrator, make an artboard of 2048 x 1424 pixels for the thumbnail and one of 2048 pixels wide for the preview, and use File, Export, Export for Screens with JPG at 1x. In InDesign, make a separate document in pixels with those two page sizes, place the pages of the template in it and export as JPEG in RGB. Keep that document. For the next template you only swap the pages.

## Let the site check it

Our free [File Review](/file-review) page reads the ZIP or the folder in your browser and tells you which name, size or colour mode is wrong. For the two pictures it can also repair the size, name, colour and resolution and give you a clean ZIP back. The template file itself is never changed.

These rules are the ones we worked with in December 2026. Adobe updates its contributor pages from time to time, so read the current page before a large upload.`,
  },
  {
    slug: 'illustrator-ait-settings-for-adobe-stock',
    title: 'Illustrator templates for Adobe Stock: the settings to check before you save the .ait',
    description: 'Colour mode, resolution, fonts, layers, links and the save options that decide whether an Illustrator template passes the Adobe Stock review.',
    date: '2026-12-28',
    tools: [],
    body: `Most Illustrator templates that come back from review do not have a design problem. They have a settings problem: one RGB photo in a print file, a font that is not on Adobe Fonts, a layer that was switched off and forgotten. This is the order in which we check a file before it is saved as a template.

## Colour mode comes first

Decide at the start whether the template is for print or for screens, because everything else follows from it.

- Print: CMYK document, images at 300 ppi, a print category.
- Screen: RGB document, images at 150 ppi, a web or social media category.

You find it under File, Document Color Mode. The mode of the document is only half of it. Every placed image has to be in the same mode, and so do the swatches. A CMYK flyer with one RGB photo counts as mixed. Select the image and use Edit, Edit Colors, Convert to CMYK, or convert it in Photoshop and place it again.

## No spot colours

Pantone and other spot colours are not allowed, even when the swatch is not used anywhere. Open the Swatches panel, choose Select All Unused from its menu and delete those first. Then double-click what is left and set Color Type to Process Color.

## Fonts from Adobe Fonts only

A buyer has to be able to open the file and see the same letters, so the fonts must be ones every Creative Cloud user can switch on.

- Use fonts from fonts.adobe.com. Arial is the only system font that is accepted.
- Do not use variable fonts, not even ones from Adobe Fonts. Pick a fixed style such as Regular or Bold.
- Fonts from other free font sites are refused, however good the licence is.

Type, Find/Replace Font lists every font in the file and lets you change one everywhere at once. Look there even if you are sure. A single space in an empty text box can still carry an old font.

## Text stays text

Do not create outlines. The buyer pays for a file with words that can be changed. While you are in the text, look for these:

- Real years. Write 20XX.
- Brand names, including the names of social networks, and the signs ™ and ®.
- Font sizes such as 37.98, which appear when text was scaled with the mouse. Round them.
- Lorem ipsum with typing mistakes, and headlines with spelling mistakes.

## Images are embedded, not linked

A linked image stays on your computer and the buyer gets an empty frame. Open Window, Links, select everything and choose Embed Image from the panel menu. Check the resolution there too. Enlarging a small picture lowers its ppi, and the number in the panel shows it.

## Nothing hidden, nothing outside

- Show all layers in the Layers panel (F7). A layer without an eye is hidden. Delete it or switch it on.
- Use View, Fit All in Window. Anything beside the artboards has to go.
- An image that runs over the edge of the artboard is best cropped with Object, Crop Image.

Hidden layers are the ones that surprise people. An old photo with a logo in a switched-off layer is still in the file, and it is found.

## Saving

Use File, Save As and choose Illustrator Template (.ait). In the next window, "Create PDF Compatible File" must be ticked. Without it the file opens in Illustrator, but every other program only shows a white page with a short notice, and so does a preview made from it.

Then close the file, open the .ait again and look at it once more. It opens as a new untitled document, which is what the buyer will see.

## The list in short

- [Document, images and swatches in one colour mode](/guides/rgb-vs-cmyk)
- [300 ppi for print, 150 ppi for screen](/guides/dpi-ppi-and-image-resolution)
- Adobe Fonts or Arial, no variable fonts, no outlines
- Images embedded, no spot colours
- No hidden layers, nothing outside the artboards
- 20XX, no brands, no ™ or ®
- Saved as .ait with PDF compatibility
- [Thumbnail.jpg and Preview1.jpg in the right size](/guides/adobe-stock-thumbnail-and-preview-sizes)

You can drop the finished folder on our free [File Review](/file-review) page. It reads the .ait in your browser and marks what it finds on the design. It does not replace the reviewer at Adobe, but it finds the points above in a few seconds.`,
  },
  {
    slug: 'indesign-indt-template-check',
    title: 'InDesign templates for Adobe Stock: a check for .indt files',
    description: 'What to look at in an InDesign brochure, magazine or report template before you upload it: pages, missing fonts, links, swatches and text.',
    date: '2026-12-28',
    tools: [],
    body: `InDesign templates are long. A magazine has 16 or 20 pages, dozens of images and hundreds of text frames, so there are many places for one small thing to go wrong. Reading every page with the same attention does not work. A fixed order does. This is ours.

## Pages

- About 20 pages is a sensible upper limit. If the last pages repeat a layout that is already there, take them out.
- Use a standard size such as A4 or US Letter, or a common screen size.
- Count the pages again after the last change, and write that number in the title or description only if you have just checked it. A cover that promises 24 pages with 20 inside is an easy complaint.

## Missing fonts

InDesign shows text with a missing font on a pink background. The dangerous case is a font that is installed on your computer but not on Adobe Fonts: nothing is pink for you, but it is for the buyer.

- Type, Find/Replace Font shows every font and where it is used.
- Fonts have to come from Adobe Fonts, Arial being the exception, and variable fonts are not accepted.
- Look at paragraph and character styles as well. A style that nobody uses can still name an old font.

## Images

- Window, Links lists every image. Select all of them and choose Embed Link from the panel menu. An .indt that only points to files on your disk arrives empty.
- The number to read is Effective PPI, not Actual PPI. It is the resolution after you scaled the frame. For print it should be 300, for screens 150.
- The colour space is in the same panel. A CMYK document with RGB images is one of the most common findings.

## Swatches

Open the Swatches panel, choose Select All Unused and delete them. Among the rest, look for the small icon of a spot colour and change it to Process. Imported logos and vector files like to bring spot colours along without a word.

## Text

- Edit, Find/Change, search for 20 followed by two digits and replace real years with 20XX.
- Search for ™ and ®, and for the names of social networks in the contact lines on the last page.
- Edit, Spelling, Check Spelling over the whole document. Set the language of the text to English first, otherwise InDesign checks against the wrong dictionary.
- Look for the red plus sign at the lower right corner of a text frame. It means that text does not fit.

## Preflight

The green or red dot at the bottom of the window is worth more than most people think. Make your own Preflight profile once, with missing fonts, missing links, overset text, RGB images and image resolution switched on. After that, the dot tells you while you work, not at the end.

## Saving and packing

Use File, Save As and choose InDesign Template (.indt). Open the .indt once to see that it starts as a new untitled document. Do not use File, Package for the upload: the package adds a Links folder, a PDF and a text file, and [the ZIP may only hold three files](/guides/adobe-stock-thumbnail-and-preview-sizes).

## A quick last look

- Page count matches the preview
- No pink text, no unused fonts in styles
- All links embedded, effective resolution high enough
- One colour mode, no spot colours
- 20XX, no brands, spelling checked
- No red plus signs

Our free [File Review](/file-review) page reads the text, fonts, page count and images of an .indt in your browser and lists what it finds. It cannot see everything InDesign sees, so keep the Preflight profile too. If you also build in Illustrator, the matching list is in [Illustrator templates for Adobe Stock](/guides/illustrator-ait-settings-for-adobe-stock).`,
  },
]
