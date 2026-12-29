# Supabase · Personal y noticias

La demo pública sigue funcionando sin conexión. La [versión conectada](../portal/README.md) se genera por separado. Las migraciones no crean usuarios ni envían invitaciones.

## Turnos por división · 1.99.6

Después de la versión 1.99.5, ejecutá [class_shifts.sql](migrations/20261229000200_class_shifts.sql). El resultado es `class shifts ready`. La migración reemplaza la función de escritura de Configuración sin reescribir filas existentes. Solo la administración puede guardar o publicar.

La propiedad `class_shifts` asocia una división, por ejemplo `1A`, a `M` o `T`. Una clave ausente habilita ambos turnos. Las versiones anteriores que omiten la propiedad conservan los valores existentes. La configuración limita los filtros y editores del portal. No cambia horarios ni revoca el acceso por API a registros publicados.

## Vacaciones y divisiones · 1.99.5

Con Configuración ya instalada, ejecutá [academic_options.sql](migrations/20261229000100_academic_options.sql) completo. Resultado esperado `academic options ready`. Conserva el control de revisión y el acceso exclusivo de administración. No reescribe datos al instalar. Si instalás desde cero, aplicá las migraciones en orden cronológico.

El documento de configuración incorpora `holiday` (booleano) y `single_years` (años con una sola división, dígitos del 1 al 6 sin repetir y en orden). Por omisión se mantienen las dos divisiones y el inicio habitual. El modo mantenimiento conserva la prioridad. La selección de divisiones filtra el contenido público en la interfaz y no restringe el acceso a datos ya publicados por API. No se debe usar para ocultar información privada. Para retirar una publicación hay que hacerlo en el editor correspondiente.

## Corrección de configuración · 1.97.2

En instalaciones existentes de 1.97.1 ejecutá [settings_safeupdate.sql](migrations/20261228000200_settings_safeupdate.sql). La función privada actualiza la fila con `where singleton is true`. El script conserva el modo y los permisos, verifica la definición y devuelve `settings fixed`. No desactives `safeupdate`.

## Configuración · 1.97.1

Después de las migraciones hasta perfiles, ejecutá [settings.sql](migrations/20261228000100_settings.sql). El resultado esperado es `settings ready`. El modo inicial es Prototipo. Repetir la migración preserva el historial. Si reinstalás funciones antiguas de páginas, agenda o avisos, volvé a aplicar esta migración al final.

Solo la administración puede ejecutar las operaciones de `manage_school_settings` con una revisión válida. La tabla privada usa RLS y carece de permisos directos para clientes. Los cambios se registran en Actividad. Las publicaciones sincronizan los campos compartidos con Contacto en la misma transacción y conservan los otros campos. Si hay un borrador de Contacto pendiente o se modificó esa página, resolvé primero el conflicto.

La respuesta pública de `get_school_planner` incluye `settings` y las secciones publicadas visibles. Las páginas, los avisos y las políticas de noticias también respetan el modo del portal. Los módulos de administración siguen disponibles para el personal autorizado durante el mantenimiento.

## Actualización de un proyecto con noticias y acceso ya configurados

Si ya funciona Equipo, seguí los pasos de [invitaciones](#invitaciones-desde-el-portal) sin volver a ejecutar SQL. Si tenés la eliminación de noticias pero falta Equipo, ejecutá [la actualización de roles](migrations/20261218000400_staff_roles.sql) en SQL Editor y verificá el resultado `staff roles ready`. No asigna roles ni manda invitaciones. Si aún falta la eliminación, aplicá primero [la migración anterior](migrations/20261218000300_delete_news.sql). Generá un nuevo index.html con el setup.html actualizado. Podés importar la configuración desde tu archivo anterior y entrar con la misma cuenta.

## Contraturno y Educación Física

Con el módulo de horarios ya instalado, ejecutá [contraturno.sql](migrations/20261222000100_contraturno.sql). El resultado es `contraturno ready`. Conserva la revisión, el borrador y las publicaciones. No cambia los permisos. No vuelvas a ejecutar la migración anterior del calendario después de ésta sin volver a aplicar esta actualización.

`shift` indica el turno habitual del curso. Los registros `lesson`, `break` y `pe` incluyen a todo el curso. Solo `contraturno` lleva el campo adicional `subgroup` con valor de texto `1` o `2`, para 5° o 6°. Cada grupo mantiene una materia bilingüe por curso, división y turno. El validador comprueba los dos horarios por separado y un trigger exige los dos grupos al publicar. El navegador conserva la elección de cada visitante.

## Recuperación de contraseña

Desde la versión 1.6.1, agregá la dirección HTTPS exacta del portal a Authentication → URL Configuration → Redirect URLs. En el sitio publicado, administración puede copiarla en Cuenta → Seguridad → Configurar recuperación. Verificá Site URL, la plantilla Reset password con `{{ .ConfirmationURL }}` y la configuración SMTP. Conservá el registro por invitación. No hace falta otra migración.

Abrí el último enlace de recuperación en el mismo dispositivo, navegador y perfil usados para pedirlo. El portal usa PKCE, verifica el rol y mantiene la sesión temporal separada del panel. Cambiar la contraseña desde Cuenta exige la contraseña actual. Cerrar otras sesiones revoca su renovación. Los tokens de acceso ya emitidos pueden seguir vigentes hasta que venzan.

## Escuela y contacto

Con [los adjuntos de noticias](#archivos-de-noticias) instalados, ejecutá [escuela.sql](migrations/20261220000300_school_pages.sql) y verificá `school pages ready`. La migración admite repetición y no publica datos de ejemplo. La tabla `school_private.school_pages` tiene RLS, sin acceso directo para los clientes. Cada página tiene una revisión, un borrador y una versión publicada independientes.

Solo administración puede llamar a `manage_school_page`. La función verifica el rol, la revisión, los campos y las fotos del bucket privado antes de guardar. `get_school_pages()` devuelve solo los contenidos publicados. La política de Storage permite leer las fotos de la galería publicada. Retirar la página conserva el borrador si ya existe, o guarda la publicación como borrador. No se eliminan objetos del bucket. Una foto compartida con una noticia o aviso vigente puede seguir visible allí.

## Avisos

Después de instalar [los adjuntos de noticias](#archivos-de-noticias), ejecutá [avisos.sql](migrations/20261220000200_notices.sql) en SQL Editor y verificá `avisos ready`. La migración se puede volver a ejecutar. Conserva las cuentas, las publicaciones y los avisos existentes.

La tabla privada `school_private.notices` usa RLS y no permite acceso directo desde el cliente. Solo administración puede usar `manage_school_notice` para leer y modificar los borradores. La función valida los textos bilingües, los archivos, el destinatario y las fechas, y controla la revisión para evitar sobrescribir cambios de otro administrador. Un borrador no reemplaza la versión publicada hasta confirmar su publicación.

La función pública `get_school_notices()` devuelve los avisos vigentes y los segundos hasta la próxima medianoche en Córdoba. Las fechas de inicio y fin son inclusivas. El curso y el turno son filtros públicos. La política de lectura permite a visitantes consultar los adjuntos de avisos vigentes en el bucket privado `ipem-news`. Un archivo compartido con otra publicación visible sigue disponible. Retirar o eliminar un aviso no borra objetos de Storage ni revoca copias ya descargadas.

## Calendario y horarios

Después de configurar los roles, aplicá [planner.sql](migrations/20261220000100_planner.sql) en el proyecto existente. El resultado es `planner ready`. No repitas la instalación inicial. La migración se puede volver a ejecutar y no modifica las noticias ni las cuentas.

El portal lee `get_school_planner()`. La respuesta solo incluye las dos versiones publicadas. Cada sección se almacena en una fila de `school_private.planner`, con RLS y sin permisos directos para los clientes. `manage_school_plan` comprueba el rol de administración, bloquea la fila y valida la revisión, los campos y los horarios. Solo administración puede leer el borrador compartido, cambiarlo, descartarlo o publicarlo. Puede hacerlo una misma persona. Esta función es independiente del flujo anterior de sugerencias de horarios en `submissions`, que el portal no usa. Los datos de prueba se mantienen separados hasta la primera publicación.

## Instalación en un proyecto nuevo de prueba

1. En Supabase, desactivá el registro abierto (**Allow new users to sign up**), las sesiones anónimas de Auth y los proveedores que no se usen. Conservá el acceso por correo. La configuración local de `config.toml` no modifica el proyecto alojado. Los visitantes usan el rol de base `anon` sin iniciar sesión.
2. Desde la raíz ejecutá `node scripts/setup-sql.cjs > ipem187-setup.sql` y pegá el contenido en **SQL Editor** del proyecto vacío. Ejecutalo una sola vez como propietario. El resultado esperado es `IPEM 187 | schema ready`. Otra opción es aplicar las cuatro migraciones básicas en orden con la CLI. Usá un solo método. Si ya se aplicó la primera migración, revisá los datos existentes antes de aplicar las restantes. Las noticias existentes deben cumplir el formato bilingüe.
3. Mantené `school_private` fuera de los esquemas expuestos a la API. No incluyas claves privilegiadas, contraseñas ni tokens en el HTML o en Git. No uses datos de estudiantes.
4. Conservá el correo predeterminado de Supabase para probar con la dirección del propietario. Prepará el archivo con [el generador](../portal/README.md) y verificá que aparezca Noticias → Iniciar sesión → Tengo una invitación. Con SMTP propio también podés configurar [la plantilla opcional](../portal/invite.html) con código.
5. En Authentication → Users → Invite user, invitá al propietario de prueba. Con el servicio de correo incorporado puede ser necesario usar una dirección del equipo de Supabase. Verificá el correo y copiá el UUID del usuario invitado.
6. Solo el propietario ejecuta [first-admin.sql](first-admin.sql) en SQL Editor, reemplazando el UUID de ceros por el de su invitación. Comprobá el resultado `first admin assigned`. El script se detiene si ya hay un administrador. Nadie recibe acceso por ser el primer visitante.
7. Copiá el enlace de **Accept invitation** sin abrirlo. En tu copia de confianza, elegí **Tengo una invitación** e ingresá el correo invitado y el enlace original de ese proyecto. Presioná **Verificar enlace** y elegí una contraseña de al menos 12 caracteres. No compartas el enlace. Para la plantilla opcional con código elegí **Tengo un código**. Verificá que aparezca Administración.

## Invitaciones desde el portal

Con una cuenta de administración activa y la migración de roles aplicada, creá una Edge Function llamada `invite-staff` en el mismo proyecto. En Edge Functions → Deploy a new function → Via Editor, usá el archivo completo [index.ts](functions/invite-staff/index.ts). La entrega del HTML y la instalación de la función son pasos independientes. El generador local no despliega nada.

Configurá solo esa función con «Verify JWT with legacy secret» desactivado, como en config.toml. La función valida el token con Auth del proyecto, requiere un correo confirmado y verifica la función my_staff_role antes de consultar el directorio. Esto admite también los tokens firmados con claves asimétricas. El CORS admite el HTML local de origen opaco, sin cookies. El cliente envía el token de sesión y solo dos campos, email y role. No acepta redirecciones, claves o identificadores de destinatario en el cuerpo.

El servidor obtiene SUPABASE_URL, SUPABASE_ANON_KEY y SUPABASE_SERVICE_ROLE_KEY del entorno. También admite las claves default de SUPABASE_PUBLISHABLE_KEYS y SUPABASE_SECRET_KEYS. Solo el envío a Auth usa el permiso privilegiado. La asignación usa el token del administrador y change_staff_role con rol anterior nulo. No se reemplaza un rol existente al repetir una invitación. Los permisos se activan al confirmar el correo.

En Equipo → Invitar al equipo, revisá el correo y el rol antes de enviar. Para direcciones externas al equipo de Supabase suele hacer falta [SMTP propio](https://supabase.com/docs/guides/auth/auth-smtp). El servicio de correo tiene sus propios límites. No des acceso al proyecto a los destinatarios para sortearlos.

La consulta de cuentas existentes y el bloqueo de duplicados en cada proceso reducen los reenvíos. No hay una transacción única entre el correo y la base. Dos procesos concurrentes podrían intentar el mismo envío. Ante un resultado incierto, revisá la lista y la bandeja de entrada antes de reintentar. Si aparece una cuenta sin rol, usá Asignar rol. La aplicación no reintenta el correo automáticamente.

## Permisos y API

- **Visitante**. Lee `public.publications` con `kind = 'news'` y `archived_at is null`. La base oculta los archivos y borradores. Para mostrar la misma lista al administrador, mantené el filtro de archivo en la consulta.
- **Personal** (`editor`). Inserta en `public.submissions` solo `kind = 'news'` y `content`. Puede leer y editar únicamente sus propios borradores de noticias nuevas. Llama a `publish_news(draft_id)` y obtiene el UUID de la publicación. La operación directa consume el borrador en una transacción. No puede volver a editarlo, crear revisiones, retirar noticias ni proponer horarios.
- **Administración** (`admin`). Puede publicar noticias, incluso propias. Para corregir una noticia, crea un borrador con el UUID de `publication_id` y la versión vigente en `base_version`. Usa la misma función para publicarlo. Una edición desactualizada se rechaza. `set_news_archived(news_id, expected_version, archive)` permite retirar o restaurar. Una corrección de una noticia archivada conserva su estado. Para el calendario y el horario del portal, consultá la sección anterior.
- **Eliminación**. Solo administración puede ejecutar con éxito `delete_news_draft(draft_id, expected_content)` o `delete_news(news_id, expected_version)`. El primer procedimiento comprueba el contenido del borrador. El segundo bloquea la noticia, valida su versión y elimina también sus revisiones finalizadas. Si hay una revisión en borrador o pendiente, la operación se cancela. Para ocultar una publicación temporalmente usá Retirar. La eliminación es definitiva y no afecta a los horarios.
- **Equipo**. Solo administración puede consultar `list_staff_accounts()`. Devuelve los identificadores, correos, roles y marcas de confirmación y cuenta propia de las personas invitadas. Sin invitación no se puede obtener acceso. Después de invitar desde Supabase, usá Equipo → Actualizar → Asignar rol. El acceso queda pendiente hasta que se confirme el correo.
- **Cambios de rol**. La interfaz usa `change_staff_role(account_id, expected_email, expected_role, new_role)`. El servidor verifica los datos mostrados al confirmar. Serializa los cambios y vuelve a comprobar el rol del administrador. Nadie puede cambiar su propio acceso. Quitar acceso conserva la cuenta de Auth, los borradores y las publicaciones. Las consultas posteriores usan el nuevo permiso.
- **Compatibilidad**. `my_staff_role()` devuelve el rol de la sesión confirmada. Un administrador autenticado usa `set_staff_role(account_id, new_role)` con `editor`, `admin` o `null` para otorgar, cambiar o revocar acceso editorial de otra persona invitada. La revocación se aplica en la próxima consulta y conserva la cuenta de Auth. Los clientes no escriben directamente en la tabla de roles. No se confía en metadatos editables por la persona.

## Archivos de noticias

El script combinado de instalación configura solo el núcleo. Para habilitar adjuntos en un proyecto con noticias, ejecutá [news-media.sql](migrations/20261218000500_news_media.sql) en SQL Editor. Si la CLI ya aplicó la quinta migración, no es necesario repetirla. El resultado esperado es `news media ready`. El bucket `ipem-news` debe permanecer privado. Si hay políticas generales previas de Storage, verificá que no den acceso adicional a este bucket. Las políticas permisivas se suman.

Los autores suben objetos nuevos con su sesión. Se aceptan hasta seis fotos y dos PDF. El navegador procesa JPG, PNG y WebP de hasta 20 MB, los vuelve a codificar como JPEG sin datos EXIF y limita el lado mayor a 1600 px. El límite del bucket es 5 MB por archivo. La lista opcional `media` contiene nombres aleatorios de 32 dígitos hexadecimales y extensión .jpg o .pdf. El primer JPEG se usa como portada. No se guardan nombres originales ni URL públicas.

La base valida el formato y comprueba la propiedad al guardar un borrador. Un editor solo adjunta objetos propios. Administración puede revisar los archivos del equipo. La lectura anónima requiere una noticia publicada que todavía haga referencia al archivo. Las descargas usan el cliente autenticado con la sesión disponible o el acceso de visitante. No se emiten enlaces firmados duraderos. El cierre de acceso no elimina copias ya descargadas.

No hay antivirus ni limpieza automática de objetos huérfanos. Antes de subir un PDF, verificá su origen y evitá datos personales. Los objetos pueden quedar en Storage si se quita un adjunto, se elimina una noticia o falla una escritura después de subir un archivo. Para liberar espacio, comprobá que no esté referenciado en publicaciones, archivos o borradores y usá Storage en el Dashboard. No borres registros directamente en storage.objects.

## Formato público de las noticias

Se permiten borradores incompletos. Al publicar se requieren los cuatro campos del ejemplo, con una lista opcional de adjuntos si está instalada la migración de archivos. Los títulos admiten hasta 180 caracteres y los cuerpos hasta 20 000. La interfaz debe usar `textContent` para el texto externo.

```json
{
  "title_es": "Ejemplo de noticia",
  "body_es": "Texto de prueba.",
  "title_en": "Sample news",
  "body_en": "Test content."
}
```

## Verificación local

`npm ci --prefix tests --ignore-scripts` y `npm test --prefix tests` ejecutan pruebas PostgreSQL aisladas con PGlite. La primera prueba comprueba la migración histórica. La segunda ejecuta el SQL combinado y comprueba los permisos actuales, la publicación, los idiomas, el archivo, la eliminación, los conflictos de versión y la revocación. La prueba de archivos simula el esquema de Storage y verifica el acceso a borradores y noticias publicadas, archivadas o eliminadas. Con Node.js 22.18 o superior también se prueba la función de invitación de forma aislada, sin red ni correo real. Usá `deno check supabase/functions/invite-staff/index.ts` para verificar los tipos. Se simulan Auth y los roles de la API. Falta verificar las invitaciones, los tokens, la API REST y el acceso con sesiones reales en el proyecto de prueba. No se desplegó el sitio.
