import type { Metadata } from "next";
import localFont from "next/font/local";
import { AmbientLayer } from "@/components/AmbientLayer";
import { ThemeProvider } from "@/components/ThemeProvider";
import { THEMES } from "@/lib/themes";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://dnd.tavernvault.co.uk"),
  title: "Tavern Vault",
  description: "Your sheet, your party's map, and the dice. One table.",
  openGraph: {
    siteName: "Tavern Vault",
    type: "website",
    title: "Tavern Vault",
    description: "Your sheet, your party's map, and the dice. One table.",
  },
  twitter: { card: "summary_large_image" },
};

// Atkinson Hyperlegible was drawn so 1/l/I and 6/8/0 never get confused, which matters
// when you read hit points across a dim table. Grenze is for names only: characters,
// sessions, and page titles.
const sans = localFont({
  src: [
    { path: "./fonts/AtkinsonNext-latin-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/AtkinsonNext-latin-400-italic.woff2", weight: "400", style: "italic" },
    { path: "./fonts/AtkinsonNext-latin-600.woff2", weight: "600", style: "normal" },
    { path: "./fonts/AtkinsonNext-latin-700.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-sans",
  display: "swap",
});

const display = localFont({
  src: [
    { path: "./fonts/Grenze-latin-500.woff2", weight: "500", style: "normal" },
    { path: "./fonts/Grenze-latin-600.woff2", weight: "600", style: "normal" },
  ],
  variable: "--font-grenze",
  display: "swap",
});

const mono = localFont({
  src: [
    { path: "./fonts/AtkinsonMono-latin-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/AtkinsonMono-latin-600.woff2", weight: "600", style: "normal" },
  ],
  variable: "--font-mono",
  display: "swap",
});

const THEME_IDS = THEMES.map((t) => t.id).filter(Boolean);

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" className={`${sans.variable} ${display.variable} ${mono.variable}`}>
      <head>
        <script
          dangerouslySetInnerHTML={{
            // Applied before paint so a saved theme never flashes the default. Ids come from lib/themes.
            __html: `(function(){try{var t=localStorage.getItem('theme');if(${JSON.stringify(THEME_IDS)}.indexOf(t)>-1)document.documentElement.setAttribute('data-theme',t);else localStorage.removeItem('theme');}catch(e){}})();`,
          }}
        />
      </head>
      <body>
        <ThemeProvider>
          <AmbientLayer />
          <div className="page-shell">{children}</div>
        </ThemeProvider>
      </body>
    </html>
  );
}
