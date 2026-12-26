// The Messages announcement, in Bangla: the popup on the site (components/UpdatePopup.tsx) and the email to every
// account (lib/messages/announce.ts) both use this text.
export const ANNOUNCE = {
  id: '2026-12-messages-launch',
  // Off until the owner approves the design: then the popup shows on the site and the email can be sent.
  live: false as boolean,
  title: 'নতুন: BAPPI Messages, পুরোপুরি এনক্রিপ্টেড চ্যাট',
  intro: 'এখন BAPPI-তেই সাইটের যেকোনো ইউজারের সাথে সরাসরি চ্যাট করতে পারবেন, ঠিক Messenger বা WhatsApp-এর মতো।',
  points: [
    'এক-এক চ্যাট আর গ্রুপ চ্যাট, সাথে ইমোজি, রিঅ্যাকশন আর ২৫ MB পর্যন্ত ফাইল পাঠানোর সুবিধা।',
    'সাইটের সব ইউজার শুরু থেকেই আপনার ফ্রেন্ড লিস্টে আছেন। চাইলে যে কাউকে আনফ্রেন্ড বা ব্লক করতে পারবেন।',
    'প্রতিটি মেসেজ আর ফাইল আপনার ব্রাউজারেই এনক্রিপ্ট হয়। শুধু চ্যাটে যারা আছেন, তারাই পড়তে পারবেন।',
    'এমনভাবেই বানানো হয়েছে যে অ্যাডমিনও কারো চ্যাট হিস্টোরি দেখতে পারবেন না। কোনো মেসেজ মুছে যায় না।',
    'শুরুতে একটা Chat PIN সেট করবেন। এটা ভুলে গেলে আর সব ডিভাইস হারালে পুরনো মেসেজ কেউ ফেরত আনতে পারবে না।',
  ],
  linkText: 'Messages খুলুন',
}
