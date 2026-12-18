// Prueba de carga: personas del padrón de 5 millones votando a un ritmo constante.
// Uso: k6 run -e URL=http://localhost:3000 -e RITMO=600 -e DURACION=2m carga/k6-votacion.js
import http from "k6/http";
import { check } from "k6";
import crypto from "k6/crypto";
import encoding from "k6/encoding";
import { Counter } from "k6/metrics";

const URL = __ENV.URL || "http://localhost:3000";
const RITMO = +(__ENV.RITMO || 600);
const cambios = new Counter("votos_cambiados");

export const options = {
  scenarios: {
    votantes: { executor: "constant-arrival-rate", rate: RITMO, timeUnit: "1s", duration: __ENV.DURACION || "2m", preAllocatedVUs: 400, maxVUs: 3000, exec: "votar" },
    fiscales: { executor: "constant-arrival-rate", rate: 5, timeUnit: "1s", duration: __ENV.DURACION || "2m", preAllocatedVUs: 10, exec: "mirar" },
  },
  thresholds: {
    "http_req_failed": ["rate<0.01"],
    "http_req_duration{paso:voto}": ["p(95)<800"],
    "http_req_duration{paso:sesion}": ["p(95)<500"],
  },
};

const json = { headers: { "content-type": "application/json" } };
export function votar() {
  // 10% vuelve a votar: se elige entre las primeras 20.000 personas para que haya cambios de voto
  const otraVez = Math.random() < 0.1;
  const dni = 80000000 + Math.floor(Math.random() * (otraVez ? 20000 : 5000000));
  // Cada votante sale de una red distinta; 1 de cada 200 sale de una red compartida
  const ip = Math.random() < 0.005 ? "10.0.0.1" : `${1 + Math.floor(Math.random() * 223)}.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}`;
  const h = { "content-type": "application/json", "x-forwarded-for": ip };
  const s = http.post(`${URL}/api/sesion`, JSON.stringify({ dni }), { headers: h, tags: { paso: "sesion" } });
  if (!check(s, { "sesión 200": (r) => r.status === 200 })) return;
  // El servidor no puede leer el voto: para la carga alcanza con un sobre del tamaño correcto
  const cifrado = encoding.b64encode(crypto.randomBytes(128));
  const v = http.post(`${URL}/api/voto`, JSON.stringify({ cifrado }), { headers: { ...h, authorization: "Bearer " + s.json("token") }, tags: { paso: "voto" } });
  check(v, { "voto 200": (r) => r.status === 200 });
  if (v.status === 200 && v.json("reemplazo")) cambios.add(1);
}
export function mirar() {
  http.get(`${URL}/api/participacion`, { tags: { paso: "participacion" } });
}
