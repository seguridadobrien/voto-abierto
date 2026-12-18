// Ceremonia de claves: crea la clave de la urna y la reparte en 7 partes; hacen falta 5 para abrirla.
// Hacerlo en una computadora sin internet, delante de los apoderados. La clave privada completa nunca se guarda.
// Uso: node scripts/ceremonia-claves.js carpeta-de-salida
import sodium from "libsodium-wrappers";
import { split } from "shamir-secret-sharing";
import fs from "node:fs";
import path from "node:path";

const APODERADOS = ["Lista 2 titular", "Lista 2 suplente", "Lista 14 titular", "Lista 14 suplente", "Lista 27 titular", "Lista 27 suplente", "Junta Electoral"];
const QUORUM = 5;
const salida = process.argv[2] || "claves";
await sodium.ready;
const par = sodium.crypto_box_keypair();
const partes = await split(par.privateKey, APODERADOS.length, QUORUM);
fs.mkdirSync(salida, { recursive: true });
partes.forEach((p, i) => {
  const f = path.join(salida, `apoderado-${i + 1}.clave`);
  fs.writeFileSync(f, JSON.stringify({ apoderado: APODERADOS[i], parte: Buffer.from(p).toString("base64"), quorum: QUORUM, total: APODERADOS.length }, null, 2));
});
par.privateKey.fill(0);
const pub = Buffer.from(par.publicKey).toString("base64");
fs.writeFileSync(path.join(salida, "clave-publica.txt"), pub + "\n");
console.log(`Clave pública de la elección: ${pub}`);
console.log(`Se crearon ${APODERADOS.length} partes en ${salida}/. Cada apoderado se lleva la suya en un pendrive. Con ${QUORUM} se abre la urna.`);
