#!/usr/bin/env node
// app/dev/site.mjs -- build the project website from the AppStream metainfo.
//
//   node app/dev/site.mjs [<out-dir>]        default: _site
//
// One page per language the metainfo carries (English at the root, German under de/). Name,
// summary, description, screenshots with captions, releases and links all come from
// app/data/eu.jumplink.Reminder.metainfo.xml, so the site never says something the listing does not.
// The screenshots are copied from docs/screenshots/ and served from the site itself.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = process.argv[2] ? resolve(process.argv[2]) : join(ROOT, '_site');
const xml = readFileSync(join(ROOT, 'app/data/eu.jumplink.Reminder.metainfo.xml'), 'utf8');

const decode = (s) =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
const esc = (s) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Every `<tag>` directly in `src`, as `{ lang, text }`; `lang` is `''` for the untranslated one. */
function all(src, tag) {
  const out = [];
  const re = new RegExp(`<${tag}(\\s+xml:lang="([^"]+)")?\\s*>([\\s\\S]*?)</${tag}>`, 'g');
  for (const m of src.matchAll(re)) out.push({ lang: m[2] ?? '', text: decode(m[3].trim()) });
  return out;
}
/** The text of `<tag>` in `lang`, falling back to the untranslated one. */
function pick(src, tag, lang) {
  const found = all(src, tag);
  return (found.find((f) => f.lang === lang) ?? found.find((f) => f.lang === ''))?.text ?? '';
}
const block = (src, tag) => src.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`))?.[1] ?? '';
const blocks = (src, tag) => [...src.matchAll(new RegExp(`<${tag}([^>]*)>([\\s\\S]*?)</${tag}>`, 'g'))];

const id = block(xml, 'id').trim();
const urls = Object.fromEntries(
  [...xml.matchAll(/<url type="([^"]+)">([^<]+)<\/url>/g)].map((m) => [m[1], decode(m[2].trim())]),
);
const license = block(xml, 'project_license').trim();
const developer = pick(block(xml, 'developer'), 'name', '');
const [light, dark] = ['light', 'dark'].map(
  (scheme) => xml.match(new RegExp(`<color type="primary" scheme_preference="${scheme}">([^<]+)<`))?.[1],
);

const UI = {
  '': {
    htmlLang: 'en',
    other: { href: 'de/', label: 'Deutsch' },
    screenshots: 'Screenshots',
    install: 'Install',
    installText:
      'No package is published yet. On a Linux desktop with GJS and Evolution Data Server, build and install it for your user from the source:',
    releases: 'Releases',
    source: 'Source code',
    issues: 'Report a problem',
    licensed: 'Licensed under',
  },
  de: {
    htmlLang: 'de',
    other: { href: '../', label: 'English' },
    screenshots: 'Bildschirmfotos',
    install: 'Installieren',
    installText:
      'Noch ist kein Paket veröffentlicht. Auf einem Linux-Desktop mit GJS und Evolution Data Server baust und installierst du die App für deinen Benutzer aus dem Quelltext:',
    releases: 'Versionen',
    source: 'Quelltext',
    issues: 'Problem melden',
    licensed: 'Lizenz:',
  },
};

const CSS = `
:root { --accent: #3584e4; --bg: #fafafb; --fg: #222226; --card: #fff; --muted: #5e5c64; --brand: ${light}; color-scheme: light dark; }
@media (prefers-color-scheme: dark) { :root { --accent: #78aeed; --bg: #222226; --fg: #eeeeee; --card: #2e2e32; --muted: #c0bfbc; --brand: ${dark}; } }
* { box-sizing: border-box; }
body { margin: 0; font: 17px/1.55 "Adwaita Sans", Cantarell, "Inter", system-ui, sans-serif; background: var(--bg); color: var(--fg); }
a { color: var(--accent); }
header { background: var(--brand); padding: 3rem 1.5rem 2.5rem; text-align: center; }
header img { width: 128px; height: 128px; }
header h1 { margin: .5rem 0 0; font-size: 2.4rem; font-weight: 800; }
header p { margin: .25rem 0 0; font-size: 1.25rem; color: var(--muted); }
nav { position: absolute; top: 1rem; right: 1.5rem; font-size: .95rem; }
main { max-width: 1040px; margin: 0 auto; padding: 1.5rem; }
section { margin: 2.5rem 0; }
h2 { font-size: 1.4rem; margin: 0 0 1rem; }
.lead p { max-width: 46rem; margin: 0 auto 1rem; font-size: 1.1rem; }
.shots { display: grid; gap: 2rem; }
figure { margin: 0; text-align: center; }
figure img { max-width: 100%; height: auto; border-radius: 12px; box-shadow: 0 2px 12px rgb(0 0 0 / 18%); }
figure img[src*="narrow"] { width: 360px; }
figcaption { margin-top: .6rem; color: var(--muted); }
pre { background: var(--card); padding: 1rem; border-radius: 10px; overflow-x: auto; font-size: .9rem; box-shadow: 0 1px 3px rgb(0 0 0 / 12%); }
.release { background: var(--card); border-radius: 10px; padding: .8rem 1rem; margin-bottom: .75rem; box-shadow: 0 1px 3px rgb(0 0 0 / 12%); }
.release h3 { margin: 0; font-size: 1rem; }
.release time { color: var(--muted); font-weight: normal; margin-left: .5rem; }
footer { text-align: center; color: var(--muted); padding: 2rem 1rem 3rem; font-size: .95rem; }
footer a { margin: 0 .6rem; }
`;

function page(lang) {
  const ui = UI[lang];
  const prefix = lang ? '../' : '';
  const name = pick(xml, 'name', lang);
  const summary = pick(xml, 'summary', lang);
  const paragraphs = all(block(xml, 'description'), 'p').filter((p) => p.lang === lang);
  const shots = blocks(block(xml, 'screenshots'), 'screenshot').map(([, , body]) => {
    const url = pick(body, 'image', lang);
    return { file: basename(url), caption: pick(body, 'caption', lang) };
  });
  const releases = blocks(block(xml, 'releases'), 'release').map(([, attrs, body]) => ({
    version: attrs.match(/version="([^"]+)"/)?.[1] ?? '',
    date: attrs.match(/date="([^"]+)"/)?.[1] ?? '',
    notes: all(block(body, 'description'), 'p').filter((p) => p.lang === lang),
  }));
  return `<!doctype html>
<html lang="${ui.htmlLang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(name)} — ${esc(summary)}</title>
<meta name="description" content="${esc(paragraphs[0]?.text ?? summary)}">
<meta property="og:title" content="${esc(name)}">
<meta property="og:description" content="${esc(summary)}">
<meta property="og:image" content="${prefix}screenshots/${esc(shots[0]?.file ?? '')}">
<link rel="icon" href="${prefix}${id}.svg" type="image/svg+xml">
<link rel="alternate" hreflang="en" href="${prefix}">
<link rel="alternate" hreflang="de" href="${prefix}de/">
<style>${CSS}</style>
</head>
<body>
<nav><a href="${ui.other.href}" hreflang="${ui.other.href.includes('de') ? 'de' : 'en'}">${ui.other.label}</a></nav>
<header>
<img src="${prefix}${id}.svg" alt="">
<h1>${esc(name)}</h1>
<p>${esc(summary)}</p>
</header>
<main>
<section class="lead">
${paragraphs.map((p) => `<p>${esc(p.text)}</p>`).join('\n')}
</section>
<section>
<h2>${ui.screenshots}</h2>
<div class="shots">
${shots
  .map(
    (s) =>
      `<figure><img src="${prefix}screenshots/${esc(s.file)}" alt="${esc(s.caption)}"><figcaption>${esc(s.caption)}</figcaption></figure>`,
  )
  .join('\n')}
</div>
</section>
<section>
<h2>${ui.install}</h2>
<p>${ui.installText}</p>
<pre><code>git clone ${esc(urls['vcs-browser'])}.git
cd ${esc(basename(urls['vcs-browser']))}
npm install -g @gjsify/cli
gjsify install
app/dev/install-user.sh</code></pre>
</section>
<section>
<h2>${ui.releases}</h2>
${releases
  .map(
    (r) =>
      `<div class="release"><h3>${esc(r.version)}<time datetime="${r.date}">${r.date}</time></h3>${r.notes
        .map((n) => `<p>${esc(n.text)}</p>`)
        .join('')}</div>`,
  )
  .join('\n')}
</section>
</main>
<footer>
<a href="${esc(urls['vcs-browser'])}">${ui.source}</a>
<a href="${esc(urls.bugtracker)}">${ui.issues}</a>
<p>© ${esc(developer)} · ${ui.licensed} ${esc(license)}</p>
</footer>
</body>
</html>
`;
}

mkdirSync(join(OUT, 'screenshots'), { recursive: true });
mkdirSync(join(OUT, 'de'), { recursive: true });
for (const lang of Object.keys(UI)) writeFileSync(join(OUT, lang, 'index.html'), page(lang));
const shots = new Set([...xml.matchAll(/<image[^>]*>([^<]+)<\/image>/g)].map((m) => basename(m[1].trim())));
for (const file of shots) copyFileSync(join(ROOT, 'docs/screenshots', file), join(OUT, 'screenshots', file));
copyFileSync(join(ROOT, `app/data/icons/hicolor/scalable/apps/${id}.svg`), join(OUT, `${id}.svg`));
writeFileSync(join(OUT, '.nojekyll'), '');
console.log(`site: ${Object.keys(UI).length} page(s), ${shots.size} screenshot(s) -> ${OUT}`);
