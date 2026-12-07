# Operación y preparación de staging

## Topología

Web público (Nginx sin root) → API Hono privada → PostgreSQL. Worker de correo
independiente con la misma imagen de API y comando `node dist/worker.js`.
Redis es opcional. PostgreSQL conserva sesiones, límites, permisos, auditoría y outbox.
La API de producción no ejecuta correo; en desarrollo `pnpm dev` conserva el worker local.

## Redis

`src/cache/client.ts` ofrece lectura/escritura con un presupuesto total de 100 ms,
sin cola offline ni reconexión infinita. Un fallo abre el circuito 30 s; después admite
una sola operación de prueba. Las solicitudes concurrentes usan el origen de datos.
TTL entre 1 y 300 s y valores de hasta 64 KiB. Solo claves `catalog:` para futuras
referencias públicas sin datos personales; no conectar el catálogo de permisos a esta caché.
Actualmente ninguna ruta de negocio usa Redis: no se atribuyen mejoras de latencia a él.
No cachear auth, usuarios, permisos, publicaciones ni documentos privados.
Sin Redis, usar PostgreSQL. Sin PostgreSQL, denegar operaciones y devolver error;
`/health/ready` devuelve 503, mientras `/health/live` solo comprueba el proceso.
Redis no puede reemplazar la API, la base de datos ni garantizar disponibilidad absoluta.

## Autenticación y fallos de PostgreSQL

Login conserva solo fallos: 5 por IP+correo normalizado y 50 por IP en ventanas de 15 minutos.
Se reserva capacidad de ambos contadores antes de verificar y se libera tras éxito o error
de servicio; un acierto no borra fallos anteriores. Solicitudes en curso ocupan capacidad;
una caída del proceso puede dejar una reserva hasta fin de ventana. Continúa el límite general
de 100 solicitudes/minuto por IP. Claves persistidas como HMAC, sin correo/IP en claro.
El limitador nativo por instancia está desactivado; exponer solo el router autorizado.

Fallo de conexión/timeout de DB: 503 sanitizado, sin conceder acceso ni confirmar escrituras.
La aplicación revierte transacciones fallidas; no reintenta escrituras automáticamente.
Errores de conexiones inactivas del pool se registran como `database_pool_connection_lost`
y el pool puede abrir una nueva conexión. Nunca registrar errores crudos de driver/Drizzle:
contienen consultas y pueden contener tokens en sus parámetros. Logger de Better Auth desactivado;
eventos propios `auth_service_unavailable` y `request_failed` contienen solo campos seguros.
No confundir 503 con una contraseña incorrecta ni con logout; el usuario puede reintentar.

## Imágenes y proxy

Desde la raíz del monorepo:

```powershell
docker build -f apps/api-ordenes/Dockerfile -t novatecx-api:local .
docker build -f apps/novatecx-dashboard/Dockerfile -t novatecx-web:local .
pnpm exec tsx infra/scripts/container-smoke.ts
```

Las imágenes fijan bases por digest y usan UID no privilegiado. Nunca copiar `.env`,
credenciales de carga ni resultados de pruebas al contexto. La prueba usa esquemas
aleatorios de novatecx_test y Mailpit; elimina sus contenedores/red/archivo temporal.
Comprueba sesión tras reinicio real de API, atributos Secure/HttpOnly/SameSite,
rechazo de Origin ajeno, límites resistentes a cabeceras IP falsas y entrega por worker.
La prueba local usa HTTP para inspeccionar cookies manualmente: no certifica TLS
ni envío automático de cookies Secure en navegador. Ese recorrido se valida en staging HTTPS.

## Railway (configurado, todavía no desplegado)

Archivos `infra/railway/api.json`, `worker.json`, `web.json`. Seleccionar el archivo
correspondiente por servicio, raíz del repositorio `/`, no la subcarpeta de la aplicación.
Publicar solo Web. API, PostgreSQL, Redis y worker sin dominio público ni proxy TCP público.
API escucha `HOST=::`, `PORT=3000`; Web recibe su `PORT` asignado.
Web necesita `API_UPSTREAM=http://<dominio-privado-api>:3000`, `PUBLIC_SCHEME=https`
y `PROXY_SHARED_SECRET` (32 bytes aleatorios en hexadecimal), idéntico al de API.
`APP_ORIGIN` debe ser exactamente el origen HTTPS público, sin barra final.
El proxy sobrescribe las cabeceras de IP y autentica su salto a API; esta ignora
cabeceras enviadas directamente. No registrar query strings de reset/invitaciones.

Pendiente al conectar Railway: comprobar si `$remote_addr` representa su proxy perimetral.
Hasta verificar los CIDR confiables, no activar `real_ip_header` con confianza global.
La configuración conservadora puede agrupar usuarios en un límite IP común. Resolver
esta verificación antes de habilitar usuarios reales; nunca confiar en X-Forwarded-For arbitrario.

Solo API ejecuta la migración pre-deploy, con límite global de 300 s y advisory lock.
Worker/web no migran. Configuración contrastada con el
[esquema oficial Railway](https://railway.com/railway.schema.json).
`MIGRATION_DATABASE_URL` usa propietario y `DATABASE_URL` un rol runtime distinto,
sin DDL y sin UPDATE/DELETE sobre auditoría. Provisionar/revisar grants tras migraciones.
No usar el usuario propietario como runtime. El migrador toma `MIGRATIONS_DIR=/app/migrations`.
Si falla una migración, no iniciar la versión nueva. Rollback de imagen solo si el esquema
es compatible; no ejecutar migraciones inversas destructivas automáticamente.

Antes de staging: dominio/TLS, SMTP con credenciales, SPF/DKIM/DMARC y remitente verificado,
secretos independientes de desarrollo, presupuesto y límites de CPU/RAM/conexiones/volumen,
backups persistentes, alertas de readiness/reinicios y outbox fallida, retención de auditoría.
Pools: API máximo 10 conexiones, worker 2; multiplicar por réplicas y reservar margen
para migraciones/administración antes de escalar. El tamaño de servicios requiere medición
en Railway; la prueba local no garantiza capacidad allí. Acordar RPO/RTO y retención.

## Restauración local verificable

```powershell
./infra/scripts/restore-test.ps1
```

Solo acepta PostgreSQL de pruebas local en 5433 y contenedor etiquetado postgres-test
del proyecto novatecx-local. Crea dos bases UUID nuevas, aplica migraciones, inserta
un marcador sintético, ejecuta pg_dump/pg_restore y comprueba historial, tablas y datos.
Elimina exclusivamente bases creadas por esa ejecución y su archivo temporal.
No prueba restauración del volumen productivo ni permisos de usuarios de producción.
En staging restaurar primero en un servicio nuevo, validar datos/permisos/login/MFA,
medir tiempo real y recién entonces decidir un cambio de conexión. Nunca restaurar encima
del servicio activo. Almacenar backups cifrados fuera del contenedor y ensayar periódicamente.

## CI

`.github/workflows/ci.yml` ejecuta instalación congelada, lint, tipos, unitarias,
integración/contratos con PostgreSQL real, build, Chromium E2E y ambas imágenes.
Actions fijadas por SHA, permiso contents:read, credencial sintética solo del servicio CI.
Sin secretos productivos, envío real de correo, publicación de artefactos sensibles ni despliegue.
La ejecución alojada se comprobará cuando exista repositorio remoto.

## Carga reproducible

Con los servicios locales activos, construir web y arrancar el fixture en otra terminal:

```powershell
pnpm --filter @novatecx/web build
pnpm exec tsx apps/api-ordenes/tests/load-server.ts
```

Esperar «Synthetic load fixture ready». Contiene exactamente 10.000 usuarios ficticios
y una sesión administradora con MFA real en esquema aislado, pool de 10 conexiones
como producción y estadísticas ANALYZE tras la carga. `.load-session.json` es
temporal y secreto; no copiar ni publicar. Mantener el puerto 3002 en un equipo confiable.
Dataset: un administrador activo y 9.999 perfiles pendientes sin asignaciones. Los 20 VU
comparten la sesión de prueba para lecturas; no es un benchmark de 20 inicios de sesión
ni de proyectos/documentos. Repetir con distribución representativa antes de dimensionar producción.

```powershell
docker run --rm --name novatecx-load-local --mount "type=bind,source=${PWD}/.load-session.json,target=/fixture/session.json,readonly" --mount "type=bind,source=${PWD}/tests/load/users.js,target=/scripts/users.js,readonly" --mount "type=bind,source=${PWD}/test-results,target=/results" grafana/k6:1.4.2@sha256:e1ad623f302c79daaffc6a1b3ba65429f70c553ea9b184147ffa22e2f66ee6f1 run --quiet --summary-export=/results/k6-summary.json /scripts/users.js
```

Mientras se ejecutan 20 VU durante 5 minutos, en otra terminal:

```powershell
$env:NOVATECX_LOAD_TEST='1'
pnpm exec playwright test --config tests/load/playwright.config.ts
Remove-Item Env:NOVATECX_LOAD_TEST
```

La medición UI usa build de producción, páginas distintas, 10 Mbps/100 ms en Chromium,
25 observaciones y tiempo hasta conteo/filas visibles. Guarda `test-results/load/ui.json`;
k6 guarda métricas agregadas sin cookies. No ejecutar otros E2E simultáneamente porque
Playwright limpia su directorio de resultados. Detener el fixture con Ctrl+C al terminar.

## Construcción Docker y descargas

Los Dockerfiles copian primero los manifiestos y el lockfile para separar instalación
de compilación. BuildKit conserva el store `novatecx-pnpm-v11` entre construcciones;
solo debe compartirse entre builds confiables del proyecto. La instalación mantiene
`--frozen-lockfile`, sus controles de integridad y políticas de dependencias; usa cuatro
descargas simultáneas y timeout de 120 s para esta conexión local.

La imagen base fija Node 24.23.0 por digest. `--no-runtime` evita descargarlo de nuevo.
En pnpm 11.25.0 se observó que `deploy --legacy` volvía a descargar Node incluso con
`runtime:false`; por eso, tras compilar, se comprueba que la versión de Node coincida
exactamente y se elimina `devEngines` solo de la copia del manifiesto dentro del builder.
El manifiesto y lockfile del repositorio conservan la configuración para Windows/CI.
El store también se monta durante deploy; no se copia al runtime ni se ejecuta como root.

Referencia del patrón de caché: [pnpm con Docker](https://pnpm.io/docker).
Si falla una descarga, repetir la construcción reutiliza el store; no desactivar
verificación TLS, integridad o políticas de dependencias para resolverlo.

## Índices de búsqueda de usuarios

La migración `0008_user_search_trigrams` instala pg_trgm en el esquema `extensions`
y crea índices GIN sobre nombre/correo para el ILIKE substring del listado. La cuenta
de migraciones necesita permiso CREATE en la base; la cuenta de ejecución no instala
extensiones. Si pg_trgm ya está en otro esquema, la migración falla explícitamente:
revisar esa instalación antes de migrar, sin mover extensiones compartidas automáticamente.

La provisión de la extensión está serializada y no pertenece a los esquemas efímeros
de fixtures. Estos se pueden eliminar sin eliminar la extensión compartida de la base
local de pruebas. El rol y la base reales del administrador no se usan como fixtures.

GIN mantiene una lista de escrituras pendientes; después de cargas masivas de datos
sintéticos se ejecuta VACUUM ANALYZE para representar su estado mantenido. No deshabilitar
autovacuum en producción. Búsquedas cortas o muy amplias pueden usar un recorrido
secuencial: la decisión del planificador no se fuerza desde la aplicación.
Referencia: [pg_trgm en PostgreSQL 17](https://www.postgresql.org/docs/17/pgtrgm.html).

## Preflight de datos comerciales y Empresas

`pnpm exec tsx packages/database/src/preflight-business.ts` realiza solo lecturas,
acepta destino local novatecx/novatecx_test y muestra conteos, nunca credenciales.
Código 2 indica proyectos sin empresa o asignaciones sin contacto: detener el futuro
endurecimiento de relaciones y definir un mapeo explícito; nunca borrar esos datos.
El incremento Empresas solo agrega tablas y no exige ese mapeo todavía.

Las migraciones 0009/0010 agregan catálogo global, concesiones internas, Empresas y
validación de RUT en DB. No asignan permisos automáticamente; administrador ya tiene
acceso y puede delegar desde Usuarios > perfil de la persona > Permisos globales.
Los permisos de área no otorgan acceso al directorio global. Las consultas contextuales de empresas y contactos se limitan a proyectos del área autorizada.

Antes de aplicar se guardó `.local-backups/novatecx-before-business-002.dump`, excluido
de Git y Docker. Contiene datos locales: no publicar ni adjuntar al repositorio.
La copia adicional del contenedor está en /tmp/novatecx-before-business-002.dump.

El migrador aplica también los privilegios mínimos del incremento al usuario de
DATABASE_URL cuando comparte host, puerto y base con MIGRATION_DATABASE_URL y usa
otro rol. No modifica permisos en una base diferente (por ejemplo pruebas de restore).
Si no se proporciona DATABASE_URL al migrador, provisionar esos permisos explícitamente
antes de arrancar API. runtime-business-grants.ts documenta la lista exacta; no concede DDL.

Contactos (US2): migración 0011 y capacidad contacts.read/create/update/archive.
Cada contacto pertenece a una empresa inmutable. Archivar una empresa archiva sus
contactos y actualiza sus versiones; restaurar empresa no restaura contactos.
El migrador concede SELECT/INSERT/UPDATE en company_contact al runtime configurado.
Verificación real de runtime realizada con una transacción revertida por completo.
Respaldo previo local: .local-backups/novatecx-before-contacts-002.dump (no publicar).
Restauración aislada extendida para validar datos y triggers de contactos.


## Proyectos y acceso cliente (002)

0012 exige empresa y al menos un área por proyecto. 0013 exige un contacto explícito por
cuenta cliente y la misma empresa en todas sus asignaciones. Si hay asignaciones anteriores,
la migración se detiene antes de alterar tablas: hacer el mapeo autorizado; nunca borrarlas
para sortear el preflight. En una base nueva sin asignaciones no hace falta transformación.

El rol runtime recibe SELECT/INSERT sobre contact_client_link y SELECT/INSERT/UPDATE sobre
client_project; no puede borrar vínculos ni obtener propiedad de tablas. El worker usa el
mismo rol configurado actualmente y revalida invitaciones antes de entregar al SMTP.
Una invitación ya entregada puede seguir en el buzón después de archivar: su aceptación
será rechazada. Cambiar el correo del contacto no cambia el correo de su cuenta.

Para verificar privilegios y revocación con escrituras totalmente revertidas:
`pnpm exec tsx infra/scripts/verify-project-runtime.ts`.
Para recuperación aislada: `pnpm exec tsx infra/scripts/restore-test.ts`.
Para persistencia tras reiniciar un contenedor de prueba independiente:
`pnpm exec tsx infra/scripts/business-persistence.ts`.

Estos directorios no dependen de caché Redis para responder. Su indisponibilidad no sustituye
una caída de PostgreSQL ni garantiza disponibilidad del servicio; el manejo de errores sigue
siendo necesario. Los límites y métricas medidos están en la evidencia de la spec 002.

## Documentos privados de publicaciones

En desarrollo, `DOCUMENT_STORAGE_DIR` apunta a `.local-documents` y el adaptador guarda cada
archivo bajo una clave UUID opaca fuera del frontend. La API acepta un archivo por avance de
hasta 20 MB, sanea el nombre visible y nunca devuelve la clave privada. El endpoint de descarga
vuelve a comprobar asignación, contacto, empresa, proyecto y publicación publicada antes de
abrir el stream; responde `no-store` y `nosniff`.

Antes de desplegar en Railway hay que sustituir `LocalPrivateDocuments` por un adaptador de
objeto privado con persistencia y cifrado administrado (S3-compatible o volumen persistente).
No guardar documentos productivos en el disco efímero del servicio API.
