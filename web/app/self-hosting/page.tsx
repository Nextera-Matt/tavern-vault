import type { Metadata } from "next";
import { SiteArticle } from "@/components/SiteArticle";

const URL = "https://tavernvault.co.uk/self-hosting/";
const TITLE = "Self-host Tavern Vault: a D&D virtual tabletop on your own server";
const DESCRIPTION =
  "Run Tavern Vault, a free and open-source D&D 5e virtual tabletop, on a laptop or your own server: Node, one SQLite file, and optional voice relay.";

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

const REPO = "https://github.com/Nextera-Matt/tavern-vault";

export default function SelfHostingPage() {
  return (
    <SiteArticle>
      <h1 className="display-name">Host your own table</h1>
      <p className="site-lead">
        Tavern Vault is free and open source under the AGPL-3.0. The software that runs this site runs on a laptop for
        one night, or on a small server for a long campaign. Your players, your data, your signup code.
      </p>
      <div className="site-article-actions">
        <a className="btn btn-primary site-cta" href={REPO} rel="noreferrer">
          Get the code on GitHub
        </a>
      </div>

      <h2 className="display-name">What you need</h2>
      <ul>
        <li>
          <strong>Node.js 22 or newer.</strong> One Node process serves the pages, the API and the live table.
        </li>
        <li>
          <strong>A signup code and a session secret,</strong> set in <code>.env</code>. The signup code is what your
          players type to make an account.
        </li>
        <li>
          <strong>No database server.</strong> Everything lives in one SQLite file, <code>data.sqlite</code>.
        </li>
        <li>
          <strong>coturn, only for calls on a live server.</strong> On a laptop, calls use a public STUN server instead.
        </li>
        <li>
          <strong>Redis, only if you run a second Node process.</strong> One table on one server doesn&apos;t need it.
        </li>
      </ul>

      <h2 className="display-name">Try it on your laptop</h2>
      <pre>
        <code>{`git clone ${REPO}.git
cd tavern-vault
npm install
cp .env.example .env`}</code>
      </pre>
      <p>
        In <code>.env</code>, set <code>SIGNUP_CODE</code> to anything you like, and set <code>SESSION_SECRET</code> to
        a random value. This prints one:
      </p>
      <pre>
        <code>{`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`}</code>
      </pre>
      <p>Build the pages and start the server:</p>
      <pre>
        <code>{`cd web && npm install
cd .. && npm run build:web
npm start`}</code>
      </pre>
      <p>
        Open <code>http://localhost:3000</code>, sign up with your signup code, and start a session from your vault. The
        session gives you an invite code to send your players. Leave <code>NODE_ENV</code> unset on a laptop.
      </p>

      <h2 className="display-name">Put it on a server</h2>
      <h3>Install it</h3>
      <p>
        Copy the code to the server (for example <code>/opt/dnd-app</code>), then install and configure it:
      </p>
      <pre>
        <code>{`cd /opt/dnd-app
npm install --omit=dev
cp .env.example .env
nano .env   # SIGNUP_CODE, SESSION_SECRET, NODE_ENV=production`}</code>
      </pre>
      <p>
        <code>NODE_ENV=production</code> turns on secure cookies and keeps error details away from browsers.{" "}
        <code>MAX_CHARACTERS_PER_SESSION</code> changes how many characters each player can keep per session; the default
        is six. The app listens on <code>PORT</code>, 3000 unless you change it.
      </p>

      <h3>Run it as a service</h3>
      <p>
        The repository includes a systemd unit. Set <code>User=</code> in <code>dnd-app.service</code> to the account
        that should own the process; it needs to be able to create <code>data.sqlite</code>.
      </p>
      <pre>
        <code>{`sudo cp dnd-app.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now dnd-app`}</code>
      </pre>

      <h3>Put nginx and HTTPS in front</h3>
      <p>
        <code>nginx-dnd.conf.example</code> is a ready nginx site for a subdomain. Copy it, change the domain, and let
        Certbot add the certificate:
      </p>
      <pre>
        <code>{`sudo cp nginx-dnd.conf.example /etc/nginx/conf.d/yourdomain.conf
# until Certbot has a certificate, comment out the 443 and cert lines
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d table.yourdomain.example`}</code>
      </pre>
      <p>
        Uploaded maps and tokens are only sent to people in the session, and GM-layer files only to the GM. With that
        nginx config, set <code>MEDIA_ACCEL=1</code> so nginx sends the files after the app has checked. Never serve{" "}
        <code>data/uploads</code> as a public folder.
      </p>

      <h3>Voice and video</h3>
      <p>
        Calls connect players directly where they can, and relay through coturn where they can&apos;t. Run coturn on the
        same server as the app, and keep that server near your players: a relay on another continent makes a laggy call.
      </p>
      <pre>
        <code>{`sudo apt install coturn
# set static-auth-secret and external-ip in coturn.conf.example, then:
sudo cp coturn.conf.example /etc/turnserver.conf
sudo systemctl enable --now coturn`}</code>
      </pre>
      <p>
        In <code>.env</code>, set <code>TURN_SECRET</code> to the same <code>static-auth-secret</code> and{" "}
        <code>TURN_HOST</code> to the server&apos;s hostname or address. Open UDP 3478 and UDP 49160–49200 on the
        firewall, then restart the app.
      </p>

      <h3>Back it up</h3>
      <p>
        <code>data.sqlite</code> is the whole database. <code>scripts/backup.js</code> takes a copy that&apos;s safe to
        make while the app is running, and keeps 14 days. Schedule it nightly with cron; the repository&apos;s{" "}
        <code>scripts/backup-cron-setup.md</code> has the line to add.
      </p>

      <h3>Running more than one process</h3>
      <p>
        One process is the default and the right choice for one table. To run a second Node process on the same machine,
        set <code>REDIS_URL</code> in both processes&apos; <code>.env</code>. Live table updates and call rooms then go
        through Redis instead of memory.
      </p>

      <h2 className="display-name">Help and changes</h2>
      <p>
        The full setup notes, the admin recipes for one-off database jobs, and the test suite are all in the{" "}
        <a href={REPO} rel="noreferrer">
          repository
        </a>
        . Bugs go to <a href="mailto:questboard@tavernvault.co.uk">questboard@tavernvault.co.uk</a> or a GitHub issue,
        code and contributions to <a href="mailto:forge@tavernvault.co.uk">forge@tavernvault.co.uk</a>, and security
        problems privately to <a href="mailto:warden@tavernvault.co.uk">warden@tavernvault.co.uk</a>.
      </p>
      <p>
        Tavern Vault is licensed under the{" "}
        <a href={`${REPO}/blob/main/LICENSE`} rel="noreferrer">
          GNU Affero General Public License v3.0
        </a>
        . If you run a changed copy for other people, offer them the source of your changes. The rules text and music
        keep their own licences; see <a href="/legal/">Credits and licences</a>.
      </p>
    </SiteArticle>
  );
}
