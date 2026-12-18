# Servidor de Voto Abierto

Servidor de la interna digital: padrón, voto en doble sobre, urna cifrada, alertas para fiscales y escrutinio con 5 de 7 claves.

## Piezas

| Archivo | Qué hace |
| --- | --- |
| `src/esquema.sql` | Tablas: padrón, sobres exteriores (quién votó), urna (votos cifrados), participación, alertas |
| `src/servidor.js` | API: `/api/eleccion`, `/api/sesion`, `/api/voto`, `/api/sobre/:codigo`, `/api/participacion`, `/api/alertas` |
| `src/sobre.js` | Cierra el sobre interior: el voto se rellena a 80 bytes y se cifra con la clave pública (caja sellada de libsodium) |
| `scripts/ceremonia-claves.js` | Crea la clave de la urna y la parte en 7 (Shamir, 5 para abrir). Correr sin internet |
| `scripts/abrir-eleccion.js` | Publica la clave pública y abre la urna |
| `scripts/cargar-padron.js` | Carga el padrón desde CSV y publica su huella |
| `scripts/resolver-alerta.js` | La Junta valida o anula los votos de una red con alerta |
| `scripts/escrutinio.js` | Cierra, descarta, separa, mezcla, junta 5 claves, descifra y cuenta |
| `carga/prueba-funcional.js` | Prueba de punta a punta |
| `carga/k6-votacion.js` | Prueba de carga con k6 |

## Probar en una máquina

```
docker compose up -d
export DATABASE_URL=postgres://voto:voto@localhost/voto
node scripts/ceremonia-claves.js claves
node scripts/abrir-eleccion.js claves/clave-publica.txt
node scripts/cargar-padron.js padron.csv
node carga/prueba-funcional.js
k6 run -e RITMO=600 -e DURACION=2m carga/k6-votacion.js
node scripts/resolver-alerta.js
node scripts/escrutinio.js claves/apoderado-1.clave claves/apoderado-2.clave claves/apoderado-3.clave claves/apoderado-4.clave claves/apoderado-5.clave
```

## Resultados de la prueba de carga (18/12/2026)

Una sola máquina de 4 procesadores con todo adentro (servidor con 3 procesos, PostgreSQL 16, Redis y el generador de carga), padrón de 5.000.000 de personas, 10% de votos cambiados.

| Ritmo pedido | Votos por segundo logrados | Errores | Respuesta del voto (p95) |
| --- | --- | --- | --- |
| 600 por segundo, 2 min | 605 | 0% | 5 ms |
| 1.500 por segundo, 1 min | 1.505 | 0% | 65 ms |
| 3.000 por segundo, 1 min | 1.828 (techo) | 0% | 1,17 s |

El pico estimado para 5 millones de votantes es de unos 200 votos por segundo (600 con margen). Una sola máquina chica ya lo triplica.

## Pendiente

- Mezcla verificable con pruebas públicas (ElectionGuard o Verificatum). Hoy la mezcla es aleatoria pero no se puede probar desde afuera.
- La identidad se valida en el celular; el servidor solo controla el padrón. Falta firmar el resultado de la validación y derivar los dudosos a un proveedor o al RENAPER.
- Limitar intentos por DNI y por red, y panel web para la Junta.
- Auditoría externa.
