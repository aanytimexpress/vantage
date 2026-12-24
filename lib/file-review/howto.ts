import type { Issue, Options } from './types'

// How to fix each problem, step by step, in Bangla for the designers. Menu names stay in English, as they are in the
// apps. The app is known from the file type; steps that differ between Illustrator and InDesign are written for each.
type App = 'ai' | 'id' | 'other'
export const appOf = (ext: string): App => /^(ait|ai)$/.test(ext) ? 'ai' : /^(indt|indd)$/.test(ext) ? 'id' : 'other'

const SAVE: Record<App, string> = {
  ai: 'File > Save as Template দিয়ে .ait হিসেবে আবার সেভ করুন।',
  id: 'File > Save As, Format: InDesign Template (.indt) দিয়ে আবার সেভ করুন।',
  other: 'ফাইলটা আবার টেমপ্লেট হিসেবে সেভ করুন।',
}
const AUTO = 'উপরের “Fix” বাটনে ক্লিক করুন, সাইট নিজেই ঠিক করে ZIP বানিয়ে দেবে।'

export function howTo(issue: Issue, ext: string, output: Options['output']): string[] {
  const id = issue.id, app = appOf(ext), mode = output === 'print' ? 'CMYK' : 'RGB', ppi = output === 'print' ? 300 : 150
  const by = (ai: string[], ind: string[], other: string[] = []) => app === 'ai' ? ai : app === 'id' ? ind : other
  const is = (re: RegExp) => re.test(id)
  const find = by(['Edit > Find and Replace খুলুন।'], ['Edit > Find/Change খুলুন।'], ['লেখাটা খুঁজে বের করুন।'])

  // ---------- Thumbnail and preview ----------
  if (is(/^(thumb|preview)-missing$/)) return [`ডিজাইনের একটা JPG এক্সপোর্ট করুন: ${id.startsWith('thumb') ? '2048 x 1424 px' : 'চওড়া 2048 px, লম্বা 1536 থেকে 6144 px'}, RGB।`, `নাম দিন ঠিক এভাবে: ${id.startsWith('thumb') ? 'Thumbnail.jpg' : 'Preview1.jpg'}`, 'টেমপ্লেট ফাইলের পাশে একই ফোল্ডারে রাখুন, তারপর আবার চেক করুন।']
  if (id === 'preview-size' && /too tall/.test(issue.detail ?? '')) return ['Preview1.jpg বেশি লম্বা। কম পেজ দেখিয়ে আবার এক্সপোর্ট করুন।', 'চওড়া 2048 px, লম্বা সর্বোচ্চ 6144 px।']
  if (is(/^(thumb|preview)-(name|jpeg|size|color|ppi)$/)) return [AUTO, 'ঠিক হওয়ার পর ছবিটা একবার দেখে নিন, রং আর কাটা অংশ ঠিক আছে কি না।']
  if (is(/^(thumb|preview)-logo-/)) return ['লাল বক্সের জায়গাটা দেখুন, আসল কোনো কোম্পানির লোগো বা চিহ্ন কি না।', 'আসল হলে মূল ডিজাইন থেকেই সরিয়ে নিজের বানানো সাধারণ লোগো বা “Your Logo” বসান।', 'Thumbnail আর Preview আবার এক্সপোর্ট করুন। নিজের বানানো হলে কিছু করতে হবে না।']
  if (is(/^(thumb|preview)-spell-/)) return ['লাল বক্সের শব্দটা পড়ে দেখুন। ছবি থেকে পড়া, তাই ভুলও হতে পারে।', 'সত্যি বানান ভুল হলে মূল ফাইলে ঠিক করে JPG আবার এক্সপোর্ট করুন।']
  if (is(/^(thumb|preview)-(brand|year)-/)) return ['মূল ফাইলে লেখাটা বদলান। ব্র্যান্ডের জায়গায় সাধারণ শব্দ, সালের জায়গায় 20XX।', 'Thumbnail আর Preview আবার এক্সপোর্ট করুন।']

  // ---------- Package ----------
  if (id === 'extras') return [AUTO, 'ZIP এ শুধু ৩টা ফাইল থাকবে: টেমপ্লেট, Thumbnail.jpg আর Preview1.jpg।']
  if (id === 'no-template') return ['ফোল্ডারে .ait বা .indt ফাইলটা রাখুন, কোনো সাব ফোল্ডারের ভেতরে না।', 'তারপর আবার চেক করুন।']
  if (id === 'many-templates') return ['প্রতিটা টেমপ্লেটের জন্য আলাদা ফোল্ডার বানান।', 'প্রতি ফোল্ডারে ১টা টেমপ্লেট, Thumbnail.jpg আর Preview1.jpg রাখুন।']
  if (id === 'ext') return [by(['Illustrator এ ফাইলটা খুলুন।'], ['InDesign এ ফাইলটা খুলুন।'], ['যে অ্যাপে বানানো, সেখানে ফাইলটা খুলুন।'])[0], SAVE[app]]
  if (id === 'big') return by(['বড় ছবিগুলো দরকারি সাইজে ছোট করুন (Object > Rasterize বা Photoshop এ)।', `ছবির রেজল্যুশন ${ppi} ppi এর বেশি দরকার নেই।`, SAVE.ai], [`বড় ছবিগুলো Photoshop এ দরকারি সাইজে ${ppi} ppi করে আবার বসান।`, 'File > Save As দিয়ে নতুন করে সেভ করুন, এতে ফাইল ছোট হয়।'], ['বড় ছবিগুলো ছোট করে আবার সেভ করুন।'])
  if (id === 'app') return ['ফাইলটা ঠিক অ্যাপে খুলে আবার সেভ করুন, শুধু নাম বদলালে হবে না।']
  if (id === 'read' || id === 'unread') return ['ফাইলটা অ্যাপে খুলে দেখুন নষ্ট হয়েছে কি না।', 'নতুন করে সেভ করে আবার চেক করুন।']
  if (id === 'no-pdf-content') return ['Illustrator এ ফাইলটা খুলুন, File > Save As এ যান।', 'ধরন দিন Illustrator Template (.ait)।', 'পরের বক্সে “Create PDF Compatible File” এ টিক দিন, তারপর OK।', 'আবার চেক করুন।']
  if (is(/^name-brand-/)) return ['ফাইল, ZIP বা ফোল্ডারের নাম থেকে ব্র্যান্ডের নামটা বাদ দিন।', 'যেমন “Instagram Post” এর জায়গায় “Social Media Post”।']

  // ---------- Color ----------
  if (id === 'colormode' || id === 'colormode-unknown') return by([`File > Document Color Mode > ${mode} Color বেছে নিন।`, 'রং বদলে গেলে একবার দেখে ঠিক করুন।', SAVE.ai], [`Edit > Transparency Blend Space > Document ${mode} দিন।`, `Swatches প্যানেলে প্রতিটা রঙে ডাবল ক্লিক করে Color Mode: ${mode} করুন।`, SAVE.id])
  if (is(/^img-(rgb|cmyk|spot)$/)) return by([`আগে দেখুন File > Document Color Mode এ ${mode} আছে।`, `ছবিগুলো সিলেক্ট করে Edit > Edit Colors > Convert to ${mode} দিন।`, 'কাজ না হলে ছবিটা Photoshop এ খুলে Image > Mode থেকে বদলে আবার বসান।', SAVE.ai], [`ছবিটা Photoshop এ খুলে Image > Mode > ${mode} Color করে সেভ করুন।`, 'InDesign এর Links প্যানেলে Relink দিয়ে নতুন ছবিটা বসান, তারপর Embed Link দিন।', SAVE.id])
  if (id === 'spot' || id === 'spot-art') return by(['Swatches প্যানেলে রংটায় ডাবল ক্লিক করুন।', `Color Type: Process Color, আর Color Mode: ${mode} দিন, তারপর OK।`, 'ব্যবহার না হলে মুছে দিন: প্যানেলের মেনু > Select All Unused, তারপর Delete।', SAVE.ai], ['Swatches প্যানেলে রংটায় ডাবল ক্লিক করুন।', `Color Type: Process, আর Color Mode: ${mode} দিন, তারপর OK।`, 'ব্যবহার না হলে মুছে দিন: প্যানেলের মেনু > Select All Unused, তারপর Delete।', SAVE.id])
  if (id === 'swatch-mode') return by(['Swatches প্যানেলের মেনু > Select All Unused, তারপর Delete।', `যেগুলো থাকল, ডাবল ক্লিক করে Color Mode: ${mode} করুন।`, SAVE.ai], ['Swatches প্যানেলের মেনু > Select All Unused, তারপর Delete।', `যেগুলো থাকল, ডাবল ক্লিক করে Color Mode: ${mode} করুন।`, SAVE.id])

  // ---------- Images and layers ----------
  if (is(/^(img-ppi|ai-ppi)-/)) return by(['ছবিটা সিলেক্ট করুন, উপরের Control বারে PPI দেখা যাবে।', `একই ছবির বড় সাইজ বসান (Links প্যানেল > Relink), অথবা ছবিটা ছোট করুন যতক্ষণ না ${ppi} ppi হয়।`, 'ছোট ছবি টেনে বড় করলে হবে না, আসল বড় ছবি লাগবে।', SAVE.ai], ['Links প্যানেলে ছবিটায় ক্লিক করুন, নিচে Effective PPI দেখুন।', `বড় সাইজের ছবি দিয়ে Relink করুন, অথবা ফ্রেমে ছোট করে বসান যতক্ষণ না ${ppi} হয়।`, 'তারপর Embed Link দিয়ে সেভ করুন।'])
  if (id === 'docppi' || id === 'docppi-high') return [`ফাইলের রেজল্যুশন ${ppi} ppi করুন।`]
  if (is(/^(hidden-img|hidden-layers)/)) return by(['Layers প্যানেল খুলুন (F7)। যে লেয়ারের পাশে চোখ নেই, সেটা বন্ধ করা।', 'দরকার না হলে লেয়ারটা মুছে দিন। দরকার হলে চোখের ঘরে ক্লিক করে চালু করুন।', 'Object > Show All দিয়ে লুকানো জিনিসও বের করে দেখুন।', SAVE.ai], ['Layers প্যানেল খুলুন (F7)। যে লেয়ারের পাশে চোখ নেই, সেটা বন্ধ করা।', 'দরকার না হলে মুছে দিন, দরকার হলে চালু করুন।', 'Object > Show All on Spread দিয়ে লুকানো জিনিসও দেখুন।', SAVE.id])
  if (is(/^outside-img-/) || id === 'outside') return by(['View > Fit All in Window দিন, আর্টবোর্ডের বাইরের সব দেখা যাবে।', 'পুরো বাইরে থাকলে মুছে দিন।', 'কিছুটা বাইরে থাকলে ছবিটা সিলেক্ট করে Object > Crop Image দিয়ে আর্টবোর্ডের ভেতরে আনুন। Mask করলেও আসল ছবি বাইরে থাকা যাবে না।', SAVE.ai], ['View > Fit Spread in Window দিন, পেজের বাইরের সব দেখা যাবে।', 'পুরো বাইরে থাকলে মুছে দিন।', 'কিছুটা বাইরে থাকলে ছবিটা Photoshop এ কেটে আবার বসান, যেন পেজের ভেতরে থাকে।', SAVE.id])
  if (id === 'unused-img') return by(['Layers প্যানেলে বন্ধ লেয়ার আছে কি না দেখুন।', 'View > Fit All in Window দিয়ে আর্টবোর্ডের বাইরে ছবি আছে কি না দেখুন।', 'Symbols, Brushes আর Graphic Styles প্যানেলে Select All Unused দিয়ে মুছে দিন।', SAVE.ai], ['বন্ধ লেয়ার আর পেজের বাইরের ছবি মুছে দিন।', SAVE.id])
  if (id === 'links') return by(['Window > Links খুলুন।', 'সব ছবি সিলেক্ট করুন (প্রথমটায় ক্লিক, Shift চেপে শেষটায় ক্লিক)।', 'প্যানেলের মেনু > Embed Image(s) দিন।', SAVE.ai], ['Window > Links খুলুন।', 'সব ছবি সিলেক্ট করুন (প্রথমটায় ক্লিক, Shift চেপে শেষটায় ক্লিক)।', 'প্যানেলের মেনু > Embed Link দিন।', SAVE.id])
  if (is(/^nested-/)) return ['Smart Object এর ভেতরের Smart Object টা Rasterize করুন বা বাইরে আনুন।']
  if (id === 'pages') return ['বেশি মিল আছে এমন পেজ বাদ দিয়ে প্রায় ২০ পেজে রাখুন।']
  if (id === 'sizes') return by(['Artboard Tool (Shift+O) নিন।', 'উপরের Preset থেকে A4, Letter বা চেনা স্ক্রিন সাইজ বেছে নিন।', 'ইচ্ছা করে এই সাইজ দিলে কিছু করতে হবে না, এটা শুধু সতর্কতা।'], ['File > Document Setup এ Page Size থেকে A4 বা Letter বেছে নিন।', 'ইচ্ছা করে এই সাইজ দিলে কিছু করতে হবে না, এটা শুধু সতর্কতা।'], ['ইচ্ছা করে এই সাইজ দিলে কিছু করতে হবে না, এটা শুধু সতর্কতা।'])

  // ---------- Fonts ----------
  if (is(/^font-missing-/)) return ['fonts.adobe.com এ ফন্টটা খুঁজুন, পেলে Add family দিন।', 'না পেলে Type > Find/Replace Font থেকে একটা Adobe Font দিয়ে বদলে দিন, Change All।', 'গোলাপি রঙের লেখা আর নেই দেখে সেভ করুন।']
  if (is(/^font-/)) return [`${by(['Type > Find/Replace Font খুলুন (পুরোনো ভার্সনে Find Font)।'], ['Type > Find/Replace Font খুলুন (পুরোনো ভার্সনে Find Font)।'], ['ফন্টটা যেখানে আছে খুঁজে বের করুন।'])[0]}`, 'তালিকা থেকে এই ফন্টটা বেছে নিন।', /^Variable/.test(issue.title) ? 'একই ফ্যামিলির সাধারণ স্টাইল (Regular, Bold) দিয়ে Change All দিন, Variable টা না।' : 'fonts.adobe.com এর কোনো ফন্ট দিয়ে Change All দিন। সিস্টেম ফন্টের মধ্যে শুধু Arial চলে।', SAVE[app]]

  // ---------- Text ----------
  if (is(/^spell-/)) return ['নম্বরে ক্লিক করে ডিজাইনে শব্দটা কোথায় দেখুন।', ...by(['Edit > Spelling > Check Spelling দিয়ে ঠিক করুন।'], ['Edit > Spelling > Check Spelling দিয়ে ঠিক করুন।'], ['বানানটা ঠিক করুন।']), 'শব্দটা আসলে ঠিক হলে অ্যাডমিনকে বলুন, তালিকায় যোগ করে দেবে।']
  if (is(/^brand-/)) return [...find, 'নামটা খুঁজে সাধারণ শব্দ দিয়ে বদলান, যেমন “Your Brand”।', 'লেখায় না পেলে Layers প্যানেলে লেয়ারের নাম দেখুন, সেখানেও থাকা যাবে না।', SAVE[app]]
  if (is(/^tm-/)) return [...find, '™ বা ® চিহ্নটা খুঁজে মুছে দিন।', SAVE[app]]
  if (is(/^year-/)) return [...find, 'সালটা খুঁজে 20XX দিয়ে বদলান, Replace All।', SAVE[app]]
  if (is(/^doc-logo-/)) return ['লাল বক্সের জায়গাটা দেখুন, আসল কোনো কোম্পানির লোগো, চরিত্র বা চিহ্ন কি না।', 'আসল হলে সরিয়ে নিজের বানানো সাধারণ লোগো বা “Your Logo” বসান।', 'নিজের বানানো হলে কিছু করতে হবে না।']

  // ---------- Similar and metadata ----------
  if (id === 'similar') return ['আগের ডিজাইনটা পাশে রেখে মিলিয়ে দেখুন।', 'শুধু রং বদলালে হবে না। লেআউট, ছবি আর লেখার সাজ আলাদা করুন।']
  if (id === 'cat') return ['উপরে Print বা Digital আর Category ঠিক করে বাছুন।']
  if (id === 'csv-row' || id === 'csv-file') return ['CSV এর Filename ঘরে ZIP এর হুবহু নাম লিখুন, .zip সহ।']
  if (is(/^csv-title/)) return ['Title সর্বোচ্চ ৭০ অক্ষর, প্রতিটা বড় শব্দের প্রথম অক্ষর বড় হাতের।', 'কমা বা বিশেষ চিহ্ন দেবেন না, শেষে ধরন লিখুন: Template, Flyer, Brochure।']
  if (is(/^csv-kw/)) return ['৫ থেকে ৪৯টা keyword দিন, কমা দিয়ে আলাদা করে। একই শব্দ দুইবার না।']
  if (is(/^csv-/)) return ['CSV এর এই ঘরটা ঠিক করুন, তারপর “CSV UTF-8” হিসেবে সেভ করে আবার দিন।']
  return []
}
