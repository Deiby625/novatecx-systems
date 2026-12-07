# Modelo de datos — bloque 002

Diseño propuesto, no migración aplicada. UUID para entidades de negocio; user_id conserva tipo text de identidad. Todas las FK usan RESTRICT salvo asociaciones técnicas con eliminación expresamente justificada. Fechas de auditoría timestamptz; fechas de proyecto date sin conversión horaria.

## Convenciones y validación

Entidades editables: version entero >0, inicial 1, updated_at y created_at. PATCH compara versión y la incrementa; conflicto 409. Textos con trim; opcionales vacíos se normalizan a null. Nombre normalizado: lower(trim(nombre)), sin eliminar acentos. Límites se aplican en contrato y DB (char_length); no truncar silenciosamente.

| Entidad | Campos y restricciones |
|---|---|
| company | id; name obligatorio 1..160; rut_normalized obligatorio único, 7..8 dígitos + dígito/K, dígito verificador válido; address nullable <=300; phone nullable <=40; email nullable <=254 y formato válido; archived_at nullable; version |
| company_contact | id; company_id obligatorio inmutable; name obligatorio 1..120; position y external_area nullable <=120; email nullable <=254 válido; phone nullable <=40; archived_at nullable; version; UNIQUE(id,company_id) |
| project existente | agregar company_id obligatorio inmutable; name obligatorio 1..160; code nullable 1..60; description nullable <=4000; start_date/end_date nullable, end>=start si ambas existen; version; estados existentes planned/active/completed/archived; UNIQUE(id,company_id), UNIQUE(company_id,lower(trim(name))), índice único parcial company_id/lower(trim(code)) donde code no nulo |
| project_area existente | conservar id/project_id/area_id y unicidad actual; agregar description nullable <=4000 y version; área interna activa al agregar; al menos una fila por proyecto al commit |
| project_contact | project_id, company_id, contact_id, project_area_id nullable; PK(project_id,contact_id); FK(project_id,company_id) a project; FK(contact_id,company_id) a company_contact; FK(project_area_id,project_id) a project_area; null indica contacto común |
| contact_client_link | contact_id PK, client_user_id UNIQUE, client_kind fijo client; FK(client_user_id,client_kind) a user_profile; company_id con FK(contact_id,company_id); UNIQUE(client_user_id,company_id); created_at; vínculo inmutable en este bloque |
| client_project existente | conservar PK/active; agregar company_id obligatorio y version; FK(project_id,company_id) a project y FK(client_user_id,company_id) a contact_client_link; mantiene FK de tipo cliente |
| global_permission | id UUID PK, capability text UNIQUE perteneciente a la lista global cerrada de este documento; catálogo separado de permission para impedir concesión mediante role_permission |
| user_global_permission | user_id, permission_id FK a global_permission, PK compuesta; user_kind fijo internal y FK(user_id,user_kind) a user_profile; actor y fecha en auditoría existente |

No hay unicidad por correo o nombre del contacto. PK de project_contact permite una sola asociación por contacto/proyecto: común o un área, no ambas. Si participa en varias áreas, se usa común, mostrando claramente su alcance antes de guardar.

## Permisos

Capacidades globales: companies.read/create/update/archive, contacts.read/create/update/archive, projects.read_global/create/update_global/archive/manage_relations, clients.link/invite/assign. Concesiones por usuario solo administradas por administrador con MFA reciente; no agregarlas a role_permission. Catálogo separado de capacidades globales y validación DB de ámbito; el vínculo global exige perfil internal. La gestión de grants incrementa authorizationVersion y version, invalida contexto y se audita.

Capacidades de área: projects.read y projects.update_area. Consulta global de proyectos permite ver sus apartados y relaciones; consulta global de contactos solo permite el directorio, no apartados privados. La edición nunca implica consulta implícita: requerir también lectura correspondiente. Administrador satisface capacidades pero no omite invariantes.

## Invariantes y transacciones

- FK compuestas impiden asociaciones comerciales entre empresas. Triggers impiden cambiar company_id de contacto/proyecto.
- Constraint trigger diferido sobre project y altas/bajas/cambios de project_area verifica al menos un área al commit. Un área no puede quitarse si description no está vacía, existen publicaciones o asociaciones exclusivas; ampliar esa protección cuando se añadan órdenes.
- Altas de contactos/proyectos y archivo/restauración bloquean la empresa. Archivo de empresa exige todos sus proyectos archivados; archiva contactos y desactiva asignaciones, revoca invitaciones pendientes y cancela outbox pendiente en una transacción. Worker vuelve a comprobar invitación antes de enviar; un correo ya enviado no habilita una invitación revocada.
- Archivo de contacto desactiva todas sus asignaciones y revoca invitaciones pendientes. Archivo de proyecto desactiva todas sus asignaciones. Restaurar no reactiva asignaciones ni contactos automáticamente. Contacto solo restaura si empresa activa; proyecto solo reabre si empresa activa y mantiene al menos un área activa.
- Cuenta pendiente puede tener asignación activa, pero lectura requiere cuenta active. Al aceptar invitación se revalidan contacto y empresa activos. Cambiar correo del contacto no modifica auth.user.
- Escribir/vincular/asignar bloquea cuenta/contacto/proyecto según orden común. Operaciones que interactúan con identidad adquieren primero el bloqueo transaccional de identidad existente, luego empresas ordenadas por UUID, perfiles, contactos y proyectos ordenados. Todos los servicios que mutan esas relaciones respetan el mismo orden; pruebas de carreras incluyen aceptación versus archivo y concesión versus revocación.
- Revalidar capacidades y estado bajo transacción; no permitir que una autorización leída antes de esperar bloqueo se convierta en una escritura después de revocar.
- Reutilizar idempotency_request para creaciones y comandos, clave por actor + hash de método/ruta/cuerpo. Conflicto de contenido 409; resultado guardado sin secretos. Comprobar autorización actual incluso al repetir una respuesta. Versión e idempotencia se comprueban en la misma transacción que auditoría y negocio.
- Triggers complementan servicios para impedir nuevas relaciones activas con padres archivados y asignaciones a proyectos archivados; validación cruzada bloquea padres. No implementar consultas a otras tablas dentro de CHECK.

## Índices y lecturas

company: rut único, (archived_at,name,id), GIN nombre si EXPLAIN lo justifica. company_contact: (company_id,archived_at,name,id), GIN nombre/correo medido. project: (company_id,status,name,id), índices de nombre/código según medición. project_contact: (contact_id,project_id), (project_area_id,project_id). Conservar índices de project_area y client_project, añadir los que exijan FK nuevas.

Conteo, página y selectores usan idéntico EXISTS autorizado; no sumar filas de joins. Proyección del detalle limita contactos/áreas antes de serializar. No entregar contactos completos desde un resumen de empresa.

## Estrategia de migración

1. Generar migraciones nuevas; conservar las nueve migraciones anteriores y sus snapshots.
2. Crear empresas/contactos/permisos y extender campos mediante migración expansiva.
3. Preflight antes de NOT NULL/FK finales: contar proyectos sin empresa y asignaciones sin vínculo. Base de pruebas nueva carga fixtures válidos después de migrar. Datos de negocio existentes requieren mapeo explícito; detener sin borrarlos ni crear empresas ficticias. No tocar cuentas, contraseñas ni MFA del administrador.
4. Aplicar endurecimiento solo cuando preflight pase, dentro de migración transaccional. No habilitar rutas nuevas mientras el esquema esté incompleto.
5. Actualizar fixtures de proyectos/clientes del bloque 001, ejecutar regresión, probar migración desde base vacía y desde esquema 001, y restauración con nuevas restricciones. Ante fallo revertir transacción; recuperación posterior por respaldo probado, no borrado de datos.
