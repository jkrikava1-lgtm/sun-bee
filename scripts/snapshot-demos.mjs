#!/usr/bin/env node
// Předgeneruje diagramy pro /demo jako statické HTML/SVG (žádné iframy, žádné čekání na fly.io).
//
// Pro každou demo vložku appky:
//   1) headless Chrome ji otevře a vypíše vykreslený DOM (funguje i pro diagramy kreslené v JS),
//   2) vezme se jen okno diagramu (.flow-card), mobilní varianta SVG se zahodí,
//   3) z CSS appky se nechají jen pravidla, která v okně opravdu něco stylují,
//      a všechna se zúží pod obal .sbd-<id> (styly appek se nepoperou s webem ani mezi sebou),
//   4) id prvků (animace toků přes <mpath href="#…">) dostanou předponu, ať jsou na stránce unikátní.
// Výsledek: src/data/demo-snapshots.json, který čte src/pages/demo.astro.
//
// Spuštění: npm run snapshots   (CHROME=/cesta/k/chrome pro jiný prohlížeč)
//   SNAP_ONLY=levousy            → přegeneruje jen vybrané (čárkou), ostatní zůstanou
//   SNAP_URL_LEVOUSY=http://…    → jiný zdroj pro daný snímek (např. lokálně spuštěná appka)

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'demo-snapshots.json');

const SNAPSHOTS = [
  ...[0, 1, 2, 3, 4].map((s) => ({ id: `home-${s}`, url: `https://hp-control.fly.dev/demo_embed?s=${s}` })),
  { id: 'levousy', url: 'https://hp-marek.fly.dev/demo_embed?s=1' },
  { id: 'vrbice', url: 'https://hp-cerny.fly.dev/demo_embed?s=1' },
  { id: 'cista', url: 'https://hp-cista.fly.dev/demo_embed?s=1' },
  { id: 'cista-doma', url: 'https://hp-cista.fly.dev/demo_embed?s=4' },
];

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'sbd-chrome-'));

function dump(url) {
  return execFileSync(CHROME, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars',
    `--user-data-dir=${profile}`, '--window-size=1200,900',
    '--virtual-time-budget=8000', '--dump-dom', url,
  ], { maxBuffer: 64 * 1024 * 1024, timeout: 120_000, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
}

async function collectCss(doc, baseUrl) {
  const parts = [];
  for (const el of doc.querySelectorAll('style, link[rel="stylesheet"]')) {
    if (el.tagName === 'STYLE') { parts.push(el.textContent); continue; }
    const href = new URL(el.getAttribute('href'), baseUrl).href;
    if (/fonts\.googleapis\.com/.test(href)) continue;
    const r = await fetch(href);
    if (r.ok) parts.push(await r.text());
  }
  return parts.join('\n');
}

// Zúžení selektoru pod obal; selektory na html/body se vztahují k obalu samotnému.
function scopeSelector(sel, scope) {
  sel = sel.trim();
  if (sel === ':root' || /^(html|body)\b[^\s>+~]*$/.test(sel)) return null;   // vlastnosti stránky appky nepřebírat
  const stripped = sel.replace(/^((html|body|:root)([.#[][^\s>+~]*)?\s*[>+~]?\s*)+/, '');
  return stripped ? `${scope} ${stripped}` : null;
}

function matchesInside(doc, root, sel) {
  const test = (s) => {
    for (const el of doc.querySelectorAll(s)) if (el === root || root.contains(el)) return true;
    return false;
  };
  try { return test(sel); } catch { /* pseudo-element apod. */ }
  const plain = sel.replace(/::?(before|after|placeholder|marker|selection|-webkit-[\w-]+|-moz-[\w-]+)/g, '');
  try { return plain.trim() ? test(plain) : false; } catch { return false; }
}

function processRules(rules, doc, root, scope, out) {
  for (const rule of rules) {
    const t = rule.constructor.name;
    if (t === 'CSSStyleRule') {
      if (rule.selectorText.trim() === ':root') {                     // CSS proměnné → na obal
        out.vars.push(rule.style.cssText);
        continue;
      }
      const sels = rule.selectorText.split(',').filter((s) => !/:hover|:focus|:active/.test(s) && matchesInside(doc, root, s));
      const scoped = sels.map((s) => scopeSelector(s, scope)).filter(Boolean);
      if (scoped.length) out.css.push(`${scoped.join(',')}{${rule.style.cssText}}`);
    } else if (t === 'CSSMediaRule') {
      const cond = rule.media.mediaText;
      if (/max-width|hover|print/.test(cond)) continue;               // mobilní/hover varianty ne — snímek je desktop
      if (/min-width/.test(cond)) { processRules(rule.cssRules, doc, root, scope, out); continue; }   // desktop pravidla platí vždy
      const inner = { css: [], vars: out.vars, keyframes: out.keyframes };
      processRules(rule.cssRules, doc, root, scope, inner);
      if (inner.css.length) out.css.push(`@media ${cond}{${inner.css.join('')}}`);
    } else if (t === 'CSSKeyframesRule') {
      out.keyframes.set(rule.name, rule.cssText);
    }
  }
}

async function snapshot({ id, url }) {
  const html = dump(url);
  const dom = new JSDOM(html, { url });
  const doc = dom.window.document;
  const root = doc.querySelector('.flow-card');
  if (!root) throw new Error(`${id}: v ${url} chybí .flow-card`);
  root.querySelectorAll('.flow-svg--mobile, script, noscript').forEach((e) => e.remove());
  // odkazy a tlačítka uvnitř snímku jen jako vzhled (celá dlaždice je odkaz na plné demo)
  // (<a> zůstává kvůli CSS jako a.st-plan, jen bez href → neklikatelné)
  root.querySelectorAll('*').forEach((el) => {
    for (const a of [...el.attributes]) if (/^on/i.test(a.name) || a.name === 'tabindex' || (el.tagName === 'A' && a.name === 'href')) el.removeAttribute(a.name);
    if (el.tagName === 'IMG' && el.getAttribute('src')) el.setAttribute('src', new URL(el.getAttribute('src'), url).href);
  });

  const cssText = await collectCss(doc, url);
  const cssDom = new JSDOM(`<style>${cssText.replace(/<\/style/gi, '')}</style>`);
  const sheet = cssDom.window.document.styleSheets[0];
  const scope = `.sbd-${id}`;
  const out = { css: [], vars: [], keyframes: new Map() };
  processRules(sheet.cssRules, doc, root, scope, out);
  let css = out.css.join('\n');
  for (const [name, text] of out.keyframes) if (css.includes(name)) css += '\n' + text;
  css = `${scope}{${out.vars.join('')}}\n` + css;

  let markup = root.outerHTML
    .replace(/\sid="([^"]+)"/g, ` id="${id}-$1"`)
    .replace(/href="#([^"]+)"/g, `href="#${id}-$1"`)
    .replace(/url\(#([^)]+)\)/g, `url(#${id}-$1)`);
  return { id, source: url, html: markup, css };
}

const only = process.env.SNAP_ONLY ? process.env.SNAP_ONLY.split(',') : null;
const results = only && fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')).snapshots : {};
for (const s of SNAPSHOTS) {
  if (only && !only.includes(s.id)) continue;
  s.url = process.env[`SNAP_URL_${s.id.replace(/-/g, '_').toUpperCase()}`] || s.url;
  process.stdout.write(`${s.id} … `);
  const r = await snapshot(s);
  results[s.id] = r;
  console.log(`${Math.round(r.html.length / 1024)} kB HTML, ${Math.round(r.css.length / 1024)} kB CSS`);
}
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({ generated: new Date().toISOString(), snapshots: results }, null, 1));
fs.rmSync(profile, { recursive: true, force: true });
console.log(`→ ${path.relative(process.cwd(), OUT)}`);
