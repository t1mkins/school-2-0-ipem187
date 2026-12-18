# Supabase · Revisión de noticias y horarios

Preparación local para un futuro panel de personal. La demo HTML no se conecta a Supabase. No se aplicó la migración a un proyecto remoto.

## Acceso

1. Usar un proyecto de prueba aislado. [config.toml](config.toml) desactiva el registro y las sesiones anónimas de Auth localmente. En un proyecto alojado también hay que desactivar el registro público, el acceso anónimo de Auth y los proveedores de identidad que no se usen. Las consultas públicas con el rol PostgreSQL `anon` no requieren sesión de Auth.
2. Aplicar [la migración](migrations/20261218000100_editorial.sql) como propietario de la base de prueba. Mantener `school_private` fuera de los esquemas expuestos por la API.
3. Invitar exclusivamente al personal desde el panel de Supabase o un servidor de confianza con `auth.admin.inviteUserByEmail`. Un operador autorizado asigna el UUID devuelto a `school_private.staff` con rol `editor` o `admin`. No usar metadatos editables por el usuario. Se exige invitación y correo confirmado. Eliminar la fila de personal revoca los permisos editoriales en la próxima consulta.
4. No poner credenciales privilegiadas en el navegador, el repositorio ni los registros de prueba. No incluir cuentas, notas ni datos personales de estudiantes.

## Flujo de datos

- El visitante solo consulta `public.publications`. No contiene autores, revisores ni borradores.
- El editor inserta `kind` (`news` o `schedule`) y `content` en `public.submissions`. Para modificar una publicación incluye también su `publication_id` y la versión que está editando en `base_version`. La versión vigente sigue publicada.
- El autor puede editar el contenido mientras esté en `draft`. Al pasar a `pending` queda bloqueado. RLS limita a cada editor a sus propias filas. Los permisos por columna impiden asignarse autor, identidad de revisión o estado inicial.
- Un administrador distinto del autor revisa la solicitud mediante `review_submission(submission_id, approve)`. La función comprueba el rol, bloquea la fila y aprueba o rechaza en una sola transacción. Si cambió la versión publicada, exige una nueva revisión. Para corregir un rechazo se crea otro borrador.
- Ningún cliente, incluido el administrador autenticado, tiene permisos de escritura directa en publicaciones. El propietario de la base y los servicios privilegiados quedan fuera de este modelo de cliente.

## Verificación pendiente

`npm test --prefix tests` ejecuta la migración en PostgreSQL con PGlite. Simula `auth.users`, `auth.uid()` y los roles de API. Prueba los permisos de lectura y escritura, la revisión independiente, la revocación de acceso y los conflictos de versión. No simula entrega de correos, JWT ni PostgREST.

Antes de conectar la interfaz, verificar en Supabase local el rechazo del registro libre, la aceptación de dos invitaciones y el flujo de permisos con sesiones reales. Definir y validar la estructura bilingüe de cada tipo de `content`. Por ahora la base solo exige un objeto JSON no vacío. Publicar exclusivamente campos aptos para visitantes y representar texto externo con `textContent`. La demo usa textos locales de confianza.
