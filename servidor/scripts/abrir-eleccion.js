// Publica la clave pública en la base y abre la urna. Uso: node scripts/abrir-eleccion.js claves/clave-publica.txt
import pg from "pg";
import fs from "node:fs";
const pub = fs.readFileSync(process.argv[2], "utf8").trim();
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
await db.query("insert into eleccion (id, clave_publica, abierta) values (1, $1, true) on conflict (id) do update set clave_publica = $1, abierta = true", [pub]);
console.log("Urna abierta con la clave pública publicada.");
await db.end();
