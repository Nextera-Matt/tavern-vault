import type { Metadata } from "next";
import { SiteArticle } from "@/components/SiteArticle";

const URL = "https://tavernvault.co.uk/roll20-import/";
const TITLE = "Import a Roll20 D&D 2024 character sheet into Tavern Vault";
const DESCRIPTION =
  "Bring your Roll20 D&D 2024 character to Tavern Vault: print the sheet to PDF, import it from your session, and check what came across. The PDF is read in your browser.";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: URL },
  openGraph: {
    siteName: "Tavern Vault",
    type: "article",
    locale: "en_GB",
    url: URL,
    title: TITLE,
    description: DESCRIPTION,
    images: [{ url: "https://tavernvault.co.uk/opengraph-image.png", width: 1200, height: 630 }],
  },
};

export default function Roll20ImportPage() {
  return (
    <SiteArticle>
      <h1 className="display-name">Bring your Roll20 character</h1>
      <p className="site-lead">
        Moving your game off Roll20? Tavern Vault reads the PDF of Roll20&apos;s D&amp;D 2024 character sheet and turns it
        into a sheet at your new table. The file is read in your browser; only the finished sheet is sent.
      </p>

      <h2 className="display-name">1. Print your sheet to PDF on Roll20</h2>
      <p>
        Open your character on Roll20&apos;s D&amp;D 2024 sheet, in the tabletop or in Roll20 Characters, and use its
        print button to save the sheet as a PDF.
      </p>
      <p>
        It has to be the <strong>2024</strong> sheet. Roll20&apos;s older 2014 sheet, D&amp;D Beyond exports, scans and
        homebrew layouts are laid out differently and won&apos;t import cleanly.
      </p>

      <h2 className="display-name">2. Import it from your session</h2>
      <ol>
        <li>Open the session you&apos;re playing in. Imported characters belong to a session, like any other.</li>
        <li>
          Choose <strong>Import from PDF</strong>, and drop the file in or pick it.
        </li>
        <li>Check what was found, read any warnings, and create the character. It opens on its new sheet.</li>
      </ol>
      <p>
        Not at a table yet? On the hosted copy you need an account first: email{" "}
        <a href="mailto:innkeeper@tavernvault.co.uk">innkeeper@tavernvault.co.uk</a> for the signup code, then join your
        GM&apos;s session with its invite code. Or <a href="/self-hosting/">host your own</a>.
      </p>

      <h2 className="display-name">What comes across</h2>
      <ul>
        <li>Name, class, species, level, armour class and hit points</li>
        <li>Ability scores, saving throws and skills</li>
        <li>Initiative and speed</li>
        <li>Features and traits</li>
        <li>Languages</li>
        <li>Your equipment list</li>
        <li>Gold</li>
        <li>Backstory</li>
      </ul>

      <h2 className="display-name">What to add by hand</h2>
      <ul>
        <li>
          <strong>Spells.</strong> Spellcasting isn&apos;t imported yet. If the PDF lists spells, the importer says so, and
          you add cantrips and prepared spells on the sheet.
        </li>
        <li>
          <strong>The detailed possessions table</strong> (arrows, rope, rations and the like).
        </li>
        <li>
          <strong>Copper, silver, electrum and platinum.</strong> The sheet tracks gold; the importer tells you the other
          amounts so you can note them.
        </li>
      </ul>
      <p>
        Whenever the importer isn&apos;t sure of something, such as armour class, it says so before you create the
        character, so you know what to check.
      </p>

      <h2 className="display-name">Once it&apos;s in</h2>
      <p>
        Your character is yours: the party can read the sheet, and only you can change it. Edits save as you go, older
        versions can be restored, and you level up one step at a time with the SRD 5.2.1 rules.
      </p>
      <div className="site-article-actions">
        <a className="btn btn-primary site-cta" href="/">
          See what&apos;s on the table
        </a>
      </div>
    </SiteArticle>
  );
}
