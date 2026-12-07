# Investigación técnica — 001-identidad-acceso

Fecha: 2026-12-03. Decisiones de diseño, no resultados de implementación.

## Autenticación

**Decisión**: Better Auth montado en Hono, adaptador Drizzle PostgreSQL con `transaction: true`.
Generar esquema con CLI fijada a la versión del runtime, revisar SQL y aplicar por Drizzle.
**Motivo**: Usar integración soportada y preservar atomicidad en recuperación/revocación.
**Alternativas**: JWT propio y autenticación heredada descartados por duplicar seguridad.
Fuentes: [Hono](https://better-auth.com/docs/integrations/hono),
[Drizzle](https://better-auth.com/docs/adapters/drizzle),
[migraciones Drizzle](https://orm.drizzle.team/docs/migrations).

## Sesiones y recuperación

**Decisión**: Sesiones en DB, `session.cookieCache.enabled: false`, sin `secondaryStorage`.
Recuperación con token de 30 minutos y `revokeSessionsOnPasswordReset: true`.
**Motivo**: La cookie cache puede prolongar validez tras revocación; almacenamiento secundario
puede fallar al eliminar sesiones. Política propia: 8 h de vigencia renovable, límite absoluto
24 h y frescura 15 min para administración; no son valores por defecto de la biblioteca.
**Alternativas**: Sesiones Redis y JWT autocontenidos descartados en esta entrega.
Fuentes: [sesiones](https://better-auth.com/docs/concepts/session-management),
[contraseña](https://better-auth.com/docs/authentication/email-password).

## Invitaciones y provisión

**Decisión**: `disableSignUp: true`, invitaciones de aplicación de 24 h con token aleatorio
256 bits y hash SHA-256 persistido. Cuenta pendiente sin acceso; no mandar contraseñas por correo.
Usar API soportada de Better Auth para crear credencial, nunca escribir hashes manualmente.
El plugin Admin puede proporcionar creación de usuarios, pero sus endpoints públicos se bloquean;
solo un wrapper propio autorizado puede llamarlo. No usar signUpEmail para eludir disableSignUp.
**Motivo**: El registro cerrado no equivale a un flujo de invitación listo para nuestro modelo.
**Alternativas**: Registro público y organización por cada área descartados: áreas no son tenants.
**Prueba técnica obligatoria**: integración de creación de identidad/credencial con consumo único,
retry y fallos parciales. Si no comparten transacción, mantener pending hasta finalización,
usando un estado de aprovisionamiento idempotente. Nunca habilitar cuenta parcialmente asignada.
El spike de Better Auth 1.7.29 confirmó que la API soportada comparte la transacción Drizzle:
la aceptación bloquea la invitación con SELECT FOR UPDATE y cambia credencial, perfil y
consumo en un único commit. Se elimina el estado consuming/lease de la invitación, necesario
solo si la provisión no fuera transaccional. Un fallo revierte todo y permite reintentar el
token original. El worker SMTP sí mantiene leases independientes.
El primer administrador usa comando local privado con bloqueo de bootstrap y proceso equivalente;
no se imprimen secretos en logs. Si ya existe un administrador activo, el bootstrap se niega.
Fuentes: [opciones](https://better-auth.com/docs/reference/options),
[Admin](https://better-auth.com/docs/plugins/admin).

## MFA y límites

**Decisión**: Plugin twoFactor TOTP para administradores, códigos de recuperación y enrolamiento
obligatorio antes de acceder a gestión; opcional para el resto. QR generado localmente.
Contadores persistentes con límites definidos en plan; tanto HTTP auth como wrappers server
deben estar protegidos, pues auth.api no recibe automáticamente rate limiting HTTP.
**Alternativas**: SMS/SSO y dispositivos confiables diferidos para reducir superficie inicial.
Fuentes: [2FA](https://better-auth.com/docs/plugins/2fa),
[rate limiting](https://better-auth.com/docs/concepts/rate-limit).

## Autorización y datos

**Decisión**: RBAC por pertenencia de área más filtros por recurso. No usar rol global de
Better Auth como sustituto de políticas de negocio. Permisos actuales desde DB en cada petición.
Clientes reciben una proyección publicada separada. No existe bypass basado en ID enviado.
**Motivo**: Un proyecto compartido contiene información con distintos alcances.
**Alternativas**: RLS evaluado, diferido: exige roles DB y contexto transaccional cuidadosamente
configurados; propietarios y BYPASSRLS pueden saltarlo. Se inicia con repositorios de alcance
obligatorio y pruebas negativas. No se declara protección RLS aún.
Fuente: [PostgreSQL RLS](https://www.postgresql.org/docs/current/ddl-rowsecurity.html).

## Listados y experiencia móvil

**Decisión**: Paginación por página para Usuarios, filtros URL, orden + id, Query keys con contexto,
keepPreviousData solo dentro del mismo contexto; tarjetas móvil y tabla escritorio.
**Motivo**: El usuario necesita volver de detalles sin perder posición y sin descargar todas las filas.
**Alternativas**: Infinite scroll y cursor quedan disponibles para módulos de volumen mayor,
pero dificultan salto a página y no son necesarios para los 10.000 usuarios de prueba.
Fuente: [TanStack paginación](https://tanstack.com/query/latest/docs/framework/react/guides/paginated-queries).

## Runtime e infraestructura

**Decisión**: Node 24 LTS; Hono Node adapter; monorepo pnpm. Railway construye Dockerfiles;
web/proxy, API, DB y Redis separados. Worker SMTP con outbox PostgreSQL. SMTP configurable
permite usar Mailpit local y proveedor transaccional posteriormente, sin acoplar negocio.
**Alternativas**: Una imagen con DB incluida descartada por ciclo de vida/persistencia; publicación
manual a registry innecesaria inicialmente. Microservicios y colas Redis no se requieren aún.
Migraciones por pre-deploy bloqueante; no dentro del build ni ejecutadas por cada réplica.
Fuentes: [Node](https://nodejs.org/en/about/previous-releases),
[Hono Node](https://hono.dev/docs/getting-started/nodejs),
[Railway monorepo](https://docs.railway.com/deployments/monorepo),
[pre-deploy](https://docs.railway.com/deployments/pre-deploy-command).

## Resultado

Evidencia local 2026-12-03: auth-spike.test.ts prueba rollback de identidad/credencial,
aceptación concurrente única, revocación persistida y enrolamiento MFA. invitations.test.ts
ejecuta además el servicio productivo: cuenta pendiente no inicia sesión, fallo inyectado
mediante trigger revierte contraseña/activación, reintento válido y rechazo de vencidas.
No equivale a validación completa de MFA, administración o aislamiento entre áreas.

Sin decisiones técnicas bloqueantes abiertas para producir tareas. Versiones exactas se fijan
al scaffold después de comprobar compatibilidad. Credenciales SMTP, dominio, presupuesto y
acceso Railway son entradas de despliegue posteriores, no requisitos para esta documentación.
