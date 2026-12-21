import type { Metadata } from "next";

// The page itself is a client component, so its title and canonical live here.
export const metadata: Metadata = {
  title: { absolute: "Credits and licences – Tavern Vault" },
  description: "Where Tavern Vault's rules text, music and fonts come from, and the licences they are used under.",
  alternates: { canonical: "https://tavernvault.co.uk/legal/" },
};

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return children;
}
