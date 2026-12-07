# Estado de implementación y validación

Fecha: 2026-12-03. Entrega local de MFA, Usuarios y accesos, Perfil, navegación adaptable, consulta de proyectos por área y portal cliente read-only.
No representa entrega productiva del sistema completo.

## Funcionalidad disponible

- Better Auth 1.7.29 con cliente oficial, PostgreSQL, registro público cerrado,
  invitaciones de 24 h y credenciales creadas con API soportada dentro de transacciones.
- MFA TOTP con QR generado localmente, códigos de recuperación de un uso, renovación
  de códigos protegida por contraseña y MFA reciente, sin trusted-device ni desactivación
  pública. El administrador debe verificar segundo factor en la sesión actual.
- Sesiones con límite absoluto de 24 h, cuentas activas verificadas en DB y MFA reciente
  de 15 min en mutaciones administrativas. Rutas nativas protegidas; no Admin HTTP público.
- Usuarios: búsqueda, filtros de estado/área/cargo, orden y paginación en servidor,
  detalle, invitación/reenvío, asignación multiárea, roles, desactivación y revocación.
- Idempotencia persistida para creación y reenvío de invitaciones; reemitir revoca el
  enlace anterior. Outbox cifrado y estado de entrega consultable en el detalle.
- Perfil propio, cambio de contraseña, sesiones propias, catálogo de permisos y auditoría.
- Protección del último administrador mediante bloqueo global transaccional y fila
  bootstrap_guard; control de versiones y autorización revalidada dentro de mutaciones.
- Bootstrap privado sin contraseña inicial, invitación en Mailpit y recuperación de
  pending sin duplicar identidad. Se niega si ya existe administrador activo.
- Shell con sidebar desde 768 px y navegación inferior móvil: Inicio/Usuarios/Perfil/Más
  para administrador; Inicio/Perfil/Más para interno sin permisos. No se anuncian módulos
  inexistentes como activos. Logo y colores originales de Novatecx, iconos accesibles.
- Tarjetas móvil, tabla escritorio, controles de 44 px, safe area, filtros en URL,
  debounce 300 ms, cancelación HTTP y restauración de scroll al volver del detalle.
- Claves de consultas con usuario/authorizationVersion; caché limpiada al entrar/salir,
  contenido oculto si no se confirma cierre. Zustand solo controla preferencia del menú.
- Carga de pantallas dividida: bundle inicial 487.68 kB / 159.26 kB gzip. No es medición
  de latencia percibida ni prueba del objetivo de carga de 10.000 usuarios.

## Evidencia del incremento inicial (histórica)

- pnpm typecheck, pnpm lint, pnpm build: aprobados, sin advertencia de chunk >500 kB.
- pnpm test:unit: 21 pruebas aprobadas.
- pnpm test:integration: 27 pruebas aprobadas con PostgreSQL real.
- pnpm test:e2e: 12 pruebas aprobadas en Chromium, API y DB de pruebas reales.
- Total de pruebas automatizadas actuales: 60. La regresión se repitió tras cambios
  de MFA, reenvío idempotente, paginación y carga diferida de rutas.
- Migraciones 0000–0004 aplicadas localmente; includes índice único de correo case-insensitive
  y relación outbox/invitación. Rol runtime reprovisionado, auditoría append-only.
- API /health/ready respondió {ok:true}; Docker PG/PG-test/Redis/Mailpit operativos.
- Bootstrap local ejecutado con el correo proporcionado por el usuario. Mailpit confirmó
  el mensaje «Tu acceso a Novatecx Systems» para ese destinatario. Cuenta pendiente de
  que el usuario acepte, elija contraseña y configure MFA. Sin correo externo ni token en logs.

### Escenarios comprobados

MFA: enrolamiento, código válido/inválido, recuperación de un solo uso, rechazo de código
viejo tras renovación, frescura de 15 min, bloqueo de reemplazo de MFA activo, rutas Admin
cerradas, sesión vencida y cuenta desactivada sin acceso a API nativa.

Usuarios: todos los grupos de endpoints administrativos deniegan al no administrador;
creación/reenvío idempotentes, cuerpo distinto con misma clave rechazado, roles incompatibles
sin escrituras parciales, versión obsoleta, último administrador bajo democión/desactivación
concurrentes, cambios de permisos incrementan authorizationVersion, auditoría y DTO sin
credenciales. Desactivación revoca cookies existentes; perfil rechaza campos de privilegios.
Bootstrap concurrente no duplica cuentas y puede reemitir pending.

Navegador: 360/390/768/1440, login, QR/TOTP, guardar códigos, ingreso al panel, menú autorizado,
Usuarios y Perfil, ausencia de overflow, controles >=44 px, volver de detalle con scroll,
filtros conservados, tres invitaciones bajo 2 minutos excluyendo entrega SMTP, asignación
Redes/Supervisor, cambio de nombre, registro de actividad, renovación de códigos y logout.
Interno sin privilegios no obtiene Usuarios en navegación y su acceso directo se deniega.
Capturas de Usuarios móvil y escritorio inspeccionadas visualmente.

## Organización y límites de la validación

Los servicios administrativos se consolidaron en modules/users/service.ts y routes.ts;
las pruebas de contrato/concurrencia se agrupan en tests/integration/users.test.ts.
No se afirma test-first de todo el módulo: algunas pruebas se añadieron después del código.
El spike sí documenta fallos parciales; pruebas nuevas de MFA inicialmente fallaron al
faltar DTO de enrolamiento y guardas nativas. No se cuentan errores de imports como evidencia.

Playwright usa API 3001/frontend 5174 y un esquema aleatorio exclusivamente dentro de
novatecx_test, con cleanup. El servidor fixture es entry point solo de tests y escucha
loopback; no se importa en el bundle productivo. Las trazas de autenticación se desactivan
para no retener contraseñas/TOTP/códigos de recuperación en artefactos. Capturas sin secretos.

## Pendientes de la especificación general

### Validación WebKit automatizada (2026-12-07)

Se ejecutaron las suites de layout de autenticación y responsive con Playwright WebKit (motor Safari) usando el perfil iPhone 13 y los tamaños 360, 390, 768 y 1440 px. Resultado: **11/11 pruebas aprobadas**. Se verificaron login adaptable, error de invitación, visibilidad de contraseña, navegación móvil, foco del contenido, espacio reservado para la navegación inferior, rotación y diferenciación entre zoom y teclado.

Esta evidencia cubre el motor WebKit automatizado; no sustituye la revisión física en Safari/iPhone, teclado virtual real, VoiceOver ni condiciones de red del dispositivo.

La revisión física se realizó posteriormente desde el iPhone del usuario usando la URL local de la red Wi‑Fi (`192.168.111.12:5173`). El usuario confirmó que el flujo funciona correctamente y no reportó incidencias de layout, navegación ni formularios. VoiceOver no se certifica en esta sesión.

- US3/US4 de consulta implementadas. Creación/edición de proyectos, asignación administrativa de clientes y publicación de avances requieren la siguiente especificación. Almacenamiento documental productivo pendiente: el adaptador sin configurar rechaza descargas con 503.
- Completar matriz contractual exhaustiva y reset concurrente. Las respuestas tardías
  y la carga de 10.000 usuarios tienen evidencia en los incrementos posteriores de este documento.
  El listado mantiene COUNT + página en snapshot repeatable read.
- Índices GIN/pg_trgm para búsquedas de gran volumen pendientes. No declarar T030 completo.
- Composición definitiva de componentes shadcn; actualmente formularios/componentes
  propios con Tailwind, React Hook Form e iconos Lucide. T014 conserva su casilla abierta.
- Login corregido para conservar fallos, con capacidad provisional para concurrencia;
  ver el cierre de seguridad. La IP real tras el borde Railway sigue pendiente de verificación
  en staging. Worker separado y proxy local se verifican en el incremento de infraestructura.
- Validación axe, teclado virtual real, Safari y dispositivos físicos; comportamiento de
  teclado implementado con VisualViewport pero no validado en un teléfono físico.
- Despliegue remoto y TLS/borde Railway pendientes. Redis opcional, CI, imágenes y
  restauración local se describen en el incremento de infraestructura.
- Algunas casillas de tests se mantienen abiertas por criterios adicionales aún no cubiertos;
  el funcionamiento local de estos tres bloques no equivale a cerrar las 58 tareas.

## Uso local

Desde raíz, conservar .env sin imprimirlo ni sobrescribirlo:

```powershell
docker compose --env-file .env -f infra/compose.yaml up -d
pnpm db:migrate
pnpm exec node infra/provision-local-db.mjs
pnpm db:seed:reference
pnpm dev
```

Aplicación: http://localhost:5173. Mailpit: http://localhost:8025. Para este usuario ya existe
una invitación: no ejecutar otra vez bootstrap antes de abrirla. No hay contraseña por defecto.
Si se necesita recuperar una invitación pendiente, el CLI usa argumentos nombre/correo:
`pnpm admin:bootstrap "Nombre" "correo@empresa.cl"`.

Checklist documental 16/16 satisfechos; sin hooks de extensiones. Sin repositorio Git/remoto
ni despliegue Railway. El sistema antiguo permanece intacto.

## Consulta de proyectos por área — US3 (2026-12-03)

T035–T039 completadas. Migración 0005_nosy_polaris aplicada al entorno local;
project/project_area con FK, unicidad proyecto+área e índices. Estados mínimos:
planned, active, completed, archived. No se insertaron proyectos en la base de desarrollo.

GET /projects consulta únicamente proyectos con apartados de áreas activas dentro del
contexto autorizado. COUNT y página comparten snapshot repeatable read; orden estable
con ID de desempate, búsqueda parametrizada y dos consultas, sin N+1. El administrador
puede omitir X-Area-Id en el listado global. En el detalle la cabecera es obligatoria
para todos y debe coincidir con el área de la ruta. Cabeceras inválidas/inconsistentes:
400; área/proyecto fuera de alcance: 404; cliente en API interna: 403. Autenticación,
MFA y contexto se consultan nuevamente en cada petición. No se cachean autorizaciones.

DTO listado: id, name, status, createdAt y areas (solo del contexto). DTO apartado:
project {id,name,status,createdAt} + area {id,name}. Sin notas, personas, costos,
archivos o contadores de otras áreas. El detalle es de lectura mínima, sin editor.

Frontend /proyectos y /proyectos/:id/areas/:areaId: selector con áreas verificadas,
búsqueda con debounce, paginación, filtros en URL, estados de carga/vacío/error,
volver conservando filtros, navegación móvil y marca Novatecx original. Claves Query
incluyen usuario + authorizationVersion + área + parámetros; AbortSignal cancela el
contexto anterior. No se mantiene la página anterior durante cambio de área.

Evidencia ejecutada:
- Antes de implementar las rutas: pruebas de aceptación fallaron por 404 en lecturas
  autorizadas. Después: 8 pruebas de alcance aprobadas, incluyendo revocación inmediata,
  IDs/cabeceras manipulados, Contabilidad/RRHH sin permisos implícitos, administrador,
  clientes bloqueados y no transferencia de permisos entre dos áreas asignadas.
- pnpm test:unit: 21 aprobadas. pnpm test:integration: 35 aprobadas.
- pnpm test:e2e: 16 aprobadas. Reejecución focalizada de project-scope: 4 aprobadas
  tras añadir respuesta tardía al cambiar de área (360 px).
- Chromium a 360/390/768/1440 px: listado, búsqueda, paginación, detalle, filtros al volver,
  aislamiento al cambiar área, sin desbordamiento horizontal, enlaces táctiles >=44 px.
- Capturas de proyectos revisadas visualmente a 360 y 1440 px en test-results.
- Recursos sintéticos protegidos en tests/helpers/project-fixtures.ts y entrada E2E:
  contador limitado, descarga autorizada y rechazo del archivo del otro apartado.
  area_record no existe en las migraciones productivas; ni fixture ni rutas de prueba
  aparecen en apps/api-ordenes/dist/index.js. API local devuelve 404 a ruta de fixture.
- pnpm typecheck, pnpm lint y pnpm build aprobados. pnpm db:migrate y provisión de
  permisos runtime completados. Salud local 200, /api/v1/projects sin sesión 401,
  frontend /proyectos 200. Sin cambios en el sistema antiguo ni despliegue Railway.

Los 72 casos aprobados no sustituyen pruebas de carga, accesibilidad integral ni
validación de teclado virtual/dispositivos físicos. El siguiente bloque SDD es US4:
portal cliente limitado a proyectos asignados y publicaciones explícitas.

## Portal cliente read-only — US4 (2026-12-03)

T040–T045 completadas; checklist de requisitos 16/16, sin hooks de extensiones.
Migración 0006_supreme_umar revisada y aplicada localmente. Se ordenaron UNIQUE antes
que sus FK dependientes en el SQL generado. client_project admite solo perfiles cliente
mediante CHECK + FK compuesta, conserva unicidad cliente/proyecto e índice de asignación.
client_publication valida apartado/proyecto mediante FK compuesta, progreso entero 0–100,
estado draft/published/withdrawn, versión positiva y fecha obligatoria al publicar.
publication_document contiene clave privada, nunca una URL pública.

Las rutas separan el DTO cliente del interno. Se filtra asignación activa y perfil activo
por petición; publicaciones vigentes en detalle y descarga. Historial paginado para evitar
crecimiento ilimitado; tres consultas por página (proyecto, total y publicaciones con
agregación de documentos), sin consultas por publicación. Listado: total + página.
areaLabel es parte de la proyección publicada, no metadato interno calculado al leer.

Descarga real por stream desde adaptador privado; fixture temporal local con claves
permitidas y archivos fuera del directorio público. El servidor revalida antes de abrir
el archivo y antes de entregar el stream. Nombre saneado, attachment, octet-stream,
no-store y nosniff. Adaptador productivo intencionadamente sin configurar: 503; falta de
alcance sigue devolviendo 404. Nunca fallback a URL pública ni reutilización de permisos.
El cliente recibe un Blob antes de guardarlo; archivos grandes/stream directo a disco y
proveedor S3 se concretarán con el bloque de gestión documental, sin prometerlos aquí.

Verificación ejecutada:
- Pruebas escritas antes de implementar rutas: cinco fallos por comportamiento ausente
  (404 en lecturas/descargas que debían autorizarse). Tras implementar: nueve casos US4
  de integración aprobados sobre PostgreSQL aislado.
- Acceso horizontal A/B (misma empresa conceptual, sin autorización por empresa), headers
  manipulados, anónimo/interno bloqueados, DTO exacto sin notas/costos/personal/claves,
  borradores/retiradas/futuras fuera de historial y total, vacío, paginación acotada.
- Misma cookie/URL tras retirar publicación, revocar asignación o desactivar cuenta:
  rechazada. Retirada durante apertura del objeto: también rechazada. Fallo de storage:
  503 sanitizado. Todos los métodos de escritura del portal rechazados sin cambios.
- Integridad DB: duplicado, perfil interno asignado, cambio kind con asignación,
  progreso fuera de rango y apartado de otro proyecto rechazados.
- pnpm test:unit: 21 aprobadas. pnpm test:integration: 44 aprobadas.
- pnpm test:e2e: 22 aprobadas (87 casos totales). Regresión focalizada del portal:
  seis aprobadas tras mejorar foco y limpieza de archivos temporales.
- E2E 360/390/768/1440: cuatro accesos autorizados, sin overflow horizontal, enlaces
  táctiles >=44 px, actualización publicada, descarga guardada, vacío y sin rutas admin.
- E2E con sesiones A/B abiertas y revocación directa en esquema aislado: publicación
  retirada deja de mostrarse; URL anterior da 404; asignación revocada desaparece del
  listado y el detalle oculta la información previa al recibir el rechazo.
- Capturas client-progress-360.png y client-progress-1440.png revisadas visualmente;
  tras descargar, foco vuelve al botón. Fixtures eliminados al terminar las pruebas.
- typecheck, lint y build aprobados; migración y permisos runtime aplicados localmente.

No se crearon clientes, asignaciones, publicaciones ni archivos de muestra en la base de
desarrollo. No hay editor de publicaciones/asignaciones ni proveedor documental productivo:
son alcance de especificaciones posteriores. Sin despliegue ni acceso nuevo a Railway.
El siguiente bloque de tareas es US5: experiencia móvil/listados y validación transversal;
las tareas previas abiertas conservan sus límites documentados. No declarar toda la spec
completa ni cumplimiento de rendimiento/axe/Safari/teclado virtual físico todavía.

Comprobación final local US4: /health/ready 200, /api/v1/client/projects sin sesión 401,
ruta privada de objeto 404 y frontend /cliente/proyectos 200. Bundle productivo sin fixtures
ni rutas de pruebas; teardown eliminó .e2e-schema.json. Sin hooks after_implement y sin
repositorio Git todavía. Revisión final de tipos y lint aprobada tras cambios de foco.

## Experiencia móvil, listas y accesibilidad — US5 (2026-12-03)

T046, T047, T049, T050 y T051 implementadas y verificadas. T048 ya estaba completada.
T052 permanece abierta: cobertura automatizada y revisión visual realizadas, falta
recorrido manual en teléfono físico/teclado virtual real y Safari. No se modifica la
checklist documental (16/16); sin hooks before/after_implement.

Cambios:
- Extracción de use-user-list, useListFilters, useListPosition y Pagination. Filtros en URL,
  debounce 300 ms, AbortSignal, paginación normalizada en URL si desaparece la página,
  posición conservada al volver y estados de error con reintento. Tarjetas móviles y tabla.
- Query keys por usuario/authorizationVersion/recurso/parámetros; limpieza de consultas
  del contexto anterior al cambiar identidad/versión. gcTime=0 global evita reutilizar
  datos protegidos al remontar; sin keepPreviousData entre contextos. Reintento máximo
  de dos lecturas transitorias; ningún 4xx y ninguna mutación se reintenta automáticamente.
  Un 401 de consulta dispara revalidación de sesión; fallo de red no anuncia cierre.
- Preferencia de sidebar extraída a Zustand sin credenciales ni permisos. Área sigue en
  URL y se valida remotamente; no es autoridad de autorización en el almacén de interfaz.
- Detalle de usuario y vistas de permisos/auditoría/sesiones ocultan datos cuando la
  lectura falla, evitando que una respuesta anterior permanezca visible tras el rechazo.
- Componentes comunes Feedback/FieldError y ConfirmAction. Invitaciones, áreas/cargos,
  nombre y contraseña tienen mensajes asociados a campos y aria-invalid. Un fallo de
  envío conserva valores no sensibles; no duplica la mutación. El primer campo inválido
  recibe foco. Descripciones de confirmación asociadas por aria-describedby.
- Confirmación nativa modal con ciclo Tab/Shift+Tab, Escape y retorno de foco; panel
  inferior en móvil, centrado en escritorio. Se corrigió el ciclo inverso de foco.
- Contraste corregido en correos/áreas de tarjetas, tabla y fecha de sesiones; se conserva
  logo y paleta corporativa. Foco visible, enlaces táctiles y texto largo con ajuste.

Pruebas y evidencia:
- Antes de cambios: fallos reproducibles de contraste con axe y URL reteniendo page=999.
  Durante la revisión se identificó y corrigió contraste de fecha de sesiones y ciclo Tab.
- pnpm test:unit: 23 casos aprobados; incluye aislamiento de claves y política de retry.
- pnpm test:integration: 44 casos aprobados sobre PostgreSQL aislado.
- pnpm test:e2e: 31 casos aprobados en Chromium; total automatizado: 98 casos.
- Axe 4.14.1: 28 análisis, cero infracciones detectadas con tags wcag2a/wcag2aa/wcag21aa/
  wcag22aa y sin deshabilitar reglas. Cuatro anchos (360/390/768/1440), siete estados/vistas:
  login, Usuarios, errores de invitación, confirmación, Perfil, Proyectos y avance cliente.
  Los JSON de infracciones se adjuntan al informe Playwright. No es certificación WCAG
  ni sustituye evaluación de lector de pantalla, criterios manuales o navegador real.
- responsive.spec.ts: accesos por rol, Más, foco al navegar, controles de navegación
  >=44 px, reserva inferior >=100 px, botón final accesible al desplazar, sidebar
  colapsable y ausencia de desbordamiento horizontal en cuatro tamaños.
- Teclado móvil SIMULADO: VisualViewport de 850 a 400 px con input enfocado oculta barra
  inferior; restaurar viewport la muestra. No se afirma uso de un teclado físico real.
- accessibility.spec.ts: validación asociada, foco de primer error, conservación del
  formulario tras 503, diálogo por teclado, Tab/Shift+Tab/Escape y retorno al disparador.
- list-context.spec.ts: debounce único, filtros y posición al volver, página que desaparece
  al retirar seis filas del filtro en esquema aislado (26 a 20), corrección de página 3 a 2,
  rechazo 404 sin detalle anterior y respuesta tardía de administrador tras logout/entrada
  con otra cuenta sin exposición. El fixture se restaura al terminar.
- project-scope.spec.ts conserva prueba de respuesta tardía al cambiar de área; portal
  cliente y MFA/Usuarios mantienen regresiones aprobadas tras cambios de caché.
- Capturas confirmation-360.png y confirmation-1440.png revisadas visualmente, panel
  inferior y modal centrado, texto legible, foco visible y acciones sin recorte.
- typecheck, build aprobados; lint verificado por separado al finalizar. No se cambiaron
  esquema/negocio del backend ni datos locales reales. Sin despliegue Railway.

SC-003: evidencia automatizada para los recorridos anteriores a los cuatro anchos,
pero validación global pendiente de dispositivo físico. Para cerrar T052 faltan Safari,
lectura manual con teclado/lector de pantalla y teclado móvil real: comprobar entrada,
rotación, barras del navegador, safe area y que foco/acciones permanezcan visibles.
No se afirma SC-004/p95 ni capacidad de carga a partir de estas pruebas funcionales.
El siguiente bloque técnico es T053–T058 (Redis opcional, infraestructura y validación
transversal), manteniendo pendientes de criterios anteriores explícitos.

## Incremento de infraestructura y rendimiento — 2026-12-03

Redis 6.4.0 fijado en lockfile. Adaptador opcional con deadline total de 100 ms,
circuito de 30 s, una prueba de reconexión, sin cola ni reintentos automáticos.
Límite de tamaño/TTL y namespace de referencias públicas; ninguna ruta de auth,
usuarios o publicaciones consulta Redis. Cinco pruebas nuevas: ausencia de configuración,
socket silencioso/circuito, readiness/liveness, Redis real/TTL y sesión/límites persistidos
entre instancias API y conexiones PostgreSQL. No se afirma caché activa de negocio.

API y worker comparten Dockerfile/imagen, con dist y dependencias de producción;
los entry points de pruebas no se copian al runtime. Nginx y Node ejecutan sin root.
Worker independiente en producción, cierre ordenado y pool de dos conexiones.
Migrador con advisory lock y deadline global de 300 s; solo API tiene pre-deploy.
Configuraciones Railway revisables, sin servicios creados, credenciales solicitadas ni despliegue.

Prueba local `container-smoke.ts`: non-root en tres contenedores, UI servida, login,
atributos Secure/HttpOnly/SameSite=Lax, sesión preservada tras reinicio real de API,
Origin ajeno rechazado y cabeceras IP falsificadas sin eludir el límite. El worker entregó
un mensaje sintético a Mailpit. La prueba no certifica TLS real ni IP del borde Railway.
Dos pruebas unitarias adicionales cubren confianza del proxy y rechazo de acceso directo.

`restore-test.ps1`: pg_dump/pg_restore sobre dos bases UUID nuevas del PostgreSQL de
pruebas; 8 migraciones, 25 tablas y marcador sintético conservados. Bases/archivo temporal
eliminados por la misma ejecución; no se restaura encima de novatecx ni novatecx_test.
Runbook en docs/operations.md con SMTP/dominio/recursos, secretos, grants, backups y límites.

CI con acciones fijadas por SHA y credenciales efímeras de servicios de prueba: instalación
congelada, lint/tipos, unitarias (incluyen contratos), integración real/contratos HTTP,
build, Chromium E2E e imágenes Docker. No despliega. Ejecución alojada pendiente de remoto.

### Optimización comprobada por carga

Primera ejecución válida: 10.000 usuarios, 20 VU/5 min, páginas de 25; 3352 solicitudes,
0 errores HTTP, API p95 3,17 s y UI p95 4,89 s. No cumplió SC-004. Evidencia conservada
en docs/evidence/load-api-before.json y load-ui-before.json. Corridas de preparación con
pageSize no permitido fueron descartadas y no se cuentan como validación de rendimiento.

Cambios: índice `lower(name), id` (migración 0007), selección materializada de la página
antes de consultar relaciones y fixture con pool 10 como producción/ANALYZE tras sembrar.
La primera ejecución usaba pool 4 de integración y coincidió parcialmente con comprobaciones
locales; la comparación no aísla causalmente cada optimización. La pasada final usa la
configuración documentada. No se usa Redis ni se cambia el alcance de autorización.
Migración 0007 aplicada también al entorno local de desarrollo, sin cambiar usuarios.

La segunda medición UI bajo carga: 25 observaciones, Chromium, build de producción,
10 Mbps/100 ms; p95 **1435 ms**, por debajo de 2 s. Cada muestra abre una página distinta
y espera conteo y 25 filas visibles. Evidencia: docs/evidence/load-ui-after.json.
El resultado es local y no certifica la infraestructura Railway.

Pasada final k6 completada: 20 VU durante 5 minutos, **22.519 solicitudes**, **0 errores**,
45.038 comprobaciones aprobadas, API p95 **107,97 ms**, media 65,27 ms y máximo 871,17 ms.
Umbrales de errores/checks/latencia aprobados. Evidencia íntegra agregada sin cookies:
docs/evidence/load-api-after.json. El fixture fue detenido y su esquema/sesión temporal
eliminados. SC-004 queda comprobado para este dataset local (un admin y 9.999 perfiles
pendientes, sin asignaciones), no para todos los futuros módulos ni tamaños de Railway.

### Regresiones y límites restantes

Tipos, lint, build, 25 unitarias y 49 integración aprobados tras la consulta nueva.
En E2E se detectó contraste insuficiente en el estado de carga y un timeout al abrir login
de cliente sin proyectos. Se oscureció `.empty-state`; se repitieron los cuatro tamaños
de accesibilidad y todo portal cliente: 10/10 aprobados. Sin cambios a logos ni paleta de marca.
La prueba de rendimiento se ejecuta separada y se omite intencionalmente en E2E normal.

Trazabilidad: FR-001/007/012 conservan pruebas de MFA, revocación y último administrador,
con pendientes contractuales y distinción intentos/fallos de T021. FR-002–006/008/011
mantienen pruebas de usuarios, aislamiento, cliente, auditoría y perfil. FR-009/SC-003
tienen revisión automatizada a cuatro tamaños, pero T052 sigue abierto por Safari,
teclado virtual/lector y dispositivo físico. FR-010/SC-004 usan ahora carga medible.
SC-005–007 conservan evidencia de invitaciones, auditoría/perfil/bootstrap previa.
T030 sigue abierto por GIN/pg_trgm; T014 por composición shadcn. Los criterios contractuales
pendientes de T012/013/015/016/024/025/026 no se cierran con infraestructura.
No se declara la especificación completa ni el sistema listo para producción.

Cierre del bloque: regresión E2E completa repetida, **31 aprobadas** y una omitida
intencionalmente (rendimiento, aprobada en su configuración separada). Total: **106 pruebas
automatizadas aprobadas** contando 25 unitarias + 49 integración + 31 E2E + 1 rendimiento.
Imágenes finales reconstruidas y smoke de contenedores repetido correctamente con ellas.
No quedan contenedores de smoke/carga, sesión temporal ni esquemas de esas ejecuciones.
T053–T058 cerrados en su alcance local; las casillas previas abiertas conservan sus pendientes.

## Cierre de seguridad y autenticación — 2026-12-03

Alcance autorizado: corregir login por fallos, completar recuperación/revocación/permisos
y manejar indisponibilidad de PostgreSQL. Sin usuarios reales modificados ni despliegue.

Pruebas nuevas antes del cambio reprodujeron dos fallos de comportamiento: el sexto login
correcto recibía 429 y la lectura protegida con DB inaccesible recibía 500. También se
detectó el logger nativo incluyendo parámetros SQL; solo se usaron sesiones sintéticas,
eliminadas con su esquema. Se desactivó ese logger y se verifican registros sanitizados.
Otra prueba detectó ausencia de manejo de errores de conexiones inactivas del pool.

Cambios y evidencia:

- Login: reserva atómica de ambos contadores persistentes (IP 50/IP+correo 5, 15 min),
  devolución al acertar o ante error de servicio, sin borrar fallos anteriores. La operación
  de hashing no mantiene una transacción abierta. Concurrencia entre dos instancias:
  cinco verificaciones fallidas y cuatro solicitudes 429; sin superar el presupuesto.
  Límite por IP probado con 50 correos distintos, expiración y refund tras 503/excepción.
  Claves HMAC. Limitador nativo por proceso desactivado; límite HTTP general conservado.
- Recuperación: dos solicitudes concurrentes con el mismo token producen un éxito y
  un rechazo; contraseña anterior deja de funcionar y todas las cookies previas se invalidan.
  Token vencido y reutilizado rechazados. Logout rechaza reutilización de cookie.
- Permisos: matriz HTTP de diez rutas administrativas con aceptación del administrador
  con MFA, 401 anónimo, 403 sin MFA y 403 no administrador. Auditoría sin secretos;
  revocar sesiones de un usuario no revoca al actor. Degradar un administrador corta
  su acceso inmediatamente con la misma sesión. Se mantienen pruebas de aislamiento
  por área, cambios de permiso, último administrador y DTO strict.
- PostgreSQL: 503 sin SQL/credenciales para lectura y login ante conexión rechazada;
  fallo inyectado a mitad de escritura revierte nombre, versión y auditoría y permite
  reintentar después. Desconexión real de un backend de prueba inactivo mediante
  pg_terminate_backend: evento controlado y siguiente consulta con conexión nueva.
- Navegador `auth.spec.ts`: recuperación por formulario, dos sesiones abiertas revocadas,
  enlace de un solo uso, login con contraseña nueva y cookie de logout rechazada. La
  contraseña sintética se restaura para los demás tests; no se toca la cuenta real.

Verificación: **26 unitarias + 61 integración + 32 E2E = 119 aprobadas**; tipos, lint
y build aprobados. La prueba de carga sigue separada y no se repitió: sus métricas anteriores
no se presentan como una nueva medición del login. El caso de integración que esperaba
200 en revoke-sessions se corrigió a 204, como define el contrato; no fue un fallo del endpoint.
Los contratos de rutas ya existentes se ampliaron después de su implementación; no se afirma
test-first retrospectivo. Los fallos de login/503/pool sí se observaron antes de corregirlos.

Límite operativo: solicitudes en curso reservan cupo; si el proceso cae, la reserva puede
permanecer hasta fin de ventana. PostgreSQL inaccesible deniega acceso, nunca habilita un
fallback de permisos. IP real/TLS en Railway y revisión física/Safari siguen pendientes;
este cierre local no equivale a certificación productiva ni cierre total de las 58 tareas.

Verificación Docker pendiente para este cambio: dos reconstrucciones de la imagen API
fallaron por timeout en `pnpm install --frozen-lockfile`, durante descarga de dependencias.
No se obtuvo una imagen actualizada ni se ejecutó su smoke test; la imagen local anterior
no valida estos cambios. El smoke test quedó ajustado a cinco logins fallidos permitidos
y 429 en el sexto. No se desplegó ni se cambió infraestructura en Railway.

## Validación de cierre local y ajustes móviles — 2026-12-03

Checklist documental: 16/16, sin modificar marcadores; sin hooks de extensión.
No se alteró la cuenta del administrador ni datos reales. El alcance sigue siendo
identidad/accesos; la gestión completa de proyectos requiere su siguiente especificación.

### Experiencia móvil

- Reproducción antes del cambio: entrar en horizontal y rotar a vertical dejaba
  visible la barra inferior al simular apertura del teclado. Referencia de altura
  corregida al cambiar ancho, sin tratar el zoom como teclado.
- Texto de controles móviles y filtros elevado a 16 px. Marca y colores conservados.
- Regresión completa Chromium: 33 E2E aprobadas, una prueba de carga omitida por diseño.
  Axe sin infracciones en los recorridos de login, usuarios, errores de invitación,
  confirmación y perfil a 360/390/768/1440 px; foco, Escape y navegación comprobados.
- Capturas persistentes de datos sintéticos en [evidence/mobile](evidence/mobile):
  detalle y confirmación en los cuatro anchos. Se revisaron visualmente móvil y escritorio.
- T052 permanece abierta: falta teléfono físico, teclado virtual real, Safari y lector
  de pantalla. Ni axe ni el viewport simulado se presentan como revisión manual completa.

### Pendientes SDD de seguridad

- T012: prueba previa reprodujo 500 para un cuerpo >256 KiB. Ahora 413 con envelope
  sanitizado, requestId y no-store. Matriz 401/403/404/409/429/503 y Retry-After verificada.
- T016: consumo concurrente, expiración y rollback ya cubiertos en `invitations.test.ts`;
  `mail.test.ts` añade recuperación de lease vencida, exclusión mientras está vigente y
  protección frente al fallo tardío del worker anterior. Estos archivos consolidan
  la tarea prevista como `invitation.test.ts`; no se afirma test-first retrospectivo.
- T026: `users.test.ts` consolida la tarea prevista como `access-concurrency.test.ts`.
  Dos degradaciones, dos desactivaciones y caso mixto preservan un administrador;
  edición concurrente con versión vieja produce un solo cambio/auditoría. Dos sesiones
  abiertas reflejan la concesión y retirada del permiso de un rol compartido. Se conserva
  la prueba de invitación idempotente concurrente y conflicto de cuerpo.
- Tipos, lint y build local aprobados. Suite unitarias/integración: 92/93 en primera
  ejecución; Redis real excedió su presupuesto de 100 ms durante builds concurrentes.
  Repetición aislada del archivo: 5/5 aprobadas sin cambios al timeout ni a sus pruebas.
  En total se verificaron 28 unitarias, 65 de integración y 33 E2E (126 casos distintos).
- Permanecen abiertas T014 (composición shadcn), T015 (cierre de matriz auth y evidencia
  histórica de test-first), T030 (GIN/pg_trgm) y T052 (verificación manual real).
  No declarar esta especificación completamente cerrada.

### Docker

- Imágenes API y web reconstruidas correctamente con las versiones fijadas. Se resolvió
  el bloqueo anterior de descargas mediante caché del store, menor concurrencia y evitando
  descargar otra copia de Node en el builder; detalle en `docs/operations.md`.
- La prueba de contenedores detectó además que Nginx devolvía HTML sin no-store para
  cuerpos grandes. Se añadió su respuesta 413 JSON sanitizada con requestId y no-store.
- `pnpm exec tsx infra/scripts/container-smoke.ts`: aprobado y limpieza completada.
  Verifica API/web/worker sin root, proxy, 413, atributos Secure/HttpOnly/SameSite,
  rechazo de origen, cinco fallos de login y 429 en el sexto pese a cabeceras IP falsas,
  persistencia de sesión al reiniciar la API y entrega exclusivamente a Mailpit local.
- La limitación Docker registrada en el cierre anterior queda resuelta para estas imágenes.
  Continúan pendientes TLS/IP reales del borde Railway. No se crearon servicios remotos.

## Cierre técnico de componentes, autenticación y búsqueda — 2026-12-03

Checklist documental 16/16 sin modificaciones; sin hooks de extensión. El usuario confirmó
iPhone para la revisión física. T014, T015 y T030 quedan cerradas funcionalmente;
T052 permanece abierta y la especificación no se declara completamente validada.

### Componentes shadcn (T014)

Adaptación manual new-york/Radix: Button con cva/Slot, Input y Dialog reutilizables,
cn con clsx/tailwind-merge, tokens Tailwind 4, components.json y alias TypeScript/Vite.
React Hook Form mantiene refs, estados y errores. Se reutilizan en las pantallas actuales;
selects/checkboxes y navegación siguen nativos. ConfirmAction ahora compone Radix:
portal, foco inicial en Cancelar, ciclo de Tab, Escape y retorno, con panel inferior móvil.
Radix slot 1.5.0 y dialog 1.3.1 fijados en manifiesto/lockfile. Logo/paleta originales
conservados. Fuentes y licencia: [guía de componentes](../../docs/ui-components.md).
Capturas de detalle/confirmación actualizadas en `evidence/mobile`.

### Autenticación (T015)

Ocho casos nuevos sobre PostgreSQL real: cierre de signup y rutas nativas administrativas,
cookies de producción/cookie manipulada, expiración normal y absoluta, cuentas pending/inactive
sin enumeración ni correo de recuperación y enlaces emitidos antes de cambiar el estado.
Un enlace previo puede cambiar contraseña, pero no activa la cuenta ni permite iniciar sesión.
Se conservan las pruebas existentes de MFA, recuperación única, logout y revocación.
La nueva prueba reprodujo ausencia de Cache-Control en login: la respuesta nativa reemplazaba
la cabecera preparada. El middleware ahora impone no-store también después del handler.

Ajuste explícito de trazabilidad de T015: el requisito funcional está verificado; se sustituyó
la afirmación de que toda la matriz se escribió antes de la implementación por evidencia
distinguida. Solo no-store y los fallos anteriores registrados tuvieron rojo/verde observado;
las demás pruebas añadidas son regresiones de código existente. No se reescribe la historia.

### Índices y migración (T030)

`0008_user_search_trigrams` instala pg_trgm en extensions y agrega índices GIN sobre
name/email, con provisión serializada y opclasses calificadas. Schema Drizzle, snapshot y
journal sincronizados; migración aplicada solo en la base local novatecx tras comprobar
host, puerto y nombre. No cambia cuentas, contraseñas, roles ni datos de negocio.

Prueba sobre 10.000 usuarios sintéticos: búsqueda mixta por nombre/correo, literal %, conteo
y ajuste de página. Se observó Seq Scan antes de los índices y tras la carga masiva con
lista GIN pendiente. Después de VACUUM ANALYZE, PostgreSQL elige ambos índices sin forzarlos.
Comparación dentro del fixture (retirada transaccional de índices para baseline y rollback):
10,98 ms/164 bloques frente a 0,096 ms/20 bloques. Una muestra de SELECT de IDs en memoria,
no p95 de API/UI ni promesa bajo carga. [Planes completos](evidence/search/user-search-plan.json).
La carga concurrente de cinco minutos no se repitió.

### Validación

- 28 unitarias + 74 integración/contrato = 102 aprobadas; 33 E2E aprobadas, una de carga
  omitida por diseño. Total: 135 casos. Tipos, lint y build aprobados.
- Primer intento paralelo: tres fallos por contención en siembra masiva y Redis. Archivos
  de integración ahora secuenciales; la concurrencia dentro de cada caso permanece real.
  La suite completa pasó sin subir el timeout de Redis ni el de consultas productivas.
- Primer recorrido axe 768 agotó 30 s al llegar al último análisis. Tiempo total de esos
  recorridos ampliado a 60 s por sus cinco análisis; aserciones sin relajar. Reejecución
  completa aprobada; capturas revisadas, no equivalentes a Safari/VoiceOver físico.
- Restauración aprobada en bases aisladas: nueve migraciones, 25 tablas con fixture,
  datos sintéticos intactos, extensión y dos índices GIN presentes.
- Build frontend avisa chunk inicial >500 kB: 525,45 kB minificado/171,21 kB gzip.
  No se oculta la advertencia ni se afirma nueva medición de carga de la interfaz.
- Revisión real pendiente: Safari, teclado, indicador de inicio, rotación y VoiceOver
  en iPhone. Procedimiento y necesidad de entorno HTTPS en `docs/ui-components.md`.
- Imágenes API/web reconstruidas con el lockfile actual y la migración 0008.
  Smoke de contenedores aprobado, incluida la nueva aserción no-store del login;
  API/web/worker sin root, origen/IP/cookies, reinicio y correo local. Limpieza completada.
  Sin despliegue en Railway ni cambios de credenciales reales.
