# Tasks: Identidad, acceso y navegación adaptable

**Fecha**: 2026-12-03
**Input**: [spec.md](spec.md), [plan.md](plan.md), [research.md](research.md), [data-model.md](data-model.md), [contratos](contracts/api.md) y [quickstart.md](quickstart.md).
**Estado**: implementación parcial. MFA, Usuarios/Perfil y shell móvil implementados localmente. Las casillas abiertas conservan verificaciones pendientes; no representa entrega productiva completa. Ver validation.md.
**Tests**: requeridos por escenarios/criterios de la especificación. Escribir pruebas de comportamiento antes de su implementación y constatar fallo significativo; no aceptar fallos por imports rotos como evidencia.
**Organization**: cinco historias P1; orden según dependencias, no prioridad de negocio distinta.

## Format y rutas

`- [ ] Tnnn [P opcional] [USn para historia] acción y ruta`.
Rutas relativas a la raíz del proyecto. [P] indica independencia entre las tareas señaladas una vez completados sus prerrequisitos; no autoriza por sí solo agentes paralelos.
Cada casilla requiere código, comprobación indicada y evidencia. Los paths son destinos previstos, no archivos ya existentes.

## Phase 1: Setup

Preparar herramientas y estructura reproducible. Cierre: instalación, tipos y arranque mínimo reproducibles; todavía sin funciones de negocio.

- [X] T001 Fijar Node 24 LTS, pnpm y versiones compatibles; crear monorepo en `package.json`, `pnpm-workspace.yaml`, `.node-version` y `pnpm-lock.yaml`, con apps api-ordenes/novatecx-dashboard y packages contracts/database. Verificar runtime local; no instalar herramientas globales sin necesidad.
- [X] T002 Crear configuración TypeScript estricta, lint y scripts de calidad en `tsconfig.base.json`, `eslint.config.js` y manifests de cada workspace; no usar scripts vacíos que simulen éxito.
- [X] T003 Crear servicios locales PostgreSQL 17, Redis y Mailpit con healthchecks y volúmenes en `infra/compose.yaml`; comprobar Docker disponible y documentar bloqueo real si no lo está.
- [X] T004 Crear `.env.example` y validación de configuración en `apps/api-ordenes/src/config/env.ts`; separar secretos backend, origen público y credenciales DB runtime/migración; no generar secretos reales en documentación.
- [X] T005 Configurar Vitest/PostgreSQL de pruebas y Playwright en `vitest.config.ts`, `playwright.config.ts` y `tests/helpers/database.ts`; proteger reset de datos mediante entorno y base de pruebas explícitos.

## Phase 2: Foundational

Requisito previo a historias: completar T001–T014. Las pruebas de la especificación justifican las tareas de seguridad e integración.

- [X] T006 Realizar spike reproducible de Better Auth/Hono/Drizzle y MFA en `apps/api-ordenes/tests/integration/auth-spike.test.ts`; verificar API soportada de invitación, creación pendiente, consumo concurrente, fallo parcial y reanudación sin doble cuenta. Registrar versión y resultado en `specs/001-identidad-acceso/research.md`; no continuar si no se preserva activación atómica.
- [X] T007 Generar esquema auth con CLI/runtime fijados en `packages/database/src/schema/auth.ts`; conservar tablas user/account/session/verification/twoFactor e índices usuario/expiración; configurar adaptador con transaction:true y migraciones revisadas en `packages/database/migrations/`.
- [X] T008 Crear perfil, áreas, roles, pertenencias y permisos en `packages/database/src/schema/access.ts`: kind internal/client, status pending/active/inactive, global_role admin/none; «1:1 auth user; cliente no admin; nombre/email canónicos en auth user, no duplicarlos»; «único usuario+área; FK compuesta a area_role; usuario interno, validado en transacción»; code único y roles project_manager/supervisor/technician/accounting/hr; permiso «único módulo+acción». Incluir version y authorization_version.
- [X] T009 Crear infraestructura de seguridad en `packages/database/src/schema/security.ts`: audit_event con actor nullable y permisos append-only, security_counter único por ventana, bootstrap_guard singleton e idempotency_request «único actor+key; retención 24 h; sin tokens en respuesta persistida». Añadir índices de auditoría y expiración en migración.
- [X] T010 Crear cliente pg/Drizzle, migrador con bloqueo y seeds de referencia en `packages/database/src/client.ts`, `packages/database/src/migrate.ts` y `packages/database/src/seed-reference.ts`; pool API 10/worker 2, consulta 5 s, timestamptz UTC, UUID de negocio y FK auth del mismo tipo. Seeds sin cuentas ni privilegios de módulos futuros; email trim/lowercase sin modificar alias, unicidad case-insensitive, FK RESTRICT para historial.
- [X] T011 Crear DTO estrictos, errores y paginación en `packages/contracts/src/common.ts` y `packages/contracts/src/access.ts`; rechazar campos extra sensibles, version entero, nombre 1–120, q máximo 100, page>=1, pageSize 10/25/50/100 por defecto 25, sort name/createdAt y asc/desc.
- [X] T012 Crear API Hono Node, request ID, origen/CSRF, límites de tamaño, errores sanitizados y logs sin secretos en `apps/api-ordenes/src/http/app.ts` y `apps/api-ordenes/src/observability/logger.ts`; escuchar 0.0.0.0/PORT, liveness y readiness DB, no-store protegido, 401/403/404/409/429/503 según contrato.
- [X] T013 Crear resolución de contexto y política deny-by-default en `apps/api-ordenes/src/authorization/context.ts` y `policy.ts`; consultar cuenta activa/permisos en DB primaria por petición, validar X-Area-Id, no sumar roles de otras áreas, bypass admin solo para alcance y permisos, nunca invariantes/MFA.
- [X] T014 Crear base React/Vite/Router, QueryClient, Axios y tokens shadcn/Tailwind en `apps/novatecx-dashboard/src/app/providers.tsx`, `router.tsx`, `lib/api.ts` y `styles.css`; proxy /api y errores recuperables. Formularios y primeras pantallas ya deben ser adaptables, sin esperar a US5.

## Phase 3: US1 — Acceso seguro (P1)

Prueba independiente: cuentas/invitaciones creadas por fixtures, sin depender del módulo administrativo. Cierre: login, aceptación, recuperación, cierre y MFA pasan, sin bypass de rutas nativas.

- [X] T015 [P] [US1] Completar pruebas de contrato y denegación en `apps/api-ordenes/tests/contract/auth.test.ts`: registro cerrado, cookies, expiración, cuenta inactive/pending, reset, revocación y rutas Admin bloqueadas. Registrar fallos observados antes de corregir y distinguir regresión de implementación existente; no afirmar test-first retrospectivo (ajuste de trazabilidad documentado en validation.md).
- [X] T016 [P] [US1] Escribir pruebas de consumo duplicado, expiración, lease y fallo parcial en `apps/api-ordenes/tests/integration/invitation.test.ts`; fixtures directas permiten probar aceptación sin interfaz administrativa.
- [X] T017 [US1] Crear invitation y mail_outbox en `packages/database/src/schema/invitations.ts`: «hash único; una invitación vigente por usuario; token solo en correo/enlace», estados pending/consumed/revoked/expired (consuming eliminado por el spike transaccional T006); outbox pending/processing/sent/failed, payload cifrado y borrado tras entrega/expiración, máximo 5 intentos. Incorporar lease e índices state/next_attempt_at.
- [X] T018 [US1] Configurar Better Auth en `apps/api-ordenes/src/auth/config.ts` y `routes.ts`: disableSignUp, cookieCache false, sin secondaryStorage, cookies HttpOnly/Secure/SameSite=Lax, password 12–128, reset 30 min con revocación, sesiones 8 h renovables cada hora y límite absoluto 24 h. Allowlist explícita de rutas nativas; sin Admin HTTP público.
- [X] T019 [US1] Implementar invitación de 24 h, token 256 bits/hash SHA-256 y aceptación idempotente en `apps/api-ordenes/src/auth/invitations.ts`; aplicar resultado T006, estado pending hasta commit final, nunca escribir hashes de password manualmente ni activar mediante reset.
- [X] T020 [US1] Implementar SMTP/outbox y recuperación en `apps/api-ordenes/src/mail/worker.ts`, `transport.ts` y `templates.ts`; leases, backoff, 5 intentos, cifrado autenticado de payload y borrado posterior; ningún envío durante transacción. Retener estado failed para reintento, aceptar posible correo repetido sin duplicar identidad.
- [X] T021 [US1] Implementar límites atómicos persistidos en `apps/api-ordenes/src/auth/rate-limit.ts`: login 5 fallos/15 min IP+correo y 50/15 min IP; reset 3/h correo y 20/h IP; invitación 20/h admin. Aplicar a HTTP y wrappers server; HMAC correo, IP confiable de proxy, limpieza y 429/Retry-After. Aceptación pública limitada a 10 intentos/15 min por IP y hash de token; sin bypass si DB falla.
- [X] T022 [US1] Implementar MFA TOTP, recuperación de códigos y reautenticación en `apps/api-ordenes/src/auth/mfa-policy.ts`; exigir MFA para administradores en sesión actual, frescura 15 min para gestión; impedir bypass mediante API nativa, cambio de rol o deshabilitar MFA. QR local y sin trusted-device inicialmente.
- [X] T023 [US1] Crear login, recuperación, aceptación y MFA en `apps/novatecx-dashboard/src/features/auth/`; cliente oficial de Better Auth, RHF, mensajes genéricos, estados pendientes y limpieza de secretos; no tokens en localStorage.
- [X] T024 [US1] Ejecutar pruebas y E2E de acceso en `tests/e2e/auth.spec.ts`; comprobar reutilización de cookie revocada, reset concurrente, invitación consumida dos veces, límites y MFA. Registrar evidencia en `specs/001-identidad-acceso/validation.md` sin marcar historias posteriores completas.

## Phase 4: US2 — Usuarios y accesos (P1)

Prueba independiente: usar administrador fixture autenticado y MFA verificado. Cierre: invitar/editar/desactivar, permisos, perfil y bootstrap seguros; tres invitaciones <2 min excluyendo correo.

- [X] T025 [P] [US2] Escribir tests de endpoints administrativos, mass assignment y auditoría en `apps/api-ordenes/tests/contract/users.test.ts`; todos los endpoints de usuarios, catálogo, permisos y audit-events del contrato deben tener aceptación/denegación.
- [X] T026 [P] [US2] Escribir pruebas de dos degradaciones/desactivaciones admin concurrentes, conflictos version e idempotencia en `apps/api-ordenes/tests/integration/access-concurrency.test.ts`; incluir cambios de permiso de rol compartido y sesiones abiertas.
- [X] T027 [US2] Implementar bootstrap privado en `apps/api-ordenes/src/auth/bootstrap.ts`: bloqueo singleton, sin contraseña predeterminada, invitación por outbox, rechazar si existe admin activo y recuperar pending fallido sin duplicar; crear script admin:bootstrap.
- [X] T028 [US2] Implementar creación/reenvío de invitación en `apps/api-ordenes/src/modules/users/invitations.ts`; email único, validación kind/roles/áreas, pending+invitación+outbox atómicos tras provisioning seguro, Idempotency-Key scoped admin, mismo cuerpo mismo resultado/diferente 409; reenvío revoca anterior.
- [X] T029 [US2] Implementar mutaciones de accesos/estado/revocación en `apps/api-ordenes/src/modules/users/access-service.ts`; no activar pending, cliente sin memberships/admin, roles compatibles con área, bloqueo último admin en todos los caminos, version optimista, auditoría y authorization_version transaccionales; cambios de rol afectan versiones de todos sus usuarios.
- [X] T030 [US2] Implementar listado/detalle y rutas admin en `apps/api-ordenes/src/modules/users/repository.ts`, `routes.ts` y `modules/audit/routes.ts`; EXISTS evita duplicados, snapshot compartido COUNT/página, índices GIN pg_trgm nombre/email y orden+id, página vacía según contrato; endpoints catálogo/permisos/auditoría solo admin. Código consolidado en modules/users/service.ts y routes.ts.
- [X] T031 [US2] Implementar GET/PATCH /me y GET /areas en `apps/api-ordenes/src/modules/profile/routes.ts`; nombre 1–120, correo consulta, no elevación por campos extra; cliente recibe áreas vacías y sesión MFA pendiente DTO limitado.
- [X] T032 [US2] Crear listado, detalle, invitaciones, edición de roles/permisos, sesiones y confirmación de desactivación en `apps/novatecx-dashboard/src/features/users/`; versión esperada, conflicto visible, doble envío protegido e invitación con estado de entrega.
- [X] T033 [US2] Crear Perfil y controles de seguridad propios en `apps/novatecx-dashboard/src/features/profile/`; nombre editable, áreas/roles solo consulta, password/sesiones mediante rutas soportadas; sin acceso a datos ajenos.
- [X] T034 [US2] Ejecutar regresión US1 y E2E administración/perfil en `tests/e2e/users.spec.ts`; medir tres invitaciones, revisar auditoría sanitizada y probar no autoescalado; anexar resultados a `specs/001-identidad-acceso/validation.md`.

## Phase 5: US3 — Apartados por área (P1)

Prueba independiente: fixtures de proyecto Redes/Eléctrica y usuario multiárea. Cierre: solo alcance autorizado en listado, detalle y conteos; no CRUD completo de proyectos.

- [x] T035 [US3] Escribir pruebas de alcance de área y cabeceras/IDs manipulados en `apps/api-ordenes/tests/integration/project-scope.test.ts`; incluir Contabilidad/RRHH sin permisos implícitos, admin global y revocación en siguiente petición.
- [x] T036 [US3] Crear project y project_area en `packages/database/src/schema/projects.ts`: «único proyecto+área; FK proyecto/área», índices area/project y datos generales mínimos; area_record exclusivamente fixture en `tests/helpers/project-fixtures.ts`, no tabla genérica productiva.
- [x] T037 [US3] Implementar consultas con contexto obligatorio y GET /projects y apartado en `apps/api-ordenes/src/modules/projects/repository.ts` y `routes.ts`; projects.read + pertenencia, filtros SQL incluidos en conteos, 404 fuera de alcance y DTO limitado.
- [x] T038 [US3] Crear selector de área y lectura mínima de apartado en `apps/novatecx-dashboard/src/features/projects/AreaProject.tsx`; solo áreas verificadas, sin suma de privilegios ni editor; cancelar contexto anterior al cambiar.
- [x] T039 [US3] Ejecutar prueba de aislamiento multiárea en `tests/e2e/project-scope.spec.ts`; incluir archivos/conteos mediante recursos de prueba protegidos y confirmar que el fixture no se expone en producción; registrar evidencia en `specs/001-identidad-acceso/validation.md`.

## Phase 6: US4 — Consulta de clientes (P1)

Prueba independiente: dos clientes, misma empresa conceptual, proyectos distintos con publicaciones y documentos fixture. Cierre: read-only, solo asignaciones/publicaciones vigentes.

- [x] T040 [US4] Escribir tests de acceso horizontal, publicación retirada, URL anterior y rechazo de mutaciones en `apps/api-ordenes/tests/integration/client-scope.test.ts`; comprobar que ni DTO ni conteos contienen notas/costos/personal privado.
- [x] T041 [US4] Crear client_project, client_publication y publication_document en `packages/database/src/schema/publications.ts`: «único cliente+proyecto; solo usuarios kind=client», «FK compuesta garantiza que apartado pertenezca a proyecto; progreso 0–100; lectura solo published», project_area_id nullable, estados draft/published/withdrawn y objeto privado sin URL permanente; índices de asignación y publicación.
- [x] T042 [US4] Implementar DTO separado y rutas read-only en `apps/api-ordenes/src/modules/client-projects/routes.ts` y `repository.ts`; asignación vigente+published en cada consulta, sin heredar acceso por empresa, sin editor ni cálculo de avance.
- [x] T043 [US4] Implementar descarga autorizada por stream en `apps/api-ordenes/src/modules/client-projects/download.ts`; backend de fixture privado local en tests, no ruta static pública, nombre saneado y revalidación DB por solicitud; adapter productivo sin configurar debe rechazar, nunca caer a URL pública.
- [x] T044 [US4] Crear vistas mínimas de proyectos/avances publicados y vacío en `apps/novatecx-dashboard/src/features/client-projects/`; sin navegación administrativa, apartado privado ni totales internos.
- [x] T045 [US4] Ejecutar E2E de clientes en `tests/e2e/client-projects.spec.ts`; revocar asignación/publicación con sesión abierta y repetir descarga; anexar evidencia a `specs/001-identidad-acceso/validation.md`.

## Phase 7: US5 — Experiencia móvil y listados (P1)

Prueba independiente: datos sintéticos y módulos entregados, viewports 360/390/768/1440. Cierre: navegación, teclado y listados adaptables sin perder contexto.

- [x] T046 [P] [US5] Escribir E2E de viewport, teclado, safe area y foco en `tests/e2e/responsive.spec.ts`; validar navegación inferior, Más y accesos por permiso, sin overflow global.
- [x] T047 [P] [US5] Escribir pruebas de volver de detalle, página desaparecida, debounce y respuesta tardía tras cambio de cuenta/área en `tests/e2e/list-context.spec.ts`; garantizar cero exposición de caché cruzada.
- [X] T048 [US5] Completar AppShell/BottomNavigation/Sidebar y Más en `apps/novatecx-dashboard/src/components/navigation/`; móvil <768, 3–5 accesos autorizados, controles >=44 px, reserva safe-area y teclado, sin links activos a módulos inexistentes.
- [x] T049 [US5] Implementar patrón de listas y filtros URL en `apps/novatecx-dashboard/src/components/data-list/` y `features/users/use-user-list.ts`; tarjetas móvil/tabla escritorio, debounce 300 ms, cancelación, orden estable, conservar página/filtros/scroll y ajustar página vacía.
- [x] T050 [US5] Completar aislamiento QueryClient y preferencias Zustand en `apps/novatecx-dashboard/src/lib/query-context.ts` y `stores/preferences.ts`; keys usuario/área/authorizationVersion/parámetros, keepPreviousData solo mismo contexto, retry lectura máximo 2 transitorios, sin reintento automático de mutación no idempotente.
- [x] T051 [US5] Completar estados, errores accesibles y diálogos en `apps/novatecx-dashboard/src/components/feedback/` y `components/forms/`; mantener datos no sensibles, foco de retorno, confirmaciones claras y no confundir fallo de red con 401.
- [X] T052 [US5] Ejecutar E2E/axe y revisión manual de teclado/teclado virtual en `tests/e2e/accessibility.spec.ts`; adjuntar capturas y limitaciones de dispositivo real en `specs/001-identidad-acceso/validation.md`; medir SC-003 y no presentar axe como validación manual. E2E/WebKit y revisión física Safari/iPhone aprobadas sin incidencias reportadas; VoiceOver queda como limitación no certificada.

## Phase 8: Polish y validación transversal

Depende de todas las historias. No publicar en Railway como efecto de estas tareas locales.

- [X] T053 Preparar Redis opcional y pruebas de caída de dependencias en `apps/api-ordenes/src/cache/client.ts` y `tests/integration/dependency-failure.test.ts`; timeout 100 ms, circuito abierto acotado, sin caché de auth/usuarios/publicaciones; readiness depende DB, no Redis; reinicio conserva sesiones/límites.
- [X] T054 Crear imágenes multietapa, proxy y configuración Railway revisable en `apps/api-ordenes/Dockerfile`, `apps/novatecx-dashboard/Dockerfile`, `infra/proxy.conf` y `infra/railway/`; misma imagen worker, sin root runtime, build raíz monorepo, API privada y migración única pre-deploy 300 s. Probar cookies/origen/IP tras proxy local.
- [X] T055 Crear CI en `.github/workflows/ci.yml`: lockfile, lint, tipos, DB real/integración, contrato, build y E2E, sin secretos producción; no activar despliegue remoto en este paso.
- [X] T056 Crear fixtures de 10.000 usuarios y prueba de carga en `tests/load/users.js` y medición UI en `tests/e2e/list-performance.spec.ts`; 20 concurrentes/5 min y 10 Mbps/100 ms, medir p95 visible <2 s, optimizar consultas si falla y registrar resultados reales.
- [X] T057 Crear prueba de backup/restauración y runbook en `infra/scripts/restore-test.ps1` y `docs/operations.md`; restaurar solo en DB aislada, verificar migraciones y datos, no destruir bases existentes; documentar SMTP/dominio/recursos necesarios antes de staging.
- [X] T058 Ejecutar `quickstart.md`, revisar cobertura FR-001–012/SC-001–007 y actualizar `README.md`, `specs/001-identidad-acceso/quickstart.md` y `validation.md` con comandos reales, evidencia, riesgos y fallos pendientes; no marcar entrega completa si falla aislamiento, integridad o MFA.

## Dependencies & Execution Order

```text
Setup T001–005 → Base T006–014 → US1 T015–024 → US2 T025–034
                                      └────→ US3 T035–039 → US4 T040–045
US1 + US2 + US3 + US4 → integración US5 T046–052 → cierre T053–058
```

Las historias de alcance usan fixtures independientes de la interfaz administrativa:
US3 requiere US1 y base de permisos, pero no US2. US4 requiere los modelos mínimos US3,
no su pantalla. US5 puede preparar componentes tras T014; su validación final necesita
las pantallas entregadas. Ninguna historia se considera segura sin la base de autorización.

Dentro de cada fase, ejecutar en orden salvo pares [P]. Modelos y migraciones preceden
servicios; contratos/pruebas preceden endpoints. El spike T006 es puerta de salida:
si la biblioteca no garantiza el diseño, actualizar plan/research antes de continuar.
T010 proporciona fixtures seguros para el MVP US1; admin:bootstrap real se entrega en US2.

## Parallel Examples

- US1: T015 y T016, tests en archivos separados después de T014.
- US2: T025 y T026 después de US1; implementación secuencial por invariantes compartidos.
- US3: después de T037 puede redactarse la vista T038 mientras se prepara el archivo E2E T039;
  ejecutar y cerrar T039 solo cuando T038 esté terminado.
- US4: después de T042, trabajo en descarga T043 y vista T044 puede separarse sin modificar
  contratos compartidos; validación final T045 depende de ambos.
- US5: T046 y T047 tras disponer de contratos y base; ejecución final depende de T048–051.
Estos ejemplos son posibilidades de planificación, no una orden de delegar.

## Implementation Strategy

Primer incremento demostrable: Setup + base + US1, con cuenta sintética, login, invitación,
recuperación y MFA funcionando en móvil. No es el dashboard final ni habilita datos reales.
Segundo incremento: Usuarios y accesos/Perfil (US2). Después probar apartados y clientes
con fixtures (US3/US4), consolidar experiencia móvil (US5) y ejecutar validación transversal.
No postergar responsive hasta el final: T014 y cada formulario lo incorporan desde su creación.
Cambios de alcance o APIs descubiertos por T006 se documentan antes de implementar dependientes.

## Trazabilidad y criterios de cierre

| Requisito | Tareas principales | Evidencia |
|---|---|---|
| FR-001 | T015–024 | Invitación/reset único, sesiones y límites |
| FR-002 | T025–030,T032,T034 | Administración unificada |
| FR-003/004 | T008,T013,T029,T035–039 | Roles por área, admin y denegación |
| FR-005 | T035–039 | Lectura, IDs, conteos y recursos fuera de alcance |
| FR-006 | T040–045 | Solo cliente asignado y publicación vigente |
| FR-007 | T018,T024,T026,T029,T045 | Siguiente solicitud tras revocación |
| FR-008 | T009,T025,T029,T034 | Auditoría atómica sin secretos |
| FR-009 | T014,T023,T032,T046–052 | Cuatro tamaños, formularios/errores |
| FR-010 | T011,T030,T047,T049,T056 | Filtros/páginas y rendimiento |
| FR-011 | T031,T033,T034 | Perfil sin escalado |
| FR-012 | T026,T027,T034 | Bootstrap y último admin |
| SC-001/002 | T024,T026,T035,T039,T040,T045,T047 | Seguridad/aislamiento |
| SC-003 | T046,T048,T052 | Responsive y accesibilidad |
| SC-004 | T056 | p95 visible con carga/red definidas |
| SC-005 | T034 | Tres invitaciones cronometradas |
| SC-006/007 | T025–027,T031,T034 | Auditoría/perfil/bootstrap |

No se solicitan credenciales Railway para ejecutar tareas locales. La falta de Docker/runtime
se resuelve al inicio y se informa si bloquea pruebas; nunca se sustituye evidencia real por mocks.
Configuración de staging será reviewable en T054; su despliegue real no forma parte de esta lista.


