/**
 * Hält die App auf dem Gerät vor, damit sie ohne Internet startet. `vite.config.ts` setzt beim Bauen
 * Fassung, Dateiliste und Hauptdatei ein und legt das Ergebnis als `sw.js` neben `index.html`.
 */
const FASSUNG = '6288226e7f9e';
const DATEIEN = ["assets/cello-BBWfIEwb.mp3","assets/chor-Cx5CucbU.mp3","assets/dist-CxbayDaX.js","assets/fagott-BbscG1_Q.mp3","assets/index-BLHnpunx.js","assets/index-yg6C-aHL.css","assets/klavier-BRhlo6Bh.mp3","assets/libre-franklin-latin-wght-normal-CLTz0ja0.woff2","assets/oboe-BKvSYmKA.mp3","assets/old-standard-tt-latin-400-italic-CCwC87fu.woff2","assets/old-standard-tt-latin-400-normal-CksAFory.woff2","assets/old-standard-tt-latin-700-normal-DLkH_MDP.woff2","assets/violine-Be3mVUsJ.mp3","klaenge-lizenz.txt","manifest.webmanifest","symbol-192.png","symbol-512.png","symbol-apple-180.png","symbol-maskierbar-512.png","symbol.svg"];
const HAUPTDATEI = 'assets/index-BLHnpunx.js';

/** Andere Seiten derselben Adresse und die geladenen Lieder haben eigene Ablagen, die hier niemand anfasst. */
const VORSILBE = 'stay-in-tune-app-';
const ABLAGE = VORSILBE + FASSUNG;
const START = self.registration.scope;
/** So lange wartet der Start bei schlechtem Empfang auf eine neuere Fassung. */
const FRIST = 3000;

async function vorhalten() {
  // Kurz nach dem Veröffentlichen kann der Hoster noch die alte Startseite liefern. Sie passt nicht zu dieser Liste.
  const start = await fetch(START, { cache: 'reload' });
  if (!start.ok || !(await start.clone().text()).includes(HAUPTDATEI)) throw new Error('Startseite passt nicht');
  const ablage = await caches.open(ABLAGE);
  // Der Name jeder Datei in assets/ enthält ihre Prüfsumme, deshalb darf der Browser sie wiederverwenden.
  await ablage.addAll(DATEIEN.map((d) => new Request(new URL(d, START), d.startsWith('assets/') ? {} : { cache: 'reload' })));
  await ablage.put(START, start);
}

self.addEventListener('install', (e) => e.waitUntil(vorhalten().then(() => self.skipWaiting())));

self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      const alte = (await caches.keys()).filter((n) => n.startsWith(VORSILBE) && n !== ABLAGE);
      // Die vorige Fassung bleibt liegen: Eine noch offene Seite kann Teile davon nachladen.
      await Promise.all(alte.slice(0, -1).map((n) => caches.delete(n)));
      await self.clients.claim();
    })(),
  ),
);

/** Mit Verbindung immer die neueste Startseite, sonst die vorgehaltene */
async function startseite() {
  const netz = fetch(START, { cache: 'no-cache' });
  netz.catch(() => {});
  const abgelegt = await (await caches.open(ABLAGE)).match(START);
  if (!abgelegt) return netz;
  const frist = new Promise((_, ab) => setTimeout(ab, FRIST));
  return Promise.race([netz, frist]).then(
    (antwort) => (antwort.ok ? antwort : abgelegt),
    () => abgelegt,
  );
}

async function datei(anfrage) {
  const abgelegt = await caches.match(anfrage, { ignoreVary: true });
  if (abgelegt) return abgelegt;
  const antwort = await fetch(anfrage);
  // Etwa eine Schrift für seltene Zeichen, die erst jetzt gebraucht wird
  if (antwort.ok && anfrage.url.startsWith(`${START}assets/`)) {
    const kopie = antwort.clone();
    void caches.open(ABLAGE).then((a) => a.put(anfrage, kopie)).catch(() => {});
  }
  return antwort;
}

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || !request.url.startsWith(START)) return;
  const pfad = request.url.slice(START.length).replace(/[?#].*$/, '');
  if (request.mode === 'navigate') {
    if (pfad === '' || pfad === 'index.html') e.respondWith(startseite());
    // Mit „reload“ will die App ausdrücklich den Stand des Servers.
  } else if (request.cache !== 'reload' && request.cache !== 'no-store') e.respondWith(datei(request));
});
