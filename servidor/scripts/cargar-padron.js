// Carga el padrón desde un CSV (DNI,Apellido,Nombre,Provincia,Distrito,Afiliacion) con COPY y publica su huella.
// Uso: DATABASE_URL=... node scripts/cargar-padron.js padron.csv
import pg from "pg";
import fs from "node:fs";
import crypto from "node:crypto";
import { pipeline } from "node:stream/promises";
import { from as copyFrom } from "pg-copy-streams";

const archivo = process.argv[2];
if (!archivo) { console.error("Uso: node scripts/cargar-padron.js padron.csv"); process.exit(1); }
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
await db.query(fs.readFileSync(new URL("../src/esquema.sql", import.meta.url), "utf8"));
const t0 = Date.now();
await db.query("begin");
await db.query("create temp table carga (dni text, apellido text, nombre text, provincia text, distrito text, afiliacion text) on commit drop");
await pipeline(fs.createReadStream(archivo), db.query(copyFrom("copy carga from stdin with (format csv, header true)")));
const r = await db.query(`insert into padron select regexp_replace(dni, '\\D', '', 'g')::bigint, trim(apellido), trim(nombre), trim(provincia), trim(distrito), coalesce(trim(afiliacion), '')
  from carga where regexp_replace(dni, '\\D', '', 'g') <> '' on conflict (dni) do nothing`);
await db.query("commit");
console.log(`Padrón cargado: ${r.rowCount.toLocaleString("es-AR")} personas en ${((Date.now() - t0) / 1000).toFixed(1)} s`);

// Huella: SHA-256 de "dni|provincia|distrito" de todas las personas, ordenadas por DNI
const h = crypto.createHash("sha256");
let n = 0, ultimo = 0;
for (;;) {
  const filas = (await db.query("select dni, provincia, distrito from padron where dni > $1 order by dni limit 200000", [ultimo])).rows;
  if (!filas.length) break;
  for (const f of filas) h.update(f.dni + "|" + f.provincia + "|" + f.distrito + "\n");
  ultimo = filas.at(-1).dni; n += filas.length;
}
const huella = "0x" + h.digest("hex");
await db.query("update eleccion set huella_padron = $1 where id = 1", [huella]);
console.log(`Huella del padrón (${n.toLocaleString("es-AR")} personas): ${huella}`);
await db.end();
