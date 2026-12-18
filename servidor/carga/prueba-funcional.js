// Prueba de punta a punta contra un servidor corriendo: vota, cambia el voto, verifica y genera una alerta.
// Uso: URL=http://localhost:3000 node carga/prueba-funcional.js
import { cerrarSobre } from "../src/sobre.js";
const URL = process.env.URL || "http://localhost:3000";
const pedir = async (ruta, cuerpo, token) => {
  const r = await fetch(URL + ruta, { method: cuerpo ? "POST" : "GET", headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  const j = await r.json();
  return Array.isArray(j) ? j : { status: r.status, ...j };
};
const ok = (cond, txt) => { console.log((cond ? "OK   " : "FALLA") + " " + txt); if (!cond) process.exitCode = 1; };
const { clavePublica } = await pedir("/api/eleccion");
const listas = ["l2", "l14", "l27", "bl"];
const votar = async (dni, lista) => {
  const s = await pedir("/api/sesion", { dni });
  if (!s.token) return s;
  return { ...(await pedir("/api/voto", { cifrado: await cerrarSobre(lista, clavePublica) }, s.token)), ses: s };
};
const base = 80000000 + Math.floor(Math.random() * 4000000);
const suma = async () => (await pedir("/api/participacion")).reduce((a, p) => a + p.votaron, 0);
const antes = await suma();
const fuera = await pedir("/api/sesion", { dni: "12345678" });
ok(fuera.status === 404, "Un DNI fuera del padrón no puede votar");
const v1 = await votar(base, "l2");
ok(v1.sobre && !v1.reemplazo, `Primer voto guardado: ${v1.sobre?.slice(0, 12)}...`);
const v2 = await votar(base, "l14");
ok(v2.reemplazo === v1.sobre, "El segundo voto reemplaza al primero");
ok((await pedir("/api/sobre/" + v1.sobre)).estado === "reemplazado", "El comprobante viejo figura como reemplazado");
ok((await pedir("/api/sobre/" + v2.sobre)).estado === "vigente", "El comprobante nuevo figura como vigente");
ok((await pedir("/api/voto", { cifrado: "AAAA" }, v2.ses.token)).status === 400, "Un sobre de tamaño distinto se rechaza");
ok((await pedir("/api/voto", { cifrado: "x" }, "falso.token")).status === 401, "Sin sesión válida no se vota");
for (let i = 0; i < 30; i++) await votar(base + 100 + i, listas[i % 4]);
const al = await pedir("/api/alertas");
ok(Array.isArray(al) && al.length >= 1, `Muchos votos desde la misma red generan alerta (${al[0]?.votos} votos)`);
await new Promise((r) => setTimeout(r, 5200));

const part = await pedir("/api/participacion");
ok(Array.isArray(part) && (await suma()) - antes === 31, "La participación cuenta 31 personas (el cambio de voto no suma)");
