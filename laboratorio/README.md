# Laboratorio

Versión de prueba con nuevas fuentes públicas ([#193](https://github.com/alexisdickpy/congresoabiertopy/issues/193)). Vive en la rama `laboratorio`, que **no se integra en `main`** sin autorización de Alexis. Lo que se apruebe pasa al sitio con su propio Issue y su propio PR.

- **Enlace fijo:** https://laboratorio.observatorio-legislativo-py.pages.dev/laboratorio/
- **Páginas:** `sitio/src/pages/laboratorio/`, con sus componentes, cálculos y textos en `sitio/src/laboratorio/`. No están en el menú ni en el sitemap y piden no ser indexadas.
- **Datos:** `laboratorio/datos/`, separados de `datos/`.

## Palabras de los debates (#194)

```bash
python -m laboratorio.palabras CARPETA   # CARPETA fuera del repositorio: guarda ahí unos 250 MB de PDF
python -m unittest discover -s laboratorio/pruebas -t .
```

Necesita `curl` y `pdftotext`. Descarga solo los diarios que falten y escribe `datos/palabras-diputados.json` con los conteos, sin el texto de los debates. Al terminar informa cuánto texto no pudo unir a un diputado.

- **Fuente:** [Diario de Sesiones](https://diputados.gov.py/sesiones/diario-sesiones) de la Cámara de Diputados.
- **Reutilización:** la Ley 1328/98 de derecho de autor excluye de su protección los textos oficiales de carácter legislativo, con la obligación de respetar el texto y citar la fuente. Conviene confirmarlo con la cámara antes de pasar esta prueba al sitio.
- **`pdftotext -raw`** es necesario: sin esa opción, en las páginas de dos columnas se mezclan los oradores.
