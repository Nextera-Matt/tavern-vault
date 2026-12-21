// Downloads Tabletop Audio ambiences listed in the music manifest.
// Files stay out of Git. Existing files are left alone.
const fs = require('fs');
const path = require('path');
const https = require('https');

const ROOT = path.join(__dirname, '..');
const MANIFEST_CANDIDATES = [
  path.join(ROOT, 'web', 'public', 'music', 'manifest.json'),
  path.join(ROOT, 'web', 'out', 'music', 'manifest.json'),
  path.join(ROOT, 'public', 'music', 'manifest.json'),
];
const DEST = process.env.MUSIC_DIR || path.join(ROOT, 'data', 'music', 'tabletop');
const FILE_RE = /^[a-z0-9-]+\.mp3$/;
const URL_RE = /^https:\/\/sounds\.tabletopaudio\.com\/[A-Za-z0-9_%.!'()-]+\.mp3$/;

function readManifest() {
  const manifestPath = MANIFEST_CANDIDATES.find((candidate) => fs.existsSync(candidate));
  if (!manifestPath) throw new Error('Music manifest was not found.');
  const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (!raw || !Array.isArray(raw.tracks)) throw new Error('Music manifest is missing tracks.');
  return raw.tracks;
}

function download(url, dest) {
  return new Promise((resolve, reject) => {
    const request = https.get(url, {
      headers: {
        'User-Agent': 'CharacterVault/1.0 (tabletop music fetch)',
        Referer: 'https://tabletopaudio.com/',
      },
    }, (res) => {
      if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        reject(new Error(`Unexpected redirect for ${url}`));
        return;
      }
      if (res.statusCode !== 200) {
        res.resume();
        reject(new Error(`Download failed for ${url} with ${res.statusCode}`));
        return;
      }
      const tmp = `${dest}.part`;
      const out = fs.createWriteStream(tmp);
      res.pipe(out);
      out.on('finish', () => {
        out.close(() => {
          fs.renameSync(tmp, dest);
          resolve();
        });
      });
      out.on('error', (err) => {
        fs.rmSync(tmp, { force: true });
        reject(err);
      });
    });
    request.on('error', reject);
  });
}

async function main() {
  const tracks = readManifest();
  fs.mkdirSync(DEST, { recursive: true });
  let fetched = 0;
  let skipped = 0;
  for (const track of tracks) {
    if (!track || typeof track.file !== 'string' || !FILE_RE.test(track.file)) {
      throw new Error('Manifest track file names must be lowercase mp3 names.');
    }
    if (typeof track.downloadUrl !== 'string' || !URL_RE.test(track.downloadUrl)) {
      throw new Error(`Manifest download URL is not a Tabletop Audio file: ${track.id || track.file}`);
    }
    const dest = path.join(DEST, track.file);
    if (fs.existsSync(dest) && fs.statSync(dest).size > 0) {
      skipped += 1;
      continue;
    }
    console.log(`Fetching ${track.title || track.file}`);
    await download(track.downloadUrl, dest);
    fetched += 1;
  }
  console.log(`Tabletop Audio files ready in ${DEST}. fetched=${fetched} skipped=${skipped}`);
}

main().catch((err) => {
  console.error('Could not fetch Tabletop Audio files', { message: err instanceof Error ? err.message : String(err) });
  process.exit(1);
});
