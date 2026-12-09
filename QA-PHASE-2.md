# Verificación de la Fase 2

Pruebas con contenido ficticio en Linux, Node.js 24.22.3 y Playwright 1.65.2. Los perfiles móviles emulan tamaño, controles táctiles y agente de usuario. Las mediciones de laboratorio describen el entorno de prueba.

## Línea base de la Fase 1

Se validó el commit `36ac7de` en una copia aislada. Pasaron `npm run lint`, `npm run typecheck`, 24 casos Vitest y los 14 recorridos Playwright de Chromium y WebKit. Playwright inició un build estático para ejecutar las pruebas. `node scripts/check-artifact.mjs` aprobó ese artefacto.

## Experiencia integrada

| Verificación | Resultado |
| --- | --- |
| Código y tipos | Pasaron ESLint, Astro check y TypeScript estricto. Astro revisó 34 archivos y devolvió cero diagnósticos. |
| Vitest | 48 pruebas aprobadas en seis archivos, con cobertura de cifrado, formato de capítulos, importación y auditoría. |
| Playwright contra build estático | 29 pruebas aprobadas en Chromium móvil, WebKit móvil y Chromium de escritorio. |
| Recorrido, tacto y teclado | Ocho capítulos en orden, vínculo a la carta, título enfocado al navegar y vuelta al bloqueo. |
| Vista móvil | Anchos de 360, 390 y 430 px, además de viewport horizontal de 844 × 390 px. El formulario y el recorrido se mantuvieron dentro del ancho disponible. |
| Accesibilidad | axe-core reportó cero incidencias en las reglas evaluadas de WCAG 2.0 y 2.1 A/AA. Se corrigió el nombre accesible de los enlaces numerados del índice y se repitió la matriz. |
| Respaldo gráfico | Acceso y recorrido completos con WebGL deshabilitado. También se comprobó el respaldo con movimiento reducido. |
| Acceso | Clave correcta e incorrecta, rechazo del sobre alterado, rutas directas de activos inexistentes, vista bloqueada al recargar, formulario cerrado sin JavaScript y cierre al expirar. |

## Privacidad y artefactos

En builds aislados se verificaron cuatro estados mediante `node scripts/check-artifact.mjs --private-spec "$PRIVATE_SPEC_PATH"` con el modo de publicación correspondiente. El documento privado se leyó desde una ruta local para comprobar coincidencias. El informe y la salida del comando omiten su contenido.

| Estado | Resultado |
| --- | --- |
| Demostración | Página de entrada y sobre ficticio cifrado. |
| Pages sin autorización | Página neutra sin sobre cifrado. |
| Pages autorizado, con datos ficticios | Página de entrada y sobre ficticio cifrado. |
| Pages caducado | Página neutra sin sobre cifrado. |

Pasaron 23 pruebas unitarias de los auditores de artefactos. Cubren texto privado, nombres de originales, rutas, mapas de fuentes y firmas de metadatos de fotografías. Los resultados corresponden a inspección local del build.

La vista privada de desarrollo se probó en loopback con un sobre sintético. El servidor devolvió el mismo sobre y la cabecera `Cache-Control: no-store`. Una solicitud con un host externo recibió HTTP 403.

## Rendimiento, memoria y fluidez

Cinco ejecuciones en Chromium headless, con Pixel 7 emulado a 390 × 844 px, caché fría, CPU ralentizada 4×, bajada de 1,6 Mb/s y latencia de 150 ms. Se sirvió localmente el build de producción, se esperó la escena WebGL de entrada, se abrió el sobre ficticio y se recorrieron las ocho secciones con desplazamiento suave. Se observó un canvas en la entrada y cero durante el relato en las cinco ejecuciones.

| Métrica | Resultado |
| --- | --- |
| LCP | 464–600 ms, p75 de 564 ms. |
| CLS | 0,068 en las cinco ejecuciones. |
| Desbloqueo completo, desde el toque hasta mostrar el recorrido | 1,45–1,76 s, p75 de 1,65 s. |
| Intervalo entre callbacks de `requestAnimationFrame` durante el recorrido | Mediana de 16,7 ms por ejecución. Los p95 por ejecución estuvieron entre 16,8 y 33,4 ms. Hubo 6 intervalos de más de 50 ms entre los 913 registrados. |
| Heap de JavaScript mediante Chrome DevTools Protocol | 2,64–2,66 MB antes de abrir y después de solicitar GC, 4,61–5,17 MB después del recorrido y 4,12–4,21 MB después de bloquear y solicitar GC. |

El heap incluye los módulos cargados durante el acceso. Las muestras se limitan al heap de JavaScript y al ritmo de callbacks. La memoria total del proceso, la memoria de GPU y el rendimiento de campo quedan pendientes.

## Evidencia visual y revisión pendiente

Las capturas de 390 × 844 px muestran el contenido de demostración. [Entrada](docs/previews/entrada.webp) · [Capítulo con ilustración provisional](docs/previews/glamping.webp).

Queda pendiente revisar la experiencia en iPhone y Android físicos, verificar los originales y la selección de la foto principal de Atitlán y confirmar la versión con fotos antes de habilitar la publicación. La verificación de Pages se hizo sobre artefactos locales.
