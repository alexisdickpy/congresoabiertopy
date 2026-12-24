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

## Más votaciones de Diputados (#195)

```bash
python -m laboratorio.votaciones CARPETA   # CARPETA fuera del repositorio: guarda ahí las páginas y planillas
```

Necesita `curl`. Descarga solo lo que falte y escribe `datos/votaciones-diputados.json`.

- **Fuente:** las planillas de votación de [Sesión Digital](https://diputados.gov.py/sesiones/sesion-digital), desde enero de 2025. La lista de sesiones sale de `datos/fuente/2023-2028/sesiones-diputados.json`.
- **Qué se usa:** la planilla cuya cantidad de nombres coincide con el total que declara y cuyos nombres corresponden, cada uno, a un único diputado. Las demás quedan en `excluidas`, con su motivo.
- **Nombres:** se unen por nombres y apellidos, con las iniciales. Los que no alcanzan están en `EQUIVALENCIAS`, en el módulo, cada uno con su explicación.
- **Ausentes:** la planilla no los nombra y no se deducen.
- **Tipo** (proyecto, moción, control de quórum): clasificación propia, según el rótulo del enlace y el texto de la planilla.
- **Comparación con los datos abiertos:** misma fecha, y votos idénticos o el mismo asunto con hasta un 25 % de votos distintos. Mandan los votos, porque la API asocia alguna votación a otro proyecto. Las que ya están llevan `enApi`; los votos distintos, en `diferencias`.
- Los votos no se mezclan con los oficiales de `datos/`: son otra fuente y se muestran aparte.
