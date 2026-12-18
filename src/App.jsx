import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle, ArrowLeft, ArrowLeftRight, BarChart3, Bell, Camera, Eye, BatteryFull, Check, CheckCircle2, ChevronDown, ChevronRight, Copy, CreditCard,
  Download, FileUp, Fingerprint, Info, KeyRound, Loader2, Lock, Mail, MapPin, MessageSquare, Receipt, Repeat, RotateCcw,
  Router, ScanFace, ScanLine, Search, Shuffle, ShieldCheck, Signal, Smartphone, Unlock, User, Users, Vote, Wand2, Wifi,
} from "lucide-react";

/* ------------------------------------------------------------------ */
/* Datos simulados                                                     */
/* ------------------------------------------------------------------ */

const LISTAS = [
  { id: "l2", num: "2", nombre: "Unidad Federal", color: "#1668b8", cand: ["Sergio Álvarez", "Marta Pereyra"] },
  { id: "l14", num: "14", nombre: "Renovación y Producción", color: "#c9791a", cand: ["Sofía Romero", "Carlos Benítez"] },
  { id: "l27", num: "27", nombre: "Frente Amplio Nacional", color: "#7a3ea8", cand: ["Julián Medina", "Laura Quiroga"] },
  { id: "bl", num: "", nombre: "Voto en Blanco", color: "#75838f" },
];

const CODIGO_DEMO = "482910";
const LIMITE_IP = 3;
const APODERADOS = 7, QUORUM = 5;
const NOMBRES_APOD = ["Lista 2 (titular)", "Lista 2 (suplente)", "Lista 14 (titular)", "Lista 14 (suplente)", "Lista 27 (titular)", "Lista 27 (suplente)", "Junta Electoral"];
const PASOS = [
  "Bienvenida y reglas", "Identidad y padrón", "Doble sobre",
  "Boleta única digital", "Emisión cifrada", "Comprobante",
];
const CLAVE_PADRON = "voto-abierto-padron-v1";

const FORM_VACIO = { dni: "", tramite: "", cel: "", codigo: "", sms: "no", doc: "no", selfie: "no" };

const nf = new Intl.NumberFormat("es-AR");
const pf = new Intl.NumberFormat("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const miles = (n) => nf.format(n);
const pf2 = new Intl.NumberFormat("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (n, t) => { const v = t ? (n / t) * 100 : 0; return (v > 0 && v < 1 ? pf2 : pf).format(v) + "%"; };
const azar = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const digitos = (v, max) => v.replace(/\D/g, "").slice(0, max);
const corto = (h) => h.slice(0, 8) + "..." + h.slice(-4);
const nuevoHash = () => "0x" + Array.from({ length: 64 }, () => azar(0, 15).toString(16)).join("");
const hora = () => new Date().toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false });
const enmascarar = (dni) => dni.slice(0, 2) + ".***.*" + dni.slice(-2);

// Padrón de prueba: 400 personas ficticias, siempre las mismas
function padronDePrueba() {
  let semilla = 20261217;
  const r = () => ((semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648);
  const elegir = (a) => a[Math.floor(r() * a.length)];
  const NOMBRES = ["María", "Juan", "Lucía", "Carlos", "Sofía", "Jorge", "Ana", "Diego", "Laura", "Martín", "Silvia", "Pablo", "Graciela", "Federico", "Valeria", "Ramón", "Natalia", "Héctor", "Claudia", "Sergio"];
  const APELLIDOS = ["González", "Rodríguez", "Gómez", "Fernández", "López", "Díaz", "Martínez", "Pérez", "Romero", "Sosa", "Álvarez", "Torres", "Ruiz", "Ramírez", "Flores", "Acosta", "Benítez", "Medina", "Herrera", "Suárez"];
  const MAPA = [
    ["Buenos Aires", ["La Matanza", "Quilmes", "La Plata", "Lomas de Zamora", "Merlo", "Avellaneda"], 0.46],
    ["CABA", ["Comuna 4", "Comuna 7", "Comuna 8", "Comuna 15"], 0.12],
    ["Córdoba", ["Capital", "Río Cuarto", "Villa María"], 0.1],
    ["Santa Fe", ["Rosario", "Santa Fe", "Rafaela"], 0.1],
    ["Tucumán", ["San Miguel de Tucumán", "Tafí Viejo"], 0.07],
    ["Mendoza", ["Capital", "Guaymallén", "Las Heras"], 0.06],
    ["Chaco", ["Resistencia", "Presidencia Roque Sáenz Peña"], 0.05],
    ["Salta", ["Capital", "Orán"], 0.04],
  ];
  const AFIL = ["PJ", "PJ", "PJ", "Frente Renovador", "Kolina", "Independiente", "Independiente"];
  const vistos = new Set(), lista = [];
  while (lista.length < 400) {
    const dni = String(Math.floor(14000000 + r() * 32000000));
    if (vistos.has(dni)) continue;
    vistos.add(dni);
    let x = r(), i = 0;
    while (i < MAPA.length - 1 && (x -= MAPA[i][2]) > 0) i++;
    lista.push({ dni, nombre: elegir(NOMBRES) + " " + elegir(APELLIDOS), prov: MAPA[i][0], dist: elegir(MAPA[i][1]), afil: elegir(AFIL) });
  }
  return lista;
}
const PADRON_PRUEBA = padronDePrueba();

/* Lectura de padrones desde CSV o Excel ----------------------------- */

const normal = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

function filasDesdeCSV(texto) {
  const lineas = texto.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  if (!lineas.length) return [];
  const cab = lineas[0];
  const sep = [";", "\t", ","].map((c) => [c, cab.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const partir = (l) => {
    const out = []; let cur = "", q = false;
    for (let i = 0; i < l.length; i++) {
      const c = l[i];
      if (c === '"') { if (q && l[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
      else if (c === sep && !q) { out.push(cur); cur = ""; }
      else cur += c;
    }
    out.push(cur);
    return out.map((v) => v.trim());
  };
  // Las filas se parten recién cuando se recorren: un padrón de millones no se duplica en memoria
  return {
    cab: partir(lineas[0]),
    length: lineas.length,
    cada: (fn) => { for (let i = 1; i < lineas.length; i++) { const l = lineas[i]; fn(l.indexOf('"') < 0 ? l.split(sep).map((v) => v.trim()) : partir(l)); } },
  };
}

// Recibe filas (la primera es el encabezado) y devuelve { padron, avisos }
// extra: datos generales del archivo (por ejemplo, distrito y partido de un padrón de la Justicia Electoral)
function armarPadron(filas, extra = {}) {
  if (!filas.length) return { padron: [], avisos: ["El archivo está vacío."] };
  const cab = (filas.cab || filas[0]).map(normal);
  const recorrer = filas.cada || ((fn) => filas.slice(1).forEach(fn));
  // Busca por orden de preferencia: primero el nombre exacto, después el que empieza igual
  const col = (...nombres) => {
    for (const n of nombres) { const i = cab.indexOf(n); if (i >= 0) return i; }
    for (const n of nombres) { const i = cab.findIndex((c) => c.startsWith(n + " ") && !c.startsWith("cod")); if (i >= 0) return i; }
    return -1;
  };
  const cDni = col("dni", "matricula", "nro documento", "numero documento", "numero de documento", "nro doc", "documento", "doc");
  const cNomApe = col("nombre y apellido", "apellido y nombre", "apellido y nombres", "nombre completo", "apellidos y nombres");
  const cNom = cNomApe >= 0 ? -1 : col("nombre", "nombres");
  const cApe = cNomApe >= 0 ? -1 : col("apellido", "apellidos");
  const cProv = col("provincia", "prov");
  let cDist = col("distrito", "municipio", "seccion", "comuna", "localidad", "departamento", "ciudad");
  let cAfil = col("afiliacion", "agrupacion", "espacio", "partido politico", "afiliado a");
  if (cDist < 0) cDist = col("partido");
  else if (cAfil < 0) cAfil = col("partido");
  const avisos = [];
  if (cDni < 0) return { padron: [], avisos: ["No encontré una columna de DNI. El encabezado tiene que incluir una columna llamada DNI, Documento o Matrícula."] };
  const provFija = cProv < 0 ? extra.prov || "" : "";
  if (cProv < 0) avisos.push(provFija ? `El archivo no tiene columna de provincia: se tomó el distrito del archivo (${provFija}).` : "No hay columna de provincia: todos quedan en \"Sin provincia\".");
  if (cDist < 0) avisos.push("No hay columna de distrito, sección o municipio: todos quedan en \"Sin distrito\".");
  // Se arma el índice por DNI y los conteos mientras se lee, y se reutilizan los textos repetidos
  // (provincia, distrito, afiliación) para que un padrón de millones entre en memoria
  const padron = [], idx = new Map(), provs = new Map(), textos = new Map();
  const unico = (t) => { let u = textos.get(t); if (u === undefined) { textos.set(t, t); u = t; } return u; };
  let malos = 0, repetidos = 0;
  recorrer((f) => {
    if (!f.some((v) => String(v).trim())) return;
    const dni = String(f[cDni] ?? "").replace(/\D/g, "").replace(/^0+/, "");
    if (dni.length < 3 || dni.length > 9) { malos++; return; }
    if (idx.has(+dni)) { repetidos++; return; }
    const v = (i) => (i >= 0 ? String(f[i] ?? "").trim() : "");
    const nombre = v(cNomApe) || [v(cNom), v(cApe)].filter(Boolean).join(" ") || "Sin nombre";
    const p = { dni, nombre, prov: unico(v(cProv) || provFija || "Sin provincia"), dist: unico(v(cDist) || "Sin distrito"), afil: unico(v(cAfil) || extra.afil || "") };
    idx.set(+dni, padron.length);
    padron.push(p);
    let a = provs.get(p.prov); if (!a) provs.set(p.prov, (a = { nombre: p.prov, hab: 0, dist: new Map() }));
    let d = a.dist.get(p.dist); if (!d) a.dist.set(p.dist, (d = { nombre: p.dist, hab: 0 }));
    a.hab++; d.hab++;
  });
  ESTRUCTURAS.set(padron, { idx, prov: provs });
  if (malos) avisos.push(`${malos} filas sin un DNI válido quedaron afuera.`);
  if (repetidos) avisos.push(`${repetidos} DNI repetidos se cargaron una sola vez.`);
  return { padron, avisos };
}

function cargarScript(src) {
  return new Promise((ok, mal) => {
    const s = document.createElement("script");
    s.src = src; s.onload = ok; s.onerror = () => mal(new Error("No se pudo cargar el lector de Excel."));
    document.head.appendChild(s);
  });
}

// Devuelve { filas, extra }. En Excel usa la hoja con más filas y lee una hoja de parámetros si la hay.
async function leerArchivo(file) {
  const nombre = file.name.toLowerCase();
  if (/\.(xlsx|xls|ods)$/.test(nombre)) {
    if (!window.XLSX) await cargarScript("./vendor/xlsx.full.min.js");
    const wb = window.XLSX.read(await file.arrayBuffer(), { type: "array" });
    const hojas = wb.SheetNames.map((n) => window.XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: false, defval: "" }).filter((r) => r.some((v) => String(v).trim())));
    const extra = {};
    hojas.forEach((h) => h.forEach((r) => {
      const k = normal(r[0]), val = String(r[1] || "").trim();
      if (r.filter((v) => String(v).trim()).length !== 2 || !val || val === "-") return;
      if (k === "distrito" || k === "provincia") extra.prov = extra.prov || val;
      if (k === "sigla partido") extra.afil = val;
    }));
    const filas = hojas.reduce((a, h) => (h.length > a.length ? h : a), []);
    return { filas, extra };
  }
  return { filas: filasDesdeCSV(await file.text()), extra: {} };
}

// Huella del padrón: se calcula por bloques de 200.000 personas y después se combinan (sirve para millones)
async function huella(padron) {
  try {
    const partes = [];
    for (let i = 0; i < padron.length; i += 200000) {
      const txt = padron.slice(i, i + 200000).map((p) => p.dni + "|" + p.prov + "|" + p.dist).join("\n");
      partes.push(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(txt))));
      await new Promise((r) => setTimeout(r, 0));
    }
    const todo = new Uint8Array(partes.length * 32); partes.forEach((h, k) => todo.set(h, k * 32));
    const b = await crypto.subtle.digest("SHA-256", todo);
    return "0x" + Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join("");
  } catch (e) { return ""; }
}

// Índice por DNI y cantidad de habilitados por provincia y distrito: se arma una sola vez por padrón
const ESTRUCTURAS = new WeakMap();
function estructura(padron) {
  let e = ESTRUCTURAS.get(padron);
  if (e) return e;
  const idx = new Map(), prov = new Map();
  for (let i = 0; i < padron.length; i++) {
    const p = padron[i];
    idx.set(+p.dni, i);
    let a = prov.get(p.prov); if (!a) prov.set(p.prov, (a = { nombre: p.prov, hab: 0, dist: new Map() }));
    let d = a.dist.get(p.dist); if (!d) a.dist.set(p.dist, (d = { nombre: p.dist, hab: 0 }));
    a.hab++; d.hab++;
  }
  e = { idx, prov };
  ESTRUCTURAS.set(padron, e);
  return e;
}
function buscarDni(padron, dni) { const i = estructura(padron).idx.get(+dni); return i === undefined ? null : padron[i]; }
function personaAlAzar(padron, votaron) {
  for (let k = 0; k < 50; k++) { const p = padron[azar(0, padron.length - 1)]; if (!votaron[p.dni]) return p; }
  return padron[azar(0, padron.length - 1)];
}

// Se guarda compacto (los nombres de provincia, distrito y afiliación una sola vez) para que entren padrones grandes
function guardarPadron(dato) {
  try {
    if (!dato) { localStorage.removeItem(CLAVE_PADRON); return true; }
    if (dato.padron.length > 150000) { localStorage.removeItem(CLAVE_PADRON); return false; }
    const tablas = { prov: [], dist: [], afil: [] }, idx = {};
    const i = (t, v) => { const k = t + "|" + v; if (!(k in idx)) { idx[k] = tablas[t].length; tablas[t].push(v); } return idx[k]; };
    const filas = dato.padron.map((p) => [p.dni, p.nombre, i("prov", p.prov), i("dist", p.dist), i("afil", p.afil || "")]);
    localStorage.setItem(CLAVE_PADRON, JSON.stringify({ v: 2, fuente: dato.fuente, ...tablas, filas }));
    return true;
  } catch (e) { try { localStorage.removeItem(CLAVE_PADRON); } catch (x) { /* nada */ } return false; }
}
function padronGuardado() {
  try {
    const d = JSON.parse(localStorage.getItem(CLAVE_PADRON) || "null");
    if (!d) return null;
    if (d.v === 2 && d.filas && d.filas.length) return { fuente: d.fuente, padron: d.filas.map(([dni, nombre, a, b, c]) => ({ dni, nombre, prov: d.prov[a], dist: d.dist[b], afil: d.afil[c] })) };
    return d.padron && d.padron.length ? d : null;
  } catch (e) { return null; }
}

// Preferencias simuladas para los votos de otros ciudadanos
function listaAzar(prov) {
  let h = 0; for (const c of prov) h = (h * 31 + c.charCodeAt(0)) % 997;
  const a = 30 + (h % 12), b = 28 + ((h >> 2) % 12), c = 24 + ((h >> 4) % 10);
  const x = Math.random() * 100;
  return x < a ? "l2" : x < a + b ? "l14" : x < a + b + c ? "l27" : "bl";
}

function estadoInicial() {
  const g = padronGuardado();
  return {
    tab: "voto", sub: "padron", paso: 0,
    padron: g ? g.padron : PADRON_PRUEBA,
    fuente: g ? g.fuente : "Padrón de prueba (400 personas ficticias)",
    avisosPadron: [],
    votaron: {}, urna: [], alertas: [],
    bloque: 1, ip: "190.18.xxx.xx", redNombre: "Wi-Fi", ipUsados: 0,
    f: FORM_VACIO, sel: null, voto: null, anterior: null, previo: null,
    filtro: "", abierta: "", q: "", buscado: "", auto: false,
    cerrada: false, escrutinio: 0, claves: [], filtroRes: "",
    cierre: Date.now() + (6 * 60 + 42) * 60000,
  };
}
/* ------------------------------------------------------------------ */
/* Estilos propios (lo que Tailwind no trae de fábrica)                */
/* ------------------------------------------------------------------ */

const CSS = `
.va{font-family:Archivo,"Helvetica Neue",Arial,sans-serif;color:#10263d;color-scheme:light}
.va h1,.va h2,.va .ancha{font-stretch:112%}
.va h1:focus{outline:none}
.va-alto{height:100vh;height:100dvh}
.va-bandera{border-bottom:4px solid #f6b40e}
@media(min-width:640px){.va-fondo{background:radial-gradient(ellipse at 50% 0%,#ffffff 0%,#e4f0fb 45%,#b9d7f1 100%)}}
@media(max-width:639px){.va-seguro{padding-top:env(safe-area-inset-top)}}
.va-celeste{background:#cfe4f6}.va-azul{background:linear-gradient(180deg,#3d86c8,#2a6aa8)}.va-azul-t{color:#0d3a6b}
.va-btn{background:linear-gradient(180deg,#4a95d6,#2f7cc4);color:#fff;box-shadow:inset 0 0 0 2px #f2b51d,0 6px 14px -6px rgba(47,124,196,.6);text-transform:uppercase;letter-spacing:.04em}.va-btn:hover:not(:disabled){background:#2a70b2}
.va-cabecera{background:linear-gradient(180deg,#84bdea 0%,#5a9fd8 55%,#3f86c8 100%)}
.va-hoja{background:#eef5fb}
.va-tarjeta{background:#fff;border-radius:18px;box-shadow:0 1px 2px rgba(13,58,107,.08),0 8px 20px -12px rgba(13,58,107,.25)}
.va-btn:disabled{background:#dbe3ea;color:#5b6b7a;box-shadow:none;cursor:not-allowed}
.va-13{font-size:13px;line-height:1.45}
.va button:focus-visible,.va input:focus-visible,.va select:focus-visible{outline:3px solid #f2b51d;outline-offset:2px}
.va-num{font-variant-numeric:tabular-nums}
.va-hash{font-family:ui-monospace,Menlo,Consolas,monospace;overflow-wrap:anywhere}
.va-barra{transition:width .7s cubic-bezier(.2,.7,.2,1)}
.va-entra{animation:vaEntra .32s ease-out backwards}
.va-pop{animation:vaPop .4s cubic-bezier(.2,1.5,.4,1) both}
.va-cae{animation:vaCae 2.5s cubic-bezier(.5,0,.3,1) both}
.va-scan{animation:vaScan 1s ease-in-out infinite alternate}
.va-izq{animation:vaIzq .7s .35s cubic-bezier(.2,.7,.2,1) both}
.va-der{animation:vaDer .7s .35s cubic-bezier(.2,.7,.2,1) both}
.va-punto{animation:vaPop .25s both}
.va-troquel{background-image:radial-gradient(circle at 6px 0,transparent 4px,#fff 4.5px);background-size:12px 8px;background-repeat:repeat-x;height:8px}
.va-marco{width:100%;height:100%}
@media(min-width:640px){.va-marco{width:404px;height:min(860px,calc(100% - 32px));border-radius:50px;padding:10px;background:#16202b;box-shadow:0 0 0 2px #3c4a59,0 30px 60px -18px rgba(8,34,64,.65)}
.va-pantalla{border-radius:40px}}
.va-lado{display:none}
@media(min-width:1080px){.va-lado{display:block;width:260px}}
@keyframes vaEntra{from{opacity:0;transform:translateX(14px)}}
@keyframes vaPop{from{opacity:0;transform:scale(.6)}}
@keyframes vaCae{0%,12%{transform:translateY(-34px)}70%,100%{transform:translateY(112px)}}
@keyframes vaParp{0%,70%,100%{transform:scaleY(1)}80%,90%{transform:scaleY(.1)}}
@keyframes vaVaiven{0%,100%{transform:translateX(-3px)}50%{transform:translateX(3px)}}
.va-parpadeo{animation:vaParp 1.8s ease-in-out infinite}.va-vaiven{animation:vaVaiven 1.2s ease-in-out infinite}
@keyframes vaScan{from{top:6%}to{top:92%}}
@keyframes vaIzq{from{transform:translateX(16px)}}
@keyframes vaDer{from{transform:translateX(-16px)}}
@media(prefers-reduced-motion:reduce){.va *{animation-duration:.01ms!important;animation-delay:0s!important;transition:none!important}}
`;

/* ------------------------------------------------------------------ */
/* Piezas compartidas                                                  */
/* ------------------------------------------------------------------ */

function Boton({ children, icono: I, className = "", ...p }) {
  return (
    <button type="button" {...p}
      className={"va-btn w-full rounded-xl px-4 py-3 font-semibold text-base flex items-center justify-center gap-2 transition-colors " + className}>
      {I && <I size={19} aria-hidden="true" />}{children}
    </button>
  );
}

function Secundario({ children, icono: I, className = "", ...p }) {
  return (
    <button type="button" {...p}
      className={"rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold va-azul-t flex items-center justify-center gap-2 hover:bg-slate-50 disabled:text-slate-500 disabled:bg-slate-100 disabled:cursor-not-allowed transition-colors " + className}>
      {I && <I size={17} aria-hidden="true" className="shrink-0" />}{children}
    </button>
  );
}

function Titulo({ children, className = "" }) {
  const r = useRef(null);
  useEffect(() => { r.current && r.current.focus({ preventScroll: true }); }, []);
  return <h1 ref={r} tabIndex={-1} className={"text-2xl leading-tight font-bold va-azul-t " + className}>{children}</h1>;
}

// Sol de Mayo simplificado: 16 rayos rectos y 16 ondulados alrededor de un disco dorado
function Sol({ size = 40, className = "" }) {
  const rayos = [];
  for (let i = 0; i < 32; i++) {
    const a = (i * Math.PI) / 16, recto = i % 2 === 0;
    const r1 = 21, r2 = recto ? 46 : 42;
    const x1 = 50 + Math.cos(a) * r1, y1 = 50 + Math.sin(a) * r1, x2 = 50 + Math.cos(a) * r2, y2 = 50 + Math.sin(a) * r2;
    if (recto) {
      const px = -Math.sin(a) * 3.2, py = Math.cos(a) * 3.2;
      rayos.push(<path key={i} d={`M${x1 + px} ${y1 + py}L${x2} ${y2}L${x1 - px} ${y1 - py}Z`} fill="#f6b40e" stroke="#85340a" strokeWidth="0.8" />);
    } else {
      const mx = 50 + Math.cos(a + 0.06) * (r1 + r2) / 2, my = 50 + Math.sin(a + 0.06) * (r1 + r2) / 2;
      rayos.push(<path key={i} d={`M${x1} ${y1}Q${mx} ${my} ${x2} ${y2}`} fill="none" stroke="#f6b40e" strokeWidth="2.6" strokeLinecap="round" />);
    }
  }
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={className} aria-hidden="true">
      {rayos}
      <circle cx="50" cy="50" r="21" fill="#f6b40e" stroke="#85340a" strokeWidth="1.2" />
      <path d="M41 46q2-2 4 0M55 46q2-2 4 0M45 58q5 4 10 0" fill="none" stroke="#85340a" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function Logo() {
  return (
    <svg width="38" height="38" viewBox="0 0 36 36" aria-hidden="true">
      <rect width="36" height="36" rx="9" fill="#fff" />
      <path d="M0 9a9 9 0 0 1 9-9h18a9 9 0 0 1 9 9v3H0z" fill="#74acdf" />
      <path d="M0 24h36v3a9 9 0 0 1-9 9H9a9 9 0 0 1-9-9z" fill="#74acdf" />
      <circle cx="18" cy="18" r="4.2" fill="#f6b40e" stroke="#85340a" strokeWidth=".6" />
      {Array.from({ length: 16 }, (_, i) => { const a = (i * Math.PI) / 8; return <path key={i} d={`M${18 + Math.cos(a) * 4.6} ${18 + Math.sin(a) * 4.6}L${18 + Math.cos(a) * 6.6} ${18 + Math.sin(a) * 6.6}`} stroke="#f6b40e" strokeWidth="1.1" strokeLinecap="round" />; })}
    </svg>
  );
}

// Urna con boleta: portada y pantalla de emisión
function Urna({ animada, className = "" }) {
  return (
    <svg viewBox="0 0 320 200" className={className} aria-hidden="true">
      <defs><clipPath id={animada ? "vaCorteA" : "vaCorteB"}><path d="M0-60h320v172H0z" /></clipPath></defs>
      <ellipse cx="160" cy="188" rx="128" ry="10" fill="#4f8dc6" />
      <path d="M72 96l22-18h132l22 18z" fill="#d9e8f5" />
      <path d="M104 88h112l5 6H99z" fill="#0d3a6b" />
      <g clipPath={`url(#${animada ? "vaCorteA" : "vaCorteB"})`}>
        <g className={animada ? "va-cae" : ""}>
          <g transform={animada ? "" : "translate(0 2)"}>
            <path d="M118 6h84v96h-84z" fill="#fff" />
            <path d="M194 6h8v96h-8z" fill="#dfeaf4" />
            <path d="M128 18h40v6h-40z" fill="#0d3a6b" />
            {[0, 1, 2].map((i) => (
              <g key={i}>
                <path d={`M128 ${34 + i * 16}h10v10h-10z`} fill="none" stroke="#0d3a6b" strokeWidth="1.8" />
                <path d={`M144 ${37 + i * 16}h${i === 1 ? 36 : 42}v4h-${i === 1 ? 36 : 42}z`} fill={["#1668b8", "#c9791a", "#7a3ea8"][i]} />
              </g>
            ))}
          </g>
        </g>
      </g>
      <path d="M72 96h176v86a5 5 0 0 1-5 5H77a5 5 0 0 1-5-5z" fill="#fff" />
      <path d="M214 96h34v86a5 5 0 0 1-5 5h-29z" fill="#dfeaf4" />
      <path d="M72 112h176v13H72zM72 160h176v13H72z" fill="#74acdf" />
      <path d="M214 112h34v13h-34zM214 160h34v13h-34z" fill="#5b97cf" />
      <rect x="140" y="127" width="40" height="31" rx="5" fill="#0d3a6b" />
      <path d="M151 142l6.500 7 12.500-14" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Modo Votante                                                        */
/* ------------------------------------------------------------------ */

const PILARES = [
  [Fingerprint, "DNI, biometría y padrón", "Solo votan las personas del padrón definitivo, que se publica antes de la elección."],
  [Router, "Alertas por red compartida", "Si muchos votos salen de una misma conexión, los fiscales reciben una alerta. Nadie queda bloqueado."],
  [Repeat, "Voto en doble sobre", "Podés cambiar tu voto y solo cuenta el último, sin que nadie sepa qué votaste."],
  [Lock, "Resultados al cierre", "Durante la jornada solo se publica cuánta gente votó. Los votos se abren todos juntos al cierre."],
];

function Bienvenida({ s, ir }) {
  return (
    <div className="va-entra">
      <div className="px-4 pt-4">
        <div className="va-tarjeta overflow-hidden text-center">
          <div className="va-cabecera px-5 pt-5 pb-10 text-white" style={{ textShadow: "0 1px 2px rgba(13,58,107,.35)" }}>
            <p className="text-xs font-bold tracking-widest">PARTIDO JUSTICIALISTA</p>
            <Titulo className="mt-1 !text-white">Elecciones internas</Titulo>
            <p className="text-sm font-semibold mt-1">Definición de candidaturas nacionales</p>
          </div>
          <div className="px-5 pb-4 flex flex-col items-center">
            <span className="-mt-9 w-[72px] h-[72px] rounded-full bg-white grid place-items-center" style={{ boxShadow: "0 0 0 3px #f2b51d, 0 6px 14px -6px rgba(13,58,107,.4)" }}><Sol size={62} /></span>
            <p className="mt-3 text-sm text-slate-600">PJ, partidos aliados, movimientos e independientes</p>
            <p className="mt-2 text-sm font-semibold va-azul-t">Votá desde tu celular, con identidad validada y voto secreto.</p>
          </div>
        </div>
      </div>
      <ul className="px-4 pt-4 space-y-2.5">
        {PILARES.map(([I, t, d]) => (
          <li key={t} className="va-tarjeta flex gap-3 px-4 py-3">
            <span className="w-10 h-10 rounded-full grid place-items-center shrink-0" style={{ background: "#e3effa" }}><I size={21} className="text-sky-700" aria-hidden="true" /></span>
            <div><h2 className="font-bold text-base leading-snug">{t}</h2><p className="text-sm text-slate-600 mt-0.5">{d}</p></div>
          </li>
        ))}
      </ul>
      <div className="sticky bottom-0 px-5 pt-3 pb-4 mt-3" style={{ background: "rgba(247,250,253,.96)", borderTop: "1px solid #dbe6f0" }}>
        {s.cerrada
          ? <p className="rounded-xl bg-slate-100 px-3 py-3 text-sm font-semibold flex gap-2" role="status"><Lock size={18} className="shrink-0" aria-hidden="true" />La urna ya cerró. Mirá el escrutinio en la pestaña Resultados.</p>
          : <Boton icono={Vote} onClick={ir}>Comenzar a votar</Boton>}
      </div>
    </div>
  );
}

function Campo({ id, label, ayuda, error, children }) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold mb-1">{label}</label>
      {children}
      {error ? <p className="va-13 text-red-800 mt-1" role="alert">{error}</p> : ayuda && <p className="va-13 text-slate-600 mt-1">{ayuda}</p>}
    </div>
  );
}
const INPUT = "w-full h-12 rounded-xl border border-slate-400 bg-white px-3 text-base disabled:bg-slate-100 disabled:text-slate-600 va-num";

function Listo({ children }) {
  return <p className="va-pop flex items-center gap-2 text-sm font-semibold text-emerald-800" role="status"><CheckCircle2 size={20} className="shrink-0" aria-hidden="true" />{children}</p>;
}

function Camara({ listo, cancelar }) {
  const [fase, setFase] = useState(0);
  useEffect(() => {
    const t = [setTimeout(() => setFase(1), 1000), setTimeout(() => setFase(2), 2000), setTimeout(listo, 2800)];
    return () => t.forEach(clearTimeout);
  }, []);
  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center px-6 text-white text-center" style={{ background: "#0b1f36" }} role="dialog" aria-label="Prueba de vida facial simulada">
      <div className="relative overflow-hidden" style={{ width: 220, height: 280, borderRadius: "50%", background: "#1d4064", boxShadow: `0 0 0 5px ${fase === 2 ? "#3fbf7f" : "#74acdf"}`, transition: "box-shadow .3s" }}>
        <svg viewBox="0 0 220 280" className="absolute inset-0 w-full h-full" aria-hidden="true">
          <path d="M20 290c0-56 40-78 90-78s90 22 90 78z" fill="#5d8fbd" />
          <path d="M88 180h44v42c-12 14-32 14-44 0z" fill="#86b3dc" />
          <path d="M60 118c0-42 20-64 50-64s50 22 50 64-22 80-50 80-50-38-50-80z" fill="#a9cdec" />
          <path d="M56 116c-4-52 22-76 56-76s58 24 52 76c-8-26-20-38-36-42-24 10-58 6-72 42z" fill="#36648f" />
          {fase === 1
            ? <path d="M82 128h20M118 128h20" stroke="#0b1f36" strokeWidth="4" strokeLinecap="round" />
            : <g fill="#0b1f36"><circle cx="92" cy="127" r="5" /><circle cx="128" cy="127" r="5" /></g>}
          <path d="M96 164c8 7 20 7 28 0" fill="none" stroke="#0b1f36" strokeWidth="4" strokeLinecap="round" />
        </svg>
        {fase < 2 && <span className="va-scan absolute left-0 right-0" style={{ height: 3, background: "#d6ecff" }} />}
        {fase === 2 && <span className="va-pop absolute inset-0 flex items-center justify-center"><CheckCircle2 size={84} color="#fff" fill="#0f7a43" /></span>}
      </div>
      <p className="mt-7 text-xl font-bold" aria-live="polite">{["Mirá de frente a la cámara", "Ahora parpadeá", "Biometría confirmada"][fase]}</p>
      <p className="mt-2 text-sm" style={{ color: "#c5dcf0" }}>Cámara simulada: la demo no toma ninguna imagen.</p>
      <button type="button" onClick={cancelar} className="mt-6 px-5 py-3 text-base font-semibold underline">Cancelar</button>
    </div>
  );
}

function Identidad(p) {
  return p.s.modoSim ? <IdentidadSimulada {...p} /> : <IdentidadReal {...p} />;
}

function IdentidadSimulada({ s, set, setF, simularRed }) {
  const f = s.f;
  const [camara, setCamara] = useState(false);
  const [errCod, setErrCod] = useState("");
  const tareas = useRef([]);
  const luego = (fn, ms) => tareas.current.push(setTimeout(fn, ms));
  useEffect(() => {
    if (f.sms === "enviando") setF({ sms: "no" });
    if (f.doc === "frente" || f.doc === "dorso") setF({ doc: "no" });
    return () => tareas.current.forEach(clearTimeout);
  }, []);

  const persona = f.dni.length >= 6 ? buscarDni(s.padron, f.dni) : null;
  const yaVoto = persona && s.votaron[persona.dni];
  const noEsta = f.dni.length >= 7 && !persona;
  const datosOk = !!persona && f.tramite.length === 11;
  const docOk = f.doc === "ok", smsOk = f.sms === "ok", selfieOk = f.selfie === "ok";
  const faltan = [!datosOk && "datos personales", !smsOk && "verificar celular", !docOk && "escanear DNI", !selfieOk && "prueba de vida"].filter(Boolean);
  const alerta = s.ipUsados >= LIMITE_IP;

  const completar = () => {
    const p = personaAlAzar(s.padron, s.votaron);
    setF({ dni: p.dni, tramite: "00" + azar(100000000, 999999999), cel: f.cel || "11 5555 " + azar(1000, 9999) });
  };
  const enviar = () => { setErrCod(""); setF({ sms: "enviando", codigo: "" }); luego(() => setF({ sms: "enviado" }), 900); };
  const verificar = () => {
    if (f.codigo === CODIGO_DEMO) { setErrCod(""); setF({ sms: "ok" }); }
    else setErrCod(`El código no coincide. Ingresá ${CODIGO_DEMO}.`);
  };
  const escanear = () => {
    setF({ doc: "frente" });
    luego(() => setF({ doc: "dorso" }), 600);
    luego(() => setF({ doc: "ok" }), 1200);
  };

  return (
    <div className="va-entra">
      {camara && <Camara cancelar={() => setCamara(false)} listo={() => { setCamara(false); setF({ selfie: "ok" }); }} />}
      <div className={(alerta ? "bg-amber-50 border-amber-300" : "bg-emerald-50 border-emerald-200") + " border-b px-5 py-3"}>
        <p className={"flex gap-2 text-sm font-semibold va-num " + (alerta ? "text-amber-950" : "text-emerald-900")}>
          {alerta ? <AlertTriangle size={19} className="shrink-0 mt-0.5" aria-hidden="true" /> : <ShieldCheck size={19} className="shrink-0 mt-0.5" aria-hidden="true" />}
          {alerta
            ? `Ya salieron ${s.ipUsados} votos desde esta conexión (IP ${s.ip}). Los fiscales recibieron una alerta para revisarlos. Podés votar igual.`
            : `Conexión ${s.redNombre}, IP ${s.ip}: ${s.ipUsados} ${s.ipUsados === 1 ? "voto" : "votos"} desde esta red. Con más de ${LIMITE_IP}, se avisa a los fiscales.`}
        </p>
        <button type="button" onClick={simularRed} className="mt-1 ml-7 py-2 va-13 font-semibold underline va-azul-t">
          Simular 20 votos desde la misma red
        </button>
      </div>

      <div className="px-5 pt-4">
        <Titulo>Validá tu identidad</Titulo>
        <button type="button" onClick={() => set({ modoSim: false })} className="mt-1 py-1 va-13 font-semibold underline va-azul-t">Usar la cámara real</button>

        <section className="mt-4 space-y-3">
          <h2 className="font-bold text-lg">Datos personales</h2>
          {f.doc === "no" && <Secundario icono={Wand2} className="w-full min-h-12" onClick={completar}>Completar con alguien del padrón</Secundario>}
          <Campo id="dni" label="Número de DNI" ayuda="Sin puntos. Tiene que estar en el padrón."
            error={noEsta && "Este DNI no está en el padrón. Si es un error, el reclamo se hace antes de que cierre el padrón."}>
            <input id="dni" className={INPUT} inputMode="numeric" autoComplete="off" disabled={f.doc !== "no"} value={f.dni} onChange={(e) => setF({ dni: digitos(e.target.value, 9) })} />
          </Campo>
          {persona && (
            <div className="va-pop rounded-xl bg-sky-50 border border-sky-200 px-3 py-3 text-sm" role="status">
              <p className="font-bold flex items-center gap-2"><CheckCircle2 size={18} className="text-emerald-800 shrink-0" aria-hidden="true" />En el padrón: {persona.nombre}</p>
              <p className="mt-1 text-slate-700 flex items-center gap-2"><MapPin size={16} className="shrink-0" aria-hidden="true" />{persona.dist}, {persona.prov}{persona.afil ? ` · ${persona.afil}` : ""}</p>
              {yaVoto && <p className="mt-2 text-amber-950 bg-amber-100 rounded-lg px-2 py-2 flex gap-2"><Repeat size={16} className="shrink-0 mt-0.5" aria-hidden="true" />Esta persona ya votó. Si sigue, su voto nuevo reemplaza al anterior.</p>}
            </div>
          )}
          <Campo id="tramite" label="Número de Trámite" ayuda={`11 dígitos, del frente del DNI. Para la demo sirve cualquiera (${f.tramite.length}/11).`}>
            <input id="tramite" className={INPUT} inputMode="numeric" autoComplete="off" disabled={f.doc !== "no"} value={f.tramite} onChange={(e) => setF({ tramite: digitos(e.target.value, 11) })} />
          </Campo>
        </section>

        <section className="mt-6 pt-5 border-t border-slate-200 space-y-3">
          <h2 className="font-bold text-lg">Validación por SMS</h2>
          <Campo id="cel" label="Número de celular" ayuda={f.sms === "no" ? "Con código de área, sin 0 ni 15." : ""}>
            <input id="cel" className={INPUT} inputMode="tel" autoComplete="off" disabled={f.sms !== "no"} value={f.cel}
              onChange={(e) => setF({ cel: e.target.value.replace(/[^\d ]/g, "").slice(0, 14) })} />
          </Campo>
          {(f.sms === "no" || f.sms === "enviando") && (
            <Secundario icono={f.sms === "enviando" ? Loader2 : MessageSquare} className={"w-full min-h-12 " + (f.sms === "enviando" ? "animate-pulse" : "")}
              disabled={f.sms === "enviando" || f.cel.replace(/\D/g, "").length < 10} onClick={enviar}>
              {f.sms === "enviando" ? "Enviando código..." : "Enviar código SMS"}
            </Secundario>
          )}
          {f.sms === "enviado" && (
            <div className="va-entra space-y-3">
              <button type="button" onClick={() => setF({ codigo: CODIGO_DEMO })}
                className="w-full text-left rounded-xl bg-sky-100 px-3 py-3 text-sm text-sky-950 flex gap-2 items-center">
                <Info size={18} className="shrink-0" aria-hidden="true" /><span><b className="va-num">Código demo: {CODIGO_DEMO}</b>. Tocá para completarlo.</span>
              </button>
              <Campo id="codigo" label="Código de 6 dígitos" error={errCod}>
                <input id="codigo" className={INPUT + " text-center text-xl font-bold tracking-widest"} inputMode="numeric" autoComplete="off" value={f.codigo}
                  onChange={(e) => { setErrCod(""); setF({ codigo: digitos(e.target.value, 6) }); }} />
              </Campo>
              <Secundario icono={Smartphone} className="w-full min-h-12" disabled={f.codigo.length < 6} onClick={verificar}>Verificar celular</Secundario>
              <button type="button" onClick={() => { setErrCod(""); setF({ sms: "no", codigo: "" }); }} className="py-2 text-sm font-semibold underline va-azul-t">Corregir el número</button>
            </div>
          )}
          {smsOk && <Listo>Celular verificado</Listo>}
        </section>

        <section className="mt-6 pt-5 border-t border-slate-200 space-y-3">
          <h2 className="font-bold text-lg">Documento y biometría</h2>
          {docOk ? <Listo>Código del DNI leído: coincide con el padrón</Listo> : f.doc === "no" ? (
            <>
              <Secundario icono={CreditCard} className="w-full min-h-12" disabled={!datosOk} onClick={escanear}>Escanear frente y dorso del DNI</Secundario>
              {!datosOk && <p className="va-13 text-slate-600">Completá primero tus datos personales.</p>}
            </>
          ) : (
            <div className="rounded-xl p-4" style={{ background: "#0b1f36" }} role="status">
              <div className="relative mx-auto rounded-lg overflow-hidden" style={{ width: 200, height: 126, background: "#d6e8f7" }}>
                {f.doc === "frente"
                  ? <div className="p-3 flex gap-3"><span className="rounded flex items-end justify-center" style={{ width: 52, height: 66, background: "#8fb9de" }}><User size={46} color="#36648f" /></span><span className="flex-1 space-y-2 pt-1">{[90, 70, 80, 50].map((w, i) => <i key={i} className="block h-2 rounded" style={{ width: w + "%", background: "#8fb9de" }} />)}</span></div>
                  : <div className="p-3"><div style={{ height: 46, background: "repeating-linear-gradient(90deg,#10263d 0 2px,#d6e8f7 2px 5px,#10263d 5px 9px,#d6e8f7 9px 11px)" }} /><i className="block h-2 rounded mt-4" style={{ width: "80%", background: "#8fb9de" }} /><i className="block h-2 rounded mt-2" style={{ width: "60%", background: "#8fb9de" }} /></div>}
                <span className="va-scan absolute left-0 right-0" style={{ height: 3, background: "#1668b8" }} />
              </div>
              <p className="text-white text-sm font-semibold text-center mt-3">{f.doc === "frente" ? "Leyendo el frente..." : "Leyendo el código del dorso..."}</p>
            </div>
          )}
          {selfieOk ? <Listo>Tu cara coincide con la foto del DNI</Listo> : (
            <>
              <Secundario icono={ScanFace} className="w-full min-h-12" disabled={!docOk} onClick={() => setCamara(true)}>Prueba de vida facial (Selfie)</Secundario>
              {!docOk && datosOk && <p className="va-13 text-slate-600">Se habilita después de escanear el DNI.</p>}
            </>
          )}
        </section>
      </div>

      <div className="sticky bottom-0 bg-white border-t border-slate-200 px-5 pt-3 pb-5 mt-6">
        {faltan.length > 0 && <p className="va-13 text-slate-600 mb-2">Falta: {faltan.join(", ")}.</p>}
        <Boton icono={Mail} disabled={faltan.length > 0}
          onClick={() => set((x) => ({ paso: 2, persona, previo: x.votaron[persona.dni] ? x.votaron[persona.dni].hash : null }))}>Preparar mi doble sobre</Boton>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Validación real en el dispositivo: DNI (PDF417), prueba de vida y   */
/* comparación de cara. Todo corre en el celular; no se envían fotos.  */
/* ------------------------------------------------------------------ */

const BASE_VENDOR = "./vendor/";
let promesaZXing = null, promesaFaceApi = null, promesaMP = null;

function cargarScriptUnaVez(src) {
  return new Promise((ok, mal) => {
    if (document.querySelector(`script[data-src="${src}"]`)) return ok();
    const s = document.createElement("script");
    s.src = src; s.dataset.src = src; s.onload = ok; s.onerror = () => mal(new Error("No se pudo cargar " + src));
    document.head.appendChild(s);
  });
}
function cargarZXing() {
  if (!promesaZXing) promesaZXing = cargarScriptUnaVez(BASE_VENDOR + "zxing/index.js").then(() => {
    window.ZXingWASM.prepareZXingModule({ overrides: { locateFile: (p, pre) => (p.endsWith(".wasm") ? BASE_VENDOR + "zxing/" + p : pre + p) } });
    return window.ZXingWASM;
  });
  return promesaZXing;
}
function cargarFaceApi() {
  if (!promesaFaceApi) promesaFaceApi = cargarScriptUnaVez(BASE_VENDOR + "face-api/face-api.js").then(async () => {
    const f = window.faceapi;
    await f.tf.ready();
    await Promise.all([
      f.nets.ssdMobilenetv1.loadFromUri(BASE_VENDOR + "face-api/model"),
      f.nets.faceLandmark68Net.loadFromUri(BASE_VENDOR + "face-api/model"),
      f.nets.faceRecognitionNet.loadFromUri(BASE_VENDOR + "face-api/model"),
    ]);
    return f;
  });
  return promesaFaceApi;
}
function cargarMediaPipe() {
  if (!promesaMP) promesaMP = import(BASE_VENDOR + "mediapipe/vision_bundle.mjs").then(async (v) => {
    const files = await v.FilesetResolver.forVisionTasks(new URL(BASE_VENDOR + "mediapipe/wasm", location.href).href);
    return v.FaceLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: BASE_VENDOR + "mediapipe/face_landmarker.task", delegate: "GPU" },
      runningMode: "VIDEO", numFaces: 2, outputFaceBlendshapes: true,
    });
  });
  return promesaMP;
}

// Lee los datos del código PDF417 del DNI argentino (formato tarjeta y libreta)
function leerDatosDNI(texto) {
  const partes = texto.split("@").map((x) => x.trim());
  const dni = (partes.find((x) => /^\d{7,8}$/.test(x)) || "").replace(/^0+/, "");
  const tramite = partes.find((x) => /^\d{11}$/.test(x)) || "";
  const letras = partes.filter((x) => /^[A-ZÁÉÍÓÚÑÜ' .-]{2,}$/i.test(x) && !/^[MFX]$/.test(x));
  return dni ? { dni, tramite, apellido: letras[0] || "", nombre: letras[1] || "" } : null;
}

function usarCamara(modo) {
  const video = useRef(null);
  const [error, setError] = useState("");
  const [lista, setLista] = useState(false);
  useEffect(() => {
    let stream = null, vivo = true;
    (async () => {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error("sin cámara");
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: modo, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
        if (!vivo) { stream.getTracks().forEach((t) => t.stop()); return; }
        const v = video.current;
        v.srcObject = stream; v.setAttribute("playsinline", ""); v.muted = true;
        await v.play();
        setLista(true);
      } catch (e) {
        setError(e && e.name === "NotAllowedError" ? "No hay permiso para usar la cámara. Habilitalo en la configuración del navegador." : "No se pudo abrir la cámara de este dispositivo.");
      }
    })();
    return () => { vivo = false; if (stream) stream.getTracks().forEach((t) => t.stop()); };
  }, []);
  return { video, error, lista };
}

function cuadro(video, escala = 1) {
  const c = document.createElement("canvas");
  c.width = Math.round(video.videoWidth * escala); c.height = Math.round(video.videoHeight * escala);
  c.getContext("2d").drawImage(video, 0, 0, c.width, c.height);
  return c;
}

function promedio(ds) {
  const r = new Float32Array(ds[0].length);
  ds.forEach((d) => { for (let i = 0; i < r.length; i++) r[i] += d[i] / ds.length; });
  return r;
}

let lienzoLuz = null;
function luzMedia(v) {
  const c = lienzoLuz || (lienzoLuz = document.createElement("canvas"));
  c.width = 32; c.height = 24;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(v, 0, 0, 32, 24);
  const d = g.getImageData(0, 0, 32, 24).data;
  let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
  return s / (d.length / 4);
}

function PantallaCamara({ titulo, pasos, children, video, espejo, cancelar, pie }) {
  return (
    <div className="absolute inset-0 z-20 flex flex-col text-white" style={{ background: "#0b1f36" }} role="dialog" aria-label={titulo}>
      <div className="h-1.5 flex shrink-0" aria-hidden="true"><span className="flex-1 va-celeste" /><span className="flex-1 bg-white" /><span className="flex-1 va-celeste" /></div>
      <div className="px-4 pt-3 pb-2 flex items-center gap-3">
        <Sol size={34} />
        <p className="text-lg font-bold flex-1 leading-tight">{titulo}</p>
        <button type="button" onClick={cancelar} className="rounded-full px-3 py-1.5 text-sm font-semibold" style={{ background: "rgba(255,255,255,.14)" }}>Cancelar</button>
      </div>
      {pasos && (
        <ol className="px-4 pb-3 flex gap-1.5">
          {pasos.map((p, i) => (
            <li key={i} className="flex-1 min-w-0 flex items-center gap-1.5 rounded-full px-2 py-1.5 text-xs font-bold transition-colors"
              style={{ background: p.ok ? "#1f8a55" : p.activo ? "#f2b51d" : "rgba(255,255,255,.1)", color: p.activo && !p.ok ? "#2b1f00" : "#fff" }}>
              {p.ok ? <Check size={14} className="shrink-0" aria-hidden="true" /> : <span className="shrink-0 w-4 h-4 rounded-full grid place-items-center" style={{ border: "1.5px solid currentColor", fontSize: 10 }}>{i + 1}</span>}
              <span className="truncate">{p.t}</span>
            </li>
          ))}
        </ol>
      )}
      <div className="relative flex-1 min-h-0 mx-3 rounded-3xl overflow-hidden" style={{ background: "#000" }}>
        <video ref={video} className="absolute inset-0 w-full h-full object-cover" style={espejo ? { transform: "scaleX(-1)" } : {}} playsInline muted />
        {pie && <div className="absolute inset-0 pointer-events-none">{pie}</div>}
      </div>
      <div className="px-4 pt-3" style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom))" }}>
        {children}
        <p className="va-13 text-center mt-2 flex items-center justify-center gap-1.5" style={{ color: "#9fbfdd" }}><Lock size={13} aria-hidden="true" />Las imágenes se procesan en este dispositivo y no salen de él.</p>
      </div>
    </div>
  );
}

function Indicacion({ icono: I, anim = "", titulo, detalle, tono = "normal" }) {
  return (
    <div className="rounded-2xl bg-white text-slate-900 px-4 py-3 flex items-center gap-3" aria-live="polite">
      <span className="w-12 h-12 rounded-full grid place-items-center shrink-0" style={{ background: tono === "ok" ? "#d7f2e3" : "#e3effa" }}>
        <I size={26} className={anim} color={tono === "ok" ? "#1f8a55" : "#0d3a6b"} aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="text-lg font-bold leading-tight va-azul-t">{titulo}</p>
        {detalle && <p className="text-sm text-slate-600 mt-0.5">{detalle}</p>}
      </div>
    </div>
  );
}


// MRZ (las 3 líneas con <<< del dorso del DNI nuevo). Se valida con los dígitos de control.
function digitoControl(t) {
  const w = [7, 3, 1]; let n = 0;
  for (let i = 0; i < t.length; i++) { const c = t[i]; n += (c === "<" ? 0 : /\d/.test(c) ? +c : c.charCodeAt(0) - 55) * w[i % 3]; }
  return n % 10;
}
function leerMRZ(texto) {
  const t = texto.toUpperCase().replace(/[ \t]/g, "").replace(/[«‹]/g, "<");
  const cand = [...t.matchAll(/ARG([0-9O]{7,9})<*([0-9O])/g)];
  for (const m of cand) {
    const num = m[1].replace(/O/g, "0"), ctl = +m[2].replace("O", "0");
    if (digitoControl((num + "<<<<<<<<<").slice(0, 9)) === ctl) return { dni: num.replace(/^0+/, ""), apellido: "", nombre: "" };
  }
  return null;
}

let promesaOCR = null;
function cargarOCR() {
  if (!promesaOCR) promesaOCR = cargarScriptUnaVez(BASE_VENDOR + "tesseract/tesseract.min.js").then(async () => {
    const T = window.Tesseract;
    const abs = (x) => new URL(BASE_VENDOR + x, location.href).href;
    const w = await T.createWorker("eng", 1, { workerPath: abs("tesseract/worker.min.js"), corePath: abs("tesseract/core"), langPath: abs("tesseract/lang"), gzip: true });
    await w.setParameters({ tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<", tessedit_pageseg_mode: "6" });
    return w;
  });
  return promesaOCR;
}

function achicar(fuente, max) {
  const w = fuente.videoWidth || fuente.width, h = fuente.videoHeight || fuente.height;
  const k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext("2d").drawImage(fuente, 0, 0, c.width, c.height);
  return c;
}
function mitadInferior(c) {
  const d = document.createElement("canvas"); d.width = c.width; d.height = Math.round(c.height * 0.5);
  const g = d.getContext("2d"); g.filter = "grayscale(1) contrast(1.5)";
  g.drawImage(c, 0, c.height - d.height, c.width, d.height, 0, 0, d.width, d.height);
  return d;
}

// Busca los datos del DNI en una imagen: código PDF417 (DNI tarjeta), QR o líneas MRZ (DNI nuevo)
async function datosDeImagen(c, conOCR) {
  const Z = await cargarZXing();
  try {
    const r = await Z.readBarcodes(c.getContext("2d").getImageData(0, 0, c.width, c.height), { formats: ["PDF417", "QRCode"], tryHarder: true, maxNumberOfSymbols: 2 });
    for (const x of r) { const d = x.isValid && leerDatosDNI(x.text); if (d) return { ...d, tipo: x.format === "PDF417" ? "pdf417" : "qr" }; }
  } catch (e) { /* sigue */ }
  if (!conOCR) return null;
  const w = await cargarOCR();
  for (const img of [mitadInferior(c), c]) {
    const r = await w.recognize(img);
    const d = leerMRZ(r.data.text);
    if (d) return { ...d, tipo: "mrz" };
  }
  return null;
}
// Busca la cara más grande y guarda una miniatura para mostrarla
async function caraMasGrande(c, conFoto) {
  const f = await cargarFaceApi();
  const todas = await f.detectAllFaces(c, new f.SsdMobilenetv1Options({ minConfidence: 0.4 })).withFaceLandmarks().withFaceDescriptors();
  if (!todas.length) return null;
  const x = todas.sort((a, b) => b.detection.box.area - a.detection.box.area)[0], box = x.detection.box;
  return { descriptor: x.descriptor, ancho: box.width / c.width, foto: conFoto ? recorteCara(c, box) : null };
}
function recorteCara(c, box) {
  const m = 0.45, x0 = Math.max(0, box.x - box.width * m), y0 = Math.max(0, box.y - box.height * m);
  const w = Math.min(c.width - x0, box.width * (1 + 2 * m)), h = Math.min(c.height - y0, box.height * (1 + 2 * m));
  const r = document.createElement("canvas"); r.width = 200; r.height = Math.round(200 * h / w);
  const g = r.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(c, x0, y0, w, h, 0, 0, r.width, r.height);
  return r.toDataURL("image/jpeg", 0.85);
}

// Busca el número del DNI impreso en el frente (OCR) y devuelve dónde está
async function numeroEnImagen(c, dni) {
  const w = await cargarOCR();
  await w.setParameters({ tessedit_char_whitelist: "0123456789.", tessedit_pageseg_mode: "11" });
  try {
    const r = await w.recognize(c);
    const ws = (r.data.words || []).filter((x) => /\d/.test(x.text));
    const fin = dni.slice(-6);
    for (let i = 0; i < ws.length; i++) {
      let t = "", b = null;
      for (let j = i; j < Math.min(i + 3, ws.length); j++) {
        const q = ws[j].bbox;
        if (b) { const alto = b.y1 - b.y0; if (Math.abs((q.y0 + q.y1) / 2 - (b.y0 + b.y1) / 2) > alto * 0.6 || q.x0 - b.x1 > alto * 2 || q.x0 < b.x0) break; }
        t += ws[j].text.replace(/\D/g, "");
        b = b ? { x0: Math.min(b.x0, q.x0), y0: Math.min(b.y0, q.y0), x1: Math.max(b.x1, q.x1), y1: Math.max(b.y1, q.y1) } : { ...q };
        if (t.length >= 6 && (t.includes(fin) || dni.endsWith(t))) return b;
      }
    }
    return null;
  } finally {
    await w.setParameters({ tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<", tessedit_pageseg_mode: "6" });
  }
}

// Toma solo la foto impresa en el DNI: la cara tiene que estar al lado del número del documento
// y tener el tamaño de una foto de carnet. Una cara real detrás del DNI queda descartada.
async function caraDelDocumento(c, dni, conFoto) {
  const f = await cargarFaceApi();
  const todas = await f.detectAllFaces(c, new f.SsdMobilenetv1Options({ minConfidence: 0.4 })).withFaceLandmarks().withFaceDescriptors();
  if (!todas.length) return { motivo: "sincara" };
  const nb = await numeroEnImagen(c, dni);
  if (!nb) return { motivo: "sinnumero", caras: todas.length };
  const h = Math.max(8, nb.y1 - nb.y0), ncx = (nb.x0 + nb.x1) / 2, ncy = (nb.y0 + nb.y1) / 2;
  const validas = todas.filter((x) => {
    const b = x.detection.box, cx = b.x + b.width / 2, cy = b.y + b.height / 2;
    return b.height >= 3 * h && b.height <= 14 * h && cx < nb.x0 && Math.hypot(cx - ncx, cy - ncy) < 16 * h;
  });
  if (!validas.length) return { motivo: "carareal" };
  const x = validas.sort((a, b) => b.detection.box.area - a.detection.box.area)[0];
  return { descriptor: x.descriptor, ancho: x.detection.box.width / c.width, foto: conFoto ? recorteCara(c, x.detection.box) : null };
}

function MarcoDNI({ etapa, buscando }) {
  const color = etapa === "datos" ? "#74acdf" : "#f2b51d";
  const esq = (pos, bordes) => <span className={"absolute w-9 h-9 " + pos} style={{ borderColor: color, borderStyle: "solid", borderWidth: 0, ...bordes }} />;
  return (
    <div className="absolute left-[7%] right-[7%] top-1/2 -translate-y-1/2" style={{ aspectRatio: "1.58", borderRadius: 16, boxShadow: "0 0 0 2000px rgba(8,22,40,.6)" }}>
      {esq("left-0 top-0", { borderTopWidth: 5, borderLeftWidth: 5, borderTopLeftRadius: 16 })}
      {esq("right-0 top-0", { borderTopWidth: 5, borderRightWidth: 5, borderTopRightRadius: 16 })}
      {esq("left-0 bottom-0", { borderBottomWidth: 5, borderLeftWidth: 5, borderBottomLeftRadius: 16 })}
      {esq("right-0 bottom-0", { borderBottomWidth: 5, borderRightWidth: 5, borderBottomRightRadius: 16 })}
      {etapa === "datos" ? (
        <div className="absolute left-[7%] right-[7%] bottom-[9%] space-y-1.5 opacity-60" aria-hidden="true">
          {[0, 1, 2].map((i) => <div key={i} className="font-mono text-xs tracking-widest truncate" style={{ color }}>{i === 0 ? "IDARG<<<<<<<<<<<<<<<<<<<<<<<" : i === 1 ? "<<<<<<<<<<<<<<<<<<<<<<<<<<<<" : "APELLIDO<<NOMBRE<<<<<<<<<<<<"}</div>)}
        </div>
      ) : (
        <div className="absolute left-[6%] top-[22%] w-[27%] h-[62%] rounded-lg opacity-70" style={{ border: `2px dashed ${color}` }} aria-hidden="true" />
      )}
      {buscando && <div className="va-scan absolute left-4 right-4 h-0.5 rounded-full" style={{ background: color, boxShadow: `0 0 14px 2px ${color}` }} />}
    </div>
  );
}

function EscanerDNI({ listo, cancelar }) {
  const { video, error, lista } = usarCamara("environment");
  const [etapa, setEtapa] = useState("datos"); // datos -> cara
  const [cargando, setCargando] = useState(true);
  const [msj, setMsj] = useState("");
  const [archivoErr, setArchivoErr] = useState("");
  const input = useRef(null);
  const datos = useRef(null);
  const caras = useRef([]);
  const fin = useRef(false);
  const ocupado = useRef(false);

  const terminar = (lista) => {
    if (fin.current) return; fin.current = true;
    if (navigator.vibrate) navigator.vibrate(80);
    listo({ ...datos.current, descriptor: lista.length ? promedio(lista.map((x) => x.descriptor)) : null, foto: lista.length ? lista.find((x) => x.foto)?.foto || null : null });
  };
  const pasarACara = () => { if (navigator.vibrate) navigator.vibrate(60); setEtapa("cara"); setMsj(""); };

  useEffect(() => {
    if (!lista) return;
    let vivo = true, t = null, ultOCR = 0;
    Promise.all([cargarZXing(), cargarFaceApi()]).then(() => {
      if (!vivo) return;
      setCargando(false);
      cargarOCR().catch(() => {});
      const ciclo = async () => {
        if (!vivo || fin.current) return;
        const v = video.current;
        if (v && v.videoWidth && !ocupado.current) {
          ocupado.current = true;
          try {
            if (!datos.current) {
              const c = achicar(v, 1600);
              const ahora = Date.now(), ocr = ahora - ultOCR > 1500;
              if (ocr) ultOCR = ahora;
              const d = await datosDeImagen(c, ocr);
              if (d && vivo) {
                datos.current = d;
                if (d.tipo === "pdf417") { const f = await caraDelDocumento(c, d.dni, true); if (f.descriptor) terminar([f]); else pasarACara(); }
                else pasarACara();
              }
            } else {
              const f = await caraDelDocumento(achicar(v, 1600), datos.current.dni, !caras.current.some((x) => x.foto));
              if (!vivo) return;
              if (f.descriptor) {
                caras.current.push(f);
                setMsj("Foto del DNI encontrada. Quedate quieto un segundo...");
                if (caras.current.length >= 2) terminar(caras.current);
              } else setMsj({
                sincara: "",
                sinnumero: f.caras ? "Que se vea entero el frente del DNI, con el número." : "",
                carareal: "Tomo solo la foto impresa del DNI. Que tu cara no aparezca en la cámara.",
              }[f.motivo] || "");
            }
          } catch (e) { /* sigue intentando */ }
          ocupado.current = false;
        }
        t = setTimeout(ciclo, 250);
      };
      ciclo();
    }).catch(() => { setCargando(false); setMsj("No se pudo cargar el lector. Revisá la conexión."); });
    return () => { vivo = false; clearTimeout(t); };
  }, [lista]);

  // Fotos subidas: se puede subir el dorso y el frente juntos
  const desdeArchivos = async (e) => {
    const files = [...(e.target.files || [])];
    e.target.value = "";
    if (!files.length) return;
    setArchivoErr(""); setMsj("Leyendo las fotos...");
    let mejorCara = null; const fotosC = [];
    try {
      for (const file of files) {
        const bmp = await createImageBitmap(file);
        const c = achicar(bmp, 2000);
        if (!datos.current) { const d = await datosDeImagen(c, true); if (d) datos.current = d; }
        fotosC.push(c);
      }
      if (!datos.current) { setArchivoErr("No pude leer el número en esas fotos. Subí una foto nítida del dorso, donde están las líneas con <<<."); setMsj(""); return; }
      for (const c of fotosC) {
        const f = await caraDelDocumento(c, datos.current.dni, true);
        if (f.descriptor && (!mejorCara || f.ancho > mejorCara.ancho)) mejorCara = f;
      }
      if (mejorCara) terminar([mejorCara]);
      else { pasarACara(); setArchivoErr("Ya tengo tu número. Falta una foto del frente del DNI, con tu cara."); }
    } catch (err) { setArchivoErr("No pude leer esas fotos."); setMsj(""); }
  };

  const ind = error ? { icono: AlertTriangle, titulo: "Sin cámara", detalle: error }
    : cargando ? { icono: Loader2, anim: "animate-spin", titulo: "Preparando el lector", detalle: "La primera vez tarda unos segundos." }
    : etapa === "datos" ? { icono: ScanLine, titulo: "Mostrá el dorso del DNI", detalle: msj || "Que se vean bien las 3 líneas con <<<. Si tu DNI tiene un código de barras ancho en el frente, mostrá el frente." }
    : { icono: ScanFace, titulo: "Ahora el frente, con tu foto", detalle: msj || "Dalo vuelta. Inclinalo un poco si la foto brilla." };
  return (
    <PantallaCamara titulo="Escaneá tu DNI" video={video} cancelar={cancelar}
      pasos={[{ t: "Número del DNI", ok: etapa === "cara", activo: etapa === "datos" }, { t: "Foto del frente", ok: false, activo: etapa === "cara" }]}
      pie={<MarcoDNI etapa={etapa} buscando={lista && !cargando} />}>
      <Indicacion {...ind} tono={etapa === "cara" && !msj ? "normal" : "normal"} />
      {(error || lista) && (
        <>
          <input ref={input} type="file" accept="image/*" multiple className="hidden" onChange={desdeArchivos} />
          <button type="button" onClick={() => input.current && input.current.click()} className="mt-2 w-full text-sm font-semibold underline flex items-center justify-center gap-1.5"><FileUp size={16} aria-hidden="true" />O subí fotos del DNI (dorso y frente)</button>
          {archivoErr && <p className="va-13 mt-1 text-center" style={{ color: "#ffd18a" }}>{archivoErr}</p>}
        </>
      )}
    </PantallaCamara>
  );
}

// Prueba de vida: parpadear y girar la cabeza, en orden al azar. Después se toman 3 fotos de frente y se promedian.
const NFOTOS = 3;
function SelfieReal({ listo, cancelar }) {
  const { video, error, lista } = usarCamara("user");
  const orden = useRef(Math.random() < 0.5 ? ["parpadeo", "giro"] : ["giro", "parpadeo"]);
  const [paso, setPaso] = useState(0);
  const [cargando, setCargando] = useState(true);
  const [aviso, setAviso] = useState("");
  const [ubicada, setUbicada] = useState(false);
  const [fotos, setFotos] = useState(0);
  const [festejo, setFestejo] = useState(false);
  const est = useRef({ cerrados: false, girado: false, paso: 0, fin: false, base: 0, ocupado: false, descs: [], foto: null, luzT: 0, oscuro: false, ultAviso: null, ultUb: null, ultFoto: 0 });

  useEffect(() => {
    if (!lista) return;
    let vivo = true, raf = 0, tf = 0;
    const e = est.current;
    const avanzar = () => {
      e.paso++; e.cerrados = false; e.girado = false; setPaso(e.paso);
      if (navigator.vibrate) navigator.vibrate(60);
      setFestejo(true); clearTimeout(tf); tf = setTimeout(() => vivo && setFestejo(false), 800);
    };
    Promise.all([cargarMediaPipe(), cargarFaceApi()]).then(([fl]) => {
      if (!vivo) return;
      setCargando(false);
      const ciclo = () => {
        if (!vivo || e.fin) return;
        const v = video.current;
        if (v && v.readyState >= 2 && v.videoWidth) {
          const ahora = performance.now();
          if (ahora - e.luzT > 800) { e.luzT = ahora; try { e.oscuro = luzMedia(v) < 50; } catch (x) { /* nada */ } }
          const r = fl.detectForVideo(v, ahora);
          const caras = r.faceLandmarks || [];
          const vw = v.videoWidth, vh = v.videoHeight;
          const actual = orden.current[e.paso];
          let av = "", ok = false, lm = null;
          if (caras.length > 1) av = "Tiene que haber una sola persona frente a la cámara";
          else if (!caras.length) av = "No te veo. Poné tu cara dentro del óvalo";
          else {
            lm = caras[0];
            let x0 = 1, x1 = 0, y0 = 1, y1 = 0;
            for (const p of lm) { if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y; }
            const tam = Math.max((x1 - x0) * vw, (y1 - y0) * vh * 0.8) / Math.min(vw, vh);
            const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
            if (tam < 0.3) av = "Acercate un poco";
            else if (tam > 0.9) av = "Alejate un poco";
            else if (Math.abs(cx - 0.5) > (actual === "giro" ? 0.25 : 0.15) || Math.abs(cy - 0.5) > 0.2) av = "Centrá tu cara en el óvalo";
            else if (e.oscuro) av = "Hay poca luz. Ponete de frente a una ventana o una lámpara";
            else ok = true;
          }
          if (e.ultAviso !== av) { e.ultAviso = av; setAviso(av); }
          if (e.ultUb !== ok) { e.ultUb = ok; setUbicada(ok); }
          if (ok) {
            const bs = {}; ((r.faceBlendshapes && r.faceBlendshapes[0] && r.faceBlendshapes[0].categories) || []).forEach((c) => { bs[c.categoryName] = c.score; });
            const parp = ((bs.eyeBlinkLeft || 0) + (bs.eyeBlinkRight || 0)) / 2;
            const d = (a, b) => Math.hypot((lm[a].x - lm[b].x) * vw, (lm[a].y - lm[b].y) * vh);
            const ear = (d(159, 145) / (d(33, 133) || 1) + d(386, 374) / (d(362, 263) || 1)) / 2;
            const cerrado = parp > 0.45 || (e.base > 0 && ear < e.base * 0.55);
            const abierto = parp < 0.3 && (!e.base || ear > e.base * 0.78);
            if (abierto && !e.cerrados) e.base = e.base ? e.base * 0.92 + ear * 0.08 : ear;
            const giro = (lm[1].x - lm[33].x) / ((lm[263].x - lm[33].x) || 1);
            if (actual === "parpadeo") {
              if (cerrado) e.cerrados = true;
              else if (e.cerrados && abierto) avanzar();
            } else if (actual === "giro") {
              if (giro < 0.33 || giro > 0.67) e.girado = true;
              else if (e.girado && giro > 0.4 && giro < 0.6) avanzar();
            } else if (e.paso >= 2 && !e.ocupado && abierto && giro > 0.38 && giro < 0.62 && ahora - e.ultFoto > 250) {
              e.ocupado = true; e.ultFoto = ahora;
              caraMasGrande(cuadro(v), !e.foto).then((f) => {
                e.ocupado = false;
                if (!vivo || e.fin || !f) return;
                e.descs.push(f.descriptor); if (f.foto) e.foto = f.foto;
                setFotos(e.descs.length);
                if (e.descs.length >= NFOTOS) { e.fin = true; if (navigator.vibrate) navigator.vibrate(80); listo({ descriptor: promedio(e.descs), foto: e.foto }); }
              }).catch(() => { e.ocupado = false; });
            }
          }
        }
        raf = requestAnimationFrame(ciclo);
      };
      ciclo();
    }).catch(() => { setCargando(false); setAviso("No se pudo cargar la prueba de vida. Revisá la conexión."); });
    return () => { vivo = false; cancelAnimationFrame(raf); clearTimeout(tf); };
  }, [lista]);

  const actual = paso < 2 ? orden.current[paso] : "foto";
  const INSTR = {
    parpadeo: { icono: Eye, anim: "va-parpadeo", titulo: "Parpadeá despacio", detalle: "Cerrá los ojos un segundo y volvé a abrirlos." },
    giro: { icono: ArrowLeftRight, anim: "va-vaiven", titulo: "Girá la cabeza", detalle: "Hacia un costado, y volvé a mirar de frente." },
    foto: { icono: Camera, titulo: "Mirá de frente, quieto", detalle: fotos ? `Tomando tu foto (${fotos} de ${NFOTOS})...` : "Con los ojos abiertos. Sin anteojos de sol ni gorra." },
  };
  const ind = error ? { icono: AlertTriangle, titulo: "Sin cámara", detalle: error }
    : cargando ? { icono: Loader2, anim: "animate-spin", titulo: "Preparando la prueba de vida", detalle: "La primera vez tarda unos segundos." }
    : INSTR[actual];
  const prog = Math.min(1, (paso + (paso >= 2 ? fotos / NFOTOS : 0)) / 3);
  const NOMBRE = { parpadeo: "Parpadeo", giro: "Giro" };
  return (
    <PantallaCamara titulo="Prueba de vida" video={video} espejo cancelar={cancelar}
      pasos={[...orden.current.map((x, i) => ({ t: NOMBRE[x], ok: paso > i, activo: paso === i })), { t: "Foto", ok: fotos >= NFOTOS, activo: paso >= 2 }]}
      pie={
        <>
          <div className="absolute left-1/2 top-[47%] -translate-x-1/2 -translate-y-1/2" style={{ width: "min(66%, 300px)", aspectRatio: "0.78" }}>
            <div className="absolute inset-0" style={{ borderRadius: "50%", boxShadow: "0 0 0 2000px rgba(8,22,40,.62)" }} />
            <svg viewBox="0 0 100 128" className="absolute inset-0 w-full h-full overflow-visible" aria-hidden="true">
              <ellipse cx="50" cy="64" rx="49" ry="63" fill="none" stroke={ubicada ? "#3fbf7f" : "rgba(255,255,255,.55)"} strokeWidth="2" strokeDasharray={ubicada ? "none" : "3 3"} />
              <path d="M50 1 A49 63 0 1 1 49.99 1" fill="none" stroke="#f2b51d" strokeWidth="4.5" strokeLinecap="round" pathLength="100" strokeDasharray={`${prog * 100} 100`} strokeOpacity={prog > 0 ? 1 : 0} style={{ transition: "stroke-dasharray .45s ease" }} />
            </svg>
            {festejo && <div className="va-pop absolute inset-0 grid place-items-center"><span className="rounded-full p-4" style={{ background: "rgba(31,138,85,.92)" }}><Check size={46} color="#fff" aria-hidden="true" /></span></div>}
          </div>
          {!cargando && aviso && (
            <div className="absolute left-3 right-3 top-3 flex justify-center">
              <span className="va-pop rounded-full px-4 py-2 text-sm font-bold text-center shadow-lg" style={{ background: "#f2b51d", color: "#2b1f00" }}>{aviso}</span>
            </div>
          )}
        </>
      }>
      <Indicacion {...ind} />
    </PantallaCamara>
  );
}

const UMBRAL_OK = 0.55, UMBRAL_DUDA = 0.62;
function distancia(a, b) { let s = 0; for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2; return Math.sqrt(s); }
// Distancia -> porcentaje de coincidencia (0,40 ≈ 92 %, 0,55 ≈ 65 %, 0,60 = 50 %)
function coincidencia(d) { return Math.round(100 / (1 + Math.exp((d - 0.6) * 12))); }

function IdentidadReal({ s, set, simularRed }) {
  const [escaner, setEscaner] = useState(false);
  const [selfie, setSelfie] = useState(false);
  const [dniLeido, setDniLeido] = useState(null);
  const [cara, setCara] = useState(null); // { d, resultado }
  const persona = dniLeido ? buscarDni(s.padron, dniLeido.dni) : null;
  const yaVoto = persona && s.votaron[persona.dni];
  const alerta = s.ipUsados >= LIMITE_IP;

  const agregarDemo = () => {
    const p = { dni: dniLeido.dni, nombre: [dniLeido.nombre, dniLeido.apellido].filter(Boolean).join(" ") || "Persona de prueba", prov: "Prueba", dist: "Agregado en la demo", afil: "" };
    set((x) => ({ padron: [p, ...x.padron] }));
  };
  const comparar = ({ descriptor, foto }) => {
    setSelfie(false);
    if (!dniLeido.descriptor) { setCara({ d: null, resultado: "sinfoto", foto }); return; }
    const d = distancia(descriptor, dniLeido.descriptor);
    setCara({ d, foto, resultado: d <= UMBRAL_OK ? "ok" : d <= UMBRAL_DUDA ? "duda" : "no" });
  };
  const puede = persona && cara && (cara.resultado === "ok" || cara.resultado === "duda");
  const similitud = cara && cara.d != null ? coincidencia(cara.d) : null;

  return (
    <div className="va-entra">
      {escaner && <EscanerDNI cancelar={() => setEscaner(false)} listo={(d) => { setEscaner(false); setDniLeido(d); setCara(null); }} />}
      {selfie && <SelfieReal cancelar={() => setSelfie(false)} listo={comparar} />}
      <div className={(alerta ? "bg-amber-50 border-amber-300" : "bg-emerald-50 border-emerald-200") + " border-b px-5 py-3"}>
        <p className={"flex gap-2 text-sm font-semibold va-num " + (alerta ? "text-amber-950" : "text-emerald-900")}>
          {alerta ? <AlertTriangle size={19} className="shrink-0 mt-0.5" aria-hidden="true" /> : <ShieldCheck size={19} className="shrink-0 mt-0.5" aria-hidden="true" />}
          {alerta ? `Ya salieron ${s.ipUsados} votos desde esta conexión. Los fiscales recibieron una alerta. Podés votar igual.` : `Conexión verificada: ${s.ipUsados} ${s.ipUsados === 1 ? "voto" : "votos"} desde esta red.`}
        </p>
      </div>
      <div className="px-5 pt-4">
        <Titulo>Validá tu identidad</Titulo>
        <p className="mt-1 text-sm text-slate-600">Con la cámara de tu celular. Nada sale del dispositivo.</p>

        <section className="mt-5 space-y-3">
          <h2 className="font-bold text-lg">1. Tu DNI</h2>
          {!dniLeido ? (
            <Secundario icono={CreditCard} className="w-full min-h-12" onClick={() => setEscaner(true)}>Escanear el DNI con la cámara</Secundario>
          ) : (
            <div className="va-pop rounded-xl bg-sky-50 border border-sky-200 px-3 py-3 text-sm">
              <div className="flex items-center gap-3">
                {dniLeido.foto && <img src={dniLeido.foto} alt="Foto tomada del DNI" className="w-14 h-16 object-cover rounded-lg border-2 border-white shadow" />}
                <p className="font-bold flex items-center gap-2"><CheckCircle2 size={18} className="text-emerald-800 shrink-0" aria-hidden="true" />DNI {miles(Number(dniLeido.dni))} leído</p>
              </div>
              {(dniLeido.apellido || dniLeido.nombre) && <p className="mt-1 text-slate-700">{dniLeido.apellido}{dniLeido.nombre ? ", " + dniLeido.nombre : ""}</p>}
              {!dniLeido.descriptor && <p className="mt-1 text-amber-900">No encontré bien la foto en el DNI. Volvé a escanearlo con más luz para poder comparar tu cara.</p>}
              {persona ? (
                <p className="mt-2 text-slate-700 flex items-center gap-2"><MapPin size={16} className="shrink-0" aria-hidden="true" />En el padrón: {persona.dist}, {persona.prov}</p>
              ) : (
                <div className="mt-2 rounded-lg bg-red-50 text-red-900 px-2 py-2">
                  <p>Este DNI no está en el padrón cargado.</p>
                  <button type="button" onClick={agregarDemo} className="mt-1 font-semibold underline">Agregarme al padrón solo para probar</button>
                </div>
              )}
              {yaVoto && <p className="mt-2 text-amber-950 bg-amber-100 rounded-lg px-2 py-2 flex gap-2"><Repeat size={16} className="shrink-0 mt-0.5" aria-hidden="true" />Ya votaste. Si seguís, tu voto nuevo reemplaza al anterior.</p>}
              <button type="button" onClick={() => setEscaner(true)} className="mt-2 text-sm font-semibold underline va-azul-t">Escanear otra vez</button>
            </div>
          )}
        </section>

        <section className="mt-6 pt-5 border-t border-slate-200 space-y-3">
          <h2 className="font-bold text-lg">2. Prueba de vida</h2>
          {!cara ? (
            <>
              <Secundario icono={ScanFace} className="w-full min-h-12" disabled={!persona} onClick={() => setSelfie(true)}>Hacer la prueba de vida (selfie)</Secundario>
              {!persona && <p className="va-13 text-slate-600">Se habilita después de escanear un DNI que esté en el padrón.</p>}
            </>
          ) : (
            <div className={"va-pop rounded-xl px-3 py-3 text-sm " + (cara.resultado === "ok" ? "bg-emerald-50 border border-emerald-300 text-emerald-950" : cara.resultado === "duda" ? "bg-amber-50 border border-amber-300 text-amber-950" : "bg-red-50 border border-red-300 text-red-950")} role="status">
              <p className="font-bold">
                {cara.resultado === "ok" && "Prueba de vida superada. Tu cara coincide con la del DNI."}
                {cara.resultado === "duda" && "Prueba de vida superada, pero la coincidencia con el DNI es dudosa."}
                {cara.resultado === "no" && "Tu cara no coincide con la foto del DNI."}
                {cara.resultado === "sinfoto" && "No hay foto del DNI para comparar. Escanealo de nuevo."}
              </p>
              {(dniLeido.foto || cara.foto) && (
                <div className="mt-3 flex items-center gap-3">
                  {dniLeido.foto && <figure className="text-center"><img src={dniLeido.foto} alt="" className="w-16 h-20 object-cover rounded-lg border-2 border-white shadow" /><figcaption className="va-13 mt-1">DNI</figcaption></figure>}
                  {similitud != null && (
                    <div className="flex-1 text-center">
                      <p className="text-2xl font-bold va-num">{similitud}%</p>
                      <span className="block h-2 rounded-full bg-white/70 overflow-hidden"><span className="va-barra block h-full rounded-full" style={{ width: similitud + "%", background: cara.resultado === "ok" ? "#1f8a55" : cara.resultado === "duda" ? "#d99a0b" : "#c0392b" }} /></span>
                      <p className="va-13 mt-1">coincidencia</p>
                    </div>
                  )}
                  {cara.foto && <figure className="text-center"><img src={cara.foto} alt="" className="w-16 h-20 object-cover rounded-lg border-2 border-white shadow" /><figcaption className="va-13 mt-1">Vos</figcaption></figure>}
                </div>
              )}
              {similitud != null && <p className="mt-2 va-13 va-num opacity-80">Distancia entre las caras: {cara.d.toFixed(2)} (aprueba hasta {UMBRAL_OK.toFixed(2)})</p>}
              {cara.resultado === "duda" && <p className="mt-1">En el sistema real este caso pasa a revisión del proveedor pago o de un operador. En la demo podés seguir.</p>}
              <button type="button" onClick={() => setSelfie(true)} className="mt-2 font-semibold underline">Repetir la prueba</button>
            </div>
          )}
        </section>
        <button type="button" onClick={() => set({ modoSim: true })} className="mt-6 py-2 va-13 font-semibold underline text-slate-600">Usar la validación simulada (sin cámara)</button>
      </div>

      <div className="sticky bottom-0 bg-white border-t border-slate-200 px-5 pt-3 pb-5 mt-6" style={{ paddingBottom: "max(20px, env(safe-area-inset-bottom))" }}>
        <Boton icono={Mail} disabled={!puede}
          onClick={() => set((x) => ({ paso: 2, persona, previo: x.votaron[persona.dni] ? x.votaron[persona.dni].hash : null, f: { ...x.f, dni: persona.dni }, dudosas: (x.dudosas || 0) + (cara.resultado === "duda" ? 1 : 0) }))}>Preparar mi doble sobre</Boton>
      </div>
    </div>
  );
}

function DobleSobre({ s, ir }) {
  const p = s.persona;
  return (
    <div className="va-entra px-5 pt-5">
      <Titulo>Tu voto viaja en doble sobre</Titulo>
      <p className="mt-2 text-base text-slate-700">Como en una mesa con sobre y padrón firmado: el sistema sabe que votaste, pero no qué votaste.</p>

      <div className="mt-5 rounded-2xl bg-slate-200 p-4 va-izq">
        <h2 className="font-bold flex items-center gap-2"><Mail size={19} aria-hidden="true" />Sobre exterior: tu identidad</h2>
        <dl className="mt-2 text-sm space-y-1 text-slate-700 va-num">
          <div className="flex justify-between gap-3"><dt>DNI</dt><dd>{enmascarar(p.dni)}</dd></div>
          <div className="flex justify-between gap-3"><dt>Distrito</dt><dd className="text-right">{p.dist}, {p.prov}</dd></div>
        </dl>
        <p className="mt-2 va-13 text-slate-600">Sirve para saber que ya votaste y para reemplazar tu voto si volvés a votar.</p>
        <div className="mt-3 rounded-xl va-azul text-white p-4 va-der">
          <h2 className="font-bold flex items-center gap-2"><Lock size={19} aria-hidden="true" />Sobre interior: tu voto</h2>
          <p className="mt-2 text-sm" style={{ color: "#c5dcf0" }}>Se cifra en tu celular antes de salir. Nadie lo puede abrir durante la jornada.</p>
        </div>
      </div>

      <ol className="mt-5 space-y-2 text-sm text-slate-700">
        <li className="flex gap-2"><span className="font-bold va-azul-t w-5 shrink-0">1</span>Al cierre se descartan los sobres reemplazados, sin abrirlos.</li>
        <li className="flex gap-2"><span className="font-bold va-azul-t w-5 shrink-0">2</span>Los sobres interiores se separan de las identidades y se mezclan.</li>
        <li className="flex gap-2"><span className="font-bold va-azul-t w-5 shrink-0">3</span>Recién ahí {QUORUM} de {APODERADOS} apoderados juntan sus claves y se abren los votos.</li>
      </ol>
      {s.previo && <p className="mt-4 rounded-xl bg-amber-100 text-amber-950 px-3 py-3 text-sm flex gap-2"><Repeat size={18} className="shrink-0 mt-0.5" aria-hidden="true" />Ya votaste antes. Tu sobre anterior va a quedar marcado como reemplazado.</p>}
      <div className="sticky bottom-0 bg-white pt-4 pb-5"><Boton icono={Vote} onClick={ir}>Ingresar a la Boleta Digital</Boton></div>
    </div>
  );
}

// Barra de etapas: Identidad (pasos 1-2), Votación (3-4), Confirmación (5-6)
const FASES = [["Identidad", "Identidad"], ["Votación", "Selección de lista"], ["Confirmación", "Confirmación"]];
function Fases({ paso }) {
  const f = paso <= 1 ? 0 : paso <= 3 ? 1 : 2;
  return (
    <div className="sticky top-0 z-10 px-4 py-2.5 text-center" style={{ background: "#f7fafd", borderBottom: "1px solid #dbe6f0" }} aria-label={`Paso ${paso + 1} de 6: ${PASOS[paso]}`}>
      <p className="text-xs font-extrabold tracking-wide va-azul-t uppercase">Elecciones internas · {FASES[f][1]}</p>
      <ol className="mt-1 flex items-center justify-center gap-1.5 text-xs text-slate-600">
        {FASES.map(([t], i) => (
          <li key={t} className="flex items-center gap-1.5">
            {i > 0 && <span aria-hidden="true">·</span>}
            <span className={i === f ? "font-bold va-azul-t" : ""}>{i + 1}. {t}</span>
            {i < f && <CheckCircle2 size={13} className="text-emerald-600" aria-label="hecho" />}
          </li>
        ))}
      </ol>
    </div>
  );
}

function iniciales(n) { return n.split(" ").map((x) => x[0]).slice(0, 2).join(""); }

function Boleta({ s, set }) {
  return (
    <div className="va-entra">
      <div className="px-5 pt-5">
        {s.voto && (
          <button type="button" onClick={() => set({ paso: 5, sel: null })} className="-mt-2 mb-1 py-2 text-sm font-semibold va-azul-t flex items-center gap-1 underline">
            <ArrowLeft size={17} aria-hidden="true" />Conservar mi voto actual
          </button>
        )}
        <p className="text-center"><span className="inline-block rounded-full bg-white px-3 py-1 text-xs text-slate-600" style={{ boxShadow: "0 0 0 1px #dbe6f0" }}>Categoría: Candidatos nacionales · {s.persona.dist}, {s.persona.prov}</span></p>
        <Titulo className="mt-3">Boleta Única Digital</Titulo>
        {(s.voto || s.previo) && (
          <p className="mt-3 rounded-xl bg-amber-100 text-amber-950 px-3 py-3 text-sm flex gap-2"><Repeat size={18} className="shrink-0 mt-0.5" aria-hidden="true" />Este voto va a reemplazar al anterior. El último que emitas es el único que cuenta.</p>
        )}
        <div className="mt-4 space-y-3" role="radiogroup" aria-label="Elegí una opción">
          {LISTAS.map((l, k) => {
            const on = s.sel === l.id;
            return (
              <button key={l.id} type="button" role="radio" aria-checked={on} onClick={() => set({ sel: l.id })}
                className="va-tarjeta w-full text-left flex items-center gap-3 px-3 py-3 transition-shadow"
                style={{ boxShadow: on ? "0 0 0 3px #f2b51d, 0 10px 24px -12px rgba(242,181,29,.7)" : "0 0 0 1px #dbe6f0, 0 6px 16px -12px rgba(13,58,107,.3)" }}>
                {l.cand ? (
                  <span className="w-14 h-14 rounded-full shrink-0 grid place-items-center text-white text-lg font-extrabold" style={{ background: `linear-gradient(135deg, ${l.color}, #0d3a6b)`, boxShadow: "0 0 0 3px #fff, 0 0 0 4px #dbe6f0" }} aria-hidden="true">{iniciales(l.cand[0])}</span>
                ) : (
                  <span className="w-14 h-14 rounded-full shrink-0 grid place-items-center bg-slate-100" aria-hidden="true"><span className="block w-6 h-8 bg-white rounded-sm" style={{ boxShadow: "0 0 0 1px #c3ccd5" }} /></span>
                )}
                <span className="flex-1 min-w-0">
                  {l.num && <span className="inline-block rounded-md px-1.5 py-0.5 text-xs font-bold va-azul-t" style={{ background: "#e3effa" }}>Nº {k + 1}</span>}
                  <span className="block font-extrabold text-base leading-tight uppercase va-azul-t mt-1">{l.num ? `Lista ${l.num} · ${l.nombre}` : l.nombre}</span>
                  {l.cand ? (
                    <>
                      <span className="block va-13 text-slate-500 mt-1">Precandidatos a la Presidencia</span>
                      <span className="block text-sm font-semibold text-slate-700">{l.cand[0]} · {l.cand[1]}</span>
                    </>
                  ) : <span className="block va-13 text-slate-600 mt-1">No elijo ninguna de las listas</span>}
                </span>
                <span className="w-8 h-8 rounded-full shrink-0 grid place-items-center transition-colors" style={on ? { background: "#2f7cc4", boxShadow: "0 0 0 3px #cfe3f6" } : { boxShadow: "inset 0 0 0 2px #9aa9b7" }}>
                  {on && <Check size={18} strokeWidth={3.5} className="va-pop" color="#fff" aria-hidden="true" />}
                </span>
              </button>
            );
          })}
        </div>
        <p className="va-13 text-slate-600 mt-3 text-center">Listas y precandidatos ficticios, solo para la demostración.</p>
      </div>
      <div className="sticky bottom-0 px-5 pt-3 pb-4 mt-4" style={{ background: "rgba(247,250,253,.96)", borderTop: "1px solid #dbe6f0" }}>
        <Boton icono={Lock} disabled={!s.sel} onClick={() => set({ paso: 4 })}>Confirmar voto</Boton>
        <p className="va-13 text-center text-slate-500 mt-2">Voto seguro, secreto y auditado · Partido Justicialista</p>
      </div>
    </div>
  );
}
function Emision({ emitir }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const t = [setTimeout(() => setN(1), 850), setTimeout(() => setN(2), 1700), setTimeout(emitir, 2700)];
    return () => t.forEach(clearTimeout);
  }, []);
  const etapas = ["Cifrando tu voto (sobre interior)", "Firmándolo con tu identidad (sobre exterior)", "Guardándolo en la urna"];
  return (
    <div className="va-entra va-celeste min-h-full px-5 pt-8 pb-8 flex flex-col">
      <Titulo className="text-center">Emitiendo tu voto</Titulo>
      <Urna animada className="w-full max-w-xs mx-auto block mt-12" />
      <ul className="mt-8 mx-auto space-y-3 text-base font-semibold va-azul-t" aria-live="polite">
        {etapas.map((e, i) => (
          <li key={e} className="flex items-center gap-3" style={{ opacity: i <= n ? 1 : 0.55 }}>
            {i < n ? <CheckCircle2 size={22} aria-hidden="true" /> : <Loader2 size={22} className={i === n ? "animate-spin" : ""} aria-hidden="true" />}{e}
          </li>
        ))}
      </ul>
    </div>
  );
}

async function copiar(texto) {
  try { await navigator.clipboard.writeText(texto); return true; } catch (e) { /* sigue con el método alternativo */ }
  try {
    const t = document.createElement("textarea");
    t.value = texto; t.style.position = "fixed"; t.style.opacity = "0";
    document.body.appendChild(t); t.select();
    const ok = document.execCommand("copy"); t.remove(); return ok;
  } catch (e) { return false; }
}

async function descargar(nombre, texto) {
  if (window.claude && window.claude.use) {
    const d = await window.claude.use("downloads");
    if (!d) throw new Error("sin descargas");
    await d.save({ filename: nombre, data: texto });
    return;
  }
  const url = URL.createObjectURL(new Blob([texto], { type: "text/plain;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = nombre; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Comprobante como imagen PNG, con los colores de la interna
function solCadena(cx, cy, tam) {
  const k = tam / 100; let p = "";
  for (let i = 0; i < 32; i++) {
    const a = (i * Math.PI) / 16, recto = i % 2 === 0, r1 = 21, r2 = recto ? 46 : 42;
    const x1 = 50 + Math.cos(a) * r1, y1 = 50 + Math.sin(a) * r1, x2 = 50 + Math.cos(a) * r2, y2 = 50 + Math.sin(a) * r2;
    if (recto) { const px = -Math.sin(a) * 3.2, py = Math.cos(a) * 3.2; p += `<path d="M${x1 + px} ${y1 + py}L${x2} ${y2}L${x1 - px} ${y1 - py}Z" fill="#f6b40e" stroke="#85340a" stroke-width="0.8"/>`; }
    else { const mx = 50 + Math.cos(a + 0.06) * (r1 + r2) / 2, my = 50 + Math.sin(a + 0.06) * (r1 + r2) / 2; p += `<path d="M${x1} ${y1}Q${mx} ${my} ${x2} ${y2}" fill="none" stroke="#f6b40e" stroke-width="2.6" stroke-linecap="round"/>`; }
  }
  p += `<circle cx="50" cy="50" r="21" fill="#f6b40e" stroke="#85340a" stroke-width="1.2"/><path d="M41 46q2-2 4 0M55 46q2-2 4 0M45 58q5 4 10 0" fill="none" stroke="#85340a" stroke-width="1.6" stroke-linecap="round"/>`;
  return `<g transform="translate(${cx - tam / 2} ${cy - tam / 2}) scale(${k})">${p}</g>`;
}
function xml(t) { return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }

function svgComprobante({ hash, bloque, hora, fecha, dist, prov, reemplazo }) {
  const W = 1080, H = 1720, F = "Helvetica, Arial, sans-serif", M = "Menlo, Consolas, 'Courier New', monospace";
  const filas = [["Registro", "#" + bloque], ["Fecha y hora", `${fecha}, ${hora} hs`], ["Distrito", dist], ["Provincia", prov]];
  let y = 1058, filasSvg = "";
  filas.forEach(([k, v], i) => {
    filasSvg += `<text x="130" y="${y}" font-family="${F}" font-size="30" fill="#5b6b7a">${xml(k)}</text><text x="950" y="${y}" font-family="${F}" font-size="32" font-weight="700" fill="#0d3a6b" text-anchor="end">${xml(v.length > 34 ? v.slice(0, 33) + "…" : v)}</text>`;
    if (i < filas.length - 1) filasSvg += `<line x1="130" x2="950" y1="${y + 32}" y2="${y + 32}" stroke="#e2e8f0" stroke-width="2"/>`;
    y += 72;
  });
  const dientes = Array.from({ length: 46 }, (_, i) => `<circle cx="${80 + i * 20 + 10}" cy="1460" r="7" fill="#0d3a6b"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="${W}" height="${H}" fill="#0d3a6b"/>
<rect y="0" width="${W}" height="250" fill="#74acdf"/><rect y="250" width="${W}" height="150" fill="#fff"/><rect y="400" width="${W}" height="120" fill="#74acdf"/><rect y="520" width="${W}" height="10" fill="#f2b51d"/>
<text x="540" y="92" text-anchor="middle" font-family="${F}" font-size="28" font-weight="700" letter-spacing="5" fill="#0d3a6b">PARTIDO JUSTICIALISTA</text>
<text x="540" y="168" text-anchor="middle" font-family="${F}" font-size="62" font-weight="800" fill="#0d3a6b">Internas PJ · Voto digital</text>
<text x="540" y="222" text-anchor="middle" font-family="${F}" font-size="30" fill="#0d3a6b">Definición de candidaturas</text>
${solCadena(540, 325, 190)}
<text x="540" y="476" text-anchor="middle" font-family="${F}" font-size="34" font-weight="800" letter-spacing="6" fill="#0d3a6b">COMPROBANTE DE VOTO</text>
<rect x="80" y="580" width="920" height="880" rx="34" fill="#fff"/>
<circle cx="540" cy="672" r="52" fill="#1f8a55"/><path d="M514 673l18 18 34-36" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>
<text x="540" y="782" text-anchor="middle" font-family="${F}" font-size="44" font-weight="800" fill="#0d3a6b">Tu voto quedó guardado en la urna</text>
<text x="540" y="828" text-anchor="middle" font-family="${F}" font-size="28" fill="#5b6b7a">${reemplazo ? "Reemplaza a tu sobre anterior, que al cierre se descarta sin abrirse." : "En doble sobre: tu identidad y tu voto viajan separados."}</text>
<rect x="130" y="858" width="820" height="150" rx="18" fill="#eef5fc" stroke="#74acdf" stroke-width="2"/>
<text x="540" y="900" text-anchor="middle" font-family="${F}" font-size="24" font-weight="700" letter-spacing="2" fill="#5b6b7a">CÓDIGO DE TU SOBRE</text>
<text x="540" y="944" text-anchor="middle" font-family="${M}" font-size="27" fill="#0d3a6b">${xml(hash.slice(0, 34))}</text>
<text x="540" y="982" text-anchor="middle" font-family="${M}" font-size="27" fill="#0d3a6b">${xml(hash.slice(34))}</text>
${filasSvg}
<rect x="130" y="1322" width="820" height="112" rx="18" fill="#fff7e0" stroke="#f2b51d" stroke-width="2"/>
<text x="540" y="1366" text-anchor="middle" font-family="${F}" font-size="27" font-weight="700" fill="#5c4200">El código no indica a quién votaste.</text>
<text x="540" y="1406" text-anchor="middle" font-family="${F}" font-size="24" fill="#5c4200">Buscalo en la pestaña Fiscales para comprobar que tu sobre está en la urna.</text>
${dientes}
<rect x="0" y="1520" width="${W}" height="8" fill="#f2b51d"/>
<text x="540" y="1600" text-anchor="middle" font-family="${F}" font-size="36" font-weight="800" fill="#fff">Voto Abierto</text>
<text x="540" y="1650" text-anchor="middle" font-family="${F}" font-size="26" fill="#c5dcf0">PJ · Partidos aliados · Movimientos · Independientes</text>
<text x="540" y="1692" text-anchor="middle" font-family="${F}" font-size="22" fill="#8fb3d6">Demostración sin validez electoral</text>
</svg>`;
}

function imagenComprobante(datos) {
  return new Promise((ok, mal) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
      c.getContext("2d").drawImage(img, 0, 0);
      c.toBlob((b) => (b ? ok(b) : mal(new Error("sin imagen"))), "image/png");
    };
    img.onerror = () => mal(new Error("sin imagen"));
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgComprobante(datos));
  });
}

async function guardarImagen(nombre, blob) {
  const file = new File([blob], nombre, { type: "image/png" });
  if (navigator.canShare && navigator.canShare({ files: [file] }) && /iPhone|iPad|Android/i.test(navigator.userAgent)) {
    try { await navigator.share({ files: [file], title: "Comprobante de voto" }); return; }
    catch (e) { if (e && e.name === "AbortError") return; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function Comprobante({ s, set, resto, finalizar }) {
  const v = s.voto;
  const [aviso, setAviso] = useState("");
  const avisar = (t) => { setAviso(t); };
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(""), 4000); return () => clearTimeout(t); }, [aviso]);
  const bajar = async () => {
    try {
      const b = await imagenComprobante({ hash: v.hash, bloque: v.bloque, hora: v.hora, fecha: new Date().toLocaleDateString("es-AR"), dist: s.persona.dist, prov: s.persona.prov, reemplazo: !!s.anterior });
      await guardarImagen(`Comprobante-${v.hash.slice(2, 8)}.png`, b); avisar("Comprobante listo"); return;
    } catch (e) { /* si falla, se baja en texto */ }
    const txt = [
      "VOTO ABIERTO - COMPROBANTE DE DEMOSTRACIÓN", "Internas PJ - Voto digital - Definición de candidaturas", "",
      "Código del sobre: " + v.hash, "Registro: #" + v.bloque, "Hora: " + v.hora, "Distrito: " + s.persona.dist + ", " + s.persona.prov, "",
      "Este comprobante identifica tu sobre cerrado. No indica a quién votaste.", "Simulación sin validez electoral.",
    ].join("\r\n");
    try { await descargar(`Comprobante-${v.hash.slice(2, 8)}.txt`, txt); avisar("Comprobante listo"); }
    catch (e) { avisar("No se descargó. Podés copiar el código."); }
  };
  return (
    <div className="va-entra">
      <div className="va-celeste px-5 pt-6 pb-5">
        <CheckCircle2 size={48} color="#fff" fill="#0f7a43" className="va-pop" aria-hidden="true" />
        <Titulo className="mt-2">¡Tu voto quedó guardado en la urna!</Titulo>
        {s.anterior && <p className="mt-2 text-sm va-azul-t">Tu sobre anterior quedó marcado como reemplazado. Al cierre se descarta sin abrirse.</p>}
        <div className="mt-4 bg-white px-4 pt-4 pb-3 rounded-t-lg">
          <h2 className="text-sm font-semibold text-slate-600">Código de tu sobre</h2>
          <p className="va-hash text-2xl font-bold va-azul-t mt-1">{corto(v.hash)}</p>
          <p className="va-hash va-13 text-slate-600 mt-2">{v.hash}</p>
          <p className="text-sm text-slate-700 mt-2 va-num">Registro #{v.bloque}, {v.hora} hs. El código no revela a quién votaste.</p>
          <div className="grid grid-cols-2 gap-2 mt-3">
            <Secundario icono={Copy} onClick={async () => avisar((await copiar(v.hash)) ? "Código copiado" : "No se pudo copiar. Seleccioná el código a mano.")}>Copiar código</Secundario>
            <Secundario icono={Download} onClick={bajar}>Descargar comprobante</Secundario>
          </div>
          <p className={"va-13 font-semibold text-emerald-800 " + (aviso ? "mt-2" : "")} role="status">{aviso}</p>
        </div>
        <div className="va-troquel" style={{ transform: "scaleY(-1)" }} />
      </div>

      <div className="px-5 pt-5">
        <Secundario icono={Search} className="w-full min-h-12" onClick={() => set({ tab: "audit", sub: "verificar", q: v.hash, buscado: v.hash })}>Verificar mi sobre</Secundario>
        <section className="mt-5 rounded-2xl bg-amber-50 border border-amber-300 p-4 text-amber-950">
          <h2 className="font-bold text-lg flex items-center gap-2"><AlertTriangle size={21} aria-hidden="true" />¿Votaste bajo presión?</h2>
          <p className="text-sm mt-2 va-num">Mientras la urna siga abierta (quedan {resto} hs), podés volver a votar, desde el celular o en un punto de votación asistida. Solo cuenta el último voto.</p>
          <button type="button" disabled={s.cerrada} onClick={() => set((x) => ({ paso: 3, sel: null, previo: x.voto.hash }))}
            className="mt-3 w-full rounded-xl bg-amber-300 hover:bg-amber-400 disabled:bg-slate-200 disabled:text-slate-600 px-3 py-3 text-base font-bold text-amber-950 transition-colors">
            Cambiar mi voto
          </button>
          <p className="va-13 mt-2">En el sistema real, para cambiar el voto se vuelve a validar la identidad.</p>
        </section>
        {s.anterior && (
          <div className="mt-4 text-sm text-slate-700">
            <p>Sobre reemplazado: <span className="va-hash">{corto(s.anterior)}</span></p>
            <button type="button" className="py-2 font-semibold underline va-azul-t" onClick={() => set({ tab: "audit", sub: "verificar", q: s.anterior, buscado: s.anterior })}>Comprobar que ya no cuenta</button>
          </div>
        )}
        <Secundario icono={User} className="w-full min-h-12 mt-4 mb-6" onClick={finalizar}>Finalizar y simular otro ciudadano</Secundario>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Auditoría (fiscales)                                                */
/* ------------------------------------------------------------------ */

function Barra({ valor, max, color = "#1668b8", alto = "h-2" }) {
  return <span className={"block mt-1 bg-slate-100 rounded-r " + alto}><span className="va-barra block h-full rounded-r" style={{ width: (max ? (valor / max) * 100 : 0) + "%", background: color }} /></span>;
}

// Participación: los habilitados salen de la estructura del padrón; solo se recorren los que ya votaron
function agrupar(padron, votaron) {
  const e = estructura(padron), vp = new Map(), vd = new Map();
  for (const dni in votaron) {
    const p = buscarDni(padron, dni); if (!p) continue;
    vp.set(p.prov, (vp.get(p.prov) || 0) + 1);
    const k = p.prov + "|" + p.dist; vd.set(k, (vd.get(k) || 0) + 1);
  }
  return [...e.prov.values()].sort((a, b) => b.hab - a.hab).map((a) => ({
    nombre: a.nombre, hab: a.hab, vot: vp.get(a.nombre) || 0,
    dist: [...a.dist.values()].sort((x, y) => y.hab - x.hab).map((d) => ({ nombre: d.nombre, hab: d.hab, vot: vd.get(a.nombre + "|" + d.nombre) || 0 })),
  }));
}

function Participacion({ s, set }) {
  const grupos = useMemo(() => agrupar(s.padron, s.votaron), [s.padron, s.votaron]);
  const vot = Object.keys(s.votaron).length, hab = s.padron.length;
  return (
    <section className="px-5 pt-5">
      <h2 className="font-bold text-lg">Participación por provincia y distrito</h2>
      <p className="va-13 text-slate-600">Tocá una provincia para ver sus distritos.</p>
      <ul className="mt-2">
        {grupos.map((g) => {
          const ab = s.abierta === g.nombre;
          return (
            <li key={g.nombre} className="border-b border-slate-100">
              <button type="button" aria-expanded={ab} onClick={() => set({ abierta: ab ? "" : g.nombre })}
                className={"w-full text-left py-2.5 px-2 -mx-2 rounded-lg hover:bg-slate-50 " + (ab ? "bg-sky-50" : "")} style={{ width: "calc(100% + 16px)" }}>
                <span className="flex justify-between gap-2 text-sm">
                  <span className="font-semibold flex items-center gap-1">{ab ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}{g.nombre}</span>
                  <span className="va-num text-slate-700">{miles(g.vot)} de {miles(g.hab)} <b className="inline-block w-14 text-right">{pct(g.vot, g.hab)}</b></span>
                </span>
                <Barra valor={g.vot} max={g.hab} />
              </button>
              {ab && (
                <ul className="pl-6 pb-2">
                  {g.dist.map((d) => (
                    <li key={d.nombre} className="py-1.5">
                      <span className="flex justify-between gap-2 va-13"><span>{d.nombre}</span><span className="va-num text-slate-700">{miles(d.vot)} de {miles(d.hab)} <b className="inline-block w-14 text-right">{pct(d.vot, d.hab)}</b></span></span>
                      <Barra valor={d.vot} max={d.hab} color="#5b97cf" alto="h-1.5" />
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-3 va-13 text-slate-600 va-num">Total: {miles(vot)} de {miles(hab)} personas del padrón ({pct(vot, hab)}).</p>
    </section>
  );
}

// Tarjeta de una alerta por red compartida, con la decisión de los fiscales
function AlertaRed({ a, s, resolver, claro }) {
  const bloqueada = s.escrutinio >= 3;
  const n = s.urna.filter((u) => u.ip === a.ip && u.estado !== "reemplazado").length;
  const tono = claro ? "bg-amber-50 border border-amber-300 text-amber-950" : "text-white";
  return (
    <li className={"rounded-xl px-3 py-3 text-sm " + tono} style={claro ? {} : { background: "#16497f" }}>
      <p className="flex gap-2">
        <AlertTriangle size={18} className="shrink-0 mt-0.5" color={claro ? "#a15c00" : "#f2c94c"} aria-hidden="true" />
        <span><b className="va-num">{a.hora} hs.</b> {miles(a.n)} votos desde la IP {a.ip}. Revisar si es un lugar compartido (escuela, edificio, red móvil) o voto en serie.</span>
      </p>
      <p className="mt-2 ml-6 font-semibold va-num">
        {a.estado === "pendiente" ? `${miles(n)} votos observados, a resolver antes de abrir la urna.` : a.estado === "validado" ? `Validados: los ${miles(n)} votos se cuentan.` : `Anulados: los ${miles(n)} votos se descartan sin abrirse.`}
      </p>
      {!bloqueada && (
        <div className="mt-2 ml-6 grid grid-cols-2 gap-2">
          <button type="button" aria-pressed={a.estado === "validado"} onClick={() => resolver(a.ip, "validado")}
            className={"rounded-lg px-2 py-2.5 font-semibold border " + (a.estado === "validado" ? "bg-emerald-700 border-emerald-700 text-white" : claro ? "bg-white border-slate-300 text-emerald-900" : "bg-transparent border-sky-300 text-white")}>Validar votos</button>
          <button type="button" aria-pressed={a.estado === "anulado"} onClick={() => resolver(a.ip, "anulado")}
            className={"rounded-lg px-2 py-2.5 font-semibold border " + (a.estado === "anulado" ? "bg-red-700 border-red-700 text-white" : claro ? "bg-white border-slate-300 text-red-800" : "bg-transparent border-sky-300 text-white")}>Anular votos</button>
        </div>
      )}
    </li>
  );
}

function Escrutinio({ s, set, resolver }) {
  const reemplazados = s.urna.filter((u) => u.estado === "reemplazado").length;
  const anulados = s.urna.filter((u) => u.estado === "anulado").length;
  const vigentes = s.urna.filter((u) => u.estado === "activo");
  const pendientes = s.alertas.filter((a) => a.estado === "pendiente");
  const etapa = s.escrutinio;
  const [aportando, setAportando] = useState(-1);
  useEffect(() => {
    if (etapa === 1 && !pendientes.length) { const t = setTimeout(() => set({ escrutinio: 2 }), 900); return () => clearTimeout(t); }
    if (etapa < 2 || etapa > 4) return;
    const t = setTimeout(() => set((x) => ({ escrutinio: x.escrutinio + 1 })), 1100);
    return () => clearTimeout(t);
  }, [etapa, pendientes.length]);
  useEffect(() => {
    if (etapa === 5 && s.claves.length >= QUORUM) { const t = setTimeout(() => set({ escrutinio: 6 }), 600); return () => clearTimeout(t); }
    if (etapa === 6) { const t = setTimeout(() => set({ escrutinio: 7 }), 1000); return () => clearTimeout(t); }
  }, [etapa, s.claves.length]);
  const aportar = (i) => {
    setAportando(i);
    setTimeout(() => { setAportando(-1); set((x) => (x.claves.includes(i) ? {} : { claves: [...x.claves, i] })); }, 700);
  };

  const descartes = [reemplazados && (reemplazados === 1 ? "1 sobre reemplazado" : `${miles(reemplazados)} sobres reemplazados`), anulados && (anulados === 1 ? "1 voto anulado por la Junta" : `${miles(anulados)} votos anulados por la Junta`)].filter(Boolean);
  const pasos = [
    [AlertTriangle, pendientes.length ? `La Junta resuelve los votos observados (faltan ${pendientes.length === 1 ? "1 alerta" : pendientes.length + " alertas"})` : "La Junta resolvió los votos observados"],
    [Repeat, descartes.length ? `Se descartan ${descartes.join(" y ")}, sin abrirlos` : "No hay sobres para descartar"],
    [Users, "Se separan los sobres interiores de las identidades"],
    [Shuffle, "Se mezclan los votos y se publica la prueba de la mezcla"],
    [KeyRound, `${QUORUM} de ${APODERADOS} apoderados aportan su clave`],
    [Unlock, `Se abren y cuentan ${miles(vigentes.length)} votos`],
  ];

  if (!s.cerrada) {
    return (
      <section className="px-5 py-5">
        <div className="rounded-2xl border border-slate-200 p-4 flex items-center gap-4">
          <span className="w-14 h-14 rounded-full grid place-items-center shrink-0 va-celeste"><Lock size={28} className="va-azul-t" aria-hidden="true" /></span>
          <div><p className="ancha text-3xl font-extrabold va-num va-azul-t leading-none">{miles(s.urna.filter((u) => u.estado === "activo").length)}</p><p className="text-sm text-slate-600 mt-1">sobres cerrados en la urna</p></div>
        </div>
        <p className="text-sm text-slate-700 mt-4">Los resultados se conocen al cierre. Hasta entonces los votos siguen cifrados y nadie los puede ver, ni siquiera quien administra el sistema.</p>
        <Boton icono={Lock} className="mt-4" disabled={!s.urna.length} onClick={() => set({ cerrada: true, auto: false, escrutinio: 1, claves: [] })}>Cerrar la urna y hacer el escrutinio</Boton>
        {!s.urna.length && <p className="va-13 text-slate-600 mt-2">Primero tiene que haber al menos un voto.</p>}
      </section>
    );
  }

  const fil = s.filtroRes;
  const cuenta = { l2: 0, l14: 0, l27: 0, bl: 0 };
  if (etapa >= 7) vigentes.forEach((u) => { if (!fil || u.prov === fil || u.prov + " / " + u.dist === fil) cuenta[u.lista]++; });
  const total = LISTAS.reduce((a, l) => a + cuenta[l.id], 0);
  const max = Math.max(...LISTAS.map((l) => cuenta[l.id]), 1);
  const opciones = [];
  if (s.cerrada) agrupar(s.padron, {}).forEach((g) => { opciones.push(g.nombre); g.dist.forEach((d) => opciones.push(g.nombre + " / " + d.nombre)); });

  return (
    <section className="px-5 py-5">
      <ol className=" space-y-2.5" aria-live="polite">
        {pasos.map(([I, t], i) => {
          const hecho = etapa > i + 1 || etapa >= 7, actual = !hecho && etapa === i + 1;
          return (
            <li key={t} className="flex items-start gap-3 text-sm" style={{ opacity: hecho || actual ? 1 : 0.5 }}>
              {hecho ? <CheckCircle2 size={20} className="shrink-0 text-emerald-700" aria-hidden="true" /> : actual ? <Loader2 size={20} className="shrink-0 animate-spin" aria-hidden="true" /> : <I size={20} className="shrink-0" aria-hidden="true" />}
              <span>{t}</span>
            </li>
          );
        })}
      </ol>
      {etapa === 1 && pendientes.length > 0 && (
        <div className="mt-4">
          <p className="text-sm text-slate-700">Antes de separar los sobres de las identidades, los fiscales y la Junta deciden qué hacer con cada alerta. Después ya no se puede saber de quién es cada voto.</p>
          <ul className="mt-3 space-y-2">{pendientes.map((a) => <AlertaRed key={a.ip} a={a} s={s} resolver={resolver} claro />)}</ul>
        </div>
      )}
      {etapa === 5 && (
        <div className="mt-4">
          <p className="text-sm font-semibold va-num">{s.claves.length} de {QUORUM} claves necesarias</p>
          <p className="va-13 text-slate-600">Cada apoderado conecta su llave y pone su contraseña. Con menos de {QUORUM} la urna no se puede abrir.</p>
          <ul className="mt-3 space-y-2">
            {NOMBRES_APOD.map((n, i) => {
              const ok = s.claves.includes(i);
              return (
                <li key={n} className={"flex items-center gap-3 rounded-xl border px-3 py-2 " + (ok ? "border-emerald-300 bg-emerald-50" : "border-slate-200")}>
                  <KeyRound size={20} className={"shrink-0 " + (ok ? "text-emerald-700" : "text-slate-500")} aria-hidden="true" />
                  <span className="flex-1 text-sm"><b>Apoderado {n}</b>{ok && <span className="block va-13 text-emerald-800">Clave aportada, prueba verificada</span>}</span>
                  {!ok && (
                    <button type="button" disabled={aportando >= 0} onClick={() => aportar(i)}
                      className="va-btn rounded-lg px-3 py-2 text-sm font-semibold flex items-center gap-1.5 min-h-11">
                      {aportando === i ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : null}{aportando === i ? "Verificando" : "Aportar clave"}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {etapa >= 7 && (
        <div className="va-entra mt-5">
          <label htmlFor="filtroRes" className="text-sm font-semibold flex items-center gap-1.5"><MapPin size={17} aria-hidden="true" />Ver resultados de</label>
          <select id="filtroRes" value={fil} onChange={(e) => set({ filtroRes: e.target.value })} className="mt-1 w-full h-12 rounded-xl border border-slate-400 bg-white px-3 text-base">
            <option value="">Todo el país</option>
            {opciones.map((o) => <option key={o}>{o}</option>)}
          </select>
          <p className="mt-4 ancha text-4xl font-extrabold va-num va-azul-t leading-none">{miles(total)}</p>
          <p className="text-sm text-slate-600 mt-1">votos válidos contados</p>
          <ul className="mt-4 space-y-4">
            {LISTAS.map((l) => (
              <li key={l.id}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-semibold">{l.num ? `Lista ${l.num} - ` : ""}{l.nombre}</span>
                  <span className="font-bold va-num">{pct(cuenta[l.id], total)}</span>
                </div>
                <div className="mt-1 h-4 bg-slate-100 rounded-r"><div className="va-barra h-full rounded-r" style={{ width: (cuenta[l.id] / max) * 100 + "%", background: l.color }} /></div>
                <p className="va-13 text-slate-600 mt-1 va-num">{miles(cuenta[l.id])} votos</p>
              </li>
            ))}
          </ul>
          <Secundario icono={RotateCcw} className="mt-5 w-full min-h-12" onClick={() => set({ cerrada: false, escrutinio: 0, claves: [] })}>Reabrir la urna (solo para la demo)</Secundario>
        </div>
      )}
    </section>
  );
}

function Padron({ s, set, cargar, usarPrueba }) {
  const [hash, setHash] = useState("");
  const [estado, setEstado] = useState("");
  const input = useRef(null);
  const okRef = useRef(null);
  const propio = s.fuente.indexOf("Padrón de prueba") !== 0;
  const resumen = useMemo(() => {
    const e = estructura(s.padron);
    let dist = 0; e.prov.forEach((a) => { dist += a.dist.size; });
    return { prov: e.prov.size, dist, unaProv: [...e.prov.keys()][0] || "" };
  }, [s.padron]);
  useEffect(() => { if (propio && s.recienCargado && okRef.current) { okRef.current.scrollIntoView({ block: "center", behavior: "smooth" }); set({ recienCargado: false }); } }, [s.recienCargado]);
  useEffect(() => { let vivo = true; huella(s.padron).then((h) => vivo && setHash(h)); return () => { vivo = false; }; }, [s.padron]);
  const elegido = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setEstado("Leyendo " + file.name + "... Un padrón grande puede tardar unos segundos.");
    await new Promise((r) => setTimeout(r, 50));
    try {
      const { filas, extra } = await leerArchivo(file);
      const { padron, avisos } = armarPadron(filas, extra);
      if (!padron.length) { setEstado(avisos.join(" ") || "No encontré personas en el archivo."); return; }
      cargar(padron, `${file.name} (${miles(padron.length)} personas)`, avisos);
      setEstado("");
    } catch (err) { setEstado("No pude leer el archivo. Probá guardarlo como CSV. " + (err.message || "")); }
  };
  return (
    <section className="px-5 py-5 border-t border-slate-200">
      <h2 className="font-bold text-lg flex items-center gap-2"><Users size={20} aria-hidden="true" />Padrón definitivo</h2>
      {propio && (
        <div ref={okRef} className="va-pop mt-3 rounded-xl bg-emerald-100 border border-emerald-300 text-emerald-950 p-4 flex gap-3" role="status">
          <CheckCircle2 size={32} className="shrink-0 text-emerald-700" fill="#fff" aria-hidden="true" />
          <div>
            <p className="font-bold text-base">Padrón cargado correctamente</p>
            <p className="text-sm mt-1 va-num">{miles(s.padron.length)} personas habilitadas en {miles(resumen.dist)} {resumen.dist === 1 ? "distrito" : "distritos"}{resumen.prov > 1 ? ` de ${resumen.prov} provincias` : ` de ${resumen.unaProv}`}. Ya pueden votar.</p>
          </div>
        </div>
      )}
      <p className="text-sm mt-3"><b className="va-num">{miles(s.padron.length)}</b> personas habilitadas. Fuente: {s.fuente}.</p>
      {hash && <p className="va-13 text-slate-600 mt-1">Huella publicada del padrón: <span className="va-hash">{corto(hash)}</span>. Si alguien agrega o quita una persona, la huella cambia.</p>}
      {s.avisosPadron.length > 0 && <ul className="mt-2 va-13 text-amber-950 bg-amber-50 rounded-lg px-3 py-2 list-disc pl-6">{s.avisosPadron.map((a) => <li key={a}>{a}</li>)}</ul>}
      <input ref={input} type="file" accept=".csv,.txt,.xlsx,.xls,.ods" className="hidden" onChange={elegido} aria-label="Archivo de padrón" />
      <div className="grid grid-cols-1 gap-2 mt-3">
        <Secundario icono={FileUp} className="min-h-12" onClick={() => input.current && input.current.click()}>Cargar padrón (Excel o CSV)</Secundario>
        {propio && <Secundario icono={RotateCcw} className="min-h-12" onClick={usarPrueba}>Volver al padrón de prueba</Secundario>}
      </div>
      {estado && <p className="va-13 mt-2" role="status">{estado}</p>}
      <p className="va-13 text-slate-600 mt-2">Columnas: DNI, nombre y apellido, provincia y distrito o municipio. Afiliación es opcional. Cargar un padrón reinicia la votación. El archivo se lee en este dispositivo y no se envía a ningún servidor.</p>
    </section>
  );
}

const ETAPAS_FISCAL = [
  { id: "padron", t: "Padrón", cuando: "Antes de la jornada", icono: Users, desc: "Cargá y controlá el padrón definitivo. Solo vota quien está acá." },
  { id: "jornada", t: "Participación", corto: "Jornada", cuando: "Durante la jornada", icono: BarChart3, desc: "Cuánta gente votó, por provincia y distrito. No se muestra a quién votaron." },
  { id: "alertas", t: "Alertas", cuando: "Durante la jornada", icono: ShieldCheck, desc: "Redes desde las que salieron muchos votos. Nadie queda bloqueado: los votos quedan observados." },
  { id: "verificar", t: "Verificar", cuando: "Durante y después", icono: Search, desc: "Cada votante puede comprobar con su código que su sobre está en la urna." },
];

function EncabezadoPaso({ etapas, actual, elegir, oscuro }) {
  const i = etapas.findIndex((e) => e.id === actual), e = etapas[i];
  return (
    <div className="va-celeste px-4 pt-4 pb-4">
      <ol className="flex gap-1.5" aria-label="Pasos">
        {etapas.map((x, k) => (
          <li key={x.id} className="flex-1 min-w-0">
            <button type="button" onClick={() => elegir(x.id)} aria-current={x.id === actual ? "step" : undefined}
              className="w-full rounded-xl px-1 py-2 flex flex-col items-center gap-1 text-xs font-bold transition-colors"
              style={{ background: x.id === actual ? "#0d3a6b" : "rgba(255,255,255,.75)", color: x.id === actual ? "#fff" : "#0d3a6b" }}>
              <span className="w-6 h-6 rounded-full grid place-items-center va-num" style={{ background: x.id === actual ? "#f2b51d" : "#e3effa", color: "#0d3a6b" }}>{k + 1}</span>
              <span className="truncate max-w-full">{x.corto || x.t}</span>
            </button>
          </li>
        ))}
      </ol>
      <div className="mt-4 va-azul-t">
        <p className="text-xs font-bold tracking-widest uppercase opacity-80">Paso {i + 1} de {etapas.length} · {e.cuando}</p>
        <h1 className="text-2xl font-bold leading-tight mt-0.5 flex items-center gap-2"><e.icono size={24} aria-hidden="true" />{e.t}</h1>
        <p className="text-sm mt-1">{e.desc}</p>
      </div>
    </div>
  );
}

function Siguiente({ etapas, actual, elegir, final }) {
  const i = etapas.findIndex((e) => e.id === actual), sig = etapas[i + 1];
  return (
    <div className="px-5 pt-2 pb-6 flex gap-2">
      {i > 0 && <Secundario icono={ArrowLeft} className="min-h-12 px-4" onClick={() => elegir(etapas[i - 1].id)}>Anterior</Secundario>}
      {sig ? <Boton icono={ChevronRight} className="flex-1" onClick={() => elegir(sig.id)}>Siguiente: {sig.t}</Boton> : final}
    </div>
  );
}

function Auditoria({ s, set, reiniciar, visible, cargar, usarPrueba, resolver }) {
  const refVer = useRef(null);
  const sub = s.sub || "padron";
  useEffect(() => { if (visible && s.buscado && sub === "verificar" && refVer.current) refVer.current.scrollIntoView({ block: "center" }); }, [visible, sub]);
  const vot = Object.keys(s.votaron).length, hab = s.padron.length;
  const reemplazados = s.urna.filter((u) => u.estado === "reemplazado").length;
  const q = s.buscado.trim().toLowerCase();
  const rec = q && s.urna.find((r) => r.hash === q || corto(r.hash) === q);
  const elegir = (id) => set({ sub: id });

  return (
    <div>
      <EncabezadoPaso etapas={ETAPAS_FISCAL} actual={sub} elegir={elegir} />
      <div className="flex items-center justify-between gap-3 px-5 py-2.5 bg-slate-50 border-b border-slate-200 text-sm">
        <span className={"font-semibold flex items-center gap-1.5 " + (s.cerrada ? "text-slate-700" : "text-emerald-800")}><i className={"w-2 h-2 rounded-full " + (s.cerrada ? "bg-slate-500" : "bg-emerald-600")} />{s.cerrada ? "Urna cerrada" : "Urna abierta"}</span>
        <span className="va-num text-slate-700">{miles(vot)} votaron ({pct(vot, hab)})</span>
      </div>

      {sub === "padron" && <div className="va-entra"><Padron s={s} set={set} cargar={cargar} usarPrueba={usarPrueba} /></div>}

      {sub === "jornada" && (
        <div className="va-entra">
          <div className="px-5 pt-5 va-azul-t">
            <p className="ancha text-5xl font-extrabold va-num leading-none">{miles(vot)}</p>
            <p className="text-base mt-1 va-num">personas votaron, de {miles(hab)} en el padrón ({pct(vot, hab)})</p>
            <span className="block mt-3 h-3 bg-slate-100 rounded-r"><span className="va-barra block h-full rounded-r va-azul" style={{ width: (hab ? (vot / hab) * 100 : 0) + "%" }} /></span>
            <label className="mt-4 flex items-center justify-between gap-3 py-2 text-sm font-semibold cursor-pointer">
              <span>Simular que vota más gente del padrón</span>
              <input type="checkbox" role="switch" disabled={s.cerrada} checked={s.auto} onChange={(e) => set({ auto: e.target.checked })} className="w-6 h-6" style={{ accentColor: "#0f4c8a" }} />
            </label>
          </div>
          <Participacion s={s} set={set} />
        </div>
      )}

      {sub === "alertas" && <div className="va-entra">
      <section className="va-azul text-white px-5 py-5">
                <dl className="mt-2">
          {[[Router, "Alertas por red compartida", miles(s.alertas.length)], [AlertTriangle, "Alertas sin resolver", miles(s.alertas.filter((a) => a.estado === "pendiente").length)], [Repeat, "Sobres reemplazados (se descartan al cierre)", miles(reemplazados)], [ScanFace, "Validaciones dudosas derivadas a revisión", miles(s.dudosas || 0)]].map(([I, t, v], i) => (
            <div key={t} className="flex items-center gap-3 py-3" style={{ borderTop: i ? "1px solid #2f5c8d" : 0 }}>
              <I size={22} className="shrink-0" color="#9fcaf0" aria-hidden="true" />
              <dt className="flex-1 text-sm">{t}</dt><dd key={v} className="va-pop ancha text-2xl font-bold va-num">{v}</dd>
            </div>
          ))}
        </dl>
        {s.alertas.length > 0 && <ul className="mt-2 space-y-2">{s.alertas.map((a) => <AlertaRed key={a.ip} a={a} s={s} resolver={resolver} />)}</ul>}
        <p className="mt-3 va-13" style={{ color: "#c5dcf0" }}>Las alertas no bloquean a nadie. Los votos de esa red quedan observados y se resuelven antes de abrir la urna: si se anulan, se descartan sin abrirse.</p>
      </section>

      </div>}

      {sub === "verificar" && <div className="va-entra">
      <section ref={refVer} className="px-5 py-5">
        
        <p className="text-sm text-slate-600 mt-1">Pegá el código de sobre que recibiste al votar.</p>
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); set({ buscado: s.q }); }}>
          <input id="hash" aria-label="Código de sobre" placeholder="0x..." autoComplete="off" autoCapitalize="off" spellCheck="false" value={s.q} onChange={(e) => set({ q: e.target.value, buscado: "" })}
            className="va-hash flex-1 min-w-0 h-12 rounded-xl border border-slate-400 px-3 text-base" />
          <button type="submit" disabled={!s.q.trim()} className="va-btn rounded-xl px-4 font-semibold flex items-center gap-2"><Search size={18} aria-hidden="true" />Verificar</button>
        </form>
        <div aria-live="polite">
          {q && (rec ? rec.estado === "activo" ? (
            <p className="va-pop mt-3 rounded-xl bg-emerald-100 text-emerald-950 p-4 font-semibold flex gap-3"><CheckCircle2 size={24} className="shrink-0 text-emerald-800" aria-hidden="true" />Sobre en la urna, registro #{rec.bloque}. Su contenido sigue secreto.</p>
          ) : rec.estado === "anulado" ? (
            <p className="va-pop mt-3 rounded-xl bg-red-100 text-red-950 p-4 font-semibold flex gap-3"><AlertTriangle size={24} className="shrink-0" aria-hidden="true" />Este sobre fue anulado por la Junta al revisar una alerta por red compartida. Se descarta sin abrirse.</p>
          ) : rec.estado === "activo" && s.alertas.some((a) => a.ip === rec.ip && a.estado === "pendiente") ? (
            <p className="va-pop mt-3 rounded-xl bg-amber-100 text-amber-950 p-4 font-semibold flex gap-3"><AlertTriangle size={24} className="shrink-0" aria-hidden="true" />Sobre en la urna, observado: salió de una red con alerta y los fiscales todavía lo tienen que resolver.</p>
          ) : (
            <p className="va-pop mt-3 rounded-xl bg-amber-100 text-amber-950 p-4 font-semibold flex gap-3"><Repeat size={24} className="shrink-0" aria-hidden="true" />Este sobre fue reemplazado por un voto posterior de la misma persona. Se descarta al cierre sin abrirse.</p>
          ) : (
            <p className="va-pop mt-3 rounded-xl bg-slate-200 p-4 font-semibold flex gap-3"><AlertTriangle size={24} className="shrink-0" aria-hidden="true" />No hay ningún sobre con ese código. Revisá que esté completo.</p>
          ))}
        </div>
        {s.urna.length > 0 && <>
          <p className="text-sm font-semibold mt-4">Probar con un comprobante</p>
          <div className="flex flex-wrap gap-2 mt-2">
            {s.urna.slice(0, 4).map((r) => (
              <button key={r.hash} type="button" onClick={() => set({ q: r.hash, buscado: r.hash })} className="va-hash va-13 rounded-lg bg-slate-100 hover:bg-slate-200 px-3 py-3">{corto(r.hash)}</button>
            ))}
          </div>
        </>}
      </section>

      </div>}

      <Siguiente etapas={ETAPAS_FISCAL} actual={sub} elegir={elegir}
        final={<Boton icono={Lock} className="flex-1" onClick={() => set({ tab: "res" })}>Ir a Resultados</Boton>} />
      <section className="px-5 pb-6">
        <p className="va-13 text-slate-600">Listas y votos simulados, sin validez electoral.</p>
        <button type="button" className="mt-1 py-2 text-sm font-semibold underline text-slate-600 flex items-center gap-1.5" onClick={reiniciar}><RotateCcw size={15} aria-hidden="true" />Reiniciar la votación</button>
      </section>
    </div>
  );
}

const ETAPAS_RES = [
  { id: "abierta", t: "Urna abierta", cuando: "Durante la jornada", icono: Lock, desc: "Los votos están cifrados. Nadie puede ver resultados parciales." },
  { id: "escrutinio", t: "Escrutinio", cuando: "Al cierre", icono: KeyRound, desc: "Se resuelven los observados, se mezclan los votos y los apoderados aportan sus claves." },
  { id: "resultados", t: "Resultados", cuando: "Después del escrutinio", icono: BarChart3, desc: "Votos contados por lista, para todo el país, cada provincia o distrito." },
];

function Resultados({ s, set, resolver }) {
  const actual = !s.cerrada ? "abierta" : s.escrutinio >= 7 ? "resultados" : "escrutinio";
  const i = ETAPAS_RES.findIndex((e) => e.id === actual), e = ETAPAS_RES[i];
  return (
    <div>
      <div className="va-azul text-white px-4 pt-4 pb-5">
        <ol className="flex items-center" aria-label="Etapas">
          {ETAPAS_RES.map((x, k) => (
            <li key={x.id} className="flex-1 flex flex-col items-center gap-1 relative">
              {k > 0 && <span className="absolute top-3.5 right-1/2 w-full h-0.5" style={{ background: k <= i ? "#f2b51d" : "#2f5c8d" }} aria-hidden="true" />}
              <span className="relative z-10 w-7 h-7 rounded-full grid place-items-center text-sm font-bold va-num" style={{ background: k < i ? "#1f8a55" : k === i ? "#f2b51d" : "#2f5c8d", color: k === i ? "#0d3a6b" : "#fff" }}>{k < i ? <Check size={16} aria-hidden="true" /> : k + 1}</span>
              <span className={"text-xs text-center " + (k === i ? "font-bold" : "opacity-80")}>{x.t}</span>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-xs font-bold tracking-widest uppercase" style={{ color: "#f2b51d" }}>{e.cuando}</p>
        <h1 className="text-2xl font-bold leading-tight mt-0.5 flex items-center gap-2"><e.icono size={24} aria-hidden="true" />{e.t}</h1>
        <p className="text-sm mt-1" style={{ color: "#c5dcf0" }}>{e.desc}</p>
      </div>
      <Escrutinio s={s} set={set} resolver={resolver} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Aplicación                                                          */
/* ------------------------------------------------------------------ */

// Registra un voto en doble sobre: el exterior (votaron) y el interior (urna)
function registrar(x, persona, lista, h, ip) {
  const prev = x.votaron[persona.dni];
  const hash = nuevoHash();
  return {
    hash,
    votaron: { ...x.votaron, [persona.dni]: { hash, hora: h } },
    urna: [{ hash, lista, estado: "activo", bloque: x.bloque, prov: persona.prov, dist: persona.dist, ip },
      ...(prev ? x.urna.map((u) => (u.hash === prev.hash ? { ...u, estado: "reemplazado" } : u)) : x.urna)],
    bloque: x.bloque + 1,
    prev: prev ? prev.hash : null,
  };
}

// Crea o actualiza la alerta de una red; un voto nuevo la vuelve a dejar pendiente
function alertar(alertas, ip, n, h) {
  const a = alertas.find((z) => z.ip === ip);
  return a ? alertas.map((z) => (z.ip === ip ? { ...z, n, estado: "pendiente" } : z)) : [{ ip, n, hora: h, estado: "pendiente" }, ...alertas];
}

export default function App({ inicial }) {
  const [s, setS] = useState(() => { const base = estadoInicial(); return inicial && inicial.votaron && Array.isArray(inicial.claves) && inicial.fuente === base.fuente ? { ...inicial, padron: base.padron } : base; });
  const set = (p) => setS((x) => ({ ...x, ...(typeof p === "function" ? p(x) : p) }));
  const setF = (p) => setS((x) => ({ ...x, f: { ...x.f, ...p } }));
  const [ahora, setAhora] = useState(Date.now());
  const scrollVoto = useRef(null);
  const vivo = useRef(s);
  vivo.current = s;

  useEffect(() => {
    if (window.claude && window.claude.hot) window.claude.hot.snapshot(() => { const { padron, ...resto } = vivo.current; return resto; });
    const t = setInterval(() => setAhora(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => { if (scrollVoto.current) scrollVoto.current.scrollTop = 0; }, [s.paso]);

  // Otras personas del padrón que van votando (opcional, desde Auditoría)
  useEffect(() => {
    if (!s.auto) return;
    const t = setInterval(() => {
      set((x) => {
        if (Object.keys(x.votaron).length >= x.padron.length) return { auto: false };
        const p = personaAlAzar(x.padron, x.votaron);
        const r = registrar(x, p, listaAzar(p.prov), hora(), "181." + azar(20, 98) + ".xxx.xx");
        return { votaron: r.votaron, urna: r.urna, bloque: r.bloque };
      });
    }, 1200);
    return () => clearInterval(t);
  }, [s.auto]);

  const emitir = () => {
    const h = hora();
    set((x) => {
      const r = registrar(x, x.persona, x.sel, h, x.ip);
      const usados = x.ipUsados + 1;
      const alertas = usados > LIMITE_IP ? alertar(x.alertas, x.ip, usados, h) : x.alertas;
      return {
        votaron: r.votaron, urna: r.urna, bloque: r.bloque, ipUsados: usados, alertas,
        anterior: r.prev, previo: null,
        voto: { lista: x.sel, hash: r.hash, bloque: x.bloque, hora: h },
        sel: null, paso: 5,
      };
    });
  };

  // 20 votos de otras personas del padrón desde la misma conexión: genera una alerta, no un bloqueo
  const simularRed = () => set((x) => {
    let y = x;
    const libres = [], usados = new Set();
    for (let k = 0; k < 2000 && libres.length < 20; k++) {
      const p = x.padron[azar(0, x.padron.length - 1)];
      if (!x.votaron[p.dni] && p.dni !== x.f.dni && !usados.has(p.dni)) { usados.add(p.dni); libres.push(p); }
    }
    libres.forEach((p) => { const r = registrar(y, p, listaAzar(p.prov), hora(), x.ip); y = { ...y, votaron: r.votaron, urna: r.urna, bloque: r.bloque }; });
    const n = x.ipUsados + libres.length;
    return { votaron: y.votaron, urna: y.urna, bloque: y.bloque, ipUsados: n, alertas: alertar(x.alertas, x.ip, n, hora()) };
  });

  const resolver = (ip, estado) => set((x) => ({
    alertas: x.alertas.map((a) => (a.ip === ip ? { ...a, estado } : a)),
    urna: x.urna.map((u) => (u.ip !== ip ? u : estado === "anulado" && u.estado === "activo" ? { ...u, estado: "anulado" } : estado === "validado" && u.estado === "anulado" ? { ...u, estado: "activo" } : u)),
  }));
  const comenzar = () => set({ paso: 1 });
  const finalizar = () => set({ paso: 0, f: FORM_VACIO, sel: null, voto: null, anterior: null, previo: null, persona: null });
  const votacionNueva = (x) => ({
    ...estadoInicial(), padron: x.padron, fuente: x.fuente, avisosPadron: x.avisosPadron, tab: x.tab, cierre: x.cierre,
  });
  const reiniciar = () => set((x) => votacionNueva(x));
  const cargar = (padron, fuente, avisos) => {
    const ok = guardarPadron({ padron, fuente });
    const av = ok ? avisos : [...avisos, "El padrón es muy grande para quedar guardado en este navegador: si recargás la página, hay que volver a cargarlo."];
    set((x) => ({ ...votacionNueva(x), padron, fuente, avisosPadron: av, tab: "audit", sub: "padron", recienCargado: true }));
  };
  const usarPrueba = () => {
    guardarPadron(null);
    set((x) => ({ ...votacionNueva(x), padron: PADRON_PRUEBA, fuente: "Padrón de prueba (400 personas ficticias)", avisosPadron: [] }));
  };

  const min = Math.max(0, Math.ceil((s.cierre - ahora) / 60000));
  const resto = String(Math.floor(min / 60)).padStart(2, "0") + ":" + String(min % 60).padStart(2, "0");
  const voto = s.tab === "voto";

  return (
    <div className="va va-celeste va-fondo va-alto overflow-hidden flex items-center justify-center gap-12">
      <style>{CSS}</style>

      <aside className="va-lado va-azul-t">
        <Sol size={84} />
        <p className="ancha text-5xl font-extrabold leading-none mt-3">Internas PJ</p>
        <p className="mt-2 text-sm font-bold tracking-widest">VOTO DIGITAL</p>
        <p className="mt-3 text-lg leading-snug">Prototipo de interna abierta con padrón cerrado, voto en doble sobre y resultados al cierre.</p>
        <p className="mt-4 text-sm">Listas y votos simulados. Sin validez electoral.</p>
        <button type="button" onClick={reiniciar} className="mt-5 py-2 text-base font-semibold underline flex items-center gap-2"><RotateCcw size={18} aria-hidden="true" />Reiniciar la votación</button>
      </aside>

      <div className="va-marco shrink-0">
        <div className="va-pantalla relative w-full h-full bg-white overflow-hidden flex flex-col">
          <header className="va-cabecera text-white shrink-0 va-seguro">
            <div className="hidden sm:flex items-center justify-between px-7 pt-3 text-sm font-semibold va-num" aria-hidden="true">
              <span>{new Date(ahora).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false })}</span>
              <span className="rounded-full bg-black" style={{ width: 92, height: 24 }} />
              <span className="flex gap-1.5"><Signal size={16} /><Wifi size={16} /><BatteryFull size={18} /></span>
            </div>
            <div className="flex items-center gap-3 px-4 pt-3 pb-3">
              <span className="w-11 h-11 rounded-full bg-white grid place-items-center shrink-0" style={{ boxShadow: "0 0 0 2px #f2b51d" }}><Sol size={36} /></span>
              <div className="flex-1 min-w-0" style={{ textShadow: "0 1px 2px rgba(13,58,107,.35)" }}>
                <p className="ancha font-extrabold text-xl leading-none">Internas PJ</p>
                <p className="text-xs font-bold tracking-widest mt-1">VOTO DIGITAL <span className="ml-1 rounded bg-amber-300 text-amber-950 px-1.5 py-0.5 align-middle" style={{ textShadow: "none", fontSize: 10 }}>DEMO</span></p>
              </div>
              <span className="w-9 h-9 rounded-full bg-white/25 grid place-items-center" aria-hidden="true"><User size={19} /></span>
              <span className="relative w-9 h-9 rounded-full bg-white/25 grid place-items-center" aria-hidden="true"><Bell size={18} /><i className="absolute top-1.5 right-2 w-2 h-2 rounded-full" style={{ background: "#f2b51d" }} /></span>
            </div>
            <nav className="flex px-2" role="tablist" aria-label="Secciones">
              {[["voto", "Votar", Vote], ["audit", "Fiscales", ShieldCheck], ["res", "Resultados", BarChart3]].map(([id, t, I]) => (
                <button key={id} id={"tab-" + id} type="button" role="tab" aria-selected={s.tab === id} onClick={() => set({ tab: id })}
                  className="px-3 text-sm font-semibold flex items-center justify-center gap-2 rounded-t-xl leading-tight text-left"
                  style={{ minHeight: 46, flex: "1 1 33%", background: s.tab === id ? (voto ? "#f7fafd" : "#fff") : "transparent", color: s.tab === id ? "#0d3a6b" : "#fff", boxShadow: s.tab === id ? "inset 0 3px 0 #f2b51d" : "none" }}>
                  <I size={18} className="shrink-0" aria-hidden="true" />{t}
                </button>
              ))}
            </nav>
          </header>

          <main ref={scrollVoto} className={"flex-1 min-h-0 overflow-y-auto flex-col " + (voto ? "flex" : "hidden")}>
            <Fases paso={s.paso} />
            <div className="flex-1 va-hoja">
              {(s.paso === 0 || (s.cerrada && s.paso !== 5)) && <Bienvenida s={s} ir={comenzar} />}
              {!s.cerrada && s.paso === 1 && <Identidad s={s} set={set} setF={setF} simularRed={simularRed} />}
              {!s.cerrada && s.paso === 2 && <DobleSobre s={s} ir={() => set({ paso: 3 })} />}
              {!s.cerrada && s.paso === 3 && <Boleta s={s} set={set} />}
              {!s.cerrada && s.paso === 4 && <Emision emitir={emitir} />}
              {s.paso === 5 && <Comprobante s={s} set={set} resto={resto} finalizar={finalizar} />}
            </div>
          </main>
          <main className={"flex-1 min-h-0 overflow-y-auto " + (s.tab === "audit" ? "block" : "hidden")}>
            <Auditoria s={s} set={set} reiniciar={reiniciar} visible={s.tab === "audit"} cargar={cargar} usarPrueba={usarPrueba} resolver={resolver} />
          </main>
          <main className={"flex-1 min-h-0 overflow-y-auto " + (s.tab === "res" ? "block" : "hidden")}>
            <Resultados s={s} set={set} resolver={resolver} />
          </main>
        </div>
      </div>

      <aside className="va-lado va-azul-t">
        {voto ? <>
          <p className="font-bold text-lg">Recorrido del votante</p>
          <ol className="mt-3 space-y-1">
            {PASOS.map((p, i) => (
              <li key={p} className={"flex items-center gap-3 rounded-lg px-3 py-2 " + (i === s.paso ? "va-azul text-white font-bold" : "")}>
                <span className="w-6 text-center va-num font-bold">{i < s.paso ? <Check size={19} strokeWidth={3} aria-label="Completado" /> : i + 1}</span>{p}
              </li>
            ))}
          </ol>
        </> : <>
          <p className="font-bold text-lg">Recorrido de los fiscales</p>
          <ol className="mt-3 space-y-1">
            {[...ETAPAS_FISCAL.map((e) => [e.id, e.t, "audit"]), ["res", "Escrutinio y resultados", "res"]].map(([id, t, tab], i) => {
              const act = tab === "res" ? s.tab === "res" : s.tab === "audit" && (s.sub || "padron") === id;
              return (
                <li key={id}><button type="button" onClick={() => set(tab === "res" ? { tab } : { tab, sub: id })} className={"w-full flex items-center gap-3 rounded-lg px-3 py-2 text-left " + (act ? "va-azul text-white font-bold" : "hover:bg-white/40")}>
                  <span className="w-6 text-center va-num font-bold">{i + 1}</span>{t}
                </button></li>
              );
            })}
          </ol>
        </>}
      </aside>
    </div>
  );
}
