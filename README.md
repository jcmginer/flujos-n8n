# Flujos de n8n

Dos automatizaciones de ejemplo para n8n, listas para importar. Las he escrito desde cero para enseñar cómo trabajo, así que **los datos son inventados** y no hay nada de ningún cliente.

| Flujo | Qué demuestra |
|---|---|
| [01 · Lead entrante → hoja → aviso](#01--lead-entrante--hoja--aviso) | Webhook con validación, respuesta inmediata al formulario, guardado en Google Sheets y aviso en Slack, con rama de error |
| [02 · Agente de atención con IA](#02--agente-de-atención-con-ia) | Agente de IA con memoria y dos herramientas (un sub-workflow y una API), más un flujo de error global |

Probado en **n8n 3.5** (Docker, en local).

---

## 01 · Lead entrante → hoja → aviso

![Lienzo del flujo de leads](01-lead-a-hoja-y-aviso/capturas/lienzo.png)

Un formulario web manda un lead por `POST`. El flujo:

1. **Limpia** los datos (quita espacios, pasa el email a minúsculas, convierte el presupuesto a número y añade la fecha de entrada).
2. **Valida** el email y que el mensaje no esté vacío.
3. **Responde al formulario al momento**: `202` si el lead es válido y `422` si no lo es. El formulario no espera a que acabe lo demás.
4. **Calcula la prioridad**: alta a partir de 5.000 € de presupuesto.
5. **Lo guarda** en una hoja de Google Sheets.
6. Si la prioridad es alta, **avisa al equipo** en Slack. Si falla el guardado, el error sale por la rama de error del nodo y **avisa del fallo** en Slack en vez de perderse en silencio.

### Cómo usarlo

1. En n8n: *Import from file* → `01-lead-a-hoja-y-aviso/flujo.json`.
2. Asigna tus credenciales de Google Sheets y de Slack.
3. En **Guardar en hoja**, pon el ID de tu hoja (pestaña `Leads`). En los dos nodos de Slack, pon el ID de tu canal (ahora es `C0000000000`).
4. El webhook trae un lead de ejemplo fijado (*pinned data*), así que puedes ejecutarlo sin montar el formulario.

---

## 02 · Agente de atención con IA

![Lienzo del agente](02-agente-de-atencion/capturas/lienzo-agente.png)

Un agente que atiende a los clientes de una tienda ficticia de café. Recibe el mensaje por webhook y contesta usando dos herramientas:

- **`consultar_pedido`**: es un sub-workflow (`subworkflow-consultar-pedido.json`) que busca el pedido en una tabla inventada (`P1001` a `P1004`) y devuelve el estado, el importe y los productos. Si el pedido no existe, devuelve un error claro y no se inventa nada.
- **`consultar_stock`**: llama por HTTP a un servidor simulado del almacén (`mock/servidor.ts`) que devuelve el precio y las unidades disponibles de un producto.

Además:

- **Memoria por conversación**: guarda los últimos 20 mensajes, separados por el campo `sesion` de la petición.
- **Prompt de sistema** con la fecha de hoy y tres reglas: no inventar datos, explicar los errores de las herramientas tal cual y responder corto.
- **Flujo de error global** (`flujo-de-error.json`): si el agente falla, n8n lanza este flujo, que resume el fallo (flujo, nodo, mensaje y número de ejecución) y lo manda al servidor de avisos.

| Sub-workflow `consultar_pedido` | Flujo de error |
|---|---|
| ![Ejecución del sub-workflow](02-agente-de-atencion/capturas/ejecucion-subworkflow.png) | ![Ejecución del flujo de error](02-agente-de-atencion/capturas/ejecucion-flujo-de-error.png) |

### Cómo usarlo

1. Importa primero `subworkflow-consultar-pedido.json` y `flujo-de-error.json`, y **publica los dos**. En n8n 3 un flujo no se puede publicar si llama a un sub-workflow sin publicar, y el flujo de error solo se lanza si está publicado.
2. Importa `agente-de-atencion.json` y cambia las dos marcas `REEMPLAZAR_ID_...` por los ID de esos dos flujos (el del sub-workflow va en el nodo `consultar_pedido`; el del flujo de error, en *Settings → Error workflow*).
3. Crea una credencial de Anthropic y asígnala al nodo **Modelo de chat**. El JSON no lleva ninguna credencial.
4. Arranca el servidor simulado (hace falta Node 22.18 o superior; no tiene dependencias):

   ```bash
   node 02-agente-de-atencion/mock/servidor.ts
   ```

5. Publica el agente y mándale un mensaje:

   ```bash
   curl -X POST http://localhost:5678/webhook/demo-agente \
     -H 'Content-Type: application/json' \
     -d '{"mensaje": "¿Cómo va mi pedido P1002?", "sesion": "cliente-1"}'
   ```

> **Si n8n corre en Docker**, llega al servidor simulado por `host.docker.internal`, que es la dirección que ya llevan los flujos. En Linux hay que arrancar el contenedor con `--add-host host.docker.internal:host-gateway`. Si n8n corre directamente en tu máquina, cambia esa dirección por `127.0.0.1`.

---

## Qué he comprobado y qué no

Lo he probado en un n8n 3.5 limpio en Docker:

- **Los cuatro JSON** se importan sin errores y pasan la validación de [n8n-mcp](https://github.com/czlonkowski/n8n-mcp).
- **Flujo de leads**, con los nodos de Google Sheets y Slack desactivados: un lead de 6.500 € pasa por todo el camino hasta el aviso; uno de 1.200 € se guarda sin aviso; un email mal escrito y un mensaje vacío reciben `422`.
- **Sub-workflow**: `P1002` y ` p1004 ` (con espacios y en minúscula) devuelven su pedido; `P9999` devuelve `no existe el pedido P9999`.
- **Flujo de error**: con una clave de Anthropic falsa, el agente falla, se lanza el flujo de error y el servidor simulado recibe el aviso con el flujo, el nodo, el mensaje y el número de ejecución.
- **Servidor simulado**: el stock encuentra el producto aunque se escriba sin tilde (`molinillo brio`) y devuelve `404` si no existe.

**Lo que no he probado:** una conversación del agente con un modelo real, porque necesita una clave de la API de Anthropic. La estructura del agente, las herramientas y el flujo de error sí están comprobados.

## Qué no cubre

Son demos, no productos. No llevan autenticación en los webhooks, la memoria del agente se guarda en la propia instancia de n8n (para producción usaría Postgres o Redis) y los pedidos y el stock son tablas inventadas en vez de una base de datos real.
