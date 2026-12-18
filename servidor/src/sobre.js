// Arma el sobre interior en el celular: el voto se rellena a un tamaño fijo y se cifra con la clave pública
// de la elección (caja sellada de libsodium). Nadie, ni el servidor, puede leerlo sin 5 de las 7 partes de la clave.
import sodium from "libsodium-wrappers";
export const TAM_VOTO = 80; // + 48 bytes de la caja sellada = 128
export async function cerrarSobre(lista, clavePublicaB64) {
  await sodium.ready;
  const voto = JSON.stringify({ lista, n: Buffer.from(sodium.randombytes_buf(8)).toString("hex") });
  const relleno = new Uint8Array(TAM_VOTO); relleno.set(new TextEncoder().encode(voto));
  return Buffer.from(sodium.crypto_box_seal(relleno, Buffer.from(clavePublicaB64, "base64"))).toString("base64");
}
export async function abrirSobre(cifrado, publica, privada) {
  await sodium.ready;
  const claro = sodium.crypto_box_seal_open(cifrado, publica, privada);
  return JSON.parse(new TextDecoder().decode(claro).replace(/\0+$/, ""));
}
