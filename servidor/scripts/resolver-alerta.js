// La Junta resuelve una alerta por red compartida antes del escrutinio.
// Uso: node scripts/resolver-alerta.js            (lista las alertas)
//      node scripts/resolver-alerta.js <red> validado|anulado
import pg from "pg";
const [red, estado] = process.argv.slice(2);
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
if (!red) {
  for (const a of (await db.query("select a.red, a.votos, a.estado, count(u.*)::int vigentes from alertas a left join urna u on u.red = a.red and u.estado = 'vigente' group by a.red order by a.desde")).rows)
    console.log(`${a.red}  ${a.votos} votos  ${a.estado}  (${a.vigentes} vigentes)`);
} else {
  if (!["validado", "anulado"].includes(estado)) { console.error("El estado tiene que ser validado o anulado."); process.exit(1); }
  const r = await db.query("update alertas set estado = $2 where red = $1", [red, estado]);
  console.log(r.rowCount ? `Alerta ${red}: ${estado}.` : "No existe esa alerta.");
}
await db.end();
