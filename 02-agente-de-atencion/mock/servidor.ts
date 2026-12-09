// Servidor simulado del almacén de Casa Brío (tienda ficticia, datos inventados).
//
//   GET  /stock?producto=<nombre>   precio y stock de un producto (404 si no existe)
//   POST /aviso                     recibe el aviso del flujo de error y lo apunta en avisos.log
//
// Uso: node mock/servidor.ts   (Node 22.18 o superior, sin dependencias)
// Escucha en 127.0.0.1:8099. Si n8n corre en Docker, llega a él por host.docker.internal.

import { appendFileSync } from "node:fs";
import { createServer, type ServerResponse } from "node:http";

const PUERTO = Number(process.env.PUERTO ?? 8099);
const HOST = process.env.HOST ?? "127.0.0.1";
const LOG = new URL("./avisos.log", import.meta.url);

const PRODUCTOS = [
  { clave: "cafetera brio 12", nombre: "Cafetera Brío 12", precio_eur: 89.0, stock: 14 },
  { clave: "molinillo brio", nombre: "Molinillo Brío", precio_eur: 34.5, stock: 31 },
  { clave: "robot aspirador rodo", nombre: "Robot aspirador Rodo", precio_eur: 249.0, stock: 0 },
];

/** "Cafetera Brío" → "cafetera brio": sin tildes ni mayúsculas, para buscar con tolerancia. */
const normalizar = (texto: string) =>
  texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

function responder(res: ServerResponse, codigo: number, cuerpo: unknown) {
  res.writeHead(codigo, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(cuerpo));
}

createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host}`);

  if (req.method === "GET" && url.pathname === "/stock") {
    const buscado = normalizar(url.searchParams.get("producto") ?? "");
    const producto = buscado ? PRODUCTOS.find((p) => p.clave.includes(buscado)) : undefined;
    if (!producto) return responder(res, 404, { error: `no hay ningún producto llamado "${url.searchParams.get("producto") ?? ""}"` });
    const { clave: _clave, ...datos } = producto;
    return responder(res, 200, datos);
  }

  if (req.method === "POST" && url.pathname === "/aviso") {
    let cuerpo = "";
    req.on("data", (trozo) => (cuerpo += trozo));
    req.on("end", () => {
      appendFileSync(LOG, `${new Date().toISOString()} ${cuerpo}\n`);
      console.log(`Aviso recibido: ${cuerpo}`);
      responder(res, 200, { recibido: true });
    });
    return;
  }

  responder(res, 404, { error: "ruta desconocida" });
}).listen(PUERTO, HOST, () => {
  console.log(`Almacén simulado en http://${HOST}:${PUERTO} (Ctrl+C para parar)`);
});
