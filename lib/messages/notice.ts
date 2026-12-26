// The Messages launch notice, in Bangla (card C, the small centred card the owner picked on Dec 26): the popup on the site
// (components/MessagesNotice.tsx, shown by UpdatePopup) and the email to every account (lib/messages/announce.ts).
export const ANNOUNCE = {
  id: '2026-12-messages-launch',
  // The popup shows on the site (owner said go live, Dec 26).
  live: true as boolean,
  // The email stays off until the owner has checked everything and says to send it.
  mail: false as boolean,
  title: 'ALPHA 12 এসে গেছে',
  sub: 'নতুন এনক্রিপ্টেড মেসেঞ্জার',
  // the coloured side strip: "২ GB পর্যন্ত ফাইল"
  gb: '২', gbUnit: 'GB', gbText: 'পর্যন্ত ফাইল',
  points: ['অ্যাডমিনও চ্যাট দেখতে পারবেন না', 'সবাই আগে থেকেই ফ্রেন্ড', 'এক-এক আর গ্রুপ চ্যাট, ইমোজি'],
  linkText: 'ALPHA 12 খুলুন',
  later: 'পরে দেখব',
}
