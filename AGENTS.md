# Congreso Abierto: guía para retomar el trabajo

Para agentes de IA (Claude Code, Codex, Copilot, Antigravity u otro) y personas, en una computadora propia o en la nube. Todo lo necesario está en este repositorio y en sus Issues.

Observatorio legislativo independiente del Congreso Nacional de Paraguay: [congresoabiertopy.com](https://congresoabiertopy.com). Alcance actual: período 2023-2028, con un diseño que permita sumar otros períodos sin rehacer el sistema.

## Qué hay pendiente

El estado está en los Issues, no en este archivo:

```bash
gh issue list --search "-label:aparcado"   # disponible para empezar
gh issue list --label aparcado             # para más adelante
gh pr list                                 # en curso o a la espera de autorización
```

Sin `gh`, lo mismo se ve en las pestañas Issues y Pull requests de GitHub. **Lo aparcado no se empieza sin el visto bueno de Alexis.** Para retomar una tarea alcanza con leer esta guía, el Issue y su último comentario; el resto se abre solo si la tarea lo pide.

## Cómo se trabaja

1. **Una tarea = un Issue**, con objetivo, criterios de aceptación, dependencias, pruebas y definición de terminado. Si faltan los criterios, se proponen y se acuerdan antes de programar.
2. **Al empezar:** `git fetch` y partir de `origin/main` actualizado. Leer el Issue y su último comentario. Comentar "Tomado por (agente o persona)". Un solo agente por Issue y por rama a la vez.
3. **Una rama por Issue**, desde `main` (`issue-12-descripcion`). Nunca commitear directo en `main`.
4. **Probar** antes de dar algo por terminado (ver [Comandos](#comandos)). En cambios visibles, revisar también en celular y en computadora.
5. **Integrar solo por PR**, con `Closes #N`. Cada PR tiene su vista previa: el enlace está en la comprobación "Cloudflare Pages".
6. **No integrar en `main` sin autorización de Alexis Dick, responsable del proyecto.** Integrar publica el sitio y, si cambian `bot/`, `contacto/` o `mcp/`, también esos servicios.
7. **Traspaso.** Al terminar o interrumpir, subir la rama y comentar en el Issue: qué se hizo, qué falta, cómo probarlo, decisiones y siguiente paso. Lo que no está subido no existe para los demás.

Alexis no programa: explicarle en español simple y decirle exactamente qué hacer cuando algo dependa de él. El tablero "Development Roadmap" de GitHub muestra lo mismo; quien tenga acceso mueve ahí su Issue al empezar y al terminar. Un Issue que se posterga lleva la etiqueta `aparcado`.

## Reglas que no se negocian

- **Fidelidad a la fuente.** Los datos se muestran como los publica el Congreso, aunque tengan errores. Nunca se sobrescribe un valor oficial: se conserva y se agrega una nota o un campo propio, señalado como tal (`_propio`).
- **Cita obligatoria:** "Origen de los datos: Datos Abiertos Poder Legislativo", con la fecha de actualización. No insinuar aval del Congreso.
- **"AUSENTE" en una votación no es ausencia en la sesión.** La métrica se llama "ausencias en votaciones nominales".
- **Las dos cámaras nunca se suman.** Lenguaje neutral, sin atribuir intenciones.
- **El sitio nunca consulta la API del Congreso**: usa la copia de `datos/`.
- **Sin datos personales de visitantes** ni cookies de seguimiento.
- **El repositorio es público.** Ni secretos, ni datos personales privados, ni notas internas en código, commits, Issues o PR. Los secretos van en GitHub Actions o en el panel del proveedor.
- No tocar dominios, DNS, correo ni secretos si el Issue no lo pide y no está autorizado.
- Preferir herramientas gratuitas y evitar complejidad innecesaria. Código con licencia AGPL-3.0; datos derivados, CC BY 4.0.

## Mapa

| Carpeta | Qué es | Guía |
|---|---|---|
| `sitio/` | Sitio estático en Astro | [sitio/README.md](sitio/README.md) |
| `importador/` | Descarga los datos de la API (Python, sin dependencias) | [importador/README.md](importador/README.md) |
| `datos/` | Copia propia de los datos. La genera el importador, no se edita a mano, salvo lo indicado en su guía | [datos/README.md](datos/README.md) |
| `bot/` | Bot de Telegram (Cloudflare Workers) | [bot/README.md](bot/README.md) |
| `contacto/` | Formulario de contacto (Cloudflare Workers) | [contacto/README.md](contacto/README.md) |
| `mcp/` | Servidor MCP para asistentes de IA (Cloudflare Workers) | [mcp/README.md](mcp/README.md) |
| `consultas/` | Servicio del chat con IA (`/chat/` y la burbuja): entiende la pregunta y responde con los datos publicados | [consultas/README.md](consultas/README.md) |
| `docs/` | [Arquitectura y decisiones](docs/decisiones/0001-arquitectura.md), [metodología](docs/metodologia.md), [API pública](docs/api.md), [edición de textos](docs/edicion-de-textos.md), [SEO](docs/seo.md) | |

En el sitio:

- Los textos están en `sitio/src/contenido/*.json`, y cada campo debe figurar también en `.pages.yml`.
- Las URLs se definen solo en `sitio/src/lib/rutas.js`, y colores, tipografías y medidas solo en `sitio/src/estilos/tokens.css`.
- Los cálculos van en `sitio/src/lib/`, no en los componentes.
- Un cálculo nuevo o cambiado se documenta en `docs/metodologia.md` y en la página de metodología.

## Comandos

Node.js en la versión de `sitio/.node-version` y Python 3.10 o posterior. Ninguna prueba necesita secretos ni consulta la API del Congreso. Desde la raíz:

```bash
npm ci --prefix sitio                     # instalar (solo la primera vez)
npm test --prefix sitio                   # pruebas unitarias del sitio
npm run build --prefix sitio              # compilar en sitio/dist
npm run test:compilacion --prefix sitio   # revisar lo compilado (después de compilar)
npm run preview --prefix sitio            # ver el sitio compilado
npm test --prefix bot
npm test --prefix contacto
npm test --prefix mcp
npm test --prefix consultas
python3 -m unittest discover -s importador/pruebas -t .   # en Windows: python
```

La primera compilación puede tardar varios minutos, porque dibuja las imágenes para compartir de todas las votaciones; las siguientes solo rehacen las que cambiaron. Son las mismas pruebas que GitHub ejecuta en cada PR. Una sincronización automática actualiza `datos/` en `main` todos los días, así que `main` avanza sola.

## Leer solo lo necesario

Hay archivos muy grandes: `datos/`, `.pages.yml`, `sitio/package-lock.json`, `docs/metodologia.md` y `sitio/src/contenido/metodologia.json`. Conviene buscar en ellos y leer el fragmento que interesa, no abrirlos enteros. Lo mismo con las salidas de los comandos: guardar las largas en un archivo fuera del repositorio y mostrar solo el resumen y los errores.
