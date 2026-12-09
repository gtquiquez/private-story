# Despliegue en GitHub Pages

El sitio se genera estáticamente para el prefijo `/private-story/`. El workflow de CI valida lint, tipos, Vitest, Playwright y los artefactos. El workflow **GitHub Pages** publica desde `main` al recibir un push o una ejecución manual. Las comprobaciones programadas pueden retirar una publicación vencida.

## Configuración de GitHub

1. Abrir **Settings → Pages → Build and deployment** y elegir **GitHub Actions** como fuente.
2. Habilitar Actions según la política del repositorio. En **Settings → Environments → github-pages**, limitar el despliegue a `main`. Si se configuran aprobaciones manuales, la retirada programada también tendrá que esperar esa aprobación.
3. Ejecutar **Actions → GitHub Pages → Run workflow** en `main`. Verificar que el trabajo de despliegue publica y que la URL del entorno sirve la página neutra inicial.
4. Comprobar que `/private-story/payload.json` devuelve HTTP 404 durante el estado neutro. Comprobar también las políticas de visibilidad de Pages del plan del repositorio.

Los trabajos de CI y de build tienen lectura de contenido. El trabajo de despliegue tiene `pages: write` e `id-token: write`, además de lectura para verificar que la revisión sigue siendo la de `main`. No requiere secretos adicionales. La configuración inicial mantiene la página neutra y el repositorio puede conservarse después de la retirada.

## Autorizar una publicación

1. Generar `src/content/story.enc.json` localmente según [el flujo de importación local](docs/IMPORT.md). Revisar que el cambio al repositorio incluya únicamente el sobre cifrado y la configuración de publicación.
2. El propietario registra el inicio autorizado en `config/publication.json` como `authorizedAt`, en UTC, por ejemplo `2026-12-09T18:00:00Z`. `durationDays` fija el plazo de 14 días en esta fase. Aprobar los cambios de esa configuración mediante revisión de `main`.
3. Publicar desde `main` al inicio autorizado o después. Si un build corre antes de ese instante, publicar manualmente desde `main` al llegar la hora. La cuenta comienza en el instante registrado aunque Pages complete el despliegue después.
4. Revisar la ejecución y probar la URL de Pages en HTTPS. Durante la ventana activa, `payload.json` debe servir solo el sobre autenticado y la interfaz debe solicitar la contraseña antes de mostrar el contenido.

El workflow lee la fecha versionada y nunca la actualiza. Un nuevo build o una ejecución manual conserva el plazo. Cambiar el inicio o la duración en Git modifica la vigencia y requiere autorización del propietario. Un build activo sin `story.enc.json` falla. Para retirar antes del vencimiento, registrar `authorizedAt: null`, publicar ese cambio desde `main` y comprobar la respuesta HTTP del payload.

## Caducidad y comprobaciones locales

A partir del instante de caducidad, el build de Pages genera una página neutra sin `payload.json`. La comprobación programada corre a los minutos 17 y 47 de cada hora UTC y vuelve a intentar publicar la página neutra mientras la configuración permanezca vencida. Una ejecución manual en `main` también publica el estado vigente. Los builds y los despliegues verifican el estado antes de publicar para evitar promover un artefacto activo al pasar el vencimiento.

```sh
npm ci
export ASTRO_TELEMETRY_DISABLED=1
node scripts/publication.mjs
PUBLICATION_MODE=pages npm run build
PUBLICATION_MODE=pages node scripts/check-artifact.mjs
```

Antes de autorizar contenido privado, ejecutar una auditoría local del artefacto de Pages con la especificación original. Usar una variable que apunte a la copia privada fuera del repositorio.

```sh
PUBLICATION_MODE=pages node scripts/check-artifact.mjs --private-spec "$PRIVATE_SPEC_PATH"
```

La auditoría busca coincidencias de texto del guion, capítulos y carta, nombres de archivos originales, imágenes incrustadas y firmas comunes de metadatos. Comprueba recursos y rutas del artefacto sin registrar los valores buscados. Es una comprobación adicional basada en coincidencias y requiere la revisión del contenido que se va a publicar.

Para probar un despliegue vencido, usar una copia de trabajo con una fecha UTC de hace más de 14 días, ejecutar los comandos anteriores y comprobar que el artefacto tenga `index.html` y carezca de `payload.json`. Los builds locales sin `PUBLICATION_MODE=pages` usan únicamente el sobre ficticio.

GitHub Actions puede retrasar o saltar trabajos programados y desactivar cron en repositorios públicos tras inactividad. También pueden intervenir colas, políticas de aprobación o errores del proveedor. La página puede conservarse hasta que termine un despliegue neutro correcto y se actualicen las cachés. Revisar el historial de Actions y lanzar el workflow manualmente si la retirada queda pendiente. Las copias descargadas, cachés externas, artefactos retenidos y el historial de Git pueden conservar los bytes cifrados. El workflow conserva el repositorio y su historial.
