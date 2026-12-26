// The Messages launch notice, in Bangla (design 1, chosen by the owner on Dec 26): the popup on the site
// (components/MessagesNotice.tsx, shown by UpdatePopup) and the email to every account (lib/messages/announce.ts).
export const ANNOUNCE = {
  id: '2026-12-messages-launch',
  // The popup shows on the site (owner said go live, Dec 26).
  live: true as boolean,
  // The email stays off until the owner has checked everything and says to send it.
  mail: false as boolean,
  badge: 'নতুন ফিচার',
  title: 'ALPHA 12 এসে গেছে',
  intro: 'আমাদের নতুন মেসেঞ্জার। সাইটের যেকোনো ইউজারের সাথে সরাসরি চ্যাট, Messenger বা WhatsApp-এর মতো।',
  hero: { title: 'একবারে ২ GB পর্যন্ত ফাইল', text: 'দ্রুত আপলোড আর ডাউনলোড, পুরোপুরি এনক্রিপ্টেড' },
  tiles: [
    { icon: 'shield', color: '#16a36a', title: 'অ্যাডমিনও চ্যাট দেখতে পারবেন না', text: 'এমনভাবেই বানানো হয়েছে' },
    { icon: 'lock', color: '#6366f1', title: 'পুরোপুরি এনক্রিপ্টেড', text: 'মেসেজ আর ফাইল, দুটোই' },
    { icon: 'users', color: '#ec4899', title: 'সবাই আগে থেকেই ফ্রেন্ড', text: 'চাইলে আনফ্রেন্ড বা ব্লক' },
    { icon: 'chat', color: '#0ea5e9', title: 'এক-এক আর গ্রুপ চ্যাট', text: 'যত খুশি গ্রুপ খুলুন' },
    { icon: 'smile', color: '#f59e0b', title: 'ইমোজি আর রিঅ্যাকশন', text: 'মেসেজ কখনো মুছে যায় না' },
  ],
  pin: 'ফিঙ্গারপ্রিন্ট, ফেস বা Windows Hello দিয়েই চ্যাট খুলবে, চাইলে ৪ সংখ্যার কী-ও রাখতে পারবেন। লগআউট করলে বা PC বন্ধ করলেও মেসেজ থেকে যাবে।',
  linkText: 'ALPHA 12 খুলুন',
  later: 'পরে দেখব',
}
