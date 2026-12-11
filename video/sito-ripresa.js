/**
 * Ripresa del sito kore77.com per i video degli articoli (pilota del 2026-12-09: lancio del sito).
 * Gira nel workflow .github/workflows/video-sito.yml e in locale per le prove.
 *
 * Uso: node video/sito-ripresa.js scaletta.json cartella-lavoro
 * Scrive per ogni scena una cartella di fotogrammi JPEG e poi un clip <formato>-<n>.mp4 (30 fps, senza audio).
 *
 * Ripresa fotogramma per fotogramma, non in tempo reale: il tempo della pagina è finto (clock di Playwright: orologio, timer,
 * requestAnimationFrame) e avanza di 1/30 s per fotogramma, le animazioni CSS sono ferme e spostate a mano della stessa quantità,
 * lo scorrimento è calcolato. Così il video è fluido anche su una macchina lenta e ogni ripresa è identica alla precedente.
 * L orologio parte alle 20:30 di un martedì (ora di Roma): il pulsante WhatsApp mostra gli uffici chiusi.
 * Il banner dei cookie si chiude con "Solo necessari": nessun tracciamento parte.
 *
 * scaletta.json: { "formati": { "desktop": [scena...], "telefono": [scena...] } }
 * scena: { "url": "https://www.kore77.com/...", "passi": [passo...] } (solo indirizzi di kore77.com e dei domini della scaletta)
 * Siti dei clienti (formato cliente della regia, 2026-12-09): "domini": ["www.cliente.com"] nella scaletta ammette quegli host in https.
 * Li si guarda soltanto (scorri e pausa, mai clic): cookie con Rifiuta, qualche secondo di riscaldamento perche compaiano i popup
 * (newsletter, sconti) e pulizia dei riquadri grandi sopra la pagina, ripetuta a ogni fotogramma.
 * Lingua: GitHub gira negli Stati Uniti e molti e-commerce scelgono lingua e paese dall indirizzo IP. La ripresa chiede la lingua della
 * scaletta (Accept-Language, posizione in Italia), dopo il primo caricamento blocca i cambi di pagina fatti dagli script e, se il server
 * ha rimandato a un altra lingua, riapre una volta l indirizzo chiesto. Nel log: lingua e indirizzo finale di ogni scena.
 * passo: { "pausa": secondi } | { "scorri": selettore CSS | pixel | "fondo", "s": secondi, "margine": px sopra (default 90) }
 *        | { "clic": selettore CSS, "s": secondi dopo il clic }
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const FPS = 30, PASSO_MS = 1000 / FPS;
const FORMATI = {
  // 1440x810 CSS a 4/3 = 1920x1080 pixel: testi leggibili anche nel video a 720p
  desktop: { viewport: { width: 1440, height: 810 }, deviceScaleFactor: 4 / 3, isMobile: false, hasTouch: false, w: 1920, h: 1080 },
  // 393 CSS (iPhone 15) a 1080 pixel: il telefono riempie un video 9:16 senza ritagli
  telefono: { viewport: { width: 393, height: 699 }, deviceScaleFactor: 1080 / 393, isMobile: true, hasTouch: true, w: 1080, h: 1920,
              userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' }
};
const ORA = new Date('2026-12-15T19:30:00Z');   // martedì 15/12/2026 20:30 a Roma: uffici chiusi
const SITO = /^https:\/\/www\.kore77\.com\//;
const RIFIUTA = /^\s*(solo necessari|necessary only|rifiuta( tutti| tutto)?|reject( all)?|decline( all)?|nega|continua senza accettare|accetta solo (i )?necessari)\s*$/i;
const CHIUDI = /^\s*(no,? grazie|no thanks|chiudi|close|non ora|not now|\u00d7|\u2715|x)\s*$/i;

/** Indirizzo ammesso: kore77.com o, in https e senza credenziali, uno degli host della scaletta. */
function ammesso(url, domini) {
  if (SITO.test(url)) return true;
  try { const u = new URL(url); return u.protocol === 'https:' && !u.username && !u.password && (domini || []).indexOf(u.hostname) >= 0; }
  catch (e) { return false; }
}

/** Banner dei cookie: il pulsante per rifiutare, anche dentro gli iframe (Cookiebot, Iubenda, OneTrust ne usano). */
async function rifiutaCookie(page) {
  for (const fr of page.frames()) {
    try {
      const b = fr.getByRole('button', { name: RIFIUTA });
      if (await b.count()) { await b.first().click({ timeout: 2000 }); return true; }
    } catch (e) { /* frame chiuso o pulsante coperto: si prova il prossimo */ }
  }
  return false;
}

/** Popup sopra la pagina: chiusi con il loro pulsante se c'e, altrimenti nascosti. Mai la testata (fissa ma bassa) ne i pulsanti piccoli. */
function pulisci(page, chiudiRe) {
  return page.evaluate(src => {
    const re = new RegExp(src, 'i'), W = innerWidth, H = innerHeight;
    let n = 0;
    for (const el of document.querySelectorAll('body *')) {
      const cs = getComputedStyle(el);
      if ((cs.position !== 'fixed' && !(el.tagName === 'DIALOG' && el.open)) || cs.display === 'none' || cs.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect(), area = Math.max(0, Math.min(r.right, W) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, H) - Math.max(r.top, 0));
      if (area < W * H * 0.12) continue;
      if (r.top <= 1 && r.height < 170) continue;   // testata del sito
      const chiudi = [...el.querySelectorAll('button,[role=button],a')].find(b => re.test((b.innerText || '').trim()) || /^(chiudi|close)/i.test(b.getAttribute('aria-label') || ''));
      if (chiudi) { try { chiudi.click(); } catch (e) { /* si nasconde sotto */ } }
      el.style.setProperty('display', 'none', 'important');
      n++;
    }
    if (n) for (const x of [document.documentElement, document.body]) { x.style.setProperty('overflow', 'auto', 'important'); x.style.setProperty('position', 'static', 'important'); }
    return n;
  }, chiudiRe.source);
}

const facile = x => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

async function scena(browser, fmt, s, cartella, domini, lingua) {
  if (!ammesso(s.url, domini)) throw new Error('indirizzo non ammesso: ' + s.url);
  const esterno = !SITO.test(s.url);
  const F = FORMATI[fmt];
  const ctx = await browser.newContext({ viewport: F.viewport, deviceScaleFactor: F.deviceScaleFactor, isMobile: F.isMobile, hasTouch: F.hasTouch,
    userAgent: F.userAgent, locale: esterno && lingua === 'en' ? 'en-GB' : 'it-IT', timezoneId: 'Europe/Rome', reducedMotion: 'no-preference', colorScheme: 'light',
    ...(esterno ? { extraHTTPHeaders: { 'Accept-Language': lingua === 'en' ? 'en-GB,en;q=0.9' : 'it-IT,it;q=0.9' }, geolocation: { latitude: 45.4642, longitude: 9.19 }, permissions: ['geolocation'] } : {}) });
  const page = await ctx.newPage();
  await page.clock.install({ time: ORA });
  // lo stato degli uffici arriva dal server (/api/office-status, ora vera): nella ripresa sono chiusi fino alle 8:30 di domani
  await page.route('**/api/office-status', r => r.fulfill({ status: 200, contentType: 'application/json',
    body: JSON.stringify({ open: false, reopensAt: '2026-12-16T07:30:00.000Z', updatedAt: ORA.toISOString() }) }));
  await page.goto(s.url, { waitUntil: 'load', timeout: 60000 });
  if (esterno) {
    // rimandati a un altra lingua o a un altro paese: si riapre una volta la pagina chiesta
    if (page.url().replace(/[?#].*$/, '') !== s.url.replace(/[?#].*$/, '')) {
      console.log('  rimandato a ' + page.url() + ': riapro ' + s.url);
      await page.goto(s.url, { waitUntil: 'load', timeout: 60000 });
    }
    // da qui gli script del sito non cambiano piu pagina (selettori automatici di paese e lingua)
    const voluta = page.url();
    // dopo i rimandi del server si deve essere ancora sul sito del cliente (dominio scaduto, accorciatori di link): altrimenti niente video
    const hostFinale = new URL(voluta).hostname;
    if (!(domini || []).some(d => hostFinale === d || hostFinale.endsWith('.' + d) || ('www.' + hostFinale) === d)) throw new Error('rimandato fuori dal sito del cliente: ' + voluta);
    await page.route('**/*', r => (r.request().isNavigationRequest() && r.request().frame() === page.mainFrame() && r.request().url() !== voluta) ? r.abort() : r.continue());
  }
  await page.clock.runFor(800);
  if (esterno) {
    // sito di un cliente: cookie rifiutati, poi qualche secondo di pagina (anche scorsa) perche i popup compaiano e si tolgano prima di registrare
    await page.clock.runFor(1500);
    await rifiutaCookie(page);
    for (const y of [600, 1400, 0]) { await page.evaluate(yy => window.scrollTo(0, yy), y); await page.clock.runFor(2500); await rifiutaCookie(page); await pulisci(page, CHIUDI); }
    await page.clock.runFor(4000);
    await pulisci(page, CHIUDI);
  } else {
    const rifiuta = page.getByRole('button', { name: /^(Solo necessari|Necessary only)$/i });
    if (await rifiuta.count()) await rifiuta.first().click();
  }
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: 'html{scroll-behavior:auto!important} ::-webkit-scrollbar{display:none} #k77tap{position:fixed;z-index:2147483647;pointer-events:none;border-radius:50%;border:3px solid #C9A962;background:rgba(201,169,98,.25);opacity:0}' });
  await page.evaluate(() => { const d = document.createElement('div'); d.id = 'k77tap'; document.body.appendChild(d); window.scrollTo(0, 0); });
  await page.clock.runFor(1500);
  await avanzaAnimazioni(page, 1500);

  fs.mkdirSync(cartella, { recursive: true });
  let n = 0;
  const foto = async () => {
    await page.screenshot({ path: path.join(cartella, String(n++).padStart(5, '0') + '.jpg'), type: 'jpeg', quality: 92, animations: 'allow', caret: 'hide' });
  };
  const fotogramma = async (fn) => {
    if (fn) await fn();
    await page.clock.runFor(PASSO_MS);
    await avanzaAnimazioni(page, PASSO_MS);
    if (esterno) await pulisci(page, CHIUDI);   // un popup comparso durante la ripresa sparisce subito
    await foto();
  };

  for (const p of s.passi || []) {
    if (p.pausa !== undefined) {
      for (let i = 0, nf = Math.round(p.pausa * FPS); i < nf; i++) await fotogramma();
    } else if (p.scorri !== undefined) {
      const da = await page.evaluate(() => window.scrollY);
      const a = await page.evaluate(([dove, margine]) => {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        if (dove === 'fondo') return max;
        if (typeof dove === 'number') return Math.min(max, dove);
        const el = document.querySelector(dove);
        if (!el) throw new Error('elemento non trovato: ' + dove);
        return Math.max(0, Math.min(max, el.getBoundingClientRect().top + window.scrollY - margine));
      }, [p.scorri, p.margine === undefined ? 90 : p.margine]);
      const nf = Math.max(1, Math.round((p.s || 2) * FPS));
      for (let i = 1; i <= nf; i++) {
        const y = Math.round(da + (a - da) * facile(i / nf));
        await fotogramma(() => page.evaluate(yy => window.scrollTo(0, yy), y));
      }
    } else if (p.clic !== undefined) {
      if (esterno) throw new Error('sui siti dei clienti niente clic');
      const box = await page.evaluate(sel => {
        const el = document.querySelector(sel);
        if (!el) throw new Error('elemento non trovato: ' + sel);
        const r = el.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }, p.clic);
      // cerchio oro del tocco: compare e si allarga in 0,5 s, il clic a meta
      const nt = Math.round(0.5 * FPS);
      for (let i = 0; i < nt; i++) {
        const k = i / (nt - 1), d = 26 + 34 * k;
        await fotogramma(async () => {
          await page.evaluate(([x, y, dd, op]) => {
            const t = document.getElementById('k77tap');
            Object.assign(t.style, { left: (x - dd / 2) + 'px', top: (y - dd / 2) + 'px', width: dd + 'px', height: dd + 'px', opacity: String(op) });
          }, [box.x, box.y, d, k < 0.5 ? 0.95 : 0.95 * (1 - (k - 0.5) * 2)]);
          if (i === Math.floor(nt / 2)) await page.evaluate(sel => document.querySelector(sel).click(), p.clic);
        });
      }
      await page.evaluate(() => { document.getElementById('k77tap').style.opacity = '0'; });
      for (let i = 0, nf = Math.round((p.s || 1.5) * FPS); i < nf; i++) await fotogramma();
    } else throw new Error('passo sconosciuto: ' + JSON.stringify(p));
  }
  if (esterno) console.log('  lingua ' + (await page.evaluate(() => document.documentElement.lang || '?')) + ', pagina ' + page.url());
  await ctx.close();
  return n;
}

/** Animazioni CSS (transizioni comprese) ferme e spostate avanti di ms: seguono il tempo finto, non quello vero. */
function avanzaAnimazioni(page, ms) {
  return page.evaluate(m => {
    for (const a of document.getAnimations()) {
      try { if (a.playState === 'running') a.pause(); a.currentTime = (Number(a.currentTime) || 0) + m; } catch (e) { /* animazione gia finita */ }
    }
  }, ms);
}

async function main() {
  const [file, lavoro, solo] = process.argv.slice(2);
  if (!file || !lavoro) { console.error('uso: node video/sito-ripresa.js scaletta.json cartella-lavoro [desktop|telefono|desktop-<n>]'); process.exit(2); }
  const { chromium } = require('playwright');
  const sc = JSON.parse(fs.readFileSync(file, 'utf8'));
  const browser = await chromium.launch({ args: ['--hide-scrollbars', '--font-render-hinting=none'] });
  try {
    for (const fmt of Object.keys(FORMATI)) {
      if (solo && solo.split('-')[0] !== fmt) continue;
      const scene = (sc.formati || {})[fmt] || [];
      for (let i = 0; i < scene.length; i++) {
        if (solo && solo.includes('-') && solo !== fmt + '-' + (i + 1)) continue;
        const dir = path.join(lavoro, `${fmt}-${i + 1}`), t0 = Date.now();
        fs.rmSync(dir, { recursive: true, force: true });
        const n = await scena(browser, fmt, scene[i], dir, sc.domini, sc.lingua);
        const F = FORMATI[fmt];
        execFileSync('ffmpeg', ['-y', '-v', 'error', '-framerate', String(FPS), '-i', path.join(dir, '%05d.jpg'),
          '-vf', `scale=${F.w}:-2:flags=lanczos,crop=${F.w}:${F.h}:0:0,format=yuv420p`, '-c:v', 'libx264', '-preset', 'medium', '-crf', '14',
          '-r', String(FPS), path.join(lavoro, `${fmt}-${i + 1}.mp4`)], { stdio: 'inherit' });
        console.log(`${fmt} ${i + 1}: ${n} fotogrammi (${(n / FPS).toFixed(1)} s) in ${Math.round((Date.now() - t0) / 1000)} s`);
      }
    }
  } finally { await browser.close(); }
}

if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
module.exports = { FORMATI, FPS, ammesso };
