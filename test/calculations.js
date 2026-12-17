"use strict";
/* Onafhankelijke verificatie van alle berekeningen in index.html.
   Verwachtingswaarden zijn derived uit de spec, niet uit de app-implementatie.
   Draait in CI naast test/smoke.js. */
const fs = require("fs");
const path = require("path");
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const m = html.match(/<script>([\s\S]*?)<\/script>/);
if(!m){ console.error("FAIL: geen <script> gevonden"); process.exit(1); }
let code = m[1];
code += "\n;globalThis.__APP=APP;globalThis.__saveStorage=saveStorage;globalThis.__todayIso=todayIso;" +
 "globalThis.__pasen=pasen;globalThis.__feestdagen=feestdagen;globalThis.__toMin=toMin;" +
 "globalThis.__hm=hm;globalThis.__sg=sg;globalThis.__iso=iso;globalThis.__fromIso=fromIso;globalThis.__isFeest=isFeest;";

function el(){
 return { style:{}, className:"", classList:{ add(){}, remove(){} },
  textContent:"", innerHTML:"", value:"",
  appendChild(){}, remove(){}, click(){}, href:"", download:"" };
}
const els = {};
global.document = {
 getElementById(id){ return els[id] || (els[id] = el()); },
 querySelectorAll(){ return []; },
 createElement(){ return el(); },
 body:{ appendChild(){}, removeChild(){} }
};
global.window = { onerror:null, scrollTo(){}, print(){} };
global.localStorage = {
 _s:{},
 getItem(k){ return this._s[k] || null; },
 setItem(k,v){ this._s[k] = v; },
 removeItem(k){ delete this._s[k]; }
};
global.confirm = () => true;
global.alert = () => {};
global.Blob = class { constructor(parts){ globalThis.__lastBlob = parts; } };
global.URL = { createObjectURL: () => "blob:x", revokeObjectURL(){} };
global.FileReader = class { readAsText(){} };
global.setInterval = () => 0;
global.clearInterval = () => {};
global.setTimeout = () => 0;
global.clearTimeout = () => {};

eval(code);
const APP = globalThis.__APP;
const saveStorage = globalThis.__saveStorage;
const todayIso = globalThis.__todayIso;
const pasen = globalThis.__pasen;
const feestdagen = globalThis.__feestdagen;
const toMin = globalThis.__toMin;
const hm = globalThis.__hm;
const sg = globalThis.__sg;
const iso = globalThis.__iso;
const fromIso = globalThis.__fromIso;
const isFeest = globalThis.__isFeest;

let geslaagd = 0, gefaald = 0;
function check(naam, ok, detail){
 if(ok){ geslaagd++; console.log("OK   " + naam); }
 else { gefaald++; console.log("FAIL " + naam + (detail ? " — " + detail : "")); }
}
function eq(naam, actual, expected){
 check(naam + " [verwacht " + expected + ", kreeg " + actual + "]", actual === expected);
}
function reset(overrides){
 APP.days = {}; APP.vt = {}; APP.sh = {}; APP.clock = null;
 APP.set = Object.assign({ name:"", start:todayIso(), dayHrs:8, weekHrs:40, vacDays:20, vacExtra:0, advPM:8, advStart:0 }, overrides || {});
 saveStorage();
}
function pastWeekday(){
 const d = new Date(); d.setDate(d.getDate() - 1);
 while(d.getDay() === 0 || d.getDay() === 6 || isFeest(iso(d))){ d.setDate(d.getDate() - 1); }
 return iso(d);
}
function futureWeekday(){
 const d = new Date(); d.setDate(d.getDate() + 1);
 while(d.getDay() === 0 || d.getDay() === 6 || isFeest(iso(d))){ d.setDate(d.getDate() + 1); }
 return iso(d);
}
function nextSaturday(){
 const d = new Date();
 do { d.setDate(d.getDate() + 1); } while(d.getDay() !== 6);
 return iso(d);
}
const T = todayIso();
const Y = new Date().getFullYear();
const monthPrefix = T.slice(0, 7);
const nu = new Date();
const dimNu = new Date(nu.getFullYear(), nu.getMonth() + 1, 0).getDate();
const dagVanMaand = nu.getDate();

console.log("=== A. Hulpfuncties ===");
eq("toMin('09:30')", toMin("09:30"), 570);
eq("toMin('')", toMin(""), 0);
eq("toMin('25:30') (legacy nacht-notatie)", toMin("25:30"), 1530);
eq("hm(450)", hm(450), "07:30");
eq("hm(-450) (abs)", hm(-450), "07:30");
eq("sg(-450)", sg(-450), "-07:30");
eq("sg(30)", sg(30), "00:30");
eq("iso/fromIso roundtrip", iso(fromIso("2026-02-28")), "2026-02-28");

console.log("\n=== B. Pasen en Belgische feestdagen ===");
const verwachtPasen = { 1900:"1900-04-15", 2000:"2000-04-23", 2024:"2024-03-31", 2025:"2025-04-20", 2026:"2026-04-05", 2027:"2027-03-28", 2028:"2028-04-16", 2030:"2030-04-21" };
for(const y in verwachtPasen){ eq("Pasen " + y, iso(pasen(+y)), verwachtPasen[y]); }
const f26 = {};
feestdagen(2026).forEach(f => { f26[f.n] = iso(f.d); });
eq("aantal feestdagen", feestdagen(2026).length, 10);
eq("Nieuwjaar", f26["Nieuwjaar"], "2026-01-01");
eq("Paasmaandag (Pasen+1)", f26["Paasmaandag"], "2026-04-06");
eq("Feest van de Arbeid", f26["Feest van de Arbeid"], "2026-05-01");
eq("O.H. Hemelvaart (Pasen+39)", f26["O.H. Hemelvaart"], "2026-05-14");
eq("Pinkstermaandag (Pasen+50)", f26["Pinkstermaandag"], "2026-05-25");
eq("Nationale feestdag", f26["Nationale feestdag"], "2026-07-21");
eq("O.L.V. Hemelvaart", f26["O.L.V. Hemelvaart"], "2026-08-15");
eq("Allerheiligen", f26["Allerheiligen"], "2026-11-01");
eq("Wapenstilstand", f26["Wapenstilstand"], "2026-11-11");
eq("Kerstmis", f26["Kerstmis"], "2026-12-25");

console.log("\n=== C. dagInfo: types, doel, gewerkte tijd, saldo ===");
reset();
const pw = pastWeekday(), fw = futureWeekday(), sat = nextSaturday();
let inf = APP.dagInfo(pw);
eq("verleden werkdag zonder registratie: type", inf.type, "miss");
eq("miss: doel", inf.doel, 480);
eq("miss: saldo", inf.saldo, -480);
inf = APP.dagInfo(fw);
eq("toekomstige werkdag: type", inf.type, "verw");
eq("verw: doel", inf.doel, 480);
inf = APP.dagInfo(sat);
eq("weekend: type", inf.type, "vrij");
eq("weekend: doel/saldo", inf.doel + "/" + inf.saldo, "0/0");

APP.days[T] = { date:T, type:"werk", start:"09:00", end:"17:00", brk:30, note:"" };
saveStorage();
inf = APP.dagInfo(T);
eq("werk 09:00-17:00 brk30: gw", inf.gw, 450);
eq("werk: doel", inf.doel, 480);
eq("werk: saldo", inf.saldo, isFeest(T) ? 450 : -30);

APP.days[Y + "-12-16"] = { date:Y + "-12-16", type:"werk", start:"22:00", end:"25:30", brk:0, note:"" };
saveStorage();
eq("legacy nacht-notatie 22:00-25:30 blijft werken: gw", APP.dagInfo(Y + "-12-16").gw, 210);
APP.days[Y + "-12-16"].end = "06:00";
saveStorage();
eq("handmatige nachtdienst 22:00-06:00: gw", APP.dagInfo(Y + "-12-16").gw, 480);

APP.days[Y + "-12-15"] = { date:Y + "-12-15", type:"werk", start:"09:00", end:"10:00", brk:120, note:"" };
saveStorage();
inf = APP.dagInfo(Y + "-12-15");
eq("pauze > werktijd: gw afgekapt op 0", inf.gw, 0);
eq("pauze > werktijd: saldo", inf.saldo, -480);

APP.days[Y + "-12-25"] = { date:Y + "-12-25", type:"werk", start:"08:00", end:"12:00", brk:0, note:"" };
saveStorage();
inf = APP.dagInfo(Y + "-12-25");
eq("werk op Kerstmis: gw", inf.gw, 240);
eq("werk op feestdag: saldo = alle uren", inf.saldo, 240);
eq("werk op feestdag: doel is 0 (consistente weergave)", inf.doel, 0);
delete APP.days[Y + "-12-25"];
saveStorage();
inf = APP.dagInfo(Y + "-12-25");
eq("feestdag zonder registratie: type", inf.type, "feest");
eq("feestdag: doel/saldo", inf.doel + "/" + inf.saldo, "0/0");
eq("feestdag: naam", inf.fs && inf.fs.naam, "Kerstmis");

APP.days[Y + "-12-24"] = { date:Y + "-12-24", type:"vak", start:"", end:"", brk:0, note:"" };
saveStorage();
inf = APP.dagInfo(Y + "-12-24");
eq("hele vakantiedag: doel/saldo", inf.doel + "/" + inf.saldo, "0/0");
APP.days[Y + "-12-24"].half = true;
saveStorage();
inf = APP.dagInfo(Y + "-12-24");
eq("halve vakantiedag zonder werk: doel", inf.doel, 240);
eq("halve vakantiedag zonder werk: saldo", inf.saldo, -240);
APP.days[Y + "-12-24"].start = "09:00"; APP.days[Y + "-12-24"].end = "13:00";
saveStorage();
inf = APP.dagInfo(Y + "-12-24");
eq("halve vakantiedag + 4u werk: gw/saldo", inf.gw + "/" + inf.saldo, "240/0");

APP.days[Y + "-12-18"] = { date:Y + "-12-18", type:"adv", start:"", end:"", brk:0, note:"" };
saveStorage();
inf = APP.dagInfo(Y + "-12-18");
eq("hele ADV-dag: doel/saldo", inf.doel + "/" + inf.saldo, "0/0");
APP.days[Y + "-12-18"].half = true;
saveStorage();
inf = APP.dagInfo(Y + "-12-18");
eq("halve ADV-dag: doel/saldo", inf.doel + "/" + inf.saldo, "240/-240");

APP.days[Y + "-12-21"] = { date:Y + "-12-21", type:"ziek", start:"", end:"", brk:0, note:"" };
saveStorage();
inf = APP.dagInfo(Y + "-12-21");
eq("ziektedag: doel/saldo", inf.doel + "/" + inf.saldo, "0/0");

console.log("\n=== D. saldoTot en consistente ADV-regel in weekdetails ===");
reset({ start:T });
APP.days[T] = { date:T, type:"werk", start:"08:00", end:"17:00", brk:30, note:"" };
saveStorage();
eq("saldoTot met start=vandaag (08:00-17:00 brk30)", APP.saldoTot(), isFeest(T) ? 510 : 30);

reset({ start:pw });
APP.days[pw] = { date:pw, type:"adv", half:true, start:"", end:"", brk:0, note:"" };
APP.days[T] = { date:T, type:"werk", start:"08:00", end:"17:00", brk:30, note:"" };
saveStorage();
let somAlle = 0;
for(let d = fromIso(pw); iso(d) <= T; d.setDate(d.getDate() + 1)){ somAlle += APP.dagInfo(iso(d)).saldo; }
eq("saldoTot = som over alle dagen", APP.saldoTot(), Math.round(somAlle));

els["wkDate"].value = T;
APP.render_weekVol();
const tf = els["weekFullTable"].innerHTML.match(/<tfoot>([\s\S]*?)<\/tfoot>/)[1];
const tfRows = tf.match(/<tr>[\s\S]*?<\/tr>/g);
const tsCell = tfRows[0].match(/<td[^>]*>[\s\S]*?<\/td>/g).pop().replace(/<[^>]+>/g, "");
const d0 = fromIso(T), mon = new Date(d0);
mon.setDate(d0.getDate() - ((d0.getDay() + 6) % 7));
let wsAlle = 0, wsZonderAdv = 0;
for(let i = 0; i < 7; i++){
 const cd = new Date(mon); cd.setDate(mon.getDate() + i);
 const ds = iso(cd);
 if(ds > T){ continue; }
 const i2 = APP.dagInfo(ds);
 wsAlle += i2.saldo;
 if(i2.type !== "adv"){ wsZonderAdv += i2.saldo; }
}
eq("weekdetails: saldo volgt dezelfde regel als saldoTot (incl. halve ADV)", tsCell, sg(Math.round(wsAlle)));
check("regressiecheck: ADV wordt niet meer uitgesloten in weekdetails", Math.round(wsAlle) !== Math.round(wsZonderAdv));

console.log("\n=== E. advInfo: opbouw naar rato per kalenderdag ===");
reset({ start:monthPrefix + "-01", advPM:8, advStart:16 });
const verwachtStartEerste = 16 * 60 + Math.round(dagVanMaand / dimNu * 8 * 60);
eq("ADV start op de 1e: startsaldo + naar-rato opbouw", APP.advInfo().saldo, verwachtStartEerste);
APP.days[fw] = { date:fw, type:"adv", start:"", end:"", brk:0, note:"" };
saveStorage();
eq("ADV na hele ADV-dag (−8u)", APP.advInfo().saldo, verwachtStartEerste - 480);
APP.days[pw] = { date:pw, type:"adv", half:true, start:"", end:"", brk:0, note:"" };
saveStorage();
eq("ADV na halve ADV-dag extra (−4u)", APP.advInfo().saldo, verwachtStartEerste - 720);
check("ADV dagen = saldo / dagdoel", Math.abs(APP.advInfo().dagen - APP.advInfo().saldo / 480) < 1e-9);
reset({ start:monthPrefix + "-15", advPM:8, advStart:0 });
const verwachtMid = dagVanMaand >= 15 ? Math.round((dagVanMaand - 15 + 1) / dimNu * 480) : 0;
eq("ADV bij start op de 15e: alleen verstreken dagen", APP.advInfo().saldo, verwachtMid);
check("geen volle maand meer bij start midden in de maand", verwachtMid < 480);
reset({ start:monthPrefix + "-01", advPM:0, advStart:16 });
eq("ADV met advPM=0: alleen startsaldo", APP.advInfo().saldo, 960);
reset({ start:monthPrefix + "-01", advPM:8, advStart:0 });
const voorCache = APP.advInfo();
check("ADV-cache: zelfde object bij herhaalde aanroep", APP.advInfo() === voorCache);

console.log("\n=== F. vakInfo ===");
reset({ start:monthPrefix + "-01", vacDays:20, vacExtra:6 });
eq("vakantie totaal", APP.vakInfo(Y).total, 26);
APP.days[Y + "-12-24"] = { date:Y + "-12-24", type:"vak", start:"", end:"", brk:0, note:"" };
APP.days[Y + "-12-31"] = { date:Y + "-12-31", type:"vak", half:true, start:"", end:"", brk:0, note:"" };
APP.days[(Y - 1) + "-12-24"] = { date:(Y - 1) + "-12-24", type:"vak", start:"", end:"", brk:0, note:"" };
saveStorage();
eq("vakantie gebruikt dit jaar (1 + 0.5)", APP.vakInfo(Y).used, 1.5);
eq("vakantie resterend", APP.vakInfo(Y).left, 24.5);
eq("vakantie vorig jaar telt apart", APP.vakInfo(Y - 1).used, 1);

console.log("\n=== G. Timer: pauze-eenheden (minuten vs ms) ===");
reset();
APP.days[T] = { date:T, type:"werk", start:"08:00", end:"12:00", brk:30, note:"" };
saveStorage();
APP.klokStart();
eq("klokStart: brkBase in milliseconden (30 min = 1800000 ms)", APP.clock && APP.clock.brkBase, 1800000);
APP.klokStop();
eq("klokStop: bestaande pauze van 30 min blijft behouden", APP.days[T].brk, 30);
check("klokStop: eindtijd blijft een geldige HH:MM-tijd", /^\d{1,2}:[0-5]\d$/.test(APP.days[T].end));

console.log("\n=== H. Feestdag verschuiven (incl. cross-year) ===");
reset({ start:Y + "-01-01" });
const wet = Y + "-11-11", vervang = Y + "-11-12";
APP.sh[String(Y)] = { "8":vervang };
saveStorage();
const wetDate = fromIso(wet);
const isWd = wetDate.getDay() >= 1 && wetDate.getDay() <= 5;
inf = APP.dagInfo(wet);
eq("wettelijke datum wordt gewone dag: type", inf.type, isWd ? (wet <= T ? "miss" : "verw") : "vrij");
eq("wettelijke datum: doel", inf.doel, isWd ? 480 : 0);
inf = APP.dagInfo(vervang);
eq("vervangdatum: type", inf.type, "feest");
eq("vervangdatum: naam", inf.fs && inf.fs.naam, "Wapenstilstand");
eq("vervangdatum: verpl-vlag", inf.fs && inf.fs.verpl, true);
eq("vervangdatum: wettelijke datum", inf.fs && inf.fs.wet, wet);
APP.sh[String(Y)] = { "9":(Y + 1) + "-01-02" };
saveStorage();
inf = APP.dagInfo((Y + 1) + "-01-02");
check("cross-year vooruit: Kerstmis " + Y + " -> " + (Y + 1) + "-01-02 wordt feest", !!inf.fs);
reset({ start:Y + "-01-01" });
APP.sh[String(Y + 1)] = { "0":Y + "-12-31" };
saveStorage();
inf = APP.dagInfo(Y + "-12-31");
check("cross-year achteruit: Nieuwjaar " + (Y + 1) + " -> " + Y + "-12-31 wordt feest", !!inf.fs);
eq("cross-year achteruit: naam", inf.fs && inf.fs.naam, "Nieuwjaar");
APP.sh = {};
saveStorage();

console.log("\n=== I. Maand- en jaaroverzicht tellen feestdagen identiek ===");
reset({ start:Y + "-01-01" });
APP.days[Y + "-11-11"] = { date:Y + "-11-11", type:"werk", start:"08:00", end:"12:00", brk:0, note:"" };
saveStorage();
els["mnInput"].value = Y + "-11";
APP.render_maand();
const mRows = els["monthTable"].innerHTML.match(/<tr>[\s\S]*?<\/tr>/g);
const mTds = mRows[1].match(/<td[^>]*>[\s\S]*?<\/td>/g).map(s => s.replace(/<[^>]+>/g, ""));
els["yrInput"].value = String(Y);
APP.render_jaar();
const yRows = els["yearTable"].innerHTML.match(/<tr>[\s\S]*?<\/tr>/g);
const novTds = yRows[11].match(/<td[^>]*>[\s\S]*?<\/td>/g).map(s => s.replace(/<[^>]+>/g, ""));
eq("maand- en jaaroverzicht: hetzelfde aantal feestdagen in november", mTds[7], novTds[6]);
eq("november: Allerheiligen + gewerkte Wapenstilstand = 2", mTds[7], "2");

console.log("\n=== J. CSV-export ===");
reset({ start:monthPrefix + "-01" });
APP.days[T] = { date:T, type:"werk", start:"08:00", end:"17:00", brk:30, note:"test", v:"fiets" };
saveStorage();
els["yrInput"].value = String(Y);
APP.csvExport();
const csv = (globalThis.__lastBlob || [""])[0];
check("CSV header bevat Vervoer", csv.indexOf("Vervoer") >= 0);
check("CSV bevat vervoerwaarde fiets", csv.indexOf(";fiets;") >= 0);
check("CSV bevat BOM", csv.charCodeAt(0) === 0xFEFF);
const regels = csv.split("\r\n").filter(r => r.indexOf(T) === 0);
check("CSV dagregel heeft 10 kolommen", regels.length === 1 && regels[0].split(";").length === 10, regels[0]);

console.log("\n===================================");
console.log("Berekeningen: " + geslaagd + " geslaagd, " + gefaald + " gefaald");
if(gefaald){ process.exit(1); }
console.log("Alle berekeningentests geslaagd");
