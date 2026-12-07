# Implementation Plan: Empresas, contactos y proyectos por áreas

**Branch**: Sin rama Git creada; directorio 002-empresas-contactos-proyectos | **Date**: 2026-12-04 | **Spec**: [spec.md](spec.md)

## Summary

Ampliar el monorepo existente con directorio de empresas/contactos, gestión de proyectos y acceso cliente explícito. Mantener los contratos de lectura existentes donde sea posible, ampliando DTO sin exponer datos internos. Implementar por historias y probar invariantes antes de habilitar cada flujo.

## Technical Context

**Language/Version**: TypeScript del repositorio, Node 24.23.0 y pnpm 11.25.0; conservar lockfile.
**Primary Dependencies**: Hono, Drizzle, Better Auth, React, React Hook Form, TanStack Query/Axios, shadcn/Tailwind y Zustand existentes. Sin actualización de dependencias prevista.
**Storage**: PostgreSQL 17; Redis prescindible. No añadir caché de directorios antes de medir; consultas indexadas son el primer camino. Archivos existentes siguen privados.
**Testing**: Vitest unitario/integración/contratos, Playwright y axe; datos sintéticos en base de pruebas y carga aislada.
**Target Platform**: Docker Linux y web adaptable; desarrollo local Windows. Railway no forma parte de esta ejecución.
**Project Type**: Aplicación web con API y worker de correo existentes.
**Performance Goals**: SC-002: p95 visible <2 s, 20 usuarios/5 min, 10k empresas/30k contactos/20k proyectos; verificar también sin Redis.
**Constraints**: Denegación por defecto, MFA existente, transacciones auditadas, sin migración histórica, sin modificación del legado; no certificar Safari físico mediante emulación.
**Scale/Scope**: Cinco historias; empresas, contactos, proyectos y asignaciones cliente. Editor de avances y almacenamiento de archivos de producción quedan fuera.

## Constitution Check

| Principio | Antes del diseño | Después del diseño |
|---|---|---|
| Seguridad y aislamiento | Obligatorio | Alcances separados, permisos globales explícitos, consultas y descargas filtradas; pruebas negativas programadas |
| Experiencia móvil | Obligatorio | 360/390/768/1440, controles 44px, navegación inferior/Más, contexto conservado |
| Integridad | Obligatorio | FK compuestas, unicidad, versiones, archivo y revocación transaccional; recuperación por respaldos |
| Rendimiento/fallos | Obligatorio | Paginación y selectores acotados, índices medidos, Redis opcional |
| SDD | Obligatorio | Especificación, investigación, modelo, contratos y tareas antes de código |

Resultado de revisión documental: sin excepciones constitucionales. No equivale a validación del software. T052/Safari físico sigue pendiente por decisión del usuario.

## Project Structure

### Documentation (this feature)

- spec.md: alcance y aceptación.
- research.md: decisiones y evidencia local.
- data-model.md: entidades, restricciones, concurrencia y migración.
- contracts/api.md: operaciones, DTO y errores.
- contracts/ui.md: navegación y comportamiento visual.
- quickstart.md: validación local tras implementación.
- tasks.md: ejecución trazable por historias.

### Source Code (repository root)

- packages/database/src/schema/{companies,contacts,projects,access,publications}.ts
- packages/database/migrations/: migraciones versionadas, según drizzle.config.ts existente.
- packages/contracts/src/{companies,contacts,projects,access,common}.ts
- apps/api-ordenes/src/modules/{companies,contacts,projects,client-projects,users}/
- apps/api-ordenes/src/authorization/{policy,context}.ts y auth/invitations.ts
- apps/novatecx-dashboard/src/features/{companies,contacts,projects,users}/
- apps/novatecx-dashboard/src/components/{navigation,data-list,forms,brand}/
- apps/api-ordenes/tests/{unit,integration,contract}/ y tests/e2e/

**Structure Decision**: Extender repositorios/servicios/rutas y contratos compartidos existentes. No crear otro backend ni sustituir autenticación. Introducir servicios transaccionales reutilizables; no invocar un endpoint HTTP desde otro para simular atomicidad.

## Secuencia de entrega

1. Base: contratos y permisos globales explícitos, esquema y protección de migraciones.
2. US1: empresas completa; primer incremento demostrable.
3. US2: contactos completa, inicialmente sin invitación.
4. US3: ficha de proyectos y áreas; adaptar fixtures y lecturas existentes.
5. US5: consolidación móvil de los tres módulos; cada historia previa ya debe ser adaptable.
6. US4: vinculación/invitaciones y asignaciones cliente atómicas.
7. Regresión, carga, respaldo/restauración y revisión de comprensión.

## Complexity Tracking

Sin excepción. La nueva asignación global por usuario evita interpretar permisos de un área como privilegios sobre todo el directorio. Las relaciones compuestas evitan depender solo de validaciones de pantalla.
