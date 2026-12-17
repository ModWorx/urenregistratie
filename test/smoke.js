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
code += "\n;globalThis.__APP=APP;globalThis.__saveStorage=saveStorage;globalThis.__todayIso=todayIso;globalThis.__valideerBackup=valideerBackup;globalThis.__esc=esc;globalThis.__csvCell=csvCell;";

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
global.Blob = class {};
global.URL = { createObjectURL: () => "blob:x", revokeObjectURL(){} };
global.FileReader = class { readAsText(){} };
global.setInterval = () => 0;
global.clearInterval = () => {};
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

if(fouten){ console.error(fouten + " test(en) gefaald"); process.exit(1); }
console.log("Alle rooktests geslaagd");
