# Implementation Plan: Identidad, acceso y navegación adaptable

**Branch**: Identificador de Spec Kit `001-identidad-acceso`; no existe repositorio ni rama Git todavía.
**Date**: 2026-12-03 | **Spec**: [spec.md](spec.md)
**Input**: `specs/001-identidad-acceso/spec.md`
**Estado**: Plan de referencia con implementación local parcial, incluidas consultas US3/US4; evidencia y pendientes en validation.md/tasks.md. Sin despliegue productivo.

## Summary

Construir un monorepo con frontend React y API Hono separados, compartiendo contratos de datos.
Better Auth gestiona identidad y sesiones; la aplicación gestiona pertenencias por área,
permisos y alcance de proyectos. PostgreSQL mantiene autenticación y autorizaciones vigentes;
Redis no es requisito para iniciar sesión ni fuente de permisos.
La primera entrega incluye Usuarios y accesos, Perfil, navegación adaptable y pruebas del
alcance de proyectos mediante fixtures. No implementa aún el módulo completo de proyectos.

## Technical Context

**Language/Version**: TypeScript estricto; Node.js 24 LTS como runtime objetivo. El equipo tiene
Node 22.23.4 y pnpm 11.25.0: al implementar se alineará Node local/contenedor/CI en 24.
Versiones exactas de bibliotecas e imágenes se fijarán en lockfile y Dockerfiles durante el
scaffold, verificando compatibilidad; no se usarán etiquetas flotantes latest en producción.

**Primary Dependencies**: Hono con adaptador Node; Drizzle con driver pg; Better Auth con
adaptador Drizzle; React, Vite, React Router, React Hook Form, TanStack Query, Axios,
shadcn/ui, Tailwind CSS, Zustand. Zod para validación y contratos; pnpm workspaces.
El cliente oficial de Better Auth se reserva a autenticación; Axios a la API de negocio.

**Storage**: PostgreSQL 17 como base conservadora soportada; Redis como caché opcional.
Sesiones y límites de autenticación persistidos en PostgreSQL. Correo vía adaptador SMTP;
Mailpit local, SMTP transaccional configurado antes de staging. Adjuntos privados usarán
almacenamiento compatible con S3 en la entrega de documentos; aquí solo fixtures privados.

**Testing**: Vitest, pruebas de integración sobre PostgreSQL real, Playwright para flujos y
responsive, axe para comprobaciones automatizadas y revisión manual de teclado. Carga de
API con k6 y medición de navegación con Playwright bajo red simulada; son mediciones distintas.

**Target Platform**: Navegador móvil/escritorio; contenedores Linux en Railway; desarrollo Windows.
**Project Type**: Aplicación web con API y portal externo de consulta.
**Performance Goals**: SC-004: p95 de resultados visibles menor a 2 s, 10.000 usuarios,
20 concurrentes, 10 Mbps/100 ms durante 5 minutos. No se afirma alcanzado.
**Constraints**: Sin registro público, sin acceso cruzado, base vacía, caché no autoritativa,
revocaciones efectivas en solicitudes iniciadas después del commit de revocación.
**Scale/Scope**: Login, invitación/recuperación, inicio, perfil, usuarios/accesos y navegación.
Áreas/roles iniciales sembrados sin usuarios de prueba en producción.

## Constitution Check

| Principio | Antes de diseño | Después de diseño / evidencia prevista |
|---|---|---|
| Seguridad y aislamiento | Conforme | Sesiones DB; autorización por solicitud; pruebas negativas en contratos |
| Experiencia móvil | Conforme | Contrato UI y cuatro viewports; navegación inferior y teclado |
| Integridad | Conforme | Transacciones, restricciones, auditoría y outbox; migraciones versionadas |
| Rendimiento y fallos | Conforme | Paginación acotada, índices, Redis prescindible y pruebas de fallos |
| SDD | Conforme | Investigación, modelo, contratos y guía antes de tareas/implementación |

No hay excepciones constitucionales. Conforme expresa revisión del diseño, no resultados de tests.

## Project Structure

### Documentation (this feature)

```text
specs/001-identidad-acceso/
  spec.md
  plan.md
  research.md
  data-model.md
  contracts/api.md
  contracts/ui.md
  quickstart.md
  checklists/requirements.md
```

El desglose posterior está disponible en [tasks.md](tasks.md); sus tareas siguen pendientes.

### Source Code (repository root)

Estructura prevista, todavía no creada:

```text
apps/
  api-ordenes/
    src/{auth,authorization,modules,db,http,mail,observability}/
    tests/{unit,integration,contract}/
    Dockerfile
  novatecx-dashboard/
    src/{app,features,components,lib,stores}/
    Dockerfile
packages/
  contracts/src/
  database/{src/schema,migrations}/
tests/e2e/
tests/load/
infra/{compose.yaml,proxy.conf}/
```

**Structure Decision**: Monorepo pnpm para contratos y migraciones compartidos, conservando
nombres reconocibles de frontend/backend. Monolito modular en la API, sin microservicios.
Los contratos compartidos contienen DTO públicos y validación, nunca credenciales o consultas.

## Diseño de ejecución

### Petición protegida

Request ID → límites/tamaño/origen → sesión Better Auth en PostgreSQL → cuenta activa →
contexto de área validado → permiso de módulo/acción → consulta filtrada por alcance → DTO.
La identidad y privilegios no se aceptan desde cabeceras o formularios del cliente.
`X-Area-Id` selecciona contexto, pero se comprueba contra pertenencias actuales en DB.
Cada consulta incorpora su filtro; no se descarga todo para filtrarlo después.
Un registro fuera de alcance retorna 404; falta de permiso al módulo retorna 403.
Clientes usan DTO de publicaciones separado, nunca serialización de entidades internas.

### Sesiones y seguridad

Cookies HttpOnly, Secure en producción y SameSite=Lax, origen explícito; sin tokens en
localStorage. Mismo origen público para frontend y /api mediante proxy; Vite proxy en desarrollo.
Sin cookie cache de sesiones ni Redis secondaryStorage de autenticación.
Consultar cuenta y permisos vigentes en cada operación; se leen desde DB primaria.
Sesión expira a las 8 horas; renovación como máximo cada hora, y límite absoluto de 24 horas
comprobado por middleware desde createdAt. Acciones de acceso requieren sesión reciente
(15 minutos); si es anterior se solicita reautenticación. Recuperación de contraseña revoca sesiones.
MFA TOTP se incorpora para administradores: tras activar cuenta solo pueden completar
configuración MFA hasta validarla. Los demás roles pueden habilitarlo. Códigos de recuperación
se entregan una vez; no se habilita omisión de MFA mediante un dispositivo confiable inicialmente.
No se publica una ruta administrativa alternativa que permita saltarse esta comprobación.

Límites iniciales (ajustables por configuración, probados): login 5 fallos/15 min por combinación
IP+correo normalizado y 50/15 min por IP; recuperación 3/h por correo y 20/h por IP;
invitaciones 20/h por administrador. Claves de correo HMAC, sin direcciones en logs.
Contadores PostgreSQL con incremento atómico; fallos de persistencia no deshabilitan la protección.
Implementación de cierre: reservar atómicamente capacidad IP e IP+correo en una transacción
corta antes de verificar contraseña; liberar ambas reservas al acertar o ante error de servicio.
Los fallos previos no se borran con un acierto. Intentos concurrentes en curso ocupan capacidad
provisional para evitar exceder el máximo; no mantener conexiones bloqueadas durante hashing.
Si el proceso cae antes de liberar una reserva, caduca con la ventana de 15 minutos (comportamiento
conservador). Se mantiene además el límite general HTTP de 100 solicitudes/minuto por IP.
Desactivar el limitador por proceso de la biblioteca: la protección persistente corresponde
a los wrappers HTTP de la aplicación; las APIs internas de Better Auth no son rutas públicas.
Validar IP solo de proxy configurado; no confiar en X-Forwarded-For arbitrario.
Contraseñas: mínimo 12 y máximo 128 caracteres; sin reglas de composición artificiales.
Mensajes de login/recuperación no enumeran cuentas. Secrets solo en variables del servidor.

### Transacciones y concurrencia

Cambios de acceso + audit log + incremento de authorization_version en una transacción.
Proteger último administrador mediante bloqueo transaccional compartido por TODOS los caminos
que desactivan/promueven/degradan administradores; contar administradores activos dentro del bloqueo.
Las mutaciones sensibles comprueban versión esperada para evitar sobrescribir cambios concurrentes.
Invitaciones: cuenta pendiente + invitación + correo outbox atómicos. Reintentar entrega no
crea otra identidad; reemitir invitación invalida la anterior. No mantener transacciones durante SMTP.
El worker de outbox usa PostgreSQL y leases, máximo 5 intentos con backoff; entrega al menos una vez,
por lo que un correo podría repetirse, pero el enlace solo puede consumirse una vez.

### Rendimiento y caché

Usuarios: page=1, pageSize=25, máximo 100; filtros validados y sort en allowlist; desempate por id.
COUNT y página con mismo filtro/snapshot. Búsqueda substring con pg_trgm e índices GIN;
orden estable no promete snapshot entre navegaciones distintas.
La migración 0008 instala pg_trgm en `extensions` y usa opclasses calificadas para
no depender de search_path ni mezclar la extensión con esquemas efímeros. La prueba
compara planes antes/después sobre datos sintéticos tras VACUUM ANALYZE; no fuerza índices.
Debounce 300 ms; abortar petición anterior; parámetros en URL. Query keys incluyen usuario,
área, authorization_version y filtros. keepPreviousData solo dentro del MISMO contexto de acceso.
Al cambiar usuario/área se cancela y limpia caché anterior. 401/403 limpian datos restringidos;
fallo de red muestra error recuperable, no se confunde con cierre de sesión.
No cachear sesiones, permisos ni listado de usuarios en Redis en esta fase. Incluir cliente Redis,
timeout 100 ms y circuito de degradación para futuros catálogos/indicadores, habilitados solo
tras medir. Readiness no falla por Redis. Datos protegidos llevan Cache-Control: no-store.

### Railway y operaciones

Topología propuesta: servicio web (build React y proxy /api), servicio API privado, PostgreSQL y
Redis independientes en el mismo proyecto/red privada. Un proceso worker puede usar la misma
imagen de API con comando diferente para outbox. No se crean servicios en esta fase.
Dockerfiles multietapa desde el repositorio; contextos de build en raíz del monorepo. API escucha
en 0.0.0.0 y PORT. El proxy preserva origen/host público y cookies; pruebas verifican esta cadena.
Migraciones Drizzle revisadas como pre-deploy único con bloqueo, timeout 300 s y fallo bloqueante;
no usar push sobre producción. El contenedor de migración incluye herramientas necesarias.
Pool DB inicial de API: máximo 10 conexiones por réplica; worker 2, reservando capacidad para
migraciones/operación. Timeout de consulta 5 s; ajustar según medición y capacidad real.
Liveness comprueba proceso; readiness comprueba DB con timeout, sin detalles públicos.
CI ejecuta tipos, lint, integración, build y E2E antes de promover. Preparar staging antes de
producción; copias y restauración verificadas antes de datos reales. Sin promesa de alta disponibilidad
con una única réplica o instancia DB. Dominio, credenciales SMTP y presupuesto se requieren al desplegar.

## Complexity Tracking

Sin violaciones que justificar. RLS no se incorpora inicialmente: repositorios con contexto obligatorio,
rol DB de mínimo privilegio y pruebas negativas. Evaluarlo como defensa adicional en la fase de proyectos;
no se afirma protección por RLS en esta entrega. El usuario de migraciones será distinto al de ejecución.

## Salida y siguiente fase

Diseño listo para descomponer en tareas. Antes de escribir código, `speckit-tasks` debe convertir
cada historia y contrato en trabajo verificable, incluyendo spike de autenticación/invitaciones,
MFA, transacciones de revocación y pruebas de concurrencia. No se ha creado repositorio remoto,
servicios Railway ni cuentas. No hace falta acceso a Railway para elaborar las tareas.
