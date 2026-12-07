# Tasks: Empresas, contactos y proyectos por áreas

**Input**: spec.md, plan.md, research.md, data-model.md, contracts/ y quickstart.md de este directorio.
**Tests**: Exigidas por criterios de seguridad, integridad, rendimiento y UX de la especificación. Escribir escenarios nuevos antes de implementar y comprobar fallo relevante; registrar por separado regresiones existentes.
**Organization**: Historias P1 antes de P2. Rutas relativas a raíz. Estado por tarea y evidencia de ejecución en validation.md. Las pruebas humanas se mantienen separadas del cierre técnico.

## Phase 1: Setup

- [x] T001 Registrar baseline de scripts, fixtures y migraciones en specs/002-empresas-contactos-proyectos/validation.md; revisar pruebas existentes de proyectos/clientes sin imprimir secretos ni modificar cuentas reales.
- [x] T002 Crear preflight de proyectos sin empresa/asignaciones sin contacto en packages/database/src/preflight-business.ts y guía en docs/operations.md; detectar entorno, devolver conteos y detener endurecimiento sin borrar ni inventar relaciones.

## Phase 2: Foundational

Bloquea las historias; conservar permisos actuales y evitar concesiones automáticas.

- [x] T003 Implementar catálogo global y user_global_permission en packages/database/src/schema/access.ts, packages/database/src/seed-reference.ts y packages/database/migrations/; PK(user_id,permission_id), perfil internal obligatorio, capacidades globales fuera de role_permission; ninguna concesión automática.
- [x] T004 Ampliar apps/api-ordenes/src/authorization/context.ts y policy.ts con permisos globales explícitos, conservando requirePermission de área; agregar pruebas negativas de combinación de roles y revocación en apps/api-ordenes/tests/integration/global-permissions.test.ts.
- [x] T005 Implementar GET/PUT global-permissions y catálogo en apps/api-ordenes/src/modules/users/routes.ts y service.ts, contratos en packages/contracts/src/access.ts y edición en apps/novatecx-dashboard/src/features/users/PermissionsPage.tsx; solo admin, MFA reciente, versión, auditoría y authorizationVersion.
- [x] T006 Preparar validación compartida, errores, idempotencia y guardado con versión en packages/contracts/src/common.ts y apps/api-ordenes/src/modules/business/mutations.ts; conservar límites pageSize 10/25/50/100, q<=100, JSON estricto y reautorización de repeticiones.

## Phase 3: US1 — Empresas (P1, primer incremento)

Objetivo: directorio de empresas completo. Prueba independiente: crear/buscar/editar/archivar/restaurar empresa sin proyectos ni contactos.

- [x] T007 [US1] Escribir contratos y carreras de RUT duplicado/versiones/archivo en apps/api-ordenes/tests/integration/companies.test.ts y apps/api-ordenes/tests/contract/companies.test.ts, incluidos permisos ausentes y errores sanitizados.
- [x] T008 [US1] Crear packages/database/src/schema/companies.ts y packages/contracts/src/companies.ts: name obligatorio 1..160; rut_normalized obligatorio único, 7..8 dígitos + dígito/K y verificador válido; address nullable <=300; phone nullable <=40; email nullable <=254 válido; version entero >0 inicial 1; archived_at nullable. Exportar en ambos index.ts y generar nueva migración en packages/database/migrations/.
- [x] T009 [US1] Implementar repositorio/servicio/rutas en apps/api-ordenes/src/modules/companies/repository.ts, service.ts y routes.ts; registrar en http/app.ts, aplicar alcance, búsqueda literal, paginación coherente, unicidad, edición optimista, archivo reversible, auditoría e idempotencia según contracts/api.md.
- [x] T010 [US1] Crear apps/novatecx-dashboard/src/features/companies/CompaniesPage.tsx y CompanyDetail.tsx con formularios, estados de carga/error, URL de filtros, retorno al listado, confirmación y marca existente; registrar rutas en app/router.tsx y acceso autorizado en components/navigation/AppShell.tsx.
- [x] T011 [US1] Verificar recorrido completo y preservación de filtros en tests/e2e/companies.spec.ts; incluir pantallas pequeñas, accesibilidad y conflicto de edición; adjuntar resultados reales en specs/002-empresas-contactos-proyectos/validation.md.

## Phase 4: US2 — Contactos de empresas (P1)

Objetivo: agenda externa sin cuentas automáticas. Prueba independiente: dos contactos por empresa y cero cuentas creadas.

- [x] T012 [US2] Escribir pruebas de empresa inmutable, creación sin cuenta, correo compartido y archivo concurrente en apps/api-ordenes/tests/integration/contacts.test.ts, con fixtures de empresa controlados.
- [x] T013 [US2] Crear packages/database/src/schema/contacts.ts y packages/contracts/src/contacts.ts: company_id obligatorio inmutable; name obligatorio 1..120; position/external_area nullable <=120; email nullable <=254 válido; phone nullable <=40; version entero >0 inicial 1; archived_at nullable; UNIQUE(id,company_id). Añadir migración/triggers en packages/database/migrations/ y exportaciones.
- [x] T014 [US2] Implementar apps/api-ordenes/src/modules/contacts/repository.ts, service.ts y routes.ts según contrato, sin creación de identidad; bloquear empresa en alta/archivo, alcance contextual por proyecto cuando exista relación, y coordinar archivo de contactos al archivar empresa en modules/companies/service.ts.
- [x] T015 [US2] Crear apps/novatecx-dashboard/src/features/contacts/ContactsPage.tsx y ContactDetail.tsx; integrar sección Contactos de CompanyDetail.tsx, rutas y navegación; ayuda exacta FR-001, Área de la empresa y separación de estado/acceso; verificar en tests/e2e/contacts.spec.ts.

## Phase 5: US3 — Proyectos por áreas (P1)

Objetivo: ficha común y apartados aislados. Prueba independiente: fixtures de dos áreas y comparación de cuatro identidades.

- [X] T016 [US3] Escribir pruebas de cruce de empresas/áreas, contacto común/exclusivo, última área y escritura concurrente en apps/api-ordenes/tests/integration/project-management.test.ts y contracts en apps/api-ordenes/tests/contract/project-management.test.ts.
- [X] T017 [US3] Extender packages/database/src/schema/projects.ts y packages/contracts/src/projects.ts: company_id obligatorio inmutable; name obligatorio 1..160; code nullable 1..60; description nullable <=4000; fechas date nullable, end>=start; version entero >0 inicial 1; estados planned/active/completed/archived; nombres/códigos normalizados únicos por empresa; apartado description nullable <=4000 y version. Crear project_contact con PK(project_id,contact_id) y FK compuestas del modelo; constraint trigger diferido exige al menos un área. Generar migraciones en packages/database/migrations/ tras T002.
- [X] T018 [US3] Implementar apps/api-ordenes/src/modules/projects/service.ts y extender repository.ts/routes.ts para ficha, transiciones, áreas y contactos según contracts/api.md; auditar, bloquear en orden, impedir eliminación de área con contenido y revocar asignaciones al archivar proyecto. Actualizar filtros contextuales de companies/contacts y rechazo de archivo de empresa con proyectos no archivados.
- [X] T019 [US3] Adaptar fixtures en apps/api-ordenes/tests/ y tests/e2e/ a empresas reales sintéticas y áreas válidas; probar migración de base vacía y desde esquema 001 sin borrar cuentas ni rellenar empresas ficticias fuera de pruebas; mantener DTO existentes compatibles.
- [X] T020 [US3] Ampliar apps/novatecx-dashboard/src/features/projects/AreaProject.tsx y crear ProjectManagement.tsx (ProjectDetailPage/ProjectForm); ficha común, apartados autorizados, selectores paginados de empresa/contactos y estados; verificar aislamiento y operaciones en tests/e2e/project-management.spec.ts.

## Phase 6: US5 — Experiencia móvil (P1)

Objetivo: consolidar tres módulos ya adaptables. Prueba independiente: mismos recorridos en cuatro anchos, con permisos contrastados.

- [X] T021 [US5] Consolidar acceso por Más y barra inferior en apps/novatecx-dashboard/src/components/navigation/AppShell.tsx y formularios/listados en features/companies/, features/contacts/ y features/projects/; controles >=44px, texto de campos >=16px, marca original, foco, safe area, teclado y retorno al contexto.
- [X] T022 [US5] Crear tests/e2e/business-mobile.spec.ts con 360/390/768/1440, axe, foco, errores, ausencia de scroll global y permisos; guardar capturas en specs/002-empresas-contactos-proyectos/evidence/mobile/ sin declarar Safari físico aprobado.
- [ ] T023 [US5] Preparar guion de comprensión y cronometraje SC-001/SC-006 en specs/002-empresas-contactos-proyectos/evidence/usability.md; registrar resultados solo cuando participen cinco personas, dejando explícitamente pendiente si no están disponibles. Guion preparado; ejecución con cinco participantes pendiente.

## Phase 7: US4 — Acceso cliente explícito (P2)

Objetivo: invitación opcional y asignación de proyectos sin exposición transversal. Prueba independiente: A publicado visible, B oculto y A inaccesible después de revocar.

- [X] T024 [US4] Escribir pruebas de invitación/vínculo/asignación, cuenta interna rechazada, aceptación versus archivo y descarga posterior a revocación en apps/api-ordenes/tests/integration/contact-client-access.test.ts.
- [X] T025 [US4] Añadir contact_client_link en packages/database/src/schema/contacts.ts y company_id/version de client_project en schema/publications.ts: contact_id PK, client_user_id UNIQUE, client_kind fijo client, FK compuestas de empresa del modelo, version entero >0 inicial 1. Generar migración en packages/database/migrations/ con preflight T002 y adaptar fixtures de cliente.
- [X] T026 [US4] Extraer núcleo transaccional de provisión en apps/api-ordenes/src/modules/users/service.ts e integrar apps/api-ordenes/src/modules/contacts/client-access.ts, routes.ts y auth/invitations.ts; cuenta/vínculo/asignaciones/outbox atómicos, MFA reciente, permisos explícitos y aceptación revalidada. Completar revocación de invitaciones/outbox/asignaciones en archivo de contacto/empresa.
- [X] T027 [US4] Unificar predicado de cliente en apps/api-ordenes/src/modules/client-projects/repository.ts y download.ts: cuenta/asignación/empresa/contacto activos y proyecto no archivado, aplicado a total/lista/progreso/descarga; preservar DTO público y probar reintentos con permiso revocado.
- [X] T028 [US4] Integrar invitación/vínculo/asignación en apps/novatecx-dashboard/src/features/contacts/ContactDetail.tsx y contratos en packages/contracts/src/contacts.ts; vinculación de cuenta existente solo admin, permisos visibles diferenciados y ningún token expuesto. Probar aceptación vía Mailpit y revocación en tests/e2e/contact-client-access.spec.ts.

## Phase 8: Validación transversal

- [X] T029 Crear prueba de carga aislada en tests/e2e/business-load.spec.ts y fixtures en tests/fixtures/business-load.ts para SC-002; medir tiempo visible 20 usuarios/5 min con 10k/30k/20k, Redis disponible/no disponible, índices y planes; evidencia en specs/002-empresas-contactos-proyectos/evidence/performance/ y exclusión del E2E normal.
- [X] T030 Extender infra/scripts/restore-test.ts para nuevas FK/triggers/índices y grants; verificar restauración aislada y persistencia Docker, documentar límites y resultados en specs/002-empresas-contactos-proyectos/evidence/restore/.
- [X] T031 Ejecutar quickstart.md (tipos, lint, unitarias, integración, E2E, build), revisar trazabilidad FR-001..018/SC-001..006 y registrar resultados reales en specs/002-empresas-contactos-proyectos/validation.md; actualizar README.md sin cerrar T052 ni pruebas humanas pendientes.

## Dependencies & Execution Order

T001 -> T002 -> T003 -> T004 -> T005 -> T006 -> US1 -> US2 -> US3 -> US5 -> US4 -> validación transversal.

Dentro de historias: pruebas nuevas primero, esquema/contrato, servicio, rutas/UI y validación. Pruebas independientes usan fixtures de dependencias, no requieren ejecución manual de historias anteriores. Completar US1 antes de demostrar el primer incremento. Archivo se amplía al incorporarse nuevas entidades; no exponer funciones de archivo incompletas con datos relacionados.

## Parallel Opportunities

Se elige ejecución secuencial por dependencias y archivos compartidos; no hay tareas marcadas [P]. Posibles divisiones futuras, una vez fijado cada contrato: US1 pruebas de interfaz y revisión de servicios; US2 formulario y revisión de integridad; US3 interfaz y pruebas negativas; US5 inspección de capturas y axe; US4 interfaz y revisión del predicado cliente. No ejecutar en paralelo tareas que editen los mismos archivos o dependan de migraciones aún no aplicadas. Esto no solicita agentes adicionales.

## Implementation Strategy

MVP: T001..T011, Empresas. Después incorporar Contactos y Proyectos conservando regresiones. No cerrar una historia por compilar: contrastar su prueba independiente. T023 depende de participantes; T052 de Safari físico sigue aplazada y fuera de este listado. No se despliega Railway durante este plan.

## Trazabilidad

FR-001/003: T012..T015; FR-002: T007..T011; FR-004..007: T016..T020; FR-008..010: T003..T005 y T016/T024/T027; FR-011: T006/T009/T014/T018/T029; FR-012: T009/T014/T018/T026; FR-013..015: T024..T028; FR-016: T006 y pruebas de carreras; FR-017/018: T010/T015/T020..T022/T029. SC-001/006: T023; SC-002: T029; SC-003/004: integración y T031; SC-005: T022 y pendiente físico separado.


