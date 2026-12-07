# Validación — bloque 002, incremento Empresas

Fecha de trabajo: 2026-12-04 (las herramientas locales mostraron ejecución nocturna al finalizar). Estado: primer incremento implementado; resto del bloque pendiente.

## Baseline y alcance

Revisadas nueve migraciones 0000..0008, contratos de proyectos, autorización por áreas, provisión de usuarios y fixtures aislados. No existe repositorio Git inicializado; no se crearon commits. Se verificaron exclusiones de secretos y artefactos; se agregó .local-backups a Git/Docker.

Se implementó Empresas: crear/listar/buscar/ver/editar/archivar/restaurar, normalización y validación RUT, unicidad, paginación, control de versiones, idempotencia, auditoría y permisos globales explícitos. Acceso en Más > Empresas, con marca existente y adaptación móvil. Administración de concesiones desde Usuarios > perfil interno > Permisos globales.

## Comprobaciones ejecutadas

- pnpm typecheck: aprobado; compilación TypeScript de API repetida después del último ajuste de búsqueda.
- pnpm lint: aprobado; ESLint de archivos ajustados repetido después del último cambio.
- pnpm build: aprobado. Se mantiene aviso del bundle inicial >500 kB (aproximadamente 526 kB minificado); no equivale a certificación de rendimiento.
- pnpm test:unit: 32 pruebas aprobadas, incluyendo protección de grants entre bases y catálogo global de solo lectura.
- pnpm test:integration: 78 pruebas aprobadas en 14 archivos. Después se añadió una prueba de restricciones DB y se reejecutó companies.test.ts: 5 aprobadas; total de casos distintos de integración verificados: 79.
- pnpm test:e2e: 34 aprobadas y una prueba de carga intencionalmente omitida. Cuenta sintética adicional companies@example.test; el total esperado de usuarios del fixture pasó de 41 a 42 sin alterar datos reales.
- Prueba dirigida companies.spec.ts: creación/validación de RUT, búsqueda, edición, archivo/restauración, vuelta con filtro, cuatro anchos y axe. Se añadió conflicto por edición simultánea: conserva valores y exige descartar/recargar explícitamente antes de usar la versión nueva.
- Preflight local: novatecx, 0 proyectos sin empresa y 0 asignaciones sin contacto. Solo lecturas; el código 2 bloquea futuras relaciones obligatorias cuando encuentre datos pendientes de mapeo.
- Respaldo local antes de migrar en .local-backups/novatecx-before-business-002.dump; excluido de publicación. Migraciones 0009 y 0010 aplicadas localmente, sin alterar administrador, contraseña ni MFA.
- Restauración aislada: 11 migraciones y 28 tablas, dato sintético conservado, extensión pg_trgm e índices previos presentes. Las migraciones incluyen la función de validación RUT. Las restricciones nuevas se verificaron además con fixtures de integración.
- API local /api/v1/companies respondió 401 sin sesión, confirmando ruta protegida montada.

## Casos nuevos cubiertos

RUT inválido/normalizado/duplicado concurrente; repetición idempotente y conflicto de cuerpo; versiones concurrentes; archivo/restauración; página fuera de rango; búsqueda literal; solicitud inválida y sin sesión; grants globales independientes de áreas; revocación antes de repetir una operación; cambios de permisos reservados al admin; rechazo DB de RUT inválido y de concesión global a cliente; preflight sin cambios en datos.

## Ajustes de implementación respecto de las tareas

- Los tests de contratos y grants se consolidaron en apps/api-ordenes/tests/integration/companies.test.ts; no se duplicaron archivos que probaran lo mismo.
- La primera ejecución unitaria falló al cargar el contrato aún inexistente; no se presenta como una prueba roja funcional. Los escenarios de integración fueron validaciones de implementación, no una ejecución TDD completa anterior al código.
- Los permisos por persona se muestran en UsersPage mediante GlobalPermissions.tsx, no junto a los permisos de roles de área en PermissionsPage. Esto evita confundir sus alcances.
- Se habilitaron únicamente las cuatro capacidades de Empresas. Las de Contactos/Proyectos/Clientes se agregarán con sus historias; no hay permisos funcionalmente vacíos ni concesiones automáticas.
- Las rutas se montan en index.ts, como el resto de módulos, y en el servidor E2E. createApp conserva middleware transversal.
- Se usa inicialmente el bloqueo de autorización existente para serializar escrituras con revocaciones. No se añadió Redis para almacenar resultados de Empresas.

## Pendientes registrados al cerrar Empresas (histórico)

T012..T031: Contactos, relaciones de proyectos/áreas, acceso cliente, validación de carga del bloque, revisión con participantes y recuperación ampliada. Las secciones Contactos/Proyectos de la ficha de empresa y la lectura contextual por área se entregarán con US2/US3; ahora el directorio requiere permiso global. No existen relaciones empresariales parciales habilitadas.

Safari físico/iPhone (T052 del bloque 001) sigue aplazado por decisión del usuario. Capturas y emulación no lo sustituyen. Sin despliegue Railway ni correo real. No se certificó SC-002 ni SC-006 de este bloque.

## Revisión final de operación y capturas

La comprobación con DATABASE_URL detectó falta de privilegios de runtime en las tablas nuevas. Se corrigió mediante runtime-business-grants.ts, integrado al migrador: solo concede DML necesario, catálogo de solo lectura y ejecución de validación RUT, al rol configurado y solo cuando ambas URL apuntan al mismo servidor/base. Verificación posterior: SELECT/INSERT/UPDATE autorizados, cero empresas locales y cuatro capacidades. No se otorga propiedad ni privilegios DDL.

La captura fullPage con scroll restaurado mostró una posición visual engañosa del encabezado fijo. Se corrigió la preparación de captura (scroll instantáneo y desenfoque), se reejecutó el recorrido y se inspeccionó visualmente companies-390.png. Capturas conservadas en evidence/mobile/. El recorrido con conflicto concurrente también aprobó.


## Incremento Contactos de empresas (US2)

Implementadas T012..T015: directorio y ficha, creación desde empresa o con selector paginado,
búsqueda por nombre/correo, filtro de estado, orden/paginación, edición con versión y archivo/restauración.
Los campos son nombre, cargo, área de la empresa, correo y teléfono; empresa obligatoria e inmutable.
Registrar contactos no crea usuarios ni invitaciones. Correo compartido permitido.

Migración 0011: company_contact, FK/índices/longitudes, cuatro capacidades globales contacts.*,
trigger de empresa inmutable y padre activo, y archivo de contactos al archivar empresa.
El servicio audita cada contacto afectado; restaurar empresa no reactiva contactos.
Los permisos de edición de contactos no requieren lectura global de empresas; creación sí la requiere.
La visualización contextual por área permanece para US3; directorio actual exige concesión global.

Validación de este incremento:

- Dos pruebas DB escritas antes del esquema fallaron por ausencia de company_contact y aprobaron después de la migración.
- Cinco pruebas de integración nuevas: correos compartidos sin cuentas, empresa inmutable, padre archivado,
  idempotencia/concurrencia, archivo/restauración en cascada, permisos explícitos y revocación.
- Integración completa: 84 aprobadas en 15 archivos. Unitarias: 32 aprobadas.
- Typecheck, lint y build aprobados. Se mantiene aviso previo de bundle inicial >500 kB.
- Recorrido E2E de Contactos aprobado: alta contextual y desde directorio, empresa paginada, edición,
  archivo/restauración, retorno con filtros y comprobación de que el número de usuarios no cambia.
- Accesibilidad axe y ausencia de desbordamiento a 360/390/768/1440 verificadas; controles de paginación
  pueden envolver en otra fila para evitar exceso de ancho móvil. Capturas contacts-*.png en evidence/mobile/.
- Se inspeccionó visualmente contacts-390.png; logo original y navegación inferior preservados.
- Respaldo previo .local-backups/novatecx-before-contacts-002.dump, excluido de Git/Docker.
- Migración aplicada localmente y privilegios runtime actualizados. Prueba con DATABASE_URL confirmó
  creación/lectura de contactos y cascada de archivo; toda la prueba se revirtió con ROLLBACK.
- Restauración aislada: 12 migraciones, 29 tablas. Se agregaron verificaciones de persistencia de contacto,
  trigger de archivo y ausencia de reactivación automática tras restaurar empresa.

El fixture E2E añade contacts@example.test; usuarios sintéticos iniciales pasan de 42 a 43.
No se modificaron cuentas, contraseña ni MFA reales. Sin Railway ni correo externo.
Próximo incremento: US3, Proyectos por áreas. T052 Safari físico y validación con participantes siguen pendientes.

Resultado final US2: regresión E2E completa con 35 aprobadas y una prueba de carga omitida intencionalmente. Total actual: 32 unitarias + 84 integración/contratos + 35 E2E = 151 pruebas aprobadas. Las tareas pendientes vigentes son T016..T031, más T052/Safari físico del bloque 001.


## US3 — Proyectos por áreas

Implementación de T016..T020: empresa obligatoria e inmutable, nombre/código únicos por empresa,
descripción y fechas, versiones, estados con confirmación, áreas participantes y contactos comunes o exclusivos.
Los formularios y la ficha se agrupan en ProjectManagement.tsx; AreaProject.tsx conserva listado/apartado.
Empresa y contacto se seleccionan con búsqueda y paginación; el listado admite empresa, estado, nombre/código.
La ficha de empresa enlaza sus proyectos. Logo/paleta y navegación inferior preservados.

Seguridad y persistencia:

- La migración 0012 agrega project_contact con FK compuestas y exige al menos un área al COMMIT.
- El cambio de empresa se rechaza en contratos y en PostgreSQL; áreas con contenido no se pueden retirar.
- Consultas y totales contextuales de empresas/contactos usan EXISTS por área, sin combinar permisos entre áreas.
- Permisos globales de proyectos separados de projects.update_area; no se otorgan automáticamente.
- Iniciar/finalizar exige update_global; archivar/reabrir exige archive. Reintentos idempotentes vuelven a
  comprobar el permiso original, incluso si ya cambió el estado del proyecto.
- Asociar/retirar contactos requiere manage_relations, read_global y contacts.read global.
- Archivo de proyecto desactiva client_project en la misma transacción. Listado, avance y descarga de cliente
  también comprueban proyecto y empresa vigentes. Reabrir no restablece asignaciones.
- Empresas con proyectos no archivados no se archivan. Mutaciones mantienen auditoría y control de versiones.

Validaciones realizadas:

- Prueba inicial roja de empresa/área obligatorias, seguida por implementación y aprobación.
- Integración cubre concurrencia, idempotencia, fechas, duplicados, última área, FK cruzadas,
  contactos comunes/exclusivos, permisos por área, revocación y archivo.
- Migración desde esquema 001 conserva cuenta existente y no fabrica empresas. Con proyectos sin empresa,
  detiene la migración sin alterar datos; requiere mapeo explícito antes de continuar.
- E2E de alta, edición, contactos, apartado, archivo y reapertura aprobado. Axe y overflow verificados
  a 360/390/768/1440; capturas projects-*.png en evidence/mobile/. Inspección visual de 390 px realizada.
- Se aislaron los proyectos de prueba de paginación por su empresa sintética para evitar que las altas de otro
  recorrido alteraran sus totales. El fixture agrega project-management@example.test (44 usuarios sintéticos).
- Respaldo local previo: .local-backups/novatecx-before-projects-002.dump, excluido de Git/Docker.
- Preflight local: cero proyectos sin empresa. Migración aplicada y privilegios runtime verificados con
  infra/scripts/verify-project-runtime.ts; todas las escrituras de esa comprobación terminan en ROLLBACK.
- Restauración aislada: 13 migraciones, 30 tablas; relaciones de proyecto y protecciones de última área y
  archivo de empresa verificadas después de restaurar.

No se modificaron credenciales ni MFA reales. Sin despliegue Railway ni envíos de correo externos.
US5 (T021..T023), US4 (T024..T028) y cierre final (T029..T031) siguen pendientes.
Safari físico/iPhone (T052 del bloque 001) permanece aplazado por decisión del usuario.

Resultado final US3: 32 unitarias + 93 integración/contratos + 36 E2E = 161 pruebas aprobadas.
Una prueba de carga omitida intencionalmente en el recorrido normal. Typecheck, lint y build aprobados;
permanece el aviso previo del bundle inicial de 527,63 kB (>500 kB).
T016..T020 cerradas. Frontend local :5173 y health/live de API :3000 responden HTTP 200.
No se encontraron hooks configurados en .specify/extensions.yml.

## US5 — Consolidación móvil

Implementación de T021 y pruebas T022:

- Más queda seleccionado, también para lectores de pantalla, dentro de Empresas/Contactos y opciones de administración.
- Proyectos conserva empresa, búsqueda, área, estado y página al abrir ficha/apartado o crear y regresar.
  Usa restauración de posición del listado; el foco del shell no fuerza scroll al cambiar de ruta.
- Campos de trabajo tienen texto de al menos 16 px; enlaces de retorno mantienen área táctil de 44 px.
- Formulario de proyecto usa los contratos compartidos, mensajes asociados al campo y foco en primer error;
  fechas invertidas se explican antes del envío. Contactos enlaza su error de empresa al selector.
- Edición del proyecto toma una versión explícita: un conflicto conserva el borrador y solo se reemplaza
  al elegir “Descartar edición y cargar datos actuales”. Un fallo 503 de alta conserva campos ingresados.
- tests/e2e/business-mobile.spec.ts recorre los tres módulos a 360/390/768/1440, valida axe, tamaño de
  controles/texto, teclado simulado, overflow, foco, estados de error y retorno con filtros.
- Una cuenta sin permisos globales no ve accesos a los directorios ni dispara consultas al entrar por URL.
- Fixture business-mobile@example.test añadido: 45 usuarios sintéticos iniciales. Sin usuarios reales nuevos.

T023: guion de comprensión y cronometraje preparado en evidence/usability.md; cinco sesiones pendientes.
SC-001/SC-006 no se declaran aprobados. La prueba física Safari/iPhone T052 sigue aplazada.
No hay cambios de esquema, permisos backend, dependencias, infraestructura o datos reales en este incremento.

Resultado US5 técnico: 38 pruebas E2E aprobadas, una prueba de carga omitida intencionalmente.
Typecheck, lint y build aprobados; aviso previo de bundle inicial >500 kB permanece.
Capturas business-mobile-{360,390,768,1440}.png guardadas en evidence/mobile/; 390 px inspeccionada visualmente.
T021 y T022 cerradas. T023 sigue abierta por las sesiones con participantes; guion listo.
No se repitieron pruebas de backend sin cambios: última referencia 93 integración/contratos y 32 unitarias aprobadas en US3.
Sin hooks de extensión configurados. Próximo incremento técnico: US4 (T024..T028).

## US4 — Invitación y acceso cliente explícitos

Implementación: contact_client_link inmutable y exclusivo por cuenta; client_project con empresa,
versión y FK compuestas. La migración 0013 se detiene si encuentra asignaciones antiguas sin mapeo.
La provisión transaccional reutiliza Usuarios y accesos. Invitación, vínculo, proyectos y outbox
se confirman juntos; no se devuelve el token en respuestas de administración.

- Permisos clients.invite/assign/link explícitos; cambios exigen MFA reciente incluso para usuarios no administradores.
- Vincular cuenta existente: solo administrador, perfil cliente activo, sin otro contacto; no asigna proyectos.
- Empresa/contacto/proyecto vigentes se verifican al asignar y al consultar total, lista, avance y descarga.
- Archivo de contacto revoca asignaciones, invitación pendiente, payload de outbox y sesiones.
  Reabrir empresa/contacto/proyecto no reactiva asignaciones.
- Aceptación revalida el vínculo; el worker descarta invitaciones revocadas antes de enviar.
- UI conserva logo, paleta, navegación móvil, controles accesibles y selecciones paginadas.
- Primera prueba falló por tabla ausente; después se implementó esquema y servicio.
- 100 pruebas de integración/contratos aprobadas. E2E específico aprobado: invitación por Mailpit,
  aceptación, A publicado visible/B oculto, descarga rechazada tras revocar y vínculo de cuenta existente sin proyectos.

Los resultados de cierre transversal y restauración se registran a continuación después de ejecutarlos.
Las cinco pruebas humanas fueron coordinadas por el usuario; no hay resultados todavía.

## Cierre técnico transversal — 4 de diciembre de 2026

Estado de comprobaciones ejecutadas después de US4 e índices 0014:

| Comprobación | Resultado |
|---|---|
| pnpm typecheck | Aprobado |
| pnpm lint | Aprobado |
| pnpm test:unit | 32 aprobadas |
| pnpm test:integration | 100 aprobadas, 18 archivos |
| pnpm test:e2e | 39 aprobadas; 2 cargas excluidas intencionalmente del recorrido normal |
| pnpm build | Aprobado; aviso de bundle inicial de 528,05 kB |
| Restauración pg_dump/pg_restore | Aprobada, 15 migraciones, vínculos/FK/triggers/índices/grants |
| Persistencia Docker | Aprobada tras reinicio de contenedor aislado |
| Privilegios runtime local | Aprobados, transacción revertida |
| Carga de los tres módulos | Aprobada: Redis disponible p95 753–760 ms; sin Redis 981–984 ms; cero fallos |
| T023, cinco participantes | Coordinación confirmada; resultados pendientes |
| T052, Safari/iPhone físico | Aplazado por decisión del usuario; no aprobado |

Migraciones 0013/0014 aplicadas a desarrollo después del preflight sin relaciones pendientes y
respaldo .local-backups/novatecx-before-client-access-002.dump. 0014 incorpora seis índices GIN
para nombre/RUT de empresa, nombre/correo de contacto y nombre/código de proyecto.
La prueba de restore comprueba los ocho GIN contando los dos previos de usuarios.

Capturas client-access-{360,390,768,1440}.png guardadas en evidence/mobile. Inspección visual
de 390 px realizada; axe y ausencia de overflow aprobados en los cuatro tamaños.
Ninguna cuenta real ni MFA del administrador fue modificada. Solo correo sintético local en Mailpit.
Sin despliegue Railway. No se encontraron hooks en .specify/extensions.yml.

T029 aprobado con 20 usuarios durante 5 minutos por escenario, 10k/30k/20k y red emulada; apertura en frío se conserva como límite separado.

### Trazabilidad revisada

| Requisitos | Implementación y evidencia |
|---|---|
| FR-001/003 | Contactos de empresas, ayuda de interfaz, empresa inmutable; contacts.test y contacts.spec |
| FR-002 | CRUD/archivo de empresas y RUT; companies.test y companies.spec |
| FR-004..007 | Proyectos multiárea, apartados y contactos; project-management y project-scope |
| FR-008..010 | Permisos globales separados de áreas, contexto autorizado; global-permissions, client-scope |
| FR-011 | Paginación coherente, búsqueda literal, índices; contratos y carga dedicada |
| FR-012 | Archivo transaccional, revocación, restauración sin concesión; integración y restore |
| FR-013..015 | Invitación atómica, vínculo explícito, MFA, acceso publicado; contact-client-access y client-scope |
| FR-016 | Versiones, idempotencia reautorizada y carreras; pruebas de integración |
| FR-017/018 | Contexto/foco/responsive/marca; business-mobile y carga visible |
| SC-001/006 | Pendientes de las cinco personas; guion y hoja sin resultados en evidence/usability.md |
| SC-002 | Medición dedicada; no confundir recarga completa con búsqueda dentro de la aplicación |
| SC-003/004 | Casos automatizados de aislamiento, descarga, carreras y fallos aprobados; alcance de los escenarios probados |
| SC-005 | Chromium 360/390/768/1440 aprobado; Safari físico separado y pendiente |

La spec no se declara totalmente cerrada mientras falten resultados de T023.
