# Contrato HTTP de aplicación

Base: mismo origen `/api/v1`. Autenticación Better Auth separada en `/api/auth/*`.
Contrato de aplicación; consultar validation.md para alcance implementado y limitaciones. JSON UTF-8, fechas ISO UTC, IDs string.

## Reglas comunes

Cookie de sesión; nunca aceptar userId/rol como identidad del solicitante. `X-Area-Id` opcional
para contexto operativo, obligatorio en rutas scoped, siempre validado. Administrador puede
omitir área en rutas explícitamente globales; los demás no usan área vacía como comodín.
Errores: `{error:{code,message,fieldErrors?,requestId}}`. Códigos: 400 entrada inválida,
401 sesión inválida, 403 capacidad denegada, 404 recurso inexistente/fuera de alcance,
409 duplicado/versión/conflicto, 429 límite (Retry-After), 503 dependencia indisponible.
No devolver stack, SQL, tokens ni confirmar existencia de recursos fuera de alcance.
El cuerpo máximo es 256 KiB; superar el límite devuelve 413 PAYLOAD_TOO_LARGE con
el mismo envelope y Cache-Control: no-store, antes de procesar la operación.
Mutaciones requieren origen exacto permitido y protección CSRF; GET nunca modifica negocio.
DTO strict: campos desconocidos de seguridad rechazados. Datos protegidos: no-store.
Mutaciones con `Idempotency-Key` en invitaciones; repetir misma clave/cuerpo devuelve mismo
resultado, cuerpo diferente 409. Clave scoped al administrador y retenida 24 h en PostgreSQL;
la implementación añade tabla idempotency_request con unique(actor,key), request_hash y respuesta
mínima sin tokens, estado/lease. No confundir este mecanismo con deshabilitar botón en UI.
Actualizaciones usan `version` entero; conflicto concurrente 409.

## Endpoints

| Método/ruta | Entrada | Respuesta | Acceso |
|---|---|---|---|
| GET /me | — | user:{id,name,email,kind,status}, memberships, capabilities, authorizationVersion, mfaRequired | Sesión; limitado si MFA pendiente |
| PATCH /me | {name,version} | perfil actualizado | Propio; solo nombre 1–120 caracteres |
| GET /areas | — | {items:[{id,code,name}]} | Admin todas; interno asignadas; cliente lista vacía |
| GET /users | page,pageSize,q,status,areaId,role,sort,direction | {items,total,page,pageSize,totalPages} | Admin |
| POST /invitations | {name,email,kind,globalRole,memberships:[{areaId,roleCode}]} | 201 {userId,invitationId,status:'pending',delivery:'queued'} | Admin, sesión reciente, MFA |
| POST /invitations/:id/resend | — | 202 {delivery:'queued'} | Admin; invalida enlace anterior |
| POST /invitations/accept | {token,password} | 200 {status:'active',next:'sign-in'} | Público con token; límites; no devuelve sesión privilegiada |
| GET /users/:id | — | DTO de usuario con memberships y version | Admin |
| PATCH /users/:id/access | {version,globalRole,memberships} | usuario actualizado | Admin reciente+MFA; validación último admin |
| PATCH /users/:id/status | {version,status:'active' o 'inactive'} | usuario actualizado | Admin reciente+MFA; pending no se activa por esta vía |
| POST /users/:id/revoke-sessions | — | 204 | Admin reciente+MFA |
| GET /access/catalog | — | áreas, roles, módulos, acciones | Admin |
| PUT /access/roles/:id/permissions | {version,permissionIds} | rol y versión | Admin reciente+MFA; solo capacidades registradas |
| GET /audit-events | targetType,targetId,page,pageSize | listado paginado de eventos sanitizados | Admin |
| GET /projects | page,pageSize,q,sort,direction | {items,total,page,pageSize}; áreas de cada proyecto filtradas al contexto | Admin o permiso projects.read + pertenencia |
| GET /projects/:id/areas/:areaId | — | DTO exclusivamente del apartado permitido | Admin o projects.read en esa área |
| GET /client/projects | page,pageSize | {items:[{id,title}],page,pageSize,total}; solo asignados, sin agregados internos | Cliente activo |
| GET /client/projects/:id/progress | page,pageSize | {projectId,title,page,pageSize,total,publications:[{id,areaLabel,title,summary,progressPercent,publishedAt,documents}]} | Cliente asignado; solo published; total exclusivamente publicado |
| GET /client/documents/:id/content | — | stream privado, nombre saneado | Cliente asignado + publicación vigente |

Los contratos de proyecto son read-only mínimos para pruebas de alcance; no se introduce
CRUD de proyectos ni editor de publicaciones en esta entrega. Las descargas se sirven a través
de la API para comprobar autorización en cada solicitud, sin URLs firmadas reutilizables.

## Listado de usuarios

page >= 1; pageSize en 10,25,50,100 (25 por defecto); q hasta 100 caracteres;
sort en name/createdAt; direction asc/desc. Todo orden añade id como desempate.
items contiene id,name,email,kind,status,memberships y version, nunca datos auth internos.
Sin resultados: items=[],total=0,totalPages=0,page=1. Página superior al límite se ajusta a
última página válida. q se busca en nombre/correo normalizados; filtros combinados con AND.

## Better Auth y fronteras

Rutas y DTO nativos de sign-in, sign-out, get-session, recuperación y two-factor se consumen
mediante cliente oficial de la versión fijada; no se les aplica el envelope de negocio.
Pruebas de contrato verifican configuración disableSignUp, cookies, expiración y errores genéricos.
La ruta catch-all no expone endpoints Admin/create-user/set-role ni cambios de campos de
seguridad. Lista explícita de rutas permitidas se valida contra la versión instalada en el spike.
Wrappers propios llaman APIs server soportadas y aplican límites, auditoría y políticas.
La recuperación nativa no debe activar una cuenta pending o inactive.
La política MFA debe comprobar segundo factor completado en la sesión, no solo el booleano
user.twoFactorEnabled; se verifican bypasses por rutas nativas, wrappers y sesiones previas.

## Matriz mínima para validación

- Admin: gestión completa, sin eludir invariantes ni MFA.
- Interno sin permiso: perfil e inicio, ningún módulo operativo.
- Supervisor Redes fixture con projects.read: solo apartado Redes.
- Técnico Eléctrica fixture con projects.read: solo apartado Eléctrica.
- Contabilidad/RRHH: sin permisos operativos implícitos.
- Cliente A: solo proyecto A y publicaciones; Cliente B, incluso misma empresa, no hereda A.
- Se prueba manipulación de IDs, área, DTO, cookie, descarga y conteos; también cambio de
  permisos compartidos, concurrencia último admin y revocación con sesión ya abierta.

### Detalle implementado de US3

X-Area-Id es obligatorio en GET /projects para usuarios internos no administradores;
solo el listado global del administrador admite omitirlo. En el detalle se exige a todos,
coincidente con :areaId. Un contexto malformado/ausente/inconsistente devuelve 400;
un área sin permiso projects.read o sin pertenencia devuelve 404. Cliente interno: 403.
Respuesta de apartado: {project:{id,name,status,createdAt},area:{id,name}}. Sin registros,
archivos ni metadatos de otros apartados. Estados mínimos: planned/active/completed/archived.
El listado incluye proyectos con apartados de áreas activas visibles en el contexto;
el contador usa exactamente el mismo filtro que las filas.

### Consulta cliente implementada — US4

Solo kind=client activo accede a estas rutas; un administrador interno no obtiene una
sesión de cliente implícita. La identidad proviene de la sesión, nunca de userId, rol,
empresa o X-Area-Id enviados. Sin asignación vigente: 404 en detalle/descarga.
Listado e historial aceptan exclusivamente page/pageSize (25 por defecto, 10/25/50/100).
COUNT y página comparten snapshot. Historial ordenado publishedAt DESC + id DESC;
solo state=published con publishedAt no futura. Sin publicaciones: array vacío y total=0.
Una asignación puede mostrar su proyecto aunque todavía no tenga publicaciones.

Documentos del DTO: {id,displayName}. areaLabel es texto publicado explícitamente, no
un JOIN que exponga el nombre actual de un apartado privado. No se devuelven claves
privadas de objeto, estado del borrador, IDs de personal, notas, costos ni agregados internos.
GET /client/documents/:id/content sirve application/octet-stream con Content-Disposition
attachment y nombre saneado, no-store y nosniff. Revalida asignación/publicación por
solicitud y al terminar de abrir el objeto privado. URL anterior no conserva autorización.
Almacenamiento privado no configurado o indisponible: 503 sin fallback público.
No existen rutas POST/PUT/PATCH/DELETE de negocio en el portal (404, ninguna mutación).
El adaptador local de archivos es exclusivamente de tests, no una ruta static productiva.
