import { Analytics } from "@vercel/analytics/next";
import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Figtree } from "next/font/google";
import "./globals.css";
import "./extra.css";
import "./brand.css";
import "./platform.css";
import "./polish.css";
import { getSite } from "@/lib/site";
import GlobalNav from "@/components/GlobalNav";
import CommandPalette from "@/components/CommandPalette";

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-bricolage",
  display: "swap",
});
const figtree = Figtree({
  subsets: ["latin"],
  variable: "--font-figtree",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const site = await getSite();
  return {
    title: {
      default: `BAPPI.ONLINE | ${site.siteName}`,
      template: "%s | BAPPI.ONLINE",
    },
    description:
      "Your all-in-one digital workspace: team work hours, image tools and more.",
    icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml" }] },
  };
}

export const viewport: Viewport = {
  colorScheme: "dark",
  themeColor: "#1e1f22",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${bricolage.variable} ${figtree.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{if(localStorage.getItem('jb-theme')==='light')document.documentElement.dataset.theme='light'}catch(e){}",
          }}
        />
        {/* Google AdSense (site verification and ads) */}
        <script
          async
          src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-4909809298660485"
          crossOrigin="anonymous"
        />
      </head>
      <body className="antialiased">
        <GlobalNav />
        <CommandPalette />
        {children}
        {process.env.NODE_ENV === "production" && <Analytics />}
      </body>
    </html>
  );
}
