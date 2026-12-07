# Modelo de datos — identidad y acceso

Diseño lógico; identidad/acceso, proyectos mínimos y publicaciones para consulta cliente migrados localmente. Fechas timestamptz UTC, IDs de negocio UUID,
importes futuros decimal (no float). IDs de usuario compatibles con el esquema generado de
Better Auth: FK del mismo tipo, sin asumir UUID si el adaptador genera text.

## Entidades

| Entidad | Campos principales | Restricciones / relaciones |
|---|---|---|
| Auth user/account/session/verification/twoFactor | Esquema generado por versión fijada de Better Auth | No reconstruir esquema de biblioteca a mano; sesiones indexadas por usuario y expiración |
| user_profile | user_id, kind internal/client, status pending/active/inactive, global_role admin/none, authorization_version, version, timestamps | 1:1 auth user; cliente no admin; nombre/email canónicos en auth user, no duplicarlos |
| area | id, code, name, active | code único; cinco áreas iniciales |
| role | id, code, scope operational/department, version | códigos únicos: project_manager, supervisor, technician, accounting, hr |
| area_role | area_id, role_id | PK compuesta; permite cargos operativos en tres áreas y perfiles propios en Contabilidad/RRHH |
| membership | user_id, area_id, role_id, active | único usuario+área; FK compuesta a area_role; usuario interno, validado en transacción |
| permission | id, module, action | único módulo+acción, catálogo explícito |
| role_permission | role_id, permission_id | PK compuesta; ausencia deniega; bootstrap no concede permisos de módulos futuros |
| invitation | id, user_id, token_hash, expires_at, state, consumed_at | hash único; una invitación vigente por usuario; token solo en correo/enlace; aceptación transaccional con bloqueo de fila |
| audit_event | id, actor_id nullable, action, target_type/id, outcome, safe_changes, request_id, occurred_at | append-only para rol runtime; nunca password, token o contenido privado completo |
| mail_outbox | id, invitation_id nullable, kind, recipient, encrypted_payload, state, attempts, next_attempt_at, lease_until | payload cifrado porque puede contener enlace secreto; borrar payload tras entrega/expiración |
| security_counter | key_hash, window_start, count, expires_at | unicidad por ventana; incremento atómico, limpieza programada |
| bootstrap_guard | singleton_id | fila única para serializar bootstrap y protección último admin |
| idempotency_request | actor_id, key, request_hash, state, lease_until, response_safe, expires_at | único actor+key; retención 24 h; sin tokens en respuesta persistida |

Email normalizado (trim/lowercase, sin transformar alias + ni puntos); índice único case-insensitive
sobre el email canónico. No permitir cambios directos por campos extra de auth. Autorización de
campos adicionalmente restringida en wrappers, no solo DTO de interfaz.

## Referencias mínimas de proyecto para probar aislamiento

| Entidad | Campos | Restricciones |
|---|---|---|
| project | id, name, status, timestamps | Datos generales limitados; sin gestión completa todavía |
| project_area | id, project_id, area_id | único proyecto+área; FK proyecto/área |
| area_record (fixture/test) | id, project_id, area_id, content | FK compuesta a project_area(project_id,area_id); solo esquema de pruebas, sin módulo genérico en producción |
| client_project | client_user_id, client_kind='client', project_id, active | PK cliente+proyecto; CHECK client_kind + FK compuesta a perfil(user_id,kind) garantizan solo clientes, incluso al cambiar kind |
| client_publication | id, project_id, project_area_id nullable, area_label nullable, title, summary, progress_percent, state, published_at, version | FK compuesta garantiza que apartado pertenezca a proyecto; progreso 0–100; lectura solo published con fecha vigente; area_label es texto publicado explícito |
| publication_document | id, publication_id, private_object_key, display_name | El objeto privado nunca se revela como URL pública permanente |

Las referencias de proyecto/publicación se implementan solo en la medida necesaria para contratos
read-only y pruebas. Editor, cálculo de avances y carga documental quedan en la siguiente spec.
Una publicación contiene proyección deliberada; no copia automáticamente notas o costos internos.
No existe FK a tabla empresas todavía: el módulo futuro añadirá empresa al proyecto sin
convertir esa relación en autorización implícita para todos sus clientes.

## Estados

- Cuenta: pending → active al completar invitación; active → inactive por administrador;
  inactive → active solo con acción administrativa explícita. Reset no activa pending/inactive.
- Invitación: pending → consumed; pending → revoked/expired. Reenvío revoca previa.
  Credencial, activación y consumo comparten transacción; fallo revierte todo. Ver spike en research.md.
- Publicación: draft → published → withdrawn; unpublished no visible al cliente.
- Outbox: pending → processing → sent; error temporal → pending; tras 5 intentos → failed.
  SMTP puede entregar antes de un fallo local: admitir duplicado de correo sin duplicar identidad.

## Invariantes transaccionales

1. Consumir invitación, activar perfil y confirmar asignaciones en una transacción final; el
   provisioning de Better Auth debe completarse antes. Estado pending impide sesión de negocio.
2. Mutar pertenencias/permisos y escribir auditoría junto a authorization_version. Para cambios
   de rol compartido, incrementar versiones de todos los usuarios afectados en esa transacción.
3. Desactivar cuenta revoca sesiones autoritativas y deja auditoría en el mismo commit.
4. Bloquear bootstrap_guard antes de contar/degradar administradores; todos los caminos deben
   seguir el mismo protocolo para impedir carreras entre dos administradores.
5. No borrar físicamente usuarios con historial: desactivar. FK RESTRICT en datos de negocio.
6. Revocar asignación cliente y retirar publicación se comprueban en DB en cada consulta/descarga.
7. Cliente sin memberships; roles operativos compatibles con área; comprobar con restricciones
   simples, FK compuestas y transacciones según corresponda, sin afirmar CHECK entre tablas.

## Índices y consultas

- user email normalizado único; nombre normalizado+id y created_at+id para orden.
- GIN pg_trgm sobre nombre/email buscables; migración crea extensión con rol autorizado.
- membership (user_id, active), (area_id, role_id, user_id); permisos por role_id.
- client_project (client_user_id, active, project_id); project_area (area_id, project_id).
- client_publication (project_id, state, published_at, id); documentos por publication_id.
- auditoría (target_type, target_id, occurred_at); outbox (state, next_attempt_at).

Filtros de pertenencias usan EXISTS para no duplicar usuarios ni COUNT. Página y total usan
snapshot consistente. Parámetros SQL siempre vinculados; nombres de orden desde allowlist.
No se cachean sesiones, autorizaciones ni publicaciones en esta fase.
