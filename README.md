# School 2.0 · IPEM 187 · 1.7.3

**Prototipo no oficial / Unofficial prototype**

Rama de distribución para el proyecto existente de Vercel. Contiene la plantilla de la aplicación, el manifiesto, los íconos y el service worker. La configuración del proyecto de Supabase se agrega durante la compilación. El directorio público es `dist`.

## Configuración

1. En Vercel, configurá `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY` para el entorno que vayas a usar. Usá solo la URL del proyecto sin barra final y la clave publicable del navegador. Nunca uses una clave secreta o de servicio.
2. Usá la rama `school2-vercel` y la raíz del repositorio. El ajuste de framework es **Other**. El archivo `vercel.json` define el comando de compilación y la carpeta de salida.
3. Comprobá que la vista previa muestre **Panel 1.7.3 · PWA** en el acceso del personal. Verificá el dominio antes de pasar a producción.

## Prueba local

Con Node.js 22 o posterior y un archivo de configuración local fuera del repositorio, ejecutá lo siguiente.

```sh
node --env-file=../IPEM187-Vercel-settings.txt build.mjs
python3 -m http.server 4173 --bind 127.0.0.1 --directory dist
```

Abrí http://127.0.0.1:4173/ en el navegador. Solo el resultado compilado contiene la configuración pública de Supabase. Los cambios en el panel con una cuenta real afectan al proyecto configurado.
