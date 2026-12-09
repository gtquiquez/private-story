# Seguridad

La versión 1 del sobre usa AES-256-GCM, etiqueta de autenticación de 128 bits, IV aleatorio de 96 bits y sal aleatoria de 128 bits. Cada cifrado genera ambos valores con `crypto.getRandomValues`. PBKDF2 deriva una clave no exportable mediante HMAC-SHA-256 con 600 000 iteraciones. Los parámetros son fijos por versión para que un sobre manipulado no pueda aumentar el costo de derivación. El dato autenticado adicional de la versión 1 es `private-story:envelope:v1`.

El JSON exterior contiene `version`, `salt`, `iv` y `ciphertext`. Los campos binarios se codifican en Base64 estándar. `ciphertext` incluye la etiqueta de GCM. El texto, los nombres y tipos de archivo, y los bytes de los adjuntos quedan dentro de un único paquete autenticado. El paquete admite hasta 32 archivos y 24 MiB de JSON UTF‑8 antes del cifrado. Base64 y el sobre incrementan el tamaño de transferencia.

## Preparación local

En Node.js 24, crea un JSON con los campos `title` y `text` fuera del árbol Git. Ejecuta el comando de autoría local y escribe la contraseña en la terminal cuando aparezca la solicitud. Los archivos de salida deben ser nuevos.

```sh
node scripts/encrypt.mjs /ruta/historia.enc.json /ruta/historia.json /ruta/imagen.png
```

Usa una contraseña larga generada aleatoriamente y comunícala por un canal separado. La herramienta de autoría cifra en el equipo del propietario. En la aplicación publicada, el descifrado ocurre en el navegador mediante Web Crypto en un contexto seguro (HTTPS o localhost). La aplicación mantiene el texto y los archivos descifrados en memoria durante la sesión. Los archivos rasterizados pueden mostrarse como imágenes después del descifrado. Los demás archivos se ofrecen como descargas.

## Modelo de amenazas

- Cualquiera que obtenga el sobre puede hacer intentos de contraseña sin conexión. Una contraseña débil queda expuesta aun con PBKDF2. La contraseña de demostración es pública y solo corresponde a datos ficticios.
- GitHub Pages no identifica al visitante ni permite revocar un sobre ya descargado. Los destinatarios pueden conservar el sobre, la contraseña, los archivos descifrados o capturas.
- La caducidad retira el sobre del despliegue activo. Cachés, historial de Git, artefactos anteriores y copias de terceros pueden seguir conservándolo.
- El cifrado presupone que el código publicado, el navegador y el equipo del visitante son confiables. Una versión maliciosa de la aplicación puede capturar una contraseña ingresada.
- El sitio carece de analytics, tracking, fingerprinting y telemetría de visitas propios. El proveedor de alojamiento procesa solicitudes como parte de su servicio.

## Importación de la experiencia

El importador de fase 2 usa el sobre autenticado de la versión 1. Lee la especificación y las imágenes de rutas locales externas al repositorio. Comprueba el tipo, las dimensiones y los hashes documentados en un manifiesto local. Los derivados se generan en memoria con orientación aplicada y metadatos retirados. El paquete autenticado protege la narrativa, la carta y las imágenes optimizadas. El proceso genera una clave de 256 bits de entropía y la escribe en un archivo separado con modo `0600`. El manifiesto privado contiene nombres y huellas de originales y permanece en el equipo de autoría. [Procedimiento de importación](docs/IMPORT.md)
