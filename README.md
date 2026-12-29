# School 2.0 · IPEM 187 José Américo Malanca

**Prototipo no oficial / Unofficial prototype** · Córdoba, Argentina

[План до версии 2.0 и журнал изменений на русском](PROJECT.ru.txt) · [Проверка прав доступа 1.99](docs/access-1.99.ru.txt) · [Восстановление публичной части 1.99.2](docs/recovery.ru.txt)

## 1.99.9 · Cursos por turno y portal en español

En Inicio, usá **Mi curso** para elegir turno, año y división. En Horarios, la grilla y el detalle muestran las divisiones habilitadas para ese turno. Un cambio en **Configuración → Cursos y divisiones** se refleja al publicarlo. Ocultar una división conserva las clases guardadas.

El portal conectado y el panel funcionan en español de Argentina. La escuela puede publicar sin escribir traducciones. El demo histórico en `demo/index.html` sigue separado de la PWA. Desde 1.99.8 no se necesita SQL nuevo.

[Compilación y pruebas](portal/README.md) · [Проверки 1.99.9](docs/testing-1.99.9.ru.txt) · [Обновление](portal/UPDATE.ru.md)

## 1.99.8 · Seguridad antes del lanzamiento

La PWA incluye una política de seguridad de contenido (CSP) y encabezados para Vercel. El portal se abre en su propia pestaña. Subí el paquete completo con su `vercel.json` cuando se autorice la publicación. Desde 1.99.7 no hace falta cambiar la base. Las pruebas se hicieron localmente.

[Проверки и ограничения](docs/security-1.99.8.ru.txt) · [Обновление](portal/UPDATE.ru.md) · [Проверка копий](docs/recovery.ru.txt)

## 1.99.7 · Cursos por turno y estado del sitio

En **Cuenta → Configuración → Cursos y divisiones**, elegí **Mañana** o **Tarde** arriba. Marcá **Solo A** o **A y B** para cada año. Podés revisar los dos turnos antes de guardar. Si ocultás una división, se conservan sus clases y exámenes. La hora de Educación Física y de Contraturno se mantiene.

En **Estado del sitio**, elegí una de las cuatro opciones. **En vacaciones** reemplaza las clases del inicio por un saludo y mantiene disponible Horarios. Para volver, elegí el estado que corresponda y publicá los cambios. La versión 1.99.7 usa la misma base que 1.99.6.

[Actualización SQL](supabase/README.md) · [Инструкция по обновлению](portal/UPDATE.ru.md)

## 1.99.5 · Vacaciones y divisiones

En **Cuenta → Configuración → Estado del sitio**, activá **En vacaciones** para reemplazar las clases del inicio por un saludo. Horarios sigue en el menú. En **Cursos y divisiones**, elegí **Solo A** o **A y B** para cada año. Revisá el borrador y publicá para aplicar los cambios en el portal. Se conservan los registros de las divisiones ocultas.

[Actualización de Supabase](supabase/README.md) · [Обновление сайта](portal/UPDATE.ru.md)

## 1.99.4 · Respuesta al tocar

Al tocar un botón o un enlace, el portal muestra una luz amarilla suave. Los botones vuelven a su tamaño al soltar. Con movimiento reducido solo cambia el color. El foco del teclado conserva el contorno bordó. [Pruebas locales](portal/README.md) · [Обновление и проверка на Android](portal/UPDATE.ru.md)

## 1.99.3 · Interfaz y carga de contenido

El ingreso es más compacto, la cabecera identifica a Administración o Personal y el acceso en mantenimiento queda centrado. El buscador aprovecha el espacio disponible con el teclado abierto. La agenda, las publicaciones y el panel indican qué se está cargando y respetan la preferencia de movimiento reducido. No se requieren cambios en Supabase.

[Обновление с 1.98.3.2](portal/UPDATE.ru.md) · [Build and browser tests](portal/README.md)

## 1.98.3.2 · Carga por etapas

La visita pública descarga el horario, las noticias y la agenda. El acceso del personal se carga al abrirlo, recuperar una contraseña o verificar una sesión guardada. Los editores se cargan al abrir el panel con un rol válido. Las imágenes, las tipografías, las hojas de estilo y los scripts tienen nombres que cambian con su contenido.

Para actualizar desde 1.98.2, conservá las carpetas `assets/` y `scripts/` junto a `index.html`. No hace falta ejecutar SQL. [Compilación y pruebas](portal/README.md#optional-pwa-for-vercel) · [Инструкция по обновлению](portal/UPDATE.ru.md)

## 1.98.2 · Instalación sin descargar dos veces el inicio

La PWA busca la página ya descargada en la caché HTTP y verifica que corresponda a la compilación antes de guardarla para uso sin conexión. Si falta la copia o cambió la versión, vuelve a buscar la página pública sin credenciales. En pruebas locales con Brotli, la primera visita a la raíz transfirió un 29,7 % menos de archivos estáticos en Chromium y un 28,8 % menos en Firefox. Los resultados dependen del navegador y del servidor. No hay cambios en Supabase.

[Pruebas de instalación](portal/README.md) · [Actualización](portal/UPDATE.ru.md)

## 1.98.1 · Inicio del portal

El portal conectado muestra la libreta de carga desde el primer cuadro hasta que se resuelven la agenda y la visibilidad. Respeta el idioma guardado y la preferencia de movimiento reducido. La PWA usa la última copia pública disponible si la consulta demora más de diez segundos. El aviso indica si hay datos guardados y permite reintentar. No requiere SQL adicional sobre 1.97.2.

[Pruebas de inicio](portal/README.md) · [Actualización](portal/UPDATE.ru.md)

## 1.97.2 · Guardar la configuración

Para instalaciones de 1.97.1, ejecutá [la corrección SQL](supabase/migrations/20261228000200_settings_safeupdate.sql) una vez en Supabase. El resultado es `settings fixed`. El portal instalado ya puede guardar y publicar sin desactivar la protección `safeupdate`. El nuevo cliente también distingue el bloqueo de la base de datos de una desconexión.

## 1.97.1 · Centro de administración integrado

La rama `school2-settings-1971` incorpora **Cuenta → Configuración** al portal conectado. La administración puede editar la identidad y el contacto, activar u ocultar ocho secciones y elegir Prototipo, Mantenimiento o Público. La vista previa separa borrador y publicación. Las cinco versiones anteriores se recuperan como borradores.

Desde 1.96, aplicá la [migración de configuración](supabase/migrations/20261228000100_settings.sql) antes de actualizar los ocho archivos de la PWA. [Guía de actualización](portal/UPDATE.ru.md) · [Pruebas y compilación](portal/README.md)

## 1.97.1 · Maqueta del centro de administración

[Configuración de la escuela](prototypes/settings-1971/README.md) permite probar identidad, visibilidad, mantenimiento y recuperación de versiones en una demo local bilingüe. La maqueta funciona sin Supabase. Al cambiar la interfaz, verificá la animación de ida y de vuelta y el modo de movimiento reducido.

## 1.96 · El día de hoy

En la rama `school2-home-196`, **Inicio** muestra la fecha y la hora de Córdoba. Elegí **Mi curso** para ver cuánto falta para el próximo bloque o cuánto queda del actual. **Horario de hoy** abre los cinco días de clase y **Ver semana** lleva a la grilla completa. El acceso rápido al idioma queda centrado en la cabecera y en el menú móvil.

Actualización del portal conectado desde 1.95, sin cambios en Supabase. [Compilación y pruebas](portal/README.md) · [Guía de actualización](portal/UPDATE.ru.md). La maqueta independiente en `prototypes/home-196` usa datos ficticios y un reloj simulado.

## 1.95 · Perfiles del personal

La rama `school2-profiles-195` parte de la versión 1.94.1. En **Cuenta → Editar perfil** cada integrante del personal puede completar nombre, apellido y cargo, elegir su foto, el idioma y la pantalla de inicio. Firmar las próximas noticias es opcional. Solo se muestra el nombre y apellido al público cuando se activa esa opción. La administración puede consultar **Cuenta → Actividad**.

Aplicá la [migración de perfiles](supabase/migrations/20261227000100_profiles.sql) al proyecto existente antes de actualizar el portal. [Guía paso a paso](portal/UPDATE.ru.md) · [Pruebas](portal/README.md).

## 1.94.1 · Panel del personal

La rama `school2-panel-194` integra el diseño en el portal conectado de la versión 1.93. La administración tiene cinco secciones. En **Contenido** se editan noticias, avisos, preguntas frecuentes, la presentación y el contacto de la escuela. En **Académico → Horarios** podés editar bloques, revisar el borrador y publicar el horario completo. El calendario y las mesas de examen están en el mismo menú. La lupa busca en ambas lenguas. El personal de redacción mantiene sus cuatro pestañas y solo puede trabajar con noticias.

No hay migraciones nuevas desde 1.93. La demo estática sigue separada del portal conectado. [Guía de actualización](portal/UPDATE.ru.md) · [Compilación y pruebas](portal/README.md)

## 1.93 · Preguntas frecuentes

La rama `school2-faq` parte de la 1.92. El portal conectado muestra preguntas por categoría, en español e inglés. Podés abrir una respuesta desde la lupa, compartir su enlace desde la búsqueda y consultar la última copia pública sin conexión en la PWA. Desde **Administración → Inicio → Preguntas frecuentes** se edita y publica la sección completa. Solo la administración tiene acceso al borrador.

La [migración de FAQ](supabase/migrations/20261226000100_faq.sql) requiere el módulo de exámenes. Incluye seis preguntas sobre el uso del portal **en borrador**. Revisalas antes de publicar. No se incluyen requisitos de inscripción ni normas escolares sin confirmar. La demo estática no cambia.

[Обновление с 1.92](portal/UPDATE.ru.md) · [Compilación y pruebas](portal/README.md) · [PWA para Vercel](portal/README.md#optional-pwa-for-vercel)

## 1.92 · Búsqueda en el portal

La rama `school2-search` continúa la versión 1.91. En la [versión conectada](portal/README.md), tocá la lupa o presioná `/` para buscar en horarios, exámenes, noticias, avisos y calendario. Probá con una materia publicada, por ejemplo `matematica`. La búsqueda acepta los nombres en español e inglés y usa los datos públicos ya cargados. No requiere cambios en Supabase. La demo estática sigue intacta.

[Actualizar desde 1.91 en ruso](portal/UPDATE.ru.md) · [Compilar la PWA](portal/README.md#optional-pwa-for-vercel) · [Pruebas de búsqueda](tests/search.py)

## 1.91 · Mesas de examen

La rama `school2-exams` continúa el trabajo de Contraturno (1.90). La [versión conectada](portal/README.md) incorpora la sección `#exams` en español e inglés. En **Administración → Inicio → Exámenes** podés cargar las mesas de a una o pegar varias filas, revisar el borrador y publicar. La demo estática no cambia. No hay fechas de examen de ejemplo en el sitio conectado.

[Actualización en ruso](portal/UPDATE.ru.md) · [Migración de Supabase](supabase/migrations/20261223000100_exams.sql) · [Compilar la PWA](portal/README.md#optional-pwa-for-vercel)

Se probaron los permisos en una base local y los flujos de edición, publicación, filtros, archivo, Mi curso y consulta sin conexión en Chromium y Firefox. El despliegue automático de esta rama está desactivado en `vercel.json`.

## Versiones anteriores

[1.9.0 · Contraturno y Educación Física · Обновление расписания](portal/UPDATE.ru.md) · [Migración de Supabase](supabase/migrations/20261222000100_contraturno.sql)

La rama de desarrollo `school2-contraturno` parte de la aplicación 1.7.3. El despliegue automático de Vercel está desactivado para esta rama. La demo estática conserva los ejemplos. Para editar y publicar ambos grupos, usá la [versión conectada](portal/README.md).

[1.7.3 · Redacción · Панель сотрудников](portal/UPDATE.ru.md) · [PWA para Vercel](portal/README.md#optional-pwa-for-vercel) · [1.7 · Mi curso · Обновление портала](portal/UPDATE.ru.md) · [Recuperación de contraseña](supabase/README.md#recuperación-de-contraseña) · [Passwords and sessions](portal/README.md)

## Español

Portal público sin registro. La demo incluye horarios, noticias, avisos, calendario, escuela y contacto. Los contenidos de ejemplo no están confirmados por IPEM 187. El calendario ilustrativo de marzo de 2027 no es el calendario oficial de Córdoba.

[Обновить установленную панель новостей](portal/UPDATE.ru.md) · [Actualizar una instalación existente](supabase/README.md)

### Cómo probarlo

Desde la raíz del repositorio, ejecutá lo siguiente con Python 3 y abrí [el portal local](http://127.0.0.1:4173/) o [los horarios](http://127.0.0.1:4173/#schedule).

```sh
python3 -m http.server 4173 --bind 127.0.0.1 --directory demo
```

Para usarlo sin conexión, descargá [demo/index.html](demo/index.html) con **Download raw file** y abrilo en el navegador. Si recibiste un ZIP, extraelo primero. El archivo ya incluye los estilos, las fuentes, el escudo y los datos. No requiere instalación.

Si la vista previa bloquea JavaScript, las secciones están una debajo de la otra. Los enlaces, el selector de idioma y los filtros usan HTML y CSS. En visores antiguos sin CSS `:has()` se muestran todos los horarios. Si el visor desactiva también los enlaces o los controles, usá **Abrir con** y elegí un navegador. El selector de la portada funciona sin scripts en navegadores con CSS `:has()`. Para conservar el idioma y pasar al detalle con el curso ya seleccionado se necesita JavaScript.

El idioma inicial es español de Argentina. El botón EN/ES guarda la preferencia en `localStorage` si está disponible. Usá HTTP para que el almacenamiento tenga un origen estable.

- **Semana** cruza horarios con días. **Por curso** incluye docente y aula. Hasta 1000 px se muestran tarjetas diarias compactas o detalladas.
- Elegí curso y división, turno y día. Para probar la búsqueda vacía, elegí **6° Año B · Tarde · Viernes**. Faltan datos de ejemplo para ese día. Usá **Restablecer filtros** para volver.
- El diario de la portada muestra el lunes a la mañana del curso elegido. Con JavaScript, **Ver detalle** abre el mismo curso, turno y día con los recreos incluidos.

En **Calendario**, elegí el 12, 18 o 24 de marzo de 2027. El día y su evento quedan marcados. En el celular podés volver a la grilla con **Volver al mes**. La página respeta la opción de reducir movimiento. Cada evento tiene un enlace propio, por ejemplo [el día 18](http://127.0.0.1:4173/#date-18).

### Dónde editar los ejemplos

Editá los datos en el bloque `portal-data` de [demo/index.html](demo/index.html). Después de cambiar textos, horarios o eventos, ejecutá `node scripts/preview.cjs` para actualizar el HTML de ambos modos en el mismo archivo. Comprobá que esté actualizado con `node scripts/preview.cjs --check`. Los archivos históricos de la raíz no forman parte de la demo.

| Buscar | Contenido |
| --- | --- |
| `buildDemoSchedule()`, `SLOTS`, `classes` | Generador de registros, horas y divisiones. La grilla, el detalle y el inicio consumen el mismo arreglo `schedule`. |
| `subjects`, `BASIC`, `ORIENT` | Nombres ES/EN de las materias y su distribución de ejemplo. |
| `translations.es` y `translations.en` | Interfaz, noticias (`n1title`, `n1text`…), avisos (`ann1`, `ann1s`…), escuela y contacto. Editá las dos versiones. |
| `events`, `scripts/preview.cjs` | Fechas compartidas por agenda y calendario. Para el primer evento, editá `event1` (título), `event1s` (resumen de portada) y `event1Detail` (detalle del calendario) en ambos idiomas. La grilla está limitada a marzo de 2027, que empieza un lunes. |

### Alcance y pendientes

La revisión de `school2-demo` (`1b58b0f`) encontró navegación, listado filtrable y tarjetas móviles. Faltaban la grilla semanal, parte de la traducción, persistencia y conexión de la vista rápida. Se unificó el evento que figuraba el 24 y el 25 como ejemplo del 24 de marzo.

En Chromium se verificaron 360 y 1280 px, ambos idiomas, persistencia al recargar, ambas vistas, filtros, búsqueda vacía y restablecimiento, menú móvil, enlaces, calendario y vista rápida. No se probaron dispositivos físicos. Faltan los horarios, contactos, textos y eventos aprobados por la escuela.

Firefox también se probó sin conexión abriendo el archivo local con y sin JavaScript.

La demo sigue siendo estática. [La preparación para Supabase](supabase/README.md) incluye roles por invitación, publicación directa de noticias nuevas por el personal y edición, archivo y eliminación definitiva por administración. La [versión de prueba conectada](portal/README.md) se genera por separado. Incluye el panel a pantalla completa con inicio, noticias, borradores, archivo, cuenta y vista previa bilingüe. Para asignar o quitar roles en Equipo, aplicá la [actualización de roles](supabase/migrations/20261218000400_staff_roles.sql) si ya funciona la eliminación y generá el nuevo HTML. Si Equipo ya funciona, podés habilitar [invitaciones de personal](supabase/README.md#invitaciones-desde-el-portal) con la función invite-staff y el nuevo HTML sin modificar la base. Podés ingresar desde el ícono de perfil del encabezado o desde Noticias. Para adjuntar fotos y PDF, instalá el [módulo opcional de archivos](supabase/README.md#archivos-de-noticias). El acceso y la publicación se probaron con respuestas simuladas. No hay despliegue ni cuentas de estudiantes.

En la versión conectada, Administración → Inicio permite editar el calendario y los horarios. Instalá el [módulo de planificación](supabase/README.md#calendario-y-horarios) para guardar, revisar y publicar los cambios. La primera publicación reemplaza los ejemplos de la sección correspondiente.

En [Panel 1.6](portal/README.md#school-pages--panel-16), Administración → Inicio permite editar Nuestra escuela y Contacto. Se pueden guardar borradores, revisar las dos traducciones y publicar cada página por separado. Instalá [escuela.sql](supabase/README.md#escuela-y-contacto) después de habilitar los adjuntos de noticias.

Para publicar avisos desde Inicio → Avisos, instalá el [módulo de avisos](supabase/README.md#avisos). Solo administración puede cambiar estos comunicados. Las familias pueden filtrar por curso y turno sin iniciar sesión.

## English

In **Calendar**, select March 12, 18 or 24 to highlight the event. On mobile, use **Back to month** to return to the grid. The transition respects reduced motion. Each event has a direct link such as [March 18](http://127.0.0.1:4173/#date-18). To update the first example, edit `event1`, `event1s` and `event1Detail` in both languages and run `node scripts/preview.cjs`.

The public portal needs no account. Its timetable, news, notices and March 2027 events are unconfirmed examples. No official provincial calendar is included. School contacts and institutional copy still need approval.

Run the Python command above from the repository root, then open [the local portal](http://127.0.0.1:4173/). For offline use, download [demo/index.html](demo/index.html) with **Download raw file**, extract it if zipped and open it in a browser. In script-free previews, scroll or use links to reach each section. The HTML and CSS controls support language switching and filtering in modern browsers. If a viewer blocks interactions, use **Open with** and select a browser. The Monday planner works without scripts in browsers with CSS `:has()`. Remembering the language and syncing the selected class with the full timetable require JavaScript. Argentine Spanish is the default. EN/ES remembers the language when browser storage is available.

In [demo/index.html](demo/index.html), edit `buildDemoSchedule()`, `SLOTS` and `classes` for sample entries, `subjects` for bilingual subject names, both `translations` dictionaries for page content and `events` for March 2027 dates. After edits to the `portal-data` block, run `node scripts/preview.cjs` to refresh the bilingual markup and script-free timetable from the same records. The Monday morning preview, Week and By class views read the same records. Choose **Year 6 B · Afternoon · Friday** for the empty state.

Chromium checks covered 360 and 1280 px, both locales, persistence, timetable views and filters, reset, navigation, mobile menu, preview and calendar. Firefox also opened the local file offline with JavaScript enabled and disabled. Physical phones were not tested. The [Supabase setup](supabase/README.md) includes invitation-based roles, direct publication of new stories by staff, and admin-only revisions, archiving and permanent deletion. For an empty test project, generate the single SQL Editor script with `node scripts/setup-sql.cjs > ipem187-setup.sql`. The separate [connected build](portal/README.md) supports invitations, staff sign-in and a full-screen news desk with bilingual previews. The admin-only Team directory supports role assignment and revocation. Projects with the Team directory can add invitations by installing the [invite-staff function](supabase/README.md#invitaciones-desde-el-portal) and regenerating the HTML. Sign in using the profile icon in the header or from News. The optional [Storage setup](supabase/README.md#archivos-de-noticias) enables cover photos, galleries and PDF downloads. Browser tests used simulated Auth, Storage and API responses. Live verification is pending. No site deployment.

Panel 1.6 adds administrator editing of Our school and Contact, including bilingual previews, photos and official contact links. See the [connected build instructions](portal/README.md).

The [Notices module](portal/README.md#notices) adds admin-only bilingual notices with dates, class and shift filters, photos and PDF downloads. Urgent and pinned notices appear above the timetable on Home.

In the [connected build](portal/README.md#calendar-and-timetable), administrators can edit events and timetables from Home. Each section uses a separate shared draft and public snapshot. The first publication replaces that section’s examples.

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


## Diseño / Design

La portada usa una agenda escolar interactiva. Tanto la vista rápida como el horario completo se generan a partir de los mismos ejemplos. El archivo incluye DM Sans y Newsreader con sus licencias SIL Open Font License 1.1.

The planner and full timetable share the same sample entries. The standalone file embeds DM Sans and Newsreader with their SIL Open Font License 1.1 notices.

Las siete secciones tienen íconos y transiciones breves. El menú, los filtros y el horario respetan la opción de accesibilidad de reducir movimiento. Para ajustar los tiempos, editá `--feedback`, `--panel` y `--entrance` en `demo/index.html`. En Chromium, `tests/portal.py` comprueba los íconos y ambos modos de movimiento a 360 y 1280 px.

All seven sections have icons and short transitions. The menu, filters and timetable respect the system’s reduced motion setting. Edit `--feedback`, `--panel` and `--entrance` in `demo/index.html` to adjust the timing. In Chromium, `tests/portal.py` checks the icons and both motion settings at 360 and 1280 px.

Design review guided by [unslop](https://github.com/heydamir/unslop/tree/main/skills/unslop) by [Damir Sokolovsky](https://x.com/heydamir), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
