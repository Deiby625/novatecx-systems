# Contrato HTTP — bloque 002

Empresas, contactos, proyectos y acceso cliente implementados (US1..US4). Prefijo /api/v1. Sesión y política MFA existentes; mutaciones sensibles de permisos/vínculos/invitaciones/asignaciones requieren verificación reciente. Mantener protección de origen, límite de cuerpo y Cache-Control: no-store.

## Convenciones

JSON estricto con nombres camelCase, UUID de negocio y userId text. Longitudes/nulabilidad exactas en [modelo](../data-model.md). GET paginado: page>=1, pageSize=10|25|50|100 (default25), q<=100, sort=name|createdAt, direction=asc|desc, filtros companyId UUID y status válidos por entidad; el contexto de área se transmite en X-Area-Id (UUID), compatible con el bloque 001. Parámetros desconocidos o inválidos: 400. Empresas/contactos status=active|archived|all, default active; proyectos status=planned|active|completed|archived|all, default all para compatibilidad, siempre filtrado por alcance.

Respuesta de lista: {items,total,page,pageSize}; ajustar página fuera de rango a última disponible. Resumen de empresa: {id,name,rut,status,version}; contacto: {id,companyId,name,position,externalArea,email,phone,status,version}; proyecto conserva {id,name,status,createdAt,areas} y agrega {company:{id,name},code,version}. areas solo autorizadas. Detalles añaden campos editables y fechas; relaciones grandes se consultan paginadas por separado, nunca embebidas sin límite.

POST requiere Idempotency-Key UUID; PUT de comandos también. PATCH requiere version entero positivo. POST devuelve 201 para creación o 200 para comando; PATCH/PUT 200 con versión actual. Repetición idéntica devuelve el mismo resultado seguro, después de autorizar; misma clave con cuerpo/ruta distintos: 409. DELETE de relación requiere version en cuerpo e Idempotency-Key y devuelve 200. No hay DELETE de empresa/contacto/proyecto.

Error: {error:{code,message,requestId,fieldErrors?}}. 400 VALIDATION_ERROR, 401 UNAUTHENTICATED, 403 FORBIDDEN/MFA_REQUIRED, 404 NOT_FOUND para entidad inaccesible o inexistente, 409 VERSION_CONFLICT/DUPLICATE/INVALID_STATE/RELATION_CONFLICT/IDEMPOTENCY_CONFLICT, 413 PAYLOAD_TOO_LARGE, 429 RATE_LIMITED, 503 DEPENDENCY_UNAVAILABLE. Nunca exponer SQL ni existencia de entidades ajenas. Exigir primero capacidad del endpoint; después resolver entidad dentro del alcance.

## Operaciones

| Método y ruta | Entrada / resultado | Capacidad |
|---|---|---|
| GET /companies | filtros comunes; CompanySummary[] | companies.read global o projects.read con X-Area-Id y EXISTS proyecto visible |
| POST /companies | {name,rut,address?,phone?,email?}; detalle | companies.create + companies.read global |
| GET /companies/:id | detalle sin contactos/proyectos embebidos | mismo alcance de lista |
| PATCH /companies/:id | {version,name?,rut?,address?,phone?,email?} | companies.update + read global |
| POST /companies/:id/archive o /restore | {version}; detalle | companies.archive + read global |
| GET /contacts | filtros comunes; ContactSummary[] | contacts.read global o projects.read/X-Area-Id con asociación visible |
| POST /contacts | {companyId,name,position?,externalArea?,email?,phone?} | contacts.create + contacts.read y companies.read global |
| GET /contacts/:id | detalle | mismo alcance de lista |
| PATCH /contacts/:id | {version,name?,position?,externalArea?,email?,phone?} | contacts.update + read global |
| POST /contacts/:id/archive o /restore | {version} | contacts.archive + read global |
| GET /projects | filtros existentes + companyId/status | projects.read_global o projects.read en X-Area-Id |
| POST /projects | {companyId,name,code?,description?,startDate?,endDate?,areaIds:UUID[1..100]} | projects.create + read_global + companies.read global para seleccionar empresa; areas únicas |
| GET /projects/:id | ficha común, sin datos de otras áreas | misma política de lista |
| PATCH /projects/:id | {version,name?,code?,description?,startDate?,endDate?} | projects.update_global + read_global |
| POST /projects/:id/transition | {version,status} | projects.archive para archivo/reapertura; update_global para iniciar/finalizar; read_global siempre |
| PUT /projects/:id/areas | {version,areaIds:UUID[1..100]} reemplazo atómico | projects.manage_relations + read_global |
| GET /projects/:id/areas/:areaId | ProjectSection existente + description/version de apartado | projects.read para área o read_global |
| PATCH /projects/:id/areas/:areaId | {version,description:null|string} | projects.update_area + projects.read para área, o projects.update_global + read_global; admin global |
| GET /projects/:id/contacts | paginado, proyección filtrada | consulta proyecto autorizada |
| PUT /projects/:id/contacts/:contactId | {version,projectAreaId:null|UUID}; version del proyecto | projects.manage_relations + read_global + contacts.read global |
| DELETE /projects/:id/contacts/:contactId | {version} del proyecto | mismas capacidades del PUT |
| POST /contacts/:id/client-invitation | {version,projectIds:UUID[1..100]}; {userId,invitationId,status} sin token | clients.invite + clients.assign + contacts.read + projects.read_global |
| PUT /contacts/:id/client-link | {version,clientUserId}; vínculo explícito, sin conceder proyectos | clients.link + contacts.read global; vinculación exclusivamente admin |
| GET /contacts/:id/client-projects | asignaciones paginadas | clients.assign + contacts.read + projects.read_global |
| GET /contacts/:id/client-access | versión, vínculo y estado de envío sin token | contacts.read y alguna capacidad clients.*, o admin |
| GET /access/client-candidates | cuentas cliente activas sin vínculo, q/page/pageSize | admin y MFA reciente |
| PUT /contacts/:id/client-projects/:projectId | {version,active:boolean}; versión del contacto | clients.assign + contacts.read + projects.read_global |
| GET /access/users/:userId/global-permissions | {version,permissionIds} | admin exclusivamente |
| PUT /access/users/:userId/global-permissions | {version,permissionIds:UUID[0..100]} | admin, MFA reciente; versión de perfil |

Creación de proyecto no requiere contactos; se agregan después. Invitación a correo de cuenta existente devuelve 409 ACCOUNT_LINK_REQUIRED sin vincular automáticamente; el flujo de administrador usa selección de cuenta cliente y PUT explícito. No revelar cuentas al operador delegado; debe solicitar vinculación administrativa. Destinatario se toma del contacto, no del cuerpo. Enlace existente no puede cambiarse a otra cuenta en este bloque.

GET /access/catalog agrega catálogo global separado. Los cambios de permisos de roles rechazan capacidades globales. Evitar conceder clients.link a operadores que no puedan seleccionar una cuenta: interfaz de vinculación existente reservada a admin en este incremento.

Los endpoints existentes /client/projects, /client/projects/:id/progress y /client/documents/:id/content conservan DTO públicos. Aplicar predicado común que excluya proyecto archivado, empresa/contacto archivados y asignación inactiva tanto al total como a resultados y descargas. Ningún campo de contacto o descripción interna se añade al DTO público.

## Casos de contrato obligatorios

Permiso ausente, área ajena, empresa cruzada, cliente interno por intento de vínculo, cuenta ya vinculada, invitación concurrente con archivo, versión antigua, UUID inválido, límite de lista/cuerpo, búsqueda literal, duplicado de RUT concurrente, repetición idempotente tras revocación y error sanitizado. Comprobar también concesión/revocación global contra sesiones abiertas y ausencia de privilegios por combinación de roles de área.

Reenvío de invitación conserva la cuenta vinculada y su correo de autenticación; solo para cuenta pendiente. Concede los proyectos seleccionados sin revocar los anteriores. Revocación se ejecuta explícitamente por proyecto.
