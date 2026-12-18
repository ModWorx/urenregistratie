"use strict";
/* Contrasttest: controleert met WCAG-relative-luminance dat de tekst/
   achtergrond-combinaties van beide thema's (light en dark) voldoen aan
   WCAG AA (4,5:1 voor normale tekst, 3:1 voor grote tekst zoals de timer).
   Leest de CSS-variabelen rechtstreeks uit index.html. */
const fs = require("fs");
const path = require("path");

const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const m = html.match(/<style>([\s\S]*?)<\/style>/);
if(!m){ console.error("FAIL: geen <style> gevonden in index.html"); process.exit(1); }
const css = m[1];

function vars(dark){
 const re = dark ? /:root\[data-theme="dark"\]\{([\s\S]*?)\}/ : /:root\{([\s\S]*?)\}/;
 const block = css.match(re);
 if(!block){ console.error("FAIL: variabelenblok niet gevonden (dark=" + dark + ")"); process.exit(1); }
 const out = {};
 block[1].split(";").forEach(decl => {
  const i = decl.indexOf(":");
  if(i < 0){ return; }
  const k = decl.slice(0, i).trim();
  if(k.startsWith("--")){ out[k.slice(2)] = decl.slice(i + 1).trim(); }
 });
 return out;
}
function lum(hex){
 const h = hex.replace("#", "");
 const f = h.length === 3 ? h.split("").map(c => c + c).join("") : h;
 const c = [0, 2, 4].map(i => parseInt(f.slice(i, i + 2), 16) / 255)
  .map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
 return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function ratio(a, b){
 const x = lum(a), y = lum(b);
 const hi = Math.max(x, y), lo = Math.min(x, y);
 return (hi + 0.05) / (lo + 0.05);
}

let fouten = 0;
function check(naam, fg, bg, min){
 const r = ratio(fg, bg);
 const ok = r >= (min || 4.5);
 console.log((ok ? "OK  " : "FAIL") + " " + r.toFixed(2) + "  " + naam);
 if(!ok){ fouten++; }
}

for(const theme of ["light", "dark"]){
 const v = vars(theme === "dark");
 const dark = theme === "dark";
 console.log("=== " + theme + " ===");
 check(theme + ": hoofdtekst op achtergrond", v.text, v.bg);
 check(theme + ": tekst op kaart", v.text, v.surface);
 check(theme + ": gedempte tekst op kaart", v.muted, v.surface);
 check(theme + ": gedempte tekst op achtergrond", v.muted, v.bg);
 check(theme + ": kalender-info op cel", v.muted, v["cal-bg"]);
 check(theme + ": tabelkop op kopregel", v.muted, v["surface-2"]);
 check(theme + ": accent op achtergrond", v.primary, v.bg);
 check(theme + ": actieve chip/nav", v["accent-text"], v["primary-light"]);
 check(theme + ": positief saldo", v.success, v.surface);
 check(theme + ": negatief saldo", v.danger, v.surface);
 check(theme + ": back-upbanner", v["warn-text"], v["warn-bg"]);
 check(theme + ": weeksignaalbanner", v["alert-text"], v["alert-bg"]);
 check(theme + ": notificatie", v["notif-text"], v["notif-bg"]);
 check(theme + ": wit op gradiënt start", "#ffffff", v["grad-from"]);
 check(theme + ": wit op gradiënt eind", "#ffffff", v["grad-to"]);
 check(theme + ": wit op knop", "#ffffff", v["btn-bg"]);
 check(theme + ": succesknop", dark ? v.bg : "#ffffff", v.success);
 check(theme + ": waarschuwingsknop", v.danger, v["danger-light"]);
 check(theme + ": timer start op achtergrond", v["timer-from"], v.bg, 3);
 check(theme + ": timer eind op achtergrond", v["timer-to"], v.bg, 3);
 for(const b of ["c-werk", "c-vak", "c-adv", "c-ziek", "c-feest", "danger", "c-vervoer", "c-vrij"]){
  const fg = (dark && b !== "c-werk") ? v.bg : "#ffffff";
  check(theme + ": badge " + b, fg, v[b]);
 }
}

if(fouten){ console.error(fouten + " contrastcombinatie(s) voldoen niet aan WCAG AA"); process.exit(1); }
console.log("Alle contrastcombinaties voldoen aan WCAG AA");
