# Investigación y decisiones — bloque 002

Fecha: 2026-12-04. Investigación del código local y documentación primaria; no instalación ni implementación.

## 1. Alcances globales explícitos

Decisión: agregar user_global_permission y un catálogo separado de capacidades globales permitidas. Solo administrador administra esas concesiones, con MFA reciente, versión, auditoría y aumento de authorizationVersion. Los permisos operativos siguen en membership/role_permission. No sumar permisos de varias áreas para obtener capacidad global.

Motivo: authorization/policy.ts requiere área para no administradores; el modelo actual no expresa gestión global delegada. Mantener ese comportamiento de requirePermission y agregar requireGlobalPermission explícito.

Alternativas: dar administración total a operadores es excesivo; interpretar una concesión de área como global rompe aislamiento.

## 2. Integridad y concurrencia

Decisión: FK compuestas para misma empresa y mismo proyecto, índices únicos normalizados y versionado optimista; triggers para empresa inmutable y al menos un área al final de la transacción. Operaciones de archivo/alta bloquean empresa y luego entidades hijas en orden estable. Revalidar autorización dentro de la escritura.

Motivo: reglas entre filas no deben expresarse como CHECK que consulte otras tablas. PostgreSQL ofrece FK/UNIQUE para relaciones y unicidad; el bloqueo de filas coordina escrituras concurrentes. Fuentes: [restricciones PostgreSQL 17](https://www.postgresql.org/docs/17/ddl-constraints.html), [bloqueos PostgreSQL 17](https://www.postgresql.org/docs/17/explicit-locking.html).

Alternativa: solo validación de formularios no protege escrituras simultáneas. No serializar todas las lecturas. Las operaciones de identidad conservarán el orden de bloqueo del mecanismo existente, antes de los bloqueos de negocio, para no introducir interbloqueos.

## 3. Invitaciones y vinculación

Decisión: reutilizar tablas invitation, mail_outbox, idempotency_request y aceptación existente. Extraer núcleo transaccional de provisión para que cuenta pendiente, vínculo, asignaciones y correo se confirmen juntos. Vincular cuenta existente exige acción explícita y cuenta de tipo cliente; conflictos nunca convierten cuenta interna.

Motivo: modules/users/service.ts y auth/invitations.ts ya implementan provisión y aceptación; las rutas de usuarios son administrativas. Nuevas rutas deben comprobar sus capacidades, sin debilitar esas rutas existentes.

Alternativa: llamar inviteUser desde otra transacción independiente puede dejar cuentas o accesos parciales. Correo coincidente no prueba vinculación comercial.

## 4. Lectura cliente y archivo

Decisión: centralizar predicado de visibilidad en client-projects/repository.ts para lista, total, progreso y descarga: cuenta activa, asignación activa, proyecto no archivado, empresa activa y contacto vinculado activo. Publicación debe estar publicada y con fecha vigente. Revocar accesos al archivar; reabrir no los restaura.

Evidencia: hoy los filtros de asignación comprueban cuenta y asignación, pero no el estado archivado del proyecto. Adaptar fixtures de bloque 001 al nuevo modelo, no mantener un bypass para clientes antiguos.

## 5. Migraciones sin datos inventados

Decisión: migraciones nuevas tras las existentes; no reescribirlas. Preflight detecta proyectos sin empresa y cuentas cliente con asignaciones sin contacto. Si existen fuera de pruebas, detener con conteos y guía de mapeo explícito; nunca borrar ni inventar empresas reales. Fixtures sintéticos se actualizan para nacer válidos.

Motivo: base nueva de negocio no significa que no existan cuentas o fixtures locales del bloque 001. Conservar administrador y MFA. Un entorno de pruebas nuevo puede aplicar todas las migraciones antes de cargar sus fixtures.

## 6. Rendimiento y UX

Decisión: paginación común existente, búsquedas literales escapadas, índices B-tree de alcance/orden y GIN pg_trgm para búsquedas de texto según EXPLAIN con volumen objetivo. Mantener misma condición en conteo y resultados bajo lectura consistente. Cache de TanStack Query separada por usuario y alcance; limpiar al cambiar autorización/salir. Sin nueva caché Redis de datos en primera entrega.

Motivo: common.ts ya limita tamaños a 10/25/50/100; repository.ts conserva total y página coherentes. Componentes de Brand, formularios y navegación ya existen.

Alternativa: cargar todo y filtrar en navegador reproduce el problema de lentitud y puede filtrar información.

## Supuestos de producto

Se mantienen los supuestos identificados en spec.md: RUT chileno, contactos sin RUT personal, varias asociaciones por proyecto, archivo reversible, empresa inmutable y vinculación uno a uno. No se presentan como decisiones confirmadas adicionales. No quedan incógnitas técnicas que impidan preparar tareas.
