# Agentes

La documentación de rol delimita los archivos que cada agente puede modificar. Toda modificación de la infraestructura aprobada requiere autorización del propietario. El orquestador asigna un responsable por archivo, resuelve interfaces y mantiene el registro de decisiones en [ARCHITECTURE.md](ARCHITECTURE.md).

Asigna en paralelo las tareas con archivos independientes y comparte con cada rol los contratos que necesita. Cuando el entorno no permita subagentes, ejecuta los roles como etapas. Usa datos ficticios, registra los comandos ejecutados y comunica cualquier verificación pendiente. El pull request requiere revisión humana antes de integrar cambios.

| Rol | Contrato |
| --- | --- |
| Orchestrator | [Integración y entrega](docs/agents/orchestrator.md) |
| Software Architect | [Arquitectura y contratos](docs/agents/software-architect.md) |
| DevOps Engineer | [CI, Pages y caducidad](docs/agents/devops-engineer.md) |
| UI/UX Designer | [Acceso e interfaz](docs/agents/ui-ux-designer.md) |
| WebGL Engineer | [Escena y animación](docs/agents/webgl-engineer.md) |
| Security Engineer | [Criptografía y autoría](docs/agents/security-engineer.md) |
| QA Engineer | [Pruebas y evidencia](docs/agents/qa-engineer.md) |
