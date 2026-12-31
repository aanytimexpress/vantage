// The "how to use" text shown under each tool: what it does, the steps, tips and common questions.
// It is rendered on the server (components/ToolGuide.tsx), so visitors and search engines both read it.

export type ToolGuideText = {
  about: string[]
  steps: string[]
  tips: string[]
  faq: { q: string; a: string }[]
}

const PRIVATE = 'Your files are processed inside your own browser and are never uploaded to our server.'

export const TOOL_GUIDES: Record<string, ToolGuideText> = {
  'adobe-stock-metadata-generator': {
    about: [
      'The Adobe Stock Metadata Generator writes a title and up to 40 keywords for your design templates and images. It looks at a small preview of each design and suggests metadata in the order Adobe Stock search cares about most: the main subject first, then the use, the style and the details.',
      'It is made for stock contributors who upload templates in batches. Instead of typing every title and keyword list by hand, you add a folder of templates, press Generate and then review the suggestions. In Chrome or Edge on a computer, the metadata can be written straight into your files, so there is nothing to download and rename afterwards.',
    ],
    steps: [
      'Choose a folder, or drag one onto the page. Each template can sit in its own folder, or many templates and their previews can share one folder.',
      'Check the list of templates the tool found. Previews are matched to their templates automatically.',
      'Press Generate. Generating with AI needs a free account, so you are asked to sign in the first time.',
      'Review every title and keyword list. Edit words, ask for a new title or new keywords, or remove anything that does not fit.',
      'In Chrome or Edge, the metadata is saved into your files as each item is ready. In other browsers, download the results as a ZIP.',
    ],
    tips: [
      'Always read the keywords before you submit. AI suggestions are a starting point, and every keyword must describe what is really in the file.',
      'Keep the first ten keywords for the words buyers are most likely to search for.',
      'Use the hint box to tell the AI about the use of a template, for example "real estate flyer" or "YouTube thumbnail".',
      'Your history keeps past results, so you can reuse metadata for similar templates.',
    ],
    faq: [
      { q: 'Is it free?', a: 'Yes. You need a free account to generate with AI, so the service can keep a fair daily limit for everyone.' },
      { q: 'Are my design files uploaded?', a: 'No. Only a small preview image, with the size, page count and the folder and file name, is sent to the AI provider to write the keywords. The image is not stored. Your template files stay on your computer.' },
      { q: 'How many keywords does Adobe Stock allow?', a: 'Adobe Stock accepts up to 49 keywords and gives the first ten the most weight. The generator writes up to 40, ordered by importance, so you have room to add your own.' },
      { q: 'Does it work with Illustrator, Photoshop and InDesign templates?', a: 'Yes. The tool reads common template files and their preview images, and it can write the title and keywords into the file metadata.' },
    ],
  },
  'image-compressor': {
    about: [
      'The Image Compressor makes JPG, PNG and WebP images much smaller with little or no visible change. It is useful before uploading photos to a website, sending them by email or submitting them to a site with a file size limit.',
      `You can set the quality, limit the maximum width and optionally switch the output to WebP or JPG for extra savings. The results show how much space each image saved. ${PRIVATE}`,
    ],
    steps: [
      'Add your images by clicking the drop area or dragging files onto it. You can add up to 300 images at a time.',
      'Choose a quality. Around 70 to 80 is a good balance for most photos.',
      'Optionally keep a maximum width, for example 2400 pixels, so very large photos are scaled down.',
      'Optionally change the output format to WebP or JPG.',
      'Start the compression and download each image, or all of them as one ZIP file.',
    ],
    tips: [
      'Resizing large photos usually saves more space than lowering the quality.',
      'Compare the result with the original at full size, especially faces, text and smooth skies.',
      'Keep your original files. Compression for the web cannot be undone.',
    ],
    faq: [
      { q: 'Will my images look worse?', a: 'At sensible settings the difference is very hard to see. If you notice a change, raise the quality a little and compress again.' },
      { q: 'Which format gives the smallest files?', a: 'For photos, WebP is usually the smallest at the same visual quality, followed by JPG. PNG is best kept for graphics and images that need transparency.' },
      { q: 'Are my images uploaded?', a: PRIVATE },
    ],
  },
  'image-resizer': {
    about: [
      'The Image Resizer changes the size of many images in one go. It is handy for preparing product photos, stock previews, blog images and social media posts.',
      `Choose one of three modes: Fit inside shrinks every image to fit a box and keeps its shape, Percent scales every image by the same amount, and Exact makes every image exactly the size you enter. Instead of opening each file in an editor, add the whole set, choose the size and download the results together. ${PRIVATE}`,
    ],
    steps: [
      'Add your JPG, PNG or WebP images by clicking the drop area or dragging them onto it.',
      'Choose a mode: Fit inside, Percent or Exact.',
      'Enter the width and height in pixels, or the percentage.',
      'Set the quality for JPG and WebP output. PNG stays lossless.',
      'Start the resize and download single images, or all of them as one ZIP file.',
    ],
    tips: [
      'Fit inside is the safest choice: nothing is stretched and smaller images are not enlarged.',
      'Exact stretches images that have a different shape, so crop them to the right proportions first.',
      'For websites, 1200 to 1600 pixels wide is enough for most images inside an article.',
    ],
    faq: [
      { q: 'Does it crop my images?', a: 'No. Fit inside and Percent keep the original proportions. Exact changes the proportions if the image has a different shape, so it can stretch the image.' },
      { q: 'How many images can I resize at once?', a: 'Up to 300 images in one batch.' },
      { q: 'Are my images uploaded?', a: PRIVATE },
    ],
  },
  'image-format-converter': {
    about: [
      'The Image Format Converter switches images between JPG, PNG and WebP. Use it to turn heavy PNG photos into small JPG or WebP files, to make WebP images usable in programs that only accept JPG, or to prepare images for an upload form that asks for one format.',
      `Convert a single image or a whole batch at once. ${PRIVATE}`,
      'Typical cases from our own week: a client sends WebP pictures that InDesign or an older Photoshop will not place, an upload form only takes JPG, or a folder of PNG screenshots is too heavy for an email.',
    ],
    steps: [
      'Add your images by clicking the drop area or dragging files onto it.',
      'Choose the format you need: JPG, PNG or WebP.',
      'Start the conversion and download the results one by one or as a ZIP file.',
    ],
    tips: [
      'Converting to JPG removes transparency. Transparent areas become a solid background.',
      'Converting a JPG to PNG makes the file larger but does not bring back lost detail.',
      'For images on a website, WebP usually gives the smallest files.',
      'Do not convert a JPG to another format and back again. Every time it is saved as JPG or WebP a little detail is lost.',
      'Logos and screenshots with sharp lines look better as PNG. In a JPG you often see grey dots around the letters.',
    ],
    faq: [
      { q: 'Which format should I choose?', a: 'JPG for photos, PNG for logos, screenshots and transparency, and WebP for images on modern websites. Our guide on image formats explains the differences.' },
      { q: 'Do the pixels change?', a: 'The width and height stay the same. Only the way the picture is stored changes.' },
      { q: 'Why is my PNG bigger than the JPG it came from?', a: 'PNG keeps every pixel exactly, including the small faults the JPG already had. That takes more space and does not make the picture better.' },
      { q: 'Can I convert many files at once?', a: 'Yes. Add up to 300 images and they are converted together.' },
      { q: 'Are my files uploaded?', a: PRIVATE },
    ],
  },
  'black-and-white-converter': {
    about: [
      'The Batch Black and White Converter turns many colour images into grayscale at once and gives you a single ZIP with all of them. It is useful for monochrome layouts, print jobs in one colour, mood boards and consistent product sets.',
      `It uses a luminance formula that weights red, green and blue by how bright they look to the human eye, so the results keep their depth instead of looking flat. Transparent areas stay transparent. ${PRIVATE}`,
      'We built it for one job: a flyer or brochure set where thirty photos from different sources have to look like one series. Converting them one by one gives every photo a slightly different grey. One batch with one formula does not.',
    ],
    steps: [
      'Add your JPG, PNG or WebP images by clicking the drop area or dragging them onto it.',
      'Start the conversion. Images are processed in the background, several at a time.',
      'Download each image or the whole set as one ZIP file.',
    ],
    tips: [
      'Check that the main subject still stands out after conversion. Two different colours can become the same grey.',
      'For print, look at the image at the size it will be printed.',
      'Convert a whole set in one batch so every image gets the same treatment.',
      'Dark blue turns almost black, because the eye sees blue as dark. Lighten a blue logo before you convert it.',
      'If a photo looks flat afterwards, add a little contrast in your editor. The converter does not change contrast on its own, so nothing is lost.',
    ],
    faq: [
      { q: 'Is the original image changed?', a: 'No. The tool makes new grayscale copies. Your original files stay as they are.' },
      { q: 'Is transparency kept?', a: 'Yes. PNG and WebP images keep their transparent areas.' },
      { q: 'Is the result a grayscale file or an RGB file?', a: 'The pictures are saved as normal RGB files that only contain grey. They open everywhere. For a print job with black ink only, change the mode to Grayscale in Photoshop as the last step.' },
      { q: 'Does it work without an internet connection?', a: 'Once the page is open, yes. The work is done by your own computer.' },
      { q: 'How large can the images be?', a: 'Each image can be up to 30 MB, and up to 300 images can be converted in one batch.' },
    ],
  },
  'typography-tools': {
    about: [
      'Typography Tools help you build a harmonious type scale and choose fonts that work together. Pick a base size and a ratio, and the tool calculates sizes for headings, body text, small text and captions.',
      'You can preview popular font pairings and copy ready-to-use CSS for your website or design system.',
    ],
    steps: [
      'Set your base font size, usually 16 pixels for body text on screens.',
      'Choose a ratio, from a gentle Major Second to a dramatic Golden Ratio.',
      'Look at the preview to see every size in context.',
      'Try the font pairings and pick one that suits the project.',
      'Copy the CSS and paste it into your stylesheet.',
    ],
    tips: [
      'Smaller ratios such as 1.2 or 1.25 suit dense interfaces. Larger ratios suit posters and landing pages.',
      'Use one font for headings and one for body text. More fonts rarely help.',
      'Keep body line height around 1.4 to 1.6 and line length around 45 to 75 characters.',
    ],
    faq: [
      { q: 'What is a type scale?', a: 'A set of font sizes that grow by the same ratio from a base size. It gives a design a consistent hierarchy.' },
      { q: 'Which ratio should I use?', a: 'Start with 1.25 or 1.333 for most websites. Try 1.5 or more when you want large, bold headings.' },
      { q: 'Are the fonts free?', a: 'The pairings use popular free fonts from Google Fonts. Always check the licence of any font you use in commercial work.' },
    ],
  },
  'zip-extractor': {
    about: [
      'The ZIP Extractor opens ZIP files right in your browser. Look inside an archive, preview images and save only the files you need, without installing any software.',
      `It is useful on computers where you cannot install programs, or when you only need one or two files from a large download. ${PRIVATE}`,
    ],
    steps: [
      'Choose a ZIP file, or drag it onto the page.',
      'Browse the list of files and folders inside.',
      'Preview images to find the right one.',
      'Save single files or everything you need.',
    ],
    tips: [
      'Only open archives from sources you trust.',
      'Very large archives need enough free memory in your browser. Close other heavy tabs if it is slow.',
    ],
    faq: [
      { q: 'Is the ZIP file uploaded?', a: PRIVATE },
      { q: 'Does it support password protected archives?', a: 'No. Use a desktop archive program for encrypted ZIP files.' },
      { q: 'Can I open RAR or 7z files?', a: 'The tool opens ZIP files. Other archive formats need a desktop program.' },
    ],
  },
}
