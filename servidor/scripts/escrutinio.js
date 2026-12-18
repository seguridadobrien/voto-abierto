// Escrutinio fuera de línea, con los apoderados presentes.
// 1. Controla que la Junta haya resuelto todas las alertas. 2. Anula los votos de redes anuladas.
// 3. Descarta reemplazados y anulados sin abrirlos. 4. Separa: exporta solo los sobres interiores, sin código ni red.
// 5. Los mezcla. 6. Junta 5 partes de la clave. 7. Abre y cuenta por provincia y distrito.
// Uso: node scripts/escrutinio.js claves/apoderado-1.clave claves/apoderado-3.clave ... (al menos 5)
import pg from "pg";
import fs from "node:fs";
import crypto from "node:crypto";
import sodium from "libsodium-wrappers";
import { combine } from "shamir-secret-sharing";
import { abrirSobre } from "../src/sobre.js";

const archivos = process.argv.slice(2);
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
const e = (await db.query("select clave_publica from eleccion where id = 1")).rows[0];
await db.query("update eleccion set abierta = false where id = 1");
console.log("1. Urna cerrada.");
const pend = (await db.query("select count(*)::int n from alertas where estado = 'pendiente'")).rows[0].n;
if (pend) { console.error(`Hay ${pend} alertas sin resolver. La Junta tiene que validarlas o anularlas antes de abrir la urna.`); process.exit(1); }
const anul = await db.query("update urna set estado = 'anulado' where estado = 'vigente' and red in (select red from alertas where estado = 'anulado')");
console.log(`2. Votos observados resueltos: ${anul.rowCount} anulados.`);
const desc = (await db.query("select estado, count(*)::int n from urna where estado <> 'vigente' group by estado")).rows;
console.log("3. Descartados sin abrir:", desc.map((d) => `${d.n} ${d.estado}s`).join(", ") || "ninguno");

// Separación: solo el sobre interior y su distrito; sin código de sobre, sin red, sin hora
const filas = [];
let ultimo = 0;
for (;;) {
  const r = (await db.query("select registro, cifrado, provincia, distrito from urna where estado = 'vigente' and registro > $1 order by registro limit 100000", [ultimo])).rows;
  if (!r.length) break;
  for (const f of r) filas.push([f.cifrado, f.provincia, f.distrito]);
  ultimo = r.at(-1).registro;
}
await db.end();
console.log(`4. Separados ${filas.length.toLocaleString("es-AR")} sobres interiores de las identidades.`);
for (let i = filas.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [filas[i], filas[j]] = [filas[j], filas[i]]; }
const huellaMezcla = crypto.createHash("sha256"); filas.forEach((f) => huellaMezcla.update(f[0]));
console.log(`5. Mezclados. Huella de la urna mezclada (se publica): 0x${huellaMezcla.digest("hex")}`);

if (archivos.length < 5) { console.error(`6. Hay ${archivos.length} partes de la clave. Se necesitan 5 de 7.`); process.exit(1); }
await sodium.ready;
const partes = archivos.map((a) => new Uint8Array(Buffer.from(JSON.parse(fs.readFileSync(a, "utf8")).parte, "base64")));
const privada = await combine(partes);
const publica = Buffer.from(e.clave_publica, "base64");
if (Buffer.compare(Buffer.from(sodium.crypto_scalarmult_base(privada)), publica) !== 0) { console.error("6. Las partes no reconstruyen la clave de esta elección."); process.exit(1); }
console.log(`6. ${archivos.length} apoderados aportaron su parte. Clave verificada.`);

const res = { total: {}, provincias: {} };
let invalidos = 0;
for (const [cifrado, prov, dist] of filas) {
  let lista;
  try { lista = (await abrirSobre(new Uint8Array(cifrado), publica, privada)).lista; } catch { invalidos++; continue; }
  const P = (res.provincias[prov] ||= { total: {}, distritos: {} });
  const D = (P.distritos[dist] ||= {});
  for (const t of [res.total, P.total, D]) t[lista] = (t[lista] || 0) + 1;
}
privada.fill(0);
fs.writeFileSync("resultados.json", JSON.stringify(res, null, 2));
console.log(`7. Votos contados: ${(filas.length - invalidos).toLocaleString("es-AR")}${invalidos ? `, ${invalidos} ilegibles` : ""}.`, res.total);
console.log("Resultados por provincia y distrito en resultados.json");
