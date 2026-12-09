# Importación local de la historia

Usa Node.js 24 y ejecuta `npm ci` en el repositorio. Conserva el documento Markdown original y las fotografías en un directorio local privado fuera del repositorio. Ejecuta los comandos desde el repositorio. Sustituye las rutas de ejemplo por las de tu equipo. El directorio de destino debe existir y ser accesible únicamente para su propietario.

## Inspeccionar y revisar

```sh
node scripts/import-story.mjs inspect \
  --spec /ruta/privada/especificacion.md \
  --images /ruta/privada/originales \
  --manifest /ruta/privada/manifiesto.json
```

La inspección crea un manifiesto privado con ID, capítulo, uso, nombre esperado, estado, tipo esperado y detectado, dimensiones almacenadas y SHA-256 de cada archivo que puede leer. El proceso devuelve código 1 si falta algún original o hay discrepancias y conserva el informe. El mapa público de IDs y usos vive en `config/assets.json`. La herramienta obtiene los nombres esperados de la tabla de la especificación local.

Abre el manifiesto y las imágenes en un visor local. Comprueba cada asignación y el formato. Las capturas de La Pana se registran como referencias del escenario. Elige el ID de la fotografía de Atitlán en la que aparecen de espaldas ante el paisaje. La herramienta coloca ese ID en el primer marco de Atitlán. Conserva los archivos ya disponibles en el mismo directorio. Al añadir o corregir alguno, ejecuta una inspección con otro nombre de manifiesto y revisa la versión actualizada.

## Preparar el sobre y guardar la clave

```sh
node scripts/import-story.mjs encrypt \
  --spec /ruta/privada/especificacion.md \
  --images /ruta/privada/originales \
  --manifest /ruta/privada/manifiesto.json \
  --hero atitlan-0X \
  --output /ruta/privada/story.enc.json \
  --password-file /ruta/privada/clave.txt
```

Sustituye `atitlan-0X` por el ID revisado. El comando coteja los hashes de los originales y de la especificación con el manifiesto. Conserva el texto y la carta de las citas del documento. Aplica la orientación y genera en memoria versiones WebP de hasta 1440 × 1440 píxeles, sin ampliar ni recortar la imagen. Sharp retira EXIF y otros metadatos de los derivados. El comando cifra todo antes de escribir el sobre y genera 32 bytes aleatorios para la clave. El informe, el sobre y la clave se crean con permisos `0600`. Los destinos existentes se conservan.

Resguarda la clave en un gestor de contraseñas local o del propietario. Compártela únicamente por un canal separado cuando corresponda. Para revisar la historia en el teléfono con la clave real, usa un entorno privado de prueba y sigue el procedimiento de despliegue después de la revisión. Conserva el manifiesto, la especificación, los originales y la clave fuera del repositorio. [Despliegue](../DEPLOYMENT.md)

## Revisar el sobre sin activar Pages

Con el sobre privado fuera del repositorio, arranca el servidor de desarrollo ligado a la interfaz local. Esta opción lee únicamente el archivo cifrado y solo existe en modo de desarrollo.

```sh
export ASTRO_TELEMETRY_DISABLED=1
PRIVATE_STORY_LOCAL_ENVELOPE=/ruta/privada/story.enc.json npm run dev -- --host 127.0.0.1
```

Abre `http://localhost:4321/private-story/` en el mismo equipo e introduce la clave generada. Para verificar también el teléfono, usa un canal de acceso privado con HTTPS bajo el control del propietario. Mantén el modo de revisión fuera de Pages y de los portales públicos. Los builds estáticos ignoran `PRIVATE_STORY_LOCAL_ENVELOPE`.
