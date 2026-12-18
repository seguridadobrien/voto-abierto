// Voto Abierto: servidor de votación
// Variables: DATABASE_URL, REDIS_URL, SECRETO_SESION, LIMITE_RED (votos por red antes de alertar), PUERTO
import Fastify from "fastify";
import pg from "pg";
import Redis from "ioredis";
import crypto from "node:crypto";
import cluster from "node:cluster";
import os from "node:os";

const PUERTO = +(process.env.PUERTO || 3000);
const LIMITE_RED = +(process.env.LIMITE_RED || 20);
const SECRETO = process.env.SECRETO_SESION || crypto.randomBytes(32).toString("hex");
const PROCESOS = +(process.env.PROCESOS || os.availableParallelism());
const TAM_SOBRE = 128; // tamaño fijo del sobre interior: todos los votos cifrados miden lo mismo

if (cluster.isPrimary && PROCESOS > 1) {
  process.env.SECRETO_SESION = SECRETO; // todos los procesos firman con el mismo secreto
  for (let i = 0; i < PROCESOS; i++) cluster.fork();
  cluster.on("exit", () => cluster.fork());
} else {
  iniciar();
}

function firmar(datos) {
  const cuerpo = Buffer.from(JSON.stringify(datos)).toString("base64url");
  return cuerpo + "." + crypto.createHmac("sha256", SECRETO).update(cuerpo).digest("base64url");
}
function verificar(token) {
  const [cuerpo, firma] = String(token || "").split(".");
  if (!cuerpo || !firma) return null;
  const esperada = crypto.createHmac("sha256", SECRETO).update(cuerpo).digest("base64url");
  if (firma.length !== esperada.length || !crypto.timingSafeEqual(Buffer.from(firma), Buffer.from(esperada))) return null;
  const d = JSON.parse(Buffer.from(cuerpo, "base64url").toString());
  return d.vence > Date.now() ? d : null;
}
// La IP no se guarda: solo una huella con sal, para poder agrupar votos de la misma red
const huellaRed = (ip) => crypto.createHmac("sha256", SECRETO).update("red|" + ip).digest("hex").slice(0, 16);

async function iniciar() {
  const db = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: +(process.env.CONEXIONES || 20) });
  const redis = new Redis(process.env.REDIS_URL || "redis://127.0.0.1:6379");
  const app = Fastify({ logger: false, trustProxy: true, bodyLimit: 4096 });

  let cacheEleccion = null;
  const eleccion = async () => cacheEleccion || (cacheEleccion = (await db.query("select clave_publica, huella_padron, abierta from eleccion where id = 1")).rows[0]);
  setInterval(() => { cacheEleccion = null; }, 5000).unref();

  // Datos públicos de la elección: clave pública para cifrar y huella del padrón
  app.get("/api/eleccion", async () => {
    const e = await eleccion();
    return { clavePublica: e.clave_publica, huellaPadron: e.huella_padron, abierta: e.abierta, tamSobre: TAM_SOBRE };
  });

  // 1. Sesión: la persona ya validó su identidad en el celular; el servidor controla que esté en el padrón
  app.post("/api/sesion", async (req, rep) => {
    const dni = Number(String(req.body?.dni || "").replace(/\D/g, ""));
    if (!dni) return rep.code(400).send({ error: "Falta el DNI." });
    const r = await db.query("select p.provincia, p.distrito, s.sobre from padron p left join sobres_exteriores s on s.dni = p.dni where p.dni = $1", [dni]);
    if (!r.rowCount) return rep.code(404).send({ error: "El DNI no está en el padrón." });
    const { provincia, distrito, sobre } = r.rows[0];
    return { token: firmar({ dni, vence: Date.now() + 15 * 60 * 1000 }), provincia, distrito, yaVoto: !!sobre };
  });

  // 2. Voto en doble sobre: guarda el sobre interior cifrado y reemplaza el anterior si lo había
  app.post("/api/voto", async (req, rep) => {
    const ses = verificar(req.headers.authorization?.replace(/^Bearer /, ""));
    if (!ses) return rep.code(401).send({ error: "La sesión venció. Validá tu identidad otra vez." });
    const e = await eleccion();
    if (!e.abierta) return rep.code(409).send({ error: "La urna está cerrada." });
    const cifrado = Buffer.from(String(req.body?.cifrado || ""), "base64");
    if (cifrado.length !== TAM_SOBRE) return rep.code(400).send({ error: "Sobre interior inválido." });
    const red = huellaRed(req.ip);
    const sobre = "0x" + crypto.randomBytes(32).toString("hex");
    const c = await db.connect();
    try {
      await c.query("begin");
      const p = (await c.query("select p.provincia, p.distrito, s.sobre from padron p left join sobres_exteriores s on s.dni = p.dni where p.dni = $1 for update of p", [ses.dni])).rows[0];
      if (!p) { await c.query("rollback"); return rep.code(404).send({ error: "El DNI no está en el padrón." }); }
      const reg = (await c.query("insert into urna (sobre, cifrado, provincia, distrito, red) values ($1, $2, $3, $4, $5) returning registro", [sobre, cifrado, p.provincia, p.distrito, red])).rows[0].registro;
      if (p.sobre) {
        await c.query("update urna set estado = 'reemplazado' where sobre = $1", [p.sobre]);
        await c.query("update sobres_exteriores set sobre = $2, emitido = now(), cambios = cambios + 1 where dni = $1", [ses.dni, sobre]);
      } else {
        await c.query("insert into sobres_exteriores (dni, sobre) values ($1, $2)", [ses.dni, sobre]);
        await c.query("insert into participacion (provincia, distrito, votaron) values ($1, $2, 1) on conflict (provincia, distrito) do update set votaron = participacion.votaron + 1", [p.provincia, p.distrito]);
      }
      await c.query("commit");
      // Alertas por red compartida: no bloquean, solo avisan a los fiscales
      const n = await redis.incr("red:" + red);
      if (n > LIMITE_RED) await db.query("insert into alertas (red, votos) values ($1, $2) on conflict (red) do update set votos = $2, estado = 'pendiente'", [red, n]);
      return { sobre, registro: Number(reg), reemplazo: p.sobre || null };
    } catch (err) {
      await c.query("rollback").catch(() => {});
      req.log.error(err);
      return rep.code(500).send({ error: "No se pudo guardar el voto. Probá de nuevo." });
    } finally { c.release(); }
  });

  // Verificar un comprobante
  app.get("/api/sobre/:sobre", async (req, rep) => {
    const r = await db.query("select registro, estado from urna where sobre = $1", [req.params.sobre]);
    if (!r.rowCount) return rep.code(404).send({ estado: "inexistente" });
    return { registro: Number(r.rows[0].registro), estado: r.rows[0].estado };
  });

  // Participación por provincia y distrito (sin resultados: los votos siguen cifrados)
  let cachePart = null, cachePartT = 0;
  app.get("/api/participacion", async () => {
    if (Date.now() - cachePartT > 5000) {
      cachePart = (await db.query("select provincia, distrito, votaron from participacion order by provincia, distrito")).rows;
      cachePartT = Date.now();
    }
    return cachePart;
  });

  app.get("/api/alertas", async () => (await db.query("select red, votos, estado, desde from alertas order by desde")).rows);
  app.get("/salud", async () => ({ ok: true }));

  await app.listen({ port: PUERTO, host: "0.0.0.0" });
  if (!cluster.worker || cluster.worker.id === 1) console.log(`Servidor de votación en el puerto ${PUERTO} (${PROCESOS} procesos)`);
}
