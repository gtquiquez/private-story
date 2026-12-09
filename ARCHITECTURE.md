# Arquitectura y decisiones

| Módulo | Responsabilidad |
| --- | --- |
| `src/pages`, `src/components`, `src/styles` | HTML estático, puerta de acceso y estilos mobile-first con Tailwind. |
| `src/navigation` | Envío, desbloqueo, foco, bloqueo y ciclo de vida de adjuntos. |
| `src/scenes`, `src/animations` | Escena Three.js y animación GSAP cargadas a demanda. |
| `src/security`, `src/content`, `scripts/encrypt.mjs` | Formato versionado, criptografía Web Crypto, sobres cifrados y herramienta local de autoría. |
| `src/config`, `config`, `scripts`, `.github/workflows` | Política de publicación, verificación del artefacto, CI y Pages. |
| `tests/unit`, `tests/e2e` | Pruebas de criptografía y caducidad, interacción y accesibilidad. |

## Decisiones registradas

1. **Astro estático sobre Pages.** El HTML y el sobre se generan bajo `/private-story/`. El navegador descarga el sobre al enviar la clave. La ruta de datos se omite si Pages se construye en estado neutro.
2. **Dos modos de compilación.** El modo predeterminado sirve la demostración ficticia. Pages requiere una autorización persistente y el sobre separado `src/content/story.enc.json`.
3. **Sobre autenticado.** El texto y los adjuntos viajan en un único cifrado AES-256-GCM. El cliente usa memoria y URLs Blob revocables. Las imágenes raster admitidas se muestran como imágenes y los demás adjuntos se ofrecen para descarga.
4. **Mejora progresiva.** El formulario funciona con WebGL deshabilitado. Three.js se importa al entrar la escena en pantalla y se suspende al ocultarse. La preferencia de movimiento reducido conserva un fondo estático.
5. **Caducidad absoluta.** La ventana se calcula desde la fecha UTC autorizada y el workflow puede sustituir el artefacto activo por uno neutro. El mismo estado de compilación alimenta el HTML y la ruta cifrada.
6. **Separación de responsabilidades.** Implementación paralela de seguridad, infraestructura, escena y QA. La integración, la interfaz y las operaciones del repositorio se centralizaron.

El proyecto carece de backend y almacenamiento de sesión. El modelo de amenazas y los límites de retirada se detallan en [Seguridad](SECURITY.md) y [Despliegue](DEPLOYMENT.md).
