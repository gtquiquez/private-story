# Informe de QA

Verificaciones realizadas el 9 de diciembre de 2026 en Linux, con Node.js 24.22.3 y datos ficticios.

| Verificación | Resultado |
| --- | --- |
| Lint, tipos estrictos y build estático | Aprobados con `npm run lint`, `npm run typecheck` y `npm run build` tras un `npm ci` en un directorio limpio. |
| Pruebas unitarias | 24 casos aprobados en Vitest. Incluyen criptografía, estado de publicación y validación de artefactos. |
| Playwright de producción | 14 casos aprobados. Se ejecutaron siete por perfil en Chromium con Pixel 7 emulado y WebKit con iPhone 13 emulado. |
| Accesibilidad automatizada | axe-core reportó cero infracciones en las reglas WCAG 2.0 y 2.1 A/AA evaluadas durante el bloqueo y tras el desbloqueo, en ambos perfiles. |
| Movimiento y WebGL | Playwright verificó el respaldo y el acceso funcional con WebGL deshabilitado y con movimiento reducido. Una comprobación aislada en Chromium con renderizado por software verificó el canvas activo, el límite de píxeles, el paso de eventos de puntero, la pérdida de contexto y el cambio en vivo de movimiento reducido. |
| Artefactos de Pages | Se construyeron y validaron localmente los estados sin autorización, activo con una copia del sobre ficticio y caducado. El artefacto caducado incluyó la página neutra y excluyó `payload.json`. |
| Workflows | `actionlint` 1.7.12 aprobó los workflows en local. |

Las pruebas Playwright también verificaron la contraseña correcta e incorrecta, el rechazo del sobre manipulado, la imagen descifrada mediante una URL de objeto, el foco al abrir y cerrar el archivo, el restablecimiento tras recarga, la ausencia de desplazamiento horizontal, el formulario cerrado sin JavaScript y la retirada del texto descifrado al alcanzar el vencimiento con la pestaña abierta.

## Rendimiento de laboratorio

Cinco cargas con caché fría del build de producción en Chromium headless, Android Pixel 7 emulado a 390 × 844, CPU a 4× de ralentización, bajada de 1,6 Mb/s y latencia emulada de 150 ms. La escena estuvo activa en las cinco ejecuciones. En cada carga se probó una clave incorrecta y posteriormente la correcta.

| Métrica | Rango | Percentil 75 |
| --- | ---: | ---: |
| LCP | 428–516 ms | 472 ms |
| CLS | 0 | 0 |
| Mayor duración de interacción registrada por carga mediante Event Timing | 40–56 ms | 48 ms |

La duración de interacción es una muestra de laboratorio. El INP de campo y el tiempo completo que tarda en descifrarse el archivo son mediciones diferentes.

## Pendiente de verificar

- Ejecutar CI y Pages en GitHub, incluida la sustitución programada del despliegue activo. GitHub devolvió HTTP 403 al intentar inicializar `main`. El pull request y el despliegue remoto quedan pendientes.
- Comprobar Safari en iPhone y Chrome en Android en dispositivos físicos, incluidos su GPU y tecnología de asistencia.
- Medir Core Web Vitals representativos en los dispositivos y redes descritos en [PERFORMANCE.md](./PERFORMANCE.md).
