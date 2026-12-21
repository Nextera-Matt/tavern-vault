import type { Metadata } from "next";
import { MarketingPage } from "@/components/MarketingPage";

// Written for search results: what it is, who it's for, and the words people actually type.
const TITLE = "Tavern Vault: play D&D 5e online with your group";
const DESCRIPTION =
  "Play D&D 5e online with your group: character sheets, a live battle map with fog, initiative, dice and voice in one browser tab. Use ours or self-host it.";

// The image is built from app/opengraph-image.png and served from the apex too.
const IMAGE = "https://tavernvault.co.uk/opengraph-image.png";
const SITE = "https://tavernvault.co.uk/";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: SITE },
  openGraph: {
    siteName: "Tavern Vault",
    type: "website",
    locale: "en_GB",
    url: SITE,
    title: TITLE,
    description: DESCRIPTION,
    images: [{ url: IMAGE, width: 1200, height: 630, alt: "Tavern Vault: your sheet, your party's map, and the dice." }],
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: [IMAGE] },
};

// Structured data so search engines know this is a web app you play in, not an article about one.
const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${SITE}#website`,
      url: SITE,
      name: "Tavern Vault",
      inLanguage: "en-GB",
    },
    {
      "@type": "WebApplication",
      "@id": `${SITE}#app`,
      name: "Tavern Vault",
      url: SITE,
      image: IMAGE,
      description: DESCRIPTION,
      applicationCategory: "GameApplication",
      applicationSubCategory: "Virtual tabletop",
      operatingSystem: "Any (runs in a web browser)",
      browserRequirements: "A modern web browser. Voice and video need a microphone or camera.",
      inLanguage: "en-GB",
      featureList: [
        "5e character sheets with step-by-step creation and levelling",
        "Live party hit points, conditions and dice log",
        "Shared square-grid battle map with tokens and fog of war",
        "Initiative tracker",
        "Voice and video calls in the same tab",
        "SRD 5.2.1 rules compendium",
        "Roll20 2024 sheet import",
        "Self-hostable on your own server",
      ],
      license: "https://www.gnu.org/licenses/agpl-3.0.html",
      sameAs: ["https://github.com/Nextera-Matt/tavern-vault"],
    },
  ],
};

export default function SitePage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      <MarketingPage />
    </>
  );
}
