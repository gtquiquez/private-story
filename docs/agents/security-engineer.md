# Security Engineer

- **Archivos autorizados** — `src/security/`, `src/content/`, `scripts/encrypt.mjs`, `tests/unit/crypto.test.ts`, `SECURITY.md`.
- **Dependencias** — Web Crypto y contrato de integración definido con el arquitecto.
- **Restricciones** — Usa solo muestras ficticias en desarrollo. Mantiene contraseñas y archivos sin cifrar fuera del repositorio.
- **Aceptación** — Se verifica descifrado autenticado, rechazo de sobres alterados y documentación de los límites del alojamiento.
