# Rendimiento

| Métrica | Objetivo |
| --- | ---: |
| Largest Contentful Paint (LCP) | < 2,5 s |
| Cumulative Layout Shift (CLS) | < 0,1 |
| Interaction to Next Paint (INP) | < 200 ms |

La escena reserva su espacio con el diseño inicial. El navegador muestra el respaldo estático durante la carga. El módulo de Three.js se solicita tras el evento `load`, con la escena visible y el movimiento habilitado. Si falta WebGL 2, el navegador rechaza el renderizado por software por rendimiento, o se pierde el contexto, la interfaz conserva la imagen estática. Todo el formulario se puede usar con el teclado y la escena decorativa deja pasar gestos y eventos de puntero.

La escena usa una sola llamada de dibujo y un shader procedural. El búfer se limita a 360.000 píxeles en pantallas estrechas o táctiles y a 760.000 en el resto. El DPR máximo es 1 y 1,4, respectivamente. El renderizado se limita a un máximo aproximado de 24 o 30 fotogramas por segundo según el perfil y se suspende fuera de pantalla o con la pestaña oculta. Cuando se destruye la escena o se activa la preferencia de movimiento reducido, se liberan la geometría, el material, el renderizador y su contexto.

## Protocolo de medición

1. Ejecutar `npm ci` y generar el build de producción. Servirlo con su ruta base `/private-story/` o medir el despliegue con el mismo commit. Usar únicamente el contenido ficticio.
2. Medir en iOS Safari y Android Chrome con teléfonos reales de gama media. Registrar modelo, versión del sistema y navegador, y condiciones de red. Para una línea base reproducible en Chromium, usar un viewport de 390 × 844, CPU 4× más lenta y una conexión emulada de 1,6 Mb/s de bajada con RTT de 150 ms.
3. Ejecutar cinco cargas con caché fría y registrar LCP y CLS. En cada carga, esperar dos segundos y accionar el formulario con una contraseña errónea, luego con la correcta. Registrar la latencia de las interacciones con DevTools Performance o su equivalente. Medir también una sesión normal con caché caliente y registrar ambas por separado. Si el navegador carece de Event Timing, capturar tiempos con su Web Inspector y reportarlos como diagnósticos.
4. Repetir con movimiento reducido y WebGL desactivado. Revisar que el formulario y el desplazamiento respondan, que el respaldo ocupe el mismo espacio y que el hilo principal deje de dibujar al ocultar la pestaña o salir del área de la escena.
5. Reportar el percentil 75 de las observaciones por perfil junto a las trazas y el commit medido. En una auditoría de laboratorio, etiquetar LCP y CLS como resultados de laboratorio y las latencias individuales como muestras de interacción. El INP representativo de visitas reales requiere tráfico y datos de campo. Este sitio no recopila telemetría.

El informe de QA registra las verificaciones efectivamente ejecutadas y las pendientes.
