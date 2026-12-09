# Private Story

Fundación técnica de una experiencia privada y temporal, generada estáticamente con Astro. La demostración usa una historia y una imagen ficticias.

## Inicio local

Usa Node.js 24 para ejecutar estos comandos.

```sh
export ASTRO_TELEMETRY_DISABLED=1
npm ci
npm run dev
```

Abre `http://localhost:4321/private-story/`. La clave pública de la demostración es `demo-private-story-2026`. En GitHub Pages el sitio comienza con una página neutra hasta que exista una autorización de publicación y un sobre cifrado de producción.

## Verificación

```sh
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium webkit
npm run test:e2e
```

[Alojamiento y caducidad](DEPLOYMENT.md) · [Cifrado y autoría](SECURITY.md) · [Arquitectura](ARCHITECTURE.md) · [Rendimiento](PERFORMANCE.md) · [Resultados de QA](QA-REPORT.md) · [MCP](MCP.md) · [Roles](AGENTS.md)
