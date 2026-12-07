# Quickstart de validación previsto

Esta guía combina pasos locales disponibles con escenarios de la entrega prevista.
Ya funcionan Docker, migraciones, seeds de referencia, lint, typecheck, build, pruebas
unitarias, integración PostgreSQL, bootstrap, MFA y administración con pruebas de navegador.
Las consultas mínimas de proyectos/clientes tienen pruebas de aislamiento y navegador;
carga local validada; accesibilidad manual, proveedores productivos y despliegue siguen pendientes.
Consultar [estado real](validation.md) antes de utilizar esta guía.

Bloque de seguridad reproducible: `pnpm exec vitest run --project integration apps/api-ordenes/tests/integration/security-closure.test.ts`
y `pnpm exec playwright test tests/e2e/auth.spec.ts`. Usan únicamente fixtures aislados:
no restablecen contraseñas ni revocan sesiones de usuarios locales reales.

## Prerrequisitos

Node 24 LTS, pnpm fijado por packageManager, Docker Engine/Compose accesible, navegador Playwright.
El proyecto usa Node 24.23.0 mediante pnpm, sin sustituir Node global. Docker Desktop/WSL
instalados y operativos después del reinicio autorizado.
Usar PostgreSQL, Redis y Mailpit locales con datos sintéticos. Nunca usar producción para pruebas.

## Secuencia después de implementar scaffold

Desde raíz del proyecto, en PowerShell:

```powershell
pnpm install --frozen-lockfile
# Solo si no existe .env; nunca sobrescribir los secretos locales existentes.
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
# Completar secretos locales y URLs conforme al ejemplo, sin pegarlos en el chat.
docker compose --env-file .env -f infra/compose.yaml up -d
pnpm db:migrate
pnpm exec node infra/provision-local-db.mjs
pnpm db:seed:reference
# Solo para el primer administrador; no reemitir si ya hay una invitación utilizable.
# pnpm admin:bootstrap "Nombre" "correo@empresa.cl"
pnpm dev
```

El bootstrap recibe nombre/correo como argumentos y crea la invitación privada, entregada
por Mailpit; no usa contraseña por defecto. El enlace se consume y luego se completa MFA.
No se siembran cuentas reales/de prueba automáticamente fuera del entorno de tests.
Variables previstas: DATABASE_URL, REDIS_URL opcional, BETTER_AUTH_SECRET, APP_ORIGIN,
SMTP_HOST/PORT/USER/PASSWORD/FROM, OUTBOX_ENCRYPTION_KEY y SECURITY_KEY_SECRET.
Credenciales DB de migraciones separadas de runtime. Variables frontend públicas no contienen secretos.

## Verificación automatizada prevista

```powershell
pnpm lint
pnpm typecheck
pnpm test:unit
pnpm test:integration
# pnpm test:contract: runner separado pendiente; pruebas HTTP actuales en test:integration
pnpm build
pnpm test:e2e
# pnpm test:load: pendiente
```

Integración/contrato: PostgreSQL real migrado, no mocks de aislamiento. Entorno de pruebas
separado con nombre permitido y guardas antes de resetear fixtures. Fallo debe salir con código !=0.
Carga: 10.000 usuarios ficticios, 20 concurrentes 5 min; separar latencia API de tiempo visible
medido en navegador con 10 Mbps/100 ms. Guardar resultados y configuración exacta.

## Escenarios de aceptación

| Caso | Procedimiento | Resultado esperado |
|---|---|---|
| US1 / FR001 | Consumir invitación dos veces, reset expirado, logout y reutilizar cookie | Segundo consumo/reutilización rechazados; sin enumeración |
| US2 / FR002–004,007–008,012 | Invitar, reasignar y desactivar; dos degradaciones admin simultáneas | Una cuenta; nuevo alcance inmediato; al menos un admin; auditoría |
| US3 / FR003–005 | Redes solicita ID/archivo/conteo de Eléctrica y cambia cabecera | Sin contenido ni metadatos de otra área |
| US4 / FR006 | Clientes A/B misma empresa; retirar publicación y reutilizar URL | Solo asignados/publicados; descarga nueva rechazada |
| US5 / FR009–010 | Filtrar página 3, abrir detalle, volver; doble submit | Contexto conservado y una sola operación |
| Perfil / FR011 | Editar nombre e inyectar role/membership en payload | Nombre editable; privilegios rechazados |
| MFA | Sesión sin segundo factor intenta gestionar usuarios | Solo enrolamiento/seguridad; gestión bloqueada |
| Correo | Simular fallo después de provisionar identidad y repetir invitación | Cuenta pendiente recuperable, sin duplicados ni activación parcial |
| Cache | Cambiar cuenta/área con petición pendiente | No mostrar respuesta del contexto anterior |
| Redis | Detener Redis y continuar lectura autorizada/login | Funciona con DB; sin permisos concedidos por fallo |
| DB | Detener DB durante lectura/escritura | Error controlado; sin éxito falso ni fallback de autorización |
| Reinicio | Reiniciar API tras guardar | Datos/sesiones persistentes; no resetea límites por instancia |

## Revisión móvil y accesibilidad

Ejecutar los flujos a 360,390,768,1440 px, además de un dispositivo móvil real cuando esté disponible.
Comprobar teclado virtual, safe areas, foco, labels, contraste, scroll y navegación inferior.
Registrar captura/evidencia por flujo; axe no reemplaza revisión manual ni prueba de teclado.
Medir tres invitaciones consecutivas por administrador: cada una <2 minutos excluyendo correo.

## Antes de staging/producción

Verificar cadena proxy/cookies, origen confiable, puertos privados, límites IP, secretos y logs.
Probar migración y recuperación desde backup. Configurar SMTP real y dominio; no enviar correos
reales en tests. Ejecutar health/readiness y rollback de aplicación compatible con migraciones.
Ningún servicio Railway se crea ni publica desde esta fase de planificación.

## Verificaciones implementadas para infraestructura

Desde la raíz, con los servicios locales activos:

```powershell
pnpm exec vitest run --project integration tests/integration/dependency-failure.test.ts
docker build -f apps/api-ordenes/Dockerfile -t novatecx-api:local .
docker build -f apps/novatecx-dashboard/Dockerfile -t novatecx-web:local .
pnpm exec tsx infra/scripts/container-smoke.ts
./infra/scripts/restore-test.ps1
```

La prueba de contenedores verifica producción con cookies inspeccionadas manualmente,
proxy, IP, reinicio y worker. No certifica TLS de Railway. No detiene los servicios locales
de desarrollo: crea sus propios contenedores y usa esquemas sintéticos de novatecx_test.
La restauración crea bases aisladas nuevas y solo elimina las creadas por la propia prueba.
Procedimiento de carga, variables Railway, credenciales separadas y límites de operación
en [docs/operations.md](../../docs/operations.md). Ejecutar carga antes de E2E normal
y conservar las métricas antes de que Playwright limpie test-results.

Las imágenes actuales se reconstruyeron y su smoke test pasó, incluidos login por fallos
y error 413 JSON del proxy. Los Dockerfiles conservan caché de dependencias entre intentos;
ver `docs/operations.md` para la provisión de Node durante el empaquetado.
Capturas sintéticas persistentes de móvil/tableta/escritorio: `evidence/mobile/`.

El bloque técnico actual añade componentes shadcn y nueve migraciones. La migración
0008 requiere permiso CREATE para provisionar pg_trgm en extensions; ver operations.md.
`pnpm test:integration` incluye también `apps/api-ordenes/tests/contract/` y ejecuta
archivos secuencialmente, conservando la concurrencia explícita dentro de cada caso.
La guía de revisión física para iPhone está en `docs/ui-components.md`.
