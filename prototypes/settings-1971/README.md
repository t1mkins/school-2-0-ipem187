# Configuración · Prototipo 1.97.1

**Prototipo no oficial / Unofficial prototype**

Esta maqueta de la administración se abre en **Configuración**. Usá **Cuenta** para ver el acceso desde la pantalla anterior. Probá con datos ficticios. El navegador guarda localmente el borrador, la última publicación simulada y hasta cinco versiones anteriores. Si el navegador bloquea el almacenamiento, los cambios duran hasta recargar la página. **Reiniciar demo** limpia las versiones de prueba y mantiene el idioma.

## Recorrido

1. En **Identidad institucional** cambiá el nombre, el escudo o los datos de contacto. Usá imágenes PNG, JPEG o WebP de hasta 5 MB.
2. En **Secciones del sitio** ocultá una sección. Abrí el ícono del ojo y compará **Borrador** con **Publicado**. La búsqueda y el menú de la simulación muestran las secciones visibles.
3. En **Estado del sitio** probá el aviso de mantenimiento en español e inglés. En modo público desaparecen los ejemplos.
4. Guardá el borrador o revisá los cambios y elegí **Publicar en la demo**. En **Historial de cambios** podés recuperar una versión como borrador.

El archivo funciona sin conexión. El acceso del personal y las publicaciones son simulados. No contiene credenciales ni código de Supabase. La integración deberá comprobar los permisos de administración en la base y aplicar la visibilidad también a las rutas directas, la búsqueda y la caché de la aplicación.

## Compilar y probar

Desde la raíz del repositorio, con Python 3 y Playwright para las pruebas, ejecutá lo siguiente.

```sh
python prototypes/settings-1971/build.py /tmp/index.html
python prototypes/settings-1971/test_preview.py /tmp/index.html
```

El generador toma el escudo, las fuentes y el estilo del cuaderno de `demo/index.html` y los trazos de íconos de `portal/client.js`. Los datos de ejemplo están en `settings.js`. Abrí el HTML en un navegador con JavaScript. Algunos visores de archivos del teléfono bloquean los controles.

Las pruebas usan Chromium con un origen simulado y Firefox con el archivo local. Cubren ambos idiomas, anchos de 320 a 1440 px, ida y vuelta entre pantallas, cierre de diálogos, movimiento reducido, carga del escudo, visibilidad, borradores, publicación simulada, recuperación de versiones y almacenamiento bloqueado.
