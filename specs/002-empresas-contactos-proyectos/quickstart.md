# Validación local — bloque 002

Guía para ejecutar después de implementar las tareas. Ninguna comprobación de este bloque se declara ejecutada aquí.

## Preparación

Usar Node/pnpm fijados en package.json y Docker local. Leer docs/operations.md y configuración de pruebas existente. No imprimir .env ni credenciales. Confirmar que pruebas apuntan a novatecx_test, no a novatecx. Usar cuentas y correos sintéticos en Mailpit; no modificar el administrador real.

Comandos existentes, desde raíz:

```powershell
pnpm install --frozen-lockfile
pnpm typecheck
pnpm lint
pnpm test:unit
pnpm test:integration
pnpm test:e2e
pnpm build
./infra/scripts/restore-test.ps1
```

No ejecutar db:migrate a ciegas: usa MIGRATION_DATABASE_URL. Antes de migrar desarrollo, inspeccionar host/puerto/nombre sin mostrar credenciales, hacer respaldo y ejecutar el preflight de T002. Fixtures nuevos solo en base de pruebas. Seguir tareas para agregar pruebas, no asumir que los comandos existentes ya verifican bloque 002.

## Escenarios de demostración

1. US1: crear empresa sintética con RUT de prueba válido; buscar, editar, volver a página anterior, intentar duplicado normalizado, archivar y restaurar. Esperar un solo registro, conflictos claros y contexto conservado.
2. US2: dos contactos de áreas externas distintas; confirmar que no se crean cuentas. Intentar contacto de otra empresa y cambio de empresa: denegar. Correo comercial compartido no crea identidad compartida.
3. US3: proyecto Redes/Eléctrica con contactos comunes y exclusivos; comprobar vistas de cada área, administrador y usuario sin permisos. Intentar escritura cruzada, quitar última área y quitar área con contenido: denegar. No filtrar conteos ni selectores.
4. US5: recorridos a 360/390/768/1440, teclado, foco y axe; guardar capturas sin datos reales. Safari físico sigue pendiente por decisión del usuario.
5. US4: invitar contacto a proyecto A vía Mailpit, aceptar y verificar acceso publicado; B permanece oculto. Vincular cliente existente requiere acción explícita. Archivar contacto/empresa/proyecto y comprobar lista, total, progreso y descarga; restaurar no reactiva acceso.
6. Carreras: archivo contra creación/asignación/aceptación; versión antigua; dos creaciones idénticas; fallo de DB antes de commit. Esperar integridad, un solo efecto y error sanitizado sin éxito falso.
7. Revocar permisos globales mientras la sesión sigue abierta: siguientes operaciones y reintentos idempotentes ya no autorizados. Rol de área no concede permiso global.

## Rendimiento y recuperación

T029 crea fixtures sintéticos aislados: 10k empresas, 30k contactos, 20k proyectos; 20 usuarios/5 minutos. Medir tiempo desde acción de búsqueda hasta contenido visible, no solo latencia HTTP; registrar p50/p95, errores, equipo/conexión, páginas profundas y búsquedas sin coincidencias. Repetir con Redis no disponible; restaurar configuración. EXPLAIN con parámetros representativos, sin desactivar planner para fingir uso de índice.

T030 verifica respaldo/restauración con nuevas relaciones, triggers, índices y permisos. No eliminar datos reales al limpiar fixtures. Usar base aislada identificada y validada.

SC-001 requiere recorrido cronometrado con datos preparados; SC-006 necesita cinco participantes representativos y al menos cuatro respuestas correctas. Registrar como pendiente hasta tener participantes.

## Evidencia

Crear validation.md al ejecutar pruebas: comandos y resultados reales, fecha, alcance y límites; capturas en evidence/mobile, carga en evidence/performance y restauración en evidence/restore. No sustituir ejecución por una marca documental. No desplegar Railway como parte de estas comprobaciones.


### Recorrido disponible: Proyectos (US3)

1. Ingresar como administrador con MFA; abrir Proyectos → Crear proyecto.
2. Seleccionar empresa activa, nombre y al menos un área. Crear y abrir la ficha.
3. Editar datos comunes; entrar al apartado y guardar su descripción.
4. Asociar un contacto de la misma empresa como general o exclusivo de un área.
5. Comprobar con un usuario de área que no vea apartados/contactos exclusivos de otra.
6. Iniciar/finalizar o archivar con confirmación. Archivar revoca acceso del cliente; reabrir no lo restituye.
7. Consultar proyectos desde una ficha de empresa y probar búsqueda, estado y paginación.

Permisos globales nuevos se asignan en Usuarios y accesos; no se conceden por pertenecer a un área.
Creación también requiere consulta de empresas; gestión de contactos requiere consulta global de contactos.
La prueba física Safari/iPhone sigue pendiente, separada de las comprobaciones automatizadas.

## Acceso cliente y comprobaciones finales

Desde Contactos de empresas → ficha → Acceso al portal, elegir proyectos de su empresa e invitar.
El envío requiere clients.invite, clients.assign, projects.read_global y contacts.read, además de MFA reciente.
Vincular una cuenta cliente activa existente está reservado al administrador y no asigna proyectos.
Cambiar el correo comercial del contacto no cambia el correo de autenticación de la cuenta.
Archivar contacto revoca asignaciones, sesiones e invitaciones; restaurarlo no concede acceso.

Carga aislada (ejecutar sin otras suites simultáneas y después de pnpm build):

```powershell
$env:NOVATECX_BUSINESS_LOAD='1'
pnpm exec playwright test --config tests/load/business.config.ts
Remove-Item Env:NOVATECX_BUSINESS_LOAD
pnpm exec tsx infra/scripts/restore-test.ts
pnpm exec tsx infra/scripts/business-persistence.ts
```

La carga crea un esquema temporal en novatecx_test y 20 cuentas sintéticas; nunca apunta a la base principal.
Su archivo .load-business-session.json contiene sesiones de prueba: no abrirlo ni compartirlo.
Si una interrupción impide la limpieza, ejecutar el teardown validado:
`pnpm exec tsx tests/load/business-cleanup.ts`.
Los escenarios comprueban Redis disponible e inaccesible en un puerto aislado; estos directorios
consultan PostgreSQL directamente. No se afirma que Redis acelere consultas ni sustituya la base de datos.
La prueba Docker crea y elimina únicamente un contenedor y volumen etiquetados por la propia ejecución.
