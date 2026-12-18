"use strict";
/* Rooktest: laadt het inline script van index.html in een minimale
   DOM-stub en controleert dat de app initialiseert en de kernfuncties
   (daginfo, saldi, caches, back-upvalidatie, klok) werken. */
const fs = require("fs");
const path = require("path");

const htmlPath = path.join(__dirname, "..", "index.html");
const html = fs.readFileSync(htmlPath, "utf8");
const m = html.match(/<script>([\s\S]*?)<\/script>/);
if(!m){ console.error("FAIL: geen <script> gevonden in index.html"); process.exit(1); }

let code = m[1];
code += "\n;globalThis.__APP=APP;globalThis.__saveStorage=saveStorage;globalThis.__todayIso=todayIso;globalThis.__valideerBackup=valideerBackup;globalThis.__esc=esc;globalThis.__csvCell=csvCell;globalThis.__tickActief=function(){ return !!tickTimer; };globalThis.__iso=iso;globalThis.__pasThemaToe=pasThemaToe;";

function el(){
 return { style:{}, className:"", classList:{ add(){}, remove(){} },
  textContent:"", innerHTML:"", value:"",
  appendChild(){}, remove(){}, click(){}, href:"", download:"" };
}
const els = {};
global.document = {
 getElementById(id){ return els[id] || (els[id] = el()); },
 querySelectorAll(){ return []; },
 querySelector(){ return null; },
 createElement(){ return el(); },
 documentElement:{ _a:{}, setAttribute(k,v){ this._a[k]=v; }, getAttribute(k){ return this._a[k] || null; } },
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
global.Blob = class {};
global.URL = { createObjectURL: () => "blob:x", revokeObjectURL(){} };
global.FileReader = class { readAsText(){} };
global.__intervals = [];
global.setInterval = (fn, ms) => { global.__intervals.push({ fn:fn, ms:ms, cleared:false }); return global.__intervals.length; };
global.clearInterval = (id) => { const it = global.__intervals[id - 1]; if(it){ it.cleared = true; } };
global.setTimeout = () => 0;

let fouten = 0;
function check(naam, ok){
 console.log((ok ? "OK  " : "FAIL") + " " + naam);
 if(!ok){ fouten++; }
}

eval(code);
const APP = globalThis.__APP;
const saveStorage = globalThis.__saveStorage;
const todayIso = globalThis.__todayIso;
const valideerBackup = globalThis.__valideerBackup;
const esc = globalThis.__esc;
const csvCell = globalThis.__csvCell;

check("initialisatie zonder fouten", !!(APP && APP.set && APP.set.dayHrs === 8));

const vandaag = todayIso();
APP.days[vandaag] = { date:vandaag, type:"werk", start:"09:00", end:"17:00", brk:30, note:"testnotitie" };
saveStorage();
APP.render_dashboard();
check("gewerkte tijd correct (7u30 = 450 min)", APP.dagInfo(vandaag).gw === 450);
check("notitie met potlood-teken op dashboard", els["dayDetailHeader"].innerHTML.indexOf("\u270E") >= 0);

const jaar = String(new Date().getFullYear());
const kerst = jaar + "-12-25";
const voor = JSON.stringify(APP.dagInfo(kerst));
APP.sh[jaar] = { "9": kerst };
saveStorage();
check("feestCache-invalidering bij verschuiving", JSON.stringify(APP.dagInfo(kerst)) !== voor);

let gegooid = false;
try{ valideerBackup({ days: "x" }); }catch(e){ gegooid = true; }
check("valideerBackup weigert corrupt bestand", gegooid);
let geaccepteerd = true;
try{ valideerBackup({ days: {} }); }catch(e){ geaccepteerd = false; }
check("valideerBackup accepteert minimale back-up", geaccepteerd);

APP.clock = { started: Date.now() - 3600000, day: vandaag, pausedAt: null, brkBase: 0 };
APP.klokStop();
check("klokStop sluit timer af", APP.clock === null && APP.days[vandaag].type === "werk");

check("saldoTot geeft getal", typeof APP.saldoTot() === "number");

/* halve dag vakantie/ADV */
const dagHf = "2025-07-15";
APP.days[dagHf] = { date:dagHf, type:"vak", half:true, start:"", end:"", brk:0, note:"" };
saveStorage();
const infHf = APP.dagInfo(dagHf);
check("halve vakantiedag: doel 4u", infHf.doel === 240);
check("halve vakantiedag: saldo -4u zonder registratie", infHf.saldo === -240);
const vak = APP.vakInfo(2025);
check("halve vakantiedag: 0,5 dag af van teller", vak.used === 0.5);
const dagAdv = "2025-07-16";
const adVoor = APP.advInfo().saldo;
APP.days[dagAdv] = { date:dagAdv, type:"adv", half:true, start:"", end:"", brk:0, note:"" };
saveStorage();
const ad = APP.advInfo();
check("halve ADV-dag: 4u af van saldo", ad.saldo === adVoor - 240);
APP.days[dagHf].half = false; APP.days[dagHf].type = "werk"; delete APP.days[dagHf].half;
saveStorage();
check("halve dag-vlag bij niet-vak/ADV genegeerd", APP.dagInfo(dagHf).doel === 480);

let gegooidHalf = false;
try{ valideerBackup({ days: (o => (o[dagAdv] = { date:dagAdv, type:"adv", half:"ja" }, o))({}) }); }catch(e){ gegooidHalf = true; }
check("valideerBackup weigert ongeldige half-vlag", gegooidHalf);

/* clock-validatie */
let klokOk = true;
try{ valideerBackup({ days:{}, clock:{ started:Date.now(), day:vandaag, pausedAt:null, brkBase:0 } }); }catch(e){ klokOk = false; }
check("valideerBackup accepteert geldige klokstatus", klokOk);

let klokNullOk = true;
try{ valideerBackup({ days:{}, clock:null }); }catch(e){ klokNullOk = false; }
check("valideerBackup accepteert null-klokstatus", klokNullOk);

let klokZonderClockOk = true;
try{ valideerBackup({ days:{} }); }catch(e){ klokZonderClockOk = false; }
check("valideerBackup accepteert back-up zonder klok", klokZonderClockOk);

let gegooidKlokStarted = false;
try{ valideerBackup({ days:{}, clock:{ started:"gister", day:vandaag } }); }catch(e){ gegooidKlokStarted = true; }
check("valideerBackup weigert ongeldige klok-starttijd", gegooidKlokStarted);

let gegooidKlokDag = false;
try{ valideerBackup({ days:{}, clock:{ started:Date.now(), day:"15-07-2025" } }); }catch(e){ gegooidKlokDag = true; }
check("valideerBackup weigert ongeldige klok-dag", gegooidKlokDag);

let gegooidKlokBrk = false;
try{ valideerBackup({ days:{}, clock:{ started:Date.now(), day:vandaag, brkBase:-5 } }); }catch(e){ gegooidKlokBrk = true; }
check("valideerBackup weigert negatieve klok-pauzebasis", gegooidKlokBrk);

let gegooidKlokType = false;
try{ valideerBackup({ days:{}, clock:"loopt" }); }catch(e){ gegooidKlokType = true; }
check("valideerBackup weigert niet-object klokstatus", gegooidKlokType);

/* optimalisaties: esc, csvCell, caching */
check("esc escaped single quote", esc("test'quote") === "test&#39;quote");
check("esc escaped double quote", esc('test"quote') === "test&quot;quote");
check("esc escaped ampersand", esc("a&b") === "a&amp;b");
check("csvCell prefix dashes", csvCell("-2+3") === "'-2+3");
check("csvCell prefix equals", csvCell("=1+1") === "'=1+1");
check("csvCell prefix at", csvCell("@cmd") === "'@cmd");
check("csvCell prefix tab", csvCell("\tcmd") === "'\tcmd");
check("csvCell quoting bij puntkomma", csvCell("a;b") === '"a;b"');
check("csvCell normale waarde ongewijzigd", csvCell("gewoon") === "gewoon");

/* advInfo caching: zelfde resultaat bij herhaalde aanroep zonder datawijziging */
APP.days = {};
APP.set = { name:"", start:todayIso(), dayHrs:8, weekHrs:40, vacDays:20, vacExtra:0, advPM:8, advStart:0 };
saveStorage();
const adv1 = APP.advInfo();
const adv2 = APP.advInfo();
check("advInfo cache: zelfde object bij herhaalde aanroep", adv1 === adv2);

/* vakInfo caching */
const vak1 = APP.vakInfo(2025);
const vak2 = APP.vakInfo(2025);
check("vakInfo cache: zelfde used-waarde", vak1.used === vak2.used);
check("vakInfo cache: zelfde total-waarde", vak1.total === vak2.total);

/* cache-invalidatie na datawijziging: ADV-dag ajouté verlaagt saldo met 8u (480 min) */
APP.days[vandaag] = { date:vandaag, type:"adv", start:"", end:"", brk:0, note:"" };
saveStorage();
const adv3 = APP.advInfo();
check("advInfo cache geinvalideerd na saveStorage", adv3.saldo === adv1.saldo - 480);

/* saveSettings: expliciete 0 moet behouden blijven (niet vervangen door default) */
els["stDayHrs"].value = "8";
els["stWeekHrs"].value = "40";
els["stVac"].value = "20";
els["stVacExtra"].value = "0";
els["stAdvPM"].value = "0";
els["stAdvStart"].value = "0";
els["stName"].value = "";
els["stStart"].value = vandaag;
APP.saveSettings();
check("saveSettings: advPM=0 blijft 0 (niet default 8)", APP.set.advPM === 0);
check("saveSettings: vacExtra=0 blijft 0", APP.set.vacExtra === 0);
els["stAdvPM"].value = "999";
APP.saveSettings();
check("saveSettings: advPM=999 wordt geclampt naar 100", APP.set.advPM === 100);
els["stDayHrs"].value = "0";
APP.saveSettings();
check("saveSettings: dayHrs=0 wordt geclampt naar 1", APP.set.dayHrs === 1);
els["stDayHrs"].value = "";
APP.saveSettings();
check("saveSettings: lege dayHrs valt terug op default 8", APP.set.dayHrs === 8);

/* vervoer per dag */
APP.days = {}; APP.vt = {}; APP.sh = {};
APP.set = { name:"", start:todayIso(), dayHrs:8, weekHrs:40, vacDays:20, vacExtra:0, advPM:8, advStart:0 };
APP.days[vandaag] = { date:vandaag, type:"werk", start:"09:00", end:"17:00", brk:30, note:"", v:"fiets" };
APP.days["2025-07-02"] = { date:"2025-07-02", type:"werk", start:"09:00", end:"17:00", brk:0, note:"", v:"auto" };
APP.days["2025-07-03"] = { date:"2025-07-03", type:"vak", start:"", end:"", brk:0, note:"", v:"fiets" };
saveStorage();
const vtNu = APP.vtMaandTotalen(vandaag.slice(0, 7));
check("vervoer: fiets-dag geteld in huidige maand", vtNu.fiets === 1);
check("vervoer: geen auto in huidige maand", vtNu.auto === 0);
const vtJul = APP.vtMaandTotalen("2025-07");
check("vervoer: auto-dag geteld in juli", vtJul.auto === 1);
check("vervoer: fiets op vakantiedag telt niet", vtJul.fiets === 0);
APP.vt["2025-07"] = { bike:3, car:2, note:"oud" };
const vtLeg = APP.vtMaandTotalen("2025-07");
check("vervoer: legacy handmatige aantallen behouden", vtLeg.legFiets === 3 && vtLeg.legAuto === 2 && vtLeg.note === "oud");

let gegooidV = false;
try{ valideerBackup({ days:{ "2025-07-04":{ date:"2025-07-04", type:"werk", v:"trein" } } }); }catch(e){ gegooidV = true; }
check("valideerBackup weigert ongeldig vervoer", gegooidV);
let vOk = true;
try{ valideerBackup({ days:{ "2025-07-04":{ date:"2025-07-04", type:"werk", v:"fiets" } } }); }catch(e){ vOk = false; }
check("valideerBackup accepteert fiets", vOk);

/* dag bewerken met vervoer-chips */
const byId = id => document.getElementById(id);
byId("editDate").value = "2025-07-05";
byId("editStart").value = "09:00";
byId("editEnd").value = "17:30";
byId("editBreak").value = "30";
byId("editNote").value = "";
byId("editHalf").checked = false;
APP.setDagType("werk");
APP.setVervoer("auto");
check("setDagType zet verborgen type-veld", byId("editType").value === "werk");
check("setDagType markeert actieve chip", byId("chipTypeWerk").className.indexOf("active") >= 0);
check("setVervoer markeert actieve chip", byId("chipVervoerAuto").className.indexOf("active") >= 0);
APP.saveEdit();
check("saveEdit slaat vervoer op bij werk-dag", APP.days["2025-07-05"] && APP.days["2025-07-05"].v === "auto");
APP.openEdit("2025-07-05");
check("openEdit herstelt vervoer-keuze", byId("editVervoer").value === "auto");
APP.setDagType("vak");
APP.saveEdit();
check("saveEdit verwijdert vervoer bij niet-werk-dag", !APP.days["2025-07-05"].v);

/* klokStart behoudt vervoer */
APP.days[vandaag] = { date:vandaag, type:"werk", start:"09:00", end:"", brk:0, note:"", v:"fiets" };
APP.clock = null;
APP.klokStart();
check("klokStart behoudt vervoer", APP.days[vandaag].v === "fiets");
APP.klokStop();

/* refreshAll start/stopt de tick-interval mee met de klokstatus */
APP.clock = { started: Date.now() - 60000, day: vandaag, pausedAt: null, brkBase: 0 };
APP.refreshAll();
check("refreshAll start tick-interval bij actieve klok", globalThis.__tickActief());
APP.clock = null;
APP.refreshAll();
check("refreshAll stopt tick-interval zonder klok", !globalThis.__tickActief());

/* pasDataToe: gedeelde logica voor sync en restore */
APP.set = { name:"", start:vandaag, dayHrs:8, weekHrs:40, vacDays:20, vacExtra:0, advPM:8, advStart:0 };
APP.pasDataToe({ days:{}, set:{ advPM:5 } }, false);
check("pasDataToe sync: aanwezige instellingen overschreven", APP.set.advPM === 5);
check("pasDataToe sync: ontbrekende instellingen blijven behouden", APP.set.dayHrs === 8);
APP.set.dayHrs = 12;
APP.pasDataToe({ days:{} }, true);
check("pasDataToe restore: ontbrekende instellingen vallen terug op default", APP.set.dayHrs === 8);
APP.pasDataToe({ days:{}, clock:{ started:Date.now(), day:vandaag, pausedAt:null, brkBase:0 } }, false);
check("pasDataToe: klok overgenomen en tick gestart", !!APP.clock && globalThis.__tickActief());
APP.clock = null;
APP.refreshAll();

/* back-upversie en back-upherinnering */
let versieOk = true;
try{ valideerBackup({ days:{}, versie:1 }); }catch(e){ versieOk = false; }
check("valideerBackup accepteert versie 1", versieOk);
let versieFout = false;
try{ valideerBackup({ days:{}, versie:2 }); }catch(e){ versieFout = true; }
check("valideerBackup weigert onbekende back-upversie", versieFout);

localStorage.removeItem("hrs_lastBackup");
APP.checkBackupHerinnering();
check("herinnering toont bij nooit geëxporteerd", els["backupBanner"].style.display === "block");
localStorage.setItem("hrs_lastBackup", String(Date.now() - 40 * 86400000));
APP.checkBackupHerinnering();
check("herinnering toont bij back-up ouder dan 30 dagen", els["backupBanner"].style.display === "block");
check("herinneringstekst noemt aantal dagen", els["backupBannerText"].textContent.indexOf("40 dagen") >= 0);
localStorage.setItem("hrs_lastBackup", String(Date.now()));
APP.checkBackupHerinnering();
check("herinnering verborgen bij recente back-up", els["backupBanner"].style.display === "none");
els["backupBanner"].style.display = "block";
APP.backup();
check("backup registreert hrs_lastBackup", !!localStorage.getItem("hrs_lastBackup"));
check("backup verbergt de herinnering", els["backupBanner"].style.display === "none");

/* thema (dark mode) */
APP.set.theme = "dark";
globalThis.__pasThemaToe();
check("thema dark zet data-theme", document.documentElement.getAttribute("data-theme") === "dark");
APP.set.theme = "light";
globalThis.__pasThemaToe();
check("thema light zet data-theme", document.documentElement.getAttribute("data-theme") === "light");
APP.set.theme = "system";
globalThis.__pasThemaToe();
check("thema system zonder matchMedia valt terug op light", document.documentElement.getAttribute("data-theme") === "light");
let themaFout = false;
try{ valideerBackup({ days:{}, set:{ theme:"blauw" } }); }catch(e){ themaFout = true; }
check("valideerBackup weigert ongeldig thema", themaFout);
let themaOk = true;
try{ valideerBackup({ days:{}, set:{ theme:"dark" } }); }catch(e){ themaOk = false; }
check("valideerBackup accepteert donker thema", themaOk);
els["stTheme"].value = "dark";
APP.saveSettings();
check("saveSettings slaat thema op", APP.set.theme === "dark");
APP.set.theme = "system";
check("dark mode: color-scheme voor native velden", /:root\[data-theme="dark"\]\{[^}]*color-scheme:dark/.test(html));
check("dark mode: badges met donkere tekst", html.indexOf(':root[data-theme="dark"] .badge{color:#12121c}') >= 0);
check("dark mode: diepere gradiënten voor witte tekst", html.indexOf("--grad-from:#5f4bd8") >= 0 && html.indexOf("--timer-to:#c0b5ff") >= 0);
APP.render_dashboard();
check("dashboard: headline-tegel aanwezig", els["dashboardStats"].innerHTML.indexOf("stat-tile headline") >= 0);
check("dashboard: headline toont Deze week", els["dashboardStats"].innerHTML.indexOf("Deze week") >= 0);
APP.render_kalender();
check("kalender: dagen zijn knoppen", els["calGrid"].innerHTML.indexOf('<button type="button" class="cal-cell') >= 0);

/* week-signaal voor ontbrekende dagen */
APP.days = {};
APP.days["2026-11-09"] = { date:"2026-11-09", type:"werk", start:"09:00", end:"17:00", brk:0, note:"" };
saveStorage();
APP.checkWeekSignal("2026-11-11");
check("weeksignaal: banner bij ontbrekende dag", els["weekBanner"].style.display === "block");
check("weeksignaal: tekst noemt ontbrekende dag", els["weekBannerText"].textContent.indexOf("10/11/2026") >= 0);
check("weeksignaal: eerste ontbrekende dag gezet", APP.weekFirstMissing === "2026-11-10");
APP.days["2026-11-10"] = { date:"2026-11-10", type:"werk", start:"09:00", end:"17:00", brk:0, note:"" };
saveStorage();
APP.checkWeekSignal("2026-11-11");
check("weeksignaal: banner verdwijnt na invullen", els["weekBanner"].style.display === "none");
delete APP.days["2026-11-10"];
saveStorage();
APP.checkWeekSignal("2026-11-11");
APP.dismissWeekSignal("2026-11-11");
APP.checkWeekSignal("2026-11-11");
check("weeksignaal: later verbergt voor deze week", els["weekBanner"].style.display === "none");

/* arbeidstijdrapport (week en maand) */
APP.days = {};
APP.days["2026-11-09"] = { date:"2026-11-09", type:"werk", start:"09:00", end:"17:00", brk:30, note:"" };
APP.days["2026-11-10"] = { date:"2026-11-10", type:"vak", start:"", end:"", brk:0, note:"" };
APP.days["2026-11-11"] = { date:"2026-11-11", type:"werk", start:"08:00", end:"12:00", brk:0, note:"" };
APP.set.name = "Jan Janssens";
saveStorage();
els["wkDate"].value = "2026-11-11";
APP.printWeekRapport();
const wr = els["printArea"].innerHTML;
check("weekrapport: titel registratie van arbeidstijd", wr.indexOf("Registratie van arbeidstijd") >= 0);
check("weekrapport: weekperiode in hoofding", wr.indexOf("09/11/2026") >= 0 && wr.indexOf("15/11/2026") >= 0);
check("weekrapport: naam werknemer in hoofding", wr.indexOf("Jan Janssens") >= 0);
check("weekrapport: dagrijen met begin- en eindtijd", wr.indexOf("09:00") >= 0 && wr.indexOf("17:00") >= 0 && wr.indexOf("08:00") >= 0);
check("weekrapport: gewerkte uren per dag (7:30 en 4:00)", wr.indexOf("07:30") >= 0 && wr.indexOf("04:00") >= 0);
check("weekrapport: weektotaal 11:30", wr.indexOf("11:30") >= 0);
check("weekrapport: vrije zaterdag weggelaten", wr.indexOf("14/11/2026") < 0);
check("weekrapport: handtekeningsvelden", wr.indexOf("Handtekening werknemer") >= 0 && wr.indexOf("Handtekening werkgever") >= 0);
check("weekrapport: gegenereerd-op-voettekst", wr.indexOf("Gegenereerd op") >= 0);

els["mnInput"].value = "2026-11";
APP.printMaandRapport();
const mr = els["printArea"].innerHTML;
check("maandrapport: maand in hoofding", mr.indexOf("november 2026") >= 0);
check("maandrapport: weektotalen aanwezig", mr.indexOf("Weektotaal") >= 0);
check("maandrapport: maandtotaal 11:30", mr.indexOf("11:30") >= 0);
check("maandrapport: handtekeningsvelden", mr.indexOf("Handtekening werknemer") >= 0 && mr.indexOf("Handtekening werkgever") >= 0);

const morgen = new Date(); morgen.setDate(morgen.getDate() + 1);
const mDs = globalThis.__iso(morgen);
APP.days[mDs] = { date:mDs, type:"werk", start:"10:00", end:"12:00", brk:0, note:"" };
saveStorage();
els["wkDate"].value = vandaag;
APP.printWeekRapport();
check("weekrapport: toekomstige dagen uitgesloten", els["printArea"].innerHTML.indexOf(mDs.split("-").reverse().join("/")) < 0);
delete APP.days[mDs];
APP.set.name = "";
saveStorage();

(async function(){
 /* checkSyncNieuwer: ongeldig sync-bestand geeft een melding en wordt niet geladen */
 APP.syncHandle = {
  name:"test.json",
  getFile: () => Promise.resolve({ text: () => Promise.resolve(JSON.stringify({
   days:{ "2025-07-04":{ date:"2025-07-04", type:"werk", v:"trein" } },
   saved: new Date(Date.now() + 3600000).toISOString()
  })) })
 };
 els["notification"].textContent = "";
 APP.checkSyncNieuwer();
 await new Promise(r => setImmediate(r));
 check("checkSyncNieuwer meldt ongeldig sync-bestand", els["notification"].textContent.indexOf("ongeldig") >= 0);
 check("checkSyncNieuwer laadt ongeldig bestand niet", !APP.days["2025-07-04"]);

 /* checkSyncNieuwer: geldig nieuwer bestand wordt geladen (confirm-stub = true) */
 APP.syncHandle = {
  name:"test.json",
  getFile: () => Promise.resolve({ text: () => Promise.resolve(JSON.stringify({
   days:{ "2025-07-06":{ date:"2025-07-06", type:"werk", start:"09:00", end:"17:00", brk:0 } },
   saved: new Date(Date.now() + 3600000).toISOString()
  })) })
 };
 APP.checkSyncNieuwer();
 await new Promise(r => setImmediate(r));
 check("checkSyncNieuwer laadt geldig nieuwer bestand", !!APP.days["2025-07-06"]);
 APP.syncHandle = null;

 if(fouten){ console.error(fouten + " test(en) gefaald"); process.exit(1); }
 console.log("Alle rooktests geslaagd");
})().catch(function(e){ console.error(e); process.exit(1); });
