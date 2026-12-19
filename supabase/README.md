# Supabase · Personal y noticias

La demo pública sigue funcionando sin conexión. El HTML todavía no usa Supabase. Las migraciones no crean usuarios ni envían invitaciones.

## Instalación en un proyecto nuevo de prueba

1. En Supabase, desactivá el registro abierto (**Allow new users to sign up**), las sesiones anónimas de Auth y los proveedores que no se usen. Conservá el acceso por correo. La configuración local de `config.toml` no modifica el proyecto alojado. Los visitantes usan el rol de base `anon` sin iniciar sesión.
2. Desde la raíz ejecutá `node scripts/setup-sql.cjs > ipem187-setup.sql` y pegá el contenido en **SQL Editor** del proyecto vacío. Ejecutalo una sola vez como propietario. El resultado esperado es `IPEM 187 | schema ready`. Otra opción es aplicar las dos migraciones en orden con la CLI. Usá un solo método. Si ya se aplicó la primera migración, revisá los datos existentes antes de aplicar solo la segunda. Las noticias existentes deben cumplir el formato bilingüe.
3. Mantené `school_private` fuera de los esquemas expuestos a la API. No incluyas claves privilegiadas, contraseñas ni tokens en el HTML o en Git. No uses datos de estudiantes.
4. Antes de enviar invitaciones, configurá la URL de retorno de Auth hacia una página de aceptación que permita elegir la contraseña. Esa página aún no está implementada. A continuación, un operador del proyecto podrá usar **Authentication → Users → Invite user** para la primera cuenta. Verificá la identidad y copiá el UUID de esa cuenta.
5. Solo el propietario ejecuta la siguiente consulta inicial en SQL Editor, reemplazando `UUID_DE_LA_INVITACION`. Verificá que devuelva una fila. Ningún visitante se convierte automáticamente en administrador.

```sql
insert into school_private.staff (user_id, role)
select id, 'admin' from auth.users
where id = 'UUID_DE_LA_INVITACION'::uuid and invited_at is not null
  and not exists (select 1 from school_private.staff where role = 'admin')
returning user_id, role;
```

Los permisos de la cuenta se activan al confirmar el correo. Para invitar a más personas se necesita un operador de Supabase o un servicio de confianza que verifique el rol administrativo antes de llamar a `auth.admin.inviteUserByEmail`. El administrador de la escuela no necesita acceso al panel de infraestructura.

## Permisos y API

- **Visitante**. Lee `public.publications` con `kind = 'news'` y `archived_at is null`. La base oculta los archivos y borradores. Para mostrar la misma lista al administrador, mantené el filtro de archivo en la consulta.
- **Personal** (`editor`). Inserta en `public.submissions` solo `kind = 'news'` y `content`. Puede leer y editar únicamente sus propios borradores de noticias nuevas. Llama a `publish_news(draft_id)` y obtiene el UUID de la publicación. La operación directa consume el borrador en una transacción. No puede volver a editarlo, crear revisiones, retirar noticias ni proponer horarios.
- **Administración** (`admin`). Puede publicar noticias, incluso propias. Para corregir una noticia, crea un borrador con el UUID de `publication_id` y la versión vigente en `base_version`. Usa la misma función para publicarlo. Una edición desactualizada se rechaza. `set_news_archived(news_id, expected_version, archive)` permite retirar o restaurar. Una corrección de una noticia archivada conserva su estado. Se mantiene la revisión independiente previa para horarios entre administradores.
- **Cuentas**. `my_staff_role()` devuelve el rol de la sesión confirmada. Un administrador autenticado usa `set_staff_role(account_id, new_role)` con `editor`, `admin` o `null` para otorgar, cambiar o revocar acceso editorial de otra persona invitada. La revocación se aplica en la próxima consulta y conserva la cuenta de Auth. Los clientes no escriben directamente en la tabla de roles. No se confía en metadatos editables por la persona.

## Formato público de las noticias

Se permiten borradores incompletos. Al publicar se requieren los cuatro campos del ejemplo, sin campos adicionales. Los títulos admiten hasta 180 caracteres y los cuerpos hasta 20 000. La interfaz debe usar `textContent` para el texto externo.

```json
{
  "title_es": "Ejemplo de noticia",
  "body_es": "Texto de prueba.",
  "title_en": "Sample news",
  "body_en": "Test content."
}
```

## Verificación local

`npm ci --prefix tests --ignore-scripts` y `npm test --prefix tests` ejecutan dos bases PostgreSQL aisladas con PGlite. La primera prueba comprueba la migración histórica. La segunda ejecuta el SQL combinado y comprueba los permisos actuales, la publicación, los idiomas, el archivo, los conflictos de versión y la revocación. Se simulan Auth y los roles de la API. Falta verificar las invitaciones, los tokens, la API REST y el acceso con sesiones reales en el proyecto de prueba. No se desplegó el sitio.
