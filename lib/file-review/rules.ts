// Adobe Stock design template rules used by the File review section (app/file-review).
// Sources: Adobe Stock Contributor help pages for design templates (technical requirements, fonts, images, text,
// refusals, Photoshop / Illustrator / InDesign requirements, template metadata and categories), read Dec 2026.

export const TEMPLATE_EXT = /\.(psdt|ait|indt)$/i
export const WRONG_EXT = /\.(psd|psb|ai|indd|eps|pdf|svg)$/i
export const MAX_TEMPLATE_BYTES = 500 * 1024 * 1024

export const THUMB = { name: 'Thumbnail.jpg', width: 2048, height: 1424, minPpi: 72 }
export const PREVIEW = { name: 'Preview1.jpg', width: 2048, minHeight: 1536, maxHeight: 6144, minPpi: 72 }

// Print templates: CMYK, 300 ppi. Screen and digital templates: RGB, 150 ppi.
export const PRINT_PPI = 300
export const SCREEN_PPI = 150
// A little room for rounding (299.7 ppi from a resized image still counts as 300).
export const PPI_TOLERANCE = 0.98

export const CATEGORY_NAMES: Record<string, string> = {
  '11': 'Infographics', '12': 'Social media', '13': 'Brochures and Catalogs', '14': 'Business cards', '15': 'Calendars and Planners',
  '16': 'Collages and Moodboards', '17': 'Digital magazines', '18': 'Digital presentations and proposals', '19': 'Flyers and Posters',
  '20': 'Stationery', '21': 'Frame mockups', '22': 'Image effects', '23': 'Invitations and Cards', '24': 'Label and sticker sets',
  '25': 'Logo and icon sets', '27': 'Menus', '28': 'Mobile mockups', '29': 'Mobile UI or UX', '32': 'Pattern and texture sets',
  '33': 'Print design mockups', '34': 'Print magazines', '35': 'Print presentations and proposals', '36': 'Resumes',
  '37': 'Screen mockups', '39': 'Text effects', '41': 'Web banners', '42': 'Web UI or UX',
}
export const PRINT_CATEGORIES = new Set(['13', '14', '15', '19', '20', '23', '27', '33', '34', '35', '36'])
export const SCREEN_CATEGORIES = new Set(['11', '12', '17', '18', '28', '29', '37', '41', '42'])

export const DISCLAIMER_OPTIONS = [
  'Photos or design elements shown in preview are for display only and are not included',
  'Photos or design elements included',
]

// Common sizes. Adobe's own "standard paper and screen sizes" page could not be read, so a size outside this list
// is shown as a warning, never as a failure. Print sizes in mm (portrait; landscape is matched too).
export const PRINT_SIZES: { name: string; w: number; h: number }[] = [
  { name: 'A2', w: 420, h: 594 }, { name: 'A3', w: 297, h: 420 }, { name: 'A4', w: 210, h: 297 }, { name: 'A5', w: 148, h: 210 },
  { name: 'A6', w: 105, h: 148 }, { name: 'B5', w: 176, h: 250 }, { name: 'DL', w: 99, h: 210 },
  { name: 'US Letter', w: 215.9, h: 279.4 }, { name: 'US Legal', w: 215.9, h: 355.6 }, { name: 'Tabloid', w: 279.4, h: 431.8 },
  { name: 'Half Letter', w: 139.7, h: 215.9 }, { name: '5 x 7 in', w: 127, h: 177.8 }, { name: '4 x 6 in', w: 101.6, h: 152.4 },
  { name: '8 x 10 in', w: 203.2, h: 254 }, { name: '11 x 17 in', w: 279.4, h: 431.8 }, { name: '18 x 24 in', w: 457.2, h: 609.6 },
  { name: '24 x 36 in', w: 609.6, h: 914.4 }, { name: 'Business card (US)', w: 50.8, h: 88.9 }, { name: 'Business card (EU)', w: 55, h: 85 },
  { name: 'Square 5 in', w: 127, h: 127 }, { name: 'Square 8 in', w: 203.2, h: 203.2 }, { name: 'Square 210 mm', w: 210, h: 210 },
]
export const SCREEN_SIZES: { name: string; w: number; h: number }[] = [
  { name: 'Square post', w: 1080, h: 1080 }, { name: 'Portrait post', w: 1080, h: 1350 }, { name: 'Story', w: 1080, h: 1920 },
  { name: 'Full HD', w: 1920, h: 1080 }, { name: 'HD', w: 1280, h: 720 }, { name: '4K', w: 3840, h: 2160 }, { name: 'Link post', w: 1200, h: 628 },
  { name: 'Cover', w: 1640, h: 624 }, { name: 'Channel art', w: 2560, h: 1440 }, { name: 'Pin', w: 1000, h: 1500 },
  { name: 'Medium rectangle', w: 300, h: 250 }, { name: 'Leaderboard', w: 728, h: 90 }, { name: 'Skyscraper', w: 160, h: 600 },
  { name: 'Skyscraper', w: 120, h: 600 }, { name: 'Half page', w: 300, h: 600 }, { name: 'Billboard', w: 970, h: 250 },
  { name: 'Mobile banner', w: 320, h: 50 }, { name: 'Large rectangle', w: 336, h: 280 }, { name: 'Desktop', w: 1440, h: 1024 },
  { name: 'Desktop', w: 1440, h: 900 }, { name: 'Desktop', w: 1366, h: 768 }, { name: 'Phone', w: 375, h: 812 }, { name: 'Phone', w: 390, h: 844 },
  { name: 'Phone', w: 393, h: 852 }, { name: 'Phone', w: 360, h: 800 }, { name: 'Tablet', w: 768, h: 1024 }, { name: 'Tablet', w: 1024, h: 768 },
  { name: 'Presentation 16:9', w: 1920, h: 1080 }, { name: 'Presentation 4:3', w: 1024, h: 768 },
]

// Words of the standard lorem ipsum filler. Spelling is not checked for these.
export const LOREM_WORDS = new Set(('lorem ipsum dolor sit amet consectetur consectetuer adipiscing adipisicing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum '
  + 'sed ut perspiciatis unde omnis iste natus error voluptatem accusantium doloremque laudantium totam rem aperiam eaque ipsa quae ab illo inventore veritatis quasi architecto beatae vitae dicta explicabo nemo ipsam quia voluptas aspernatur aut odit fugit consequuntur magni dolores eos ratione sequi nesciunt neque porro quisquam dolorem adipisci numquam eius modi tempora incidunt magnam quaerat minima nostrum exercitationem ullam corporis suscipit laboriosam aliquid commodi consequatur autem vel eum iure quam nihil molestiae illum quo '
  + 'at vero accusamus iusto odio dignissimos ducimus blanditiis praesentium voluptatum deleniti atque corrupti quos quas molestias excepturi occaecati cupiditate provident similique mollitia animi laborum dolorum fuga harum quidem rerum facilis expedita distinctio nam libero tempore cum soluta nobis eligendi optio cumque impedit minus quod maxime placeat facere possimus assumenda repellendus temporibus quibusdam officiis debitis necessitatibus saepe eveniet voluptates repudiandae recusandae itaque earum hic tenetur sapiente delectus reiciendis voluptatibus maiores alias perferendis doloribus asperiores repellat '
  + 'mauris nunc ligula quis vitae pellentesque habitant morbi tristique senectus netus malesuada fames turpis egestas vestibulum ante primis faucibus orci luctus ultrices posuere cubilia curae donec pharetra fringilla sapien aenean massa cras justo integer tincidunt nullam dictum felis pede mollis pretium vivamus elementum semper nisi varius metus eleifend tellus leo ac rhoncus viverra feugiat eget arcu condimentum quisque rutrum etiam hendrerit erat porttitor convallis blandit sollicitudin morbi lacus auctor purus maecenas tortor mattis pulvinar volutpat lectus gravida aliquam lacinia accumsan sodales lobortis faucibus urna dignissim suspendisse potenti scelerisque fermentum odio iaculis placerat dapibus phasellus vulputate facilisis risus libero curabitur venenatis ornare praesent tellus ultricies imperdiet sagittis euismod proin molestie vehicula interdum laoreet efficitur finibus porta semper congue').split(/\s+/))

// System fonts that ship with Windows or macOS and are not Adobe Fonts. Arial is the one system font allowed.
// Matched on the family name with spaces and case ignored, so "Times New Roman Bold" and "TimesNewRomanPS-BoldMT" both match.
export const SYSTEM_FONTS = [
  'Times New Roman', 'Times', 'Calibri', 'Cambria', 'Candara', 'Consolas', 'Constantia', 'Corbel', 'Segoe UI', 'Segoe Print', 'Segoe Script',
  'Verdana', 'Tahoma', 'Georgia', 'Courier New', 'Courier', 'Comic Sans', 'Impact', 'Trebuchet', 'Lucida Console', 'Lucida Sans', 'Lucida Grande',
  'Palatino Linotype', 'Book Antiqua', 'Century Gothic', 'Century Schoolbook', 'Franklin Gothic', 'Gabriola', 'Garamond', 'Bahnschrift', 'Ebrima', 'Gadugi',
  'Leelawadee', 'Malgun Gothic', 'Microsoft', 'MS Gothic', 'MS Mincho', 'MS Sans Serif', 'MS Serif', 'MS Reference', 'MV Boli', 'Mongolian Baiti',
  'Myanmar Text', 'Nirmala', 'Sitka', 'Sylfaen', 'Symbol', 'Webdings', 'Wingdings', 'Yu Gothic', 'Yu Mincho', 'SimSun', 'SimHei', 'NSimSun',
  'Javanese Text', 'Ink Free', 'HoloLens', 'Marlett', 'Bookman Old Style', 'Haettenschweiler', 'Rockwell', 'Tw Cen', 'Agency FB', 'Algerian',
  'Bauhaus 93', 'Bodoni MT', 'Britannic', 'Broadway', 'Brush Script', 'Castellar', 'Centaur', 'Chiller', 'Colonna', 'Cooper Black', 'Copperplate',
  'Curlz', 'Edwardian Script', 'Elephant', 'Engravers MT', 'Felix Titling', 'Footlight', 'Forte', 'Freestyle Script', 'French Script', 'Gigi',
  'Gill Sans MT', 'Gloucester', 'Goudy Old Style', 'Harlow', 'Harrington', 'High Tower', 'Imprint MT', 'Informal Roman', 'Jokerman', 'Juice ITC',
  'Kristen ITC', 'Kunstler', 'Magneto', 'Maiandra', 'Matura', 'Mistral', 'Modern No', 'Monotype Corsiva', 'Niagara', 'OCR A', 'Old English Text',
  'Onyx', 'Papyrus', 'Parchment', 'Perpetua', 'Playbill', 'Poor Richard', 'Pristina', 'Rage Italic', 'Ravie', 'Script MT', 'Showcard', 'Snap ITC',
  'Stencil', 'Tempus Sans', 'Viner Hand', 'Vivaldi', 'Vladimir Script', 'Wide Latin',
  // macOS
  'Helvetica', 'Helvetica Neue', 'San Francisco', 'SF Pro', 'SF Compact', 'SF Mono', 'New York', 'Avenir', 'Avenir Next', 'Futura', 'Optima',
  'Didot', 'Baskerville', 'Hoefler Text', 'American Typewriter', 'Chalkboard', 'Chalkduster', 'Marker Felt', 'Noteworthy', 'Menlo', 'Monaco',
  'Skia', 'Zapfino', 'Apple Chancery', 'Apple Color Emoji', 'Apple SD Gothic', 'Big Caslon', 'Bradley Hand', 'Charter', 'Cochin', 'Damascus',
  'Euphemia', 'Geneva', 'Gill Sans', 'Herculanum', 'Hiragino', 'Iowan Old Style', 'Kefa', 'Kohinoor', 'Krungthep', 'Luminari', 'Mshtakan',
  'Palatino', 'Party LET', 'Phosphate', 'PingFang', 'Sathu', 'Savoye LET', 'Seravek', 'Shree Devanagari', 'Silom', 'Sinhala Sangam', 'Snell Roundhand',
  'STIX', 'Superclarendon', 'Thonburi', 'Trattatello', 'Lucida', 'Arial Unicode', 'Noto Sans', 'Noto Serif',
]
// Arial (and its own styles) is allowed.
export const ALLOWED_SYSTEM = ['Arial']

// Adobe Originals families that are on Adobe Fonts. Every other family is looked up on fonts.adobe.com itself
// (see lib/file-review/server.ts) and remembered.
export const ADOBE_SEED = [
  'Myriad', 'Minion', 'Adobe Garamond', 'Adobe Caslon', 'Adobe Jenson', 'Adobe Text', 'Adobe Handwriting', 'Source Sans', 'Source Serif',
  'Source Code', 'Source Han', 'Acumin', 'Trajan', 'Kepler', 'Arno', 'Warnock', 'Utopia', 'Chaparral', 'Garamond Premier', 'Brioso', 'Cronos',
  'Hypatia Sans', 'Tekton', 'Bickham Script', 'Nueva', 'Poetica', 'Sanvito', 'Lithos', 'Caflisch Script', 'Ten Oldstyle', 'Adobe Clean',
]

// Brand and platform names that should not be in template text or layer names. The super admin can add and remove
// names on the File review page (stored with the section's settings).
// Photoshop templates: the reader stays in the code; switch this on to review .psdt main files again.
export const PSD_REVIEW = false
export const PSD_NOTICE = 'Photoshop (PSDT) file review is coming soon. For now the main file is checked for Illustrator (AIT) and InDesign (INDT) templates. Thumbnail.jpg and Preview1.jpg were checked.'

// Earlier built-in brand list, kept so saved settings from before the IP brand list are read right.
export const DEFAULT_BRANDS = [
  'Adobe', 'Photoshop', 'Illustrator', 'InDesign', 'Creative Cloud', 'Apple', 'iPhone', 'iPad', 'iOS', 'macOS', 'MacBook', 'iMac', 'App Store',
  'Android', 'Google', 'Google Play', 'Gmail', 'YouTube', 'Chrome', 'Microsoft', 'Windows', 'Office', 'PowerPoint', 'Excel', 'Facebook',
  'Instagram', 'WhatsApp', 'Messenger', 'Meta', 'Threads', 'TikTok', 'Twitter', 'LinkedIn', 'Pinterest', 'Snapchat', 'Telegram', 'Discord',
  'Reddit', 'Tumblr', 'Spotify', 'Netflix', 'Amazon', 'Alexa', 'Samsung', 'Galaxy', 'Huawei', 'Xiaomi', 'Sony', 'PlayStation', 'Xbox',
  'Nintendo', 'Canva', 'Figma', 'Behance', 'Dribbble', 'Shopify', 'WordPress', 'Etsy', 'eBay', 'PayPal', 'Visa', 'Mastercard', 'Stripe',
  'Uber', 'Airbnb', 'Tesla', 'BMW', 'Mercedes', 'Toyota', 'Ferrari', 'Nike', 'Adidas', 'Puma', 'Gucci', 'Chanel', 'Prada', 'Louis Vuitton',
  'Rolex', 'Coca-Cola', 'Pepsi', 'Starbucks', "McDonald's", 'KFC', 'Disney', 'Marvel', 'Pixar', 'Lego', 'Barbie', 'Pokemon', 'Hello Kitty',
  'Minecraft', 'Star Wars', 'Harry Potter', 'Pantone', 'FIFA', 'Olympic', 'Olympics', 'NFL', 'NBA', 'Super Bowl', 'World Cup', 'Zoom', 'Slack',
  'Bitcoin', 'Ethereum', 'ChatGPT', 'OpenAI', 'Gemini', 'Claude', 'Wikipedia', 'Yahoo', 'Bing',
]

export type Group = 'technical' | 'fonts' | 'preview' | 'iptext' | 'ipasset' | 'similar' | 'metadata'
// Adobe's own refusal reasons for design templates, plus metadata.
export const GROUPS: { id: Group; label: string; hint: string }[] = [
  { id: 'technical', label: 'Technical', hint: 'File format, package, color, resolution, layers, links' },
  { id: 'fonts', label: 'Fonts', hint: 'Adobe Fonts only (Arial is the one system font allowed), no variable fonts' },
  { id: 'preview', label: 'Thumbnail or preview', hint: 'Size, color, resolution, spelling and text on the JPGs' },
  { id: 'iptext', label: 'IP text', hint: 'Brand names, spelling, real years in the design text' },
  { id: 'ipasset', label: 'IP asset', hint: 'Logos and trademarks in the design' },
  { id: 'similar', label: 'Too similar', hint: 'Templates that look the same as others' },
  { id: 'metadata', label: 'Metadata', hint: 'The Adobe Stock metadata CSV' },
]

// The manual checklist: things a person has to look at. Grouped like the automatic checks.
export type CheckItem = { id: string; group: Group; text: string; apps?: ('psdt' | 'ait' | 'indt')[] }
export const MANUAL: CheckItem[] = [
  { id: 'editable', group: 'technical', text: 'All text stays editable. Outlined text only as decoration, with a layer name that says so.' },
  { id: 'layers', group: 'technical', text: 'Layers grouped as Text, Placeholder Images, Graphic Elements, Background, for each page.' },
  { id: 'onecat', group: 'technical', text: 'One category type in the file (no social media and stationery together).' },
  { id: 'plugins', group: 'technical', text: 'No third-party plugins or add-ons.' },
  { id: 'bleed', group: 'technical', text: 'Print: bleed set in Document Setup, no hand-drawn crop marks or bleed lines.' },
  { id: 'ps-smart', group: 'technical', text: 'Placeholders are Smart Objects that open as PSB, none nested, only simple clipping masks.', apps: ['psdt'] },
  { id: 'ps-embed', group: 'technical', text: 'No .ai or .eps embedded.', apps: ['psdt'] },
  { id: 'ai-view', group: 'technical', text: 'Saved with View > Fit All in Window. Embedded images are jpg, png or tif.', apps: ['ait'] },
  { id: 'ai-mask', group: 'technical', text: 'Only simple clipping masks (rectangles), none that outline objects or people.', apps: ['ait'] },
  { id: 'id-styles', group: 'technical', text: 'Every text has a paragraph or character style, no "+" overrides, object styles used.', apps: ['indt'] },
  { id: 'id-overset', group: 'technical', text: 'No overset text. Long text threaded across frames.', apps: ['indt'] },
  { id: 'id-master', group: 'technical', text: 'Only repeating items on master pages. Page numbers are automatic.', apps: ['indt'] },
  { id: 'id-layouts', group: 'technical', text: 'Standard sizes. Size variants (A4 and Letter) as alternate layouts.', apps: ['indt'] },
  { id: 'fonts-hidden', group: 'fonts', text: 'Hidden and unused layers also use Adobe Fonts only.' },
  { id: 'lorem', group: 'iptext', text: 'Body text is lorem ipsum. Names, addresses and phone numbers are generic.' },
  { id: 'realnames', group: 'iptext', text: 'No real people, companies or places in text or layer names.' },
  { id: 'logos', group: 'ipasset', text: 'No logos, trademarks, characters, famous buildings or someone else’s artwork.' },
  { id: 'images', group: 'ipasset', text: 'Images are your own or licensed from Adobe Stock. Nothing from other stock sites or web searches.' },
  { id: 'releases', group: 'ipasset', text: 'Model release for every recognizable person, property release for recognizable property or artwork.' },
  { id: 'ai-label', group: 'ipasset', text: 'Anything made with generative AI is labeled in the Contributor Portal.' },
  { id: 'match', group: 'preview', text: 'Thumbnail and preview match the template file.' },
  { id: 'marketing', group: 'preview', text: 'No marketing text on the thumbnail or preview.' },
  { id: 'copying', group: 'similar', text: 'Not a copy of another designer’s layout, palette, text or graphics.' },
  { id: 'distinct', group: 'similar', text: 'Clearly different from your own earlier templates.' },
]
