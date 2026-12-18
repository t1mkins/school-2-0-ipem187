# School 2.0 · IPEM 187 José Américo Malanca

**Prototipo no oficial / Unofficial prototype** · Córdoba, Argentina

## Español

Portal público sin registro. La demo incluye horarios, noticias, avisos, calendario, escuela y contacto. Los contenidos de ejemplo no están confirmados por IPEM 187. El calendario ilustrativo de marzo de 2027 no es el calendario oficial de Córdoba.

### Cómo probarlo

Desde la raíz del repositorio, ejecutá lo siguiente con Python 3 y abrí [el portal local](http://127.0.0.1:4173/) o [los horarios](http://127.0.0.1:4173/#schedule).

```sh
python3 -m http.server 4173 --bind 127.0.0.1 --directory demo
```

Para usarlo sin conexión, descargá [demo/index.html](demo/index.html) con **Download raw file** y abrilo en el navegador. Si recibiste un ZIP, extraelo primero. El archivo ya incluye los estilos, la ilustración y los datos. No requiere instalación.

Si la vista previa bloquea JavaScript, las secciones están una debajo de la otra. Los enlaces, el selector de idioma y los filtros usan HTML y CSS. En visores antiguos sin CSS `:has()` se muestran todos los horarios. Si el visor desactiva también los enlaces o los controles, usá **Abrir con** y elegí un navegador. La vista rápida y la persistencia del idioma requieren JavaScript.

El idioma inicial es español de Argentina. El botón EN/ES guarda la preferencia en `localStorage` si está disponible. Usá HTTP para que el almacenamiento tenga un origen estable.

- **Semana** cruza horarios con días. **Por curso** incluye docente y aula. Hasta 940 px se muestran tarjetas diarias compactas o detalladas.
- Elegí curso y división, turno y día. Para probar la búsqueda vacía, elegí **6° Año B · Tarde · Viernes**. Faltan datos de ejemplo para ese día. Usá **Restablecer filtros** para volver.
- La vista rápida de inicio muestra el lunes a la mañana del curso elegido.

### Dónde editar los ejemplos

Editá los datos en el bloque `portal-data` de [demo/index.html](demo/index.html). Después de cambiar textos, horarios o eventos, ejecutá `node scripts/preview.cjs` para regenerar el contenido sin JavaScript en el mismo archivo. Comprobá que esté actualizado con `node scripts/preview.cjs --check`. Los archivos históricos de la raíz no forman parte de la demo.

| Buscar | Contenido |
| --- | --- |
| `buildDemoSchedule()`, `SLOTS`, `classes` | Generador de registros, horas y divisiones. La grilla, el detalle y el inicio consumen el mismo arreglo `schedule`. |
| `subjects`, `BASIC`, `ORIENT` | Nombres ES/EN de las materias y su distribución de ejemplo. |
| `translations.es` y `translations.en` | Interfaz, noticias (`n1title`, `n1text`…), avisos (`ann1`, `ann1s`…), escuela y contacto. Editá las dos versiones. |
| `events`, `renderCalendar()` | Fechas compartidas por agenda y calendario. La grilla está limitada a marzo de 2027, que empieza un lunes. |

### Alcance y pendientes

La revisión de `school2-demo` (`1b58b0f`) encontró navegación, listado filtrable y tarjetas móviles. Faltaban la grilla semanal, parte de la traducción, persistencia y conexión de la vista rápida. Se unificó el evento que figuraba el 24 y el 25 como ejemplo del 24 de marzo.

En Chromium se verificaron 360 y 1280 px, ambos idiomas, persistencia al recargar, ambas vistas, filtros, búsqueda vacía y restablecimiento, menú móvil, enlaces, calendario y vista rápida. No se probaron dispositivos físicos. Faltan los horarios, contactos, textos y eventos aprobados por la escuela.

Firefox también se probó sin conexión abriendo el archivo local con y sin JavaScript.

La demo sigue siendo estática. [La preparación para Supabase](supabase/README.md) incluye permisos y pruebas locales. El acceso por invitación, la pantalla de revisión y la lectura de publicaciones reales aún no están integrados. No hay despliegue ni cuentas de estudiantes.

## English

The public portal needs no account. Its timetable, news, notices and March 2027 events are unconfirmed examples. No official provincial calendar is included. School contacts and institutional copy still need approval.

Run the Python command above from the repository root, then open [the local portal](http://127.0.0.1:4173/). For offline use, download [demo/index.html](demo/index.html) with **Download raw file**, extract it if zipped and open it in a browser. In script-free previews, scroll or use links to reach each section. The HTML and CSS controls support language switching and filtering in modern browsers. If a viewer blocks interactions, use **Open with** and select a browser. The Monday preview and language memory require JavaScript. Argentine Spanish is the default. EN/ES remembers the language when browser storage is available.

In [demo/index.html](demo/index.html), edit `buildDemoSchedule()`, `SLOTS` and `classes` for sample entries, `subjects` for bilingual subject names, both `translations` dictionaries for page content and `events` for March 2027 dates. After edits to the `portal-data` block, run `node scripts/preview.cjs` to refresh the script-free view from the same records. The Monday morning preview, Week and By class views read the same records. Choose **Year 6 B · Afternoon · Friday** for the empty state.

Chromium checks covered 360 and 1280 px, both locales, persistence, timetable views and filters, reset, navigation, mobile menu, preview and calendar. Firefox also opened the local file offline with JavaScript enabled and disabled. Physical phones were not tested. The [Supabase groundwork](supabase/README.md) is separate from the static demo. No live Auth, staff UI, database integration or deployment yet.

## Pruebas locales / Local checks

Python 3 + Playwright + Chromium. El test inicia su propio servidor local. The test starts a temporary loopback server.

```sh
python3 -m pip install playwright
python3 -m playwright install chromium firefox
python3 tests/portal.py
python3 tests/download.py
```

Node.js 20+ + npm. PostgreSQL aislado con PGlite y usuarios simulados. The database test runs in memory with simulated Auth.

```sh
npm ci --prefix tests --ignore-scripts
npm test --prefix tests
```
