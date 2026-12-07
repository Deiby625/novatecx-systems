# Feature Specification: Empresas, contactos de empresas y proyectos por áreas

**Feature Branch**: Sin rama; seguimiento por directorio 002-empresas-contactos-proyectos.

**Created**: 2026-12-04

**Status**: Revisada documentalmente y lista para planificación; funcionalidad nueva no implementada.

**Input**: Continuar el bloque SDD de empresas contratantes, sus contactos y proyectos compartidos entre áreas, con seguridad, paginación y experiencia móvil.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Gestionar empresas (Priority: P1)

Como usuario autorizado quiero registrar y encontrar empresas contratantes.

**Why this priority**: Es la base de contactos y proyectos.

**Independent Test**: Crear, buscar, editar y archivar una empresa sin contactos ni proyectos.

**Acceptance Scenarios**:

1. **Given** permiso de gestión, **When** registro nombre y RUT válido, **Then** se crea la ficha con Contactos y Proyectos vacíos.
2. **Given** un RUT existente, **When** se repite con distinta puntuación o mayúsculas, **Then** no se crea un duplicado.
3. **Given** filtros y página seleccionados, **When** vuelvo del detalle, **Then** recupero el contexto; si la página desapareció, veo la última disponible.
4. **Given** una edición concurrente, **When** guardo una versión anterior, **Then** recibo un conflicto sin sobrescritura silenciosa y conservo mis valores.

### User Story 2 - Identificar contactos externos (Priority: P1)

Como usuario autorizado quiero identificar con quién coordinamos proyectos dentro de cada empresa.

**Why this priority**: Evita confundir interlocutores externos con encargados internos.

**Independent Test**: Agregar dos contactos de distintas áreas externas a una empresa de prueba, sin crear cuentas.

**Acceptance Scenarios**:

1. **Given** una empresa activa, **When** uso Agregar contacto, **Then** registro nombre, cargo, área externa, correo y teléfono, con empresa claramente identificada.
2. **Given** dos contactos de la misma empresa, **When** consulto Contactos, **Then** distingo sus cargos y áreas; no se les conceden permisos internos.
3. **Given** un contacto guardado, **When** consulto usuarios, **Then** no existe una cuenta creada automáticamente por ese registro.
4. **Given** un contacto existente, **When** se intenta cambiar su empresa, **Then** se rechaza el traslado y se conserva su historial.

### User Story 3 - Organizar proyectos por áreas (Priority: P1)

Como administrador quiero asociar proyectos a empresas, contactos y áreas. Como usuario interno quiero ver solamente mis apartados autorizados.

**Why this priority**: Permite coordinación sin exposición entre áreas.

**Independent Test**: Con empresas y contactos preparados, crear un proyecto de Redes y Eléctrica y comparar administrador, Redes, Eléctrica y usuario sin acceso.

**Acceptance Scenarios**:

1. **Given** permiso global, **When** creo un proyecto con empresa, nombre y al menos un área, **Then** ficha y áreas se guardan juntas o no se guarda ningún cambio.
2. **Given** contactos de varias empresas, **When** asigno contactos al proyecto, **Then** solo se admiten contactos activos de su empresa, también fuera de la pantalla.
3. **Given** proyecto compartido, **When** entra Redes con permiso, **Then** ve la ficha común y Redes, sin contenido, nombres ni conteos exclusivos del apartado eléctrico.
4. **Given** permiso solo de área, **When** intento cambiar empresa, estado global o áreas participantes, **Then** se deniega por falta de gestión global.
5. **Given** área con contenido o publicaciones, **When** se intenta quitarla, **Then** se impide perder historial. Quitar un área vacía revoca inmediatamente su alcance.

### User Story 4 - Dar acceso explícito a clientes (Priority: P2)

Como administrador quiero invitar opcionalmente a un contacto y elegir sus proyectos.

**Why this priority**: Separa agenda comercial de autorización.

**Independent Test**: Asignar proyecto A a una cuenta cliente con publicaciones de prueba; comprobar que B de la misma empresa sigue oculto.

**Acceptance Scenarios**:

1. **Given** contacto activo con correo válido y permisos de invitación y asignación, **When** lo invito a proyectos seleccionados de su empresa, **Then** debe aceptar y autenticarse; no obtiene todos los proyectos de la empresa.
2. **Given** cuenta cliente existente, **When** se vincula al contacto, **Then** se exige acción explícita autorizada sin duplicarla ni transformar una cuenta interna.
3. **Given** proyecto asignado, **When** consulta el cliente, **Then** solo ve su contenido expresamente publicado, nunca borradores, apartados internos ni el directorio de contactos.
4. **Given** acceso revocado, **When** se consulta o descarga de nuevo, **Then** se deniega incluso si existían resultados almacenados.
5. **Given** contacto vinculado, **When** se archiva, **Then** se revocan sus asignaciones y se invalidan invitaciones pendientes conjuntamente.

### User Story 5 - Trabajar desde el celular (Priority: P1)

Como usuario móvil quiero navegar, buscar y completar formularios sin perder contexto.

**Why this priority**: La experiencia móvil es un requisito principal.

**Independent Test**: Recorrer los tres módulos a 360, 390, 768 y 1440 píxeles.

**Acceptance Scenarios**:

1. **Given** pantalla pequeña, **When** navego, **Then** uso barra inferior y Más con accesos autorizados, iconos y etiquetas legibles.
2. **Given** formulario inválido, **When** guardo, **Then** veo errores junto al campo, foco en el primero y valores conservados.
3. **Given** fallo de conexión, **When** aparece un error, **Then** puedo recuperar la operación sin duplicarla ni mostrar guardado inexistente.
4. **Given** listado vacío o cargando, **When** lo abro, **Then** distingo carga, ausencia de registros, ausencia de coincidencias y error.

### Edge Cases

- Creación concurrente del mismo RUT: un registro y un conflicto recuperable.
- Archivo de empresa concurrente con creación de relaciones: no quedan nuevas relaciones activas con empresa archivada.
- Contactos con igual nombre o correo compartido: se distinguen por empresa, cargo y área; el correo no concede identidad ni acceso.
- Cambiar correo comercial no cambia el correo de la cuenta vinculada ni transfiere permisos.
- Contacto archivado asociado a proyectos sigue como referencia histórica, pero no se selecciona para asociaciones nuevas.
- Revocar permisos con pantalla abierta invalida las siguientes operaciones, incluyendo selectores y totales.
- Fechas inválidas, símbolos en búsquedas y nombres largos se validan o buscan literalmente, sin ejecutar instrucciones.
- Archivo de proyecto impide consulta cliente y cambios operativos; conserva consulta histórica interna autorizada.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Usar módulo Contactos de empresas, sección Contactos, acción Agregar contacto y campo Contacto de la empresa contratante. Ayuda: Personas de la empresa contratante con quienes coordinamos proyectos y compartimos avances.
- **FR-002**: Empresas: crear, consultar, editar y archivar; nombre y RUT obligatorios; dirección, teléfono y correo opcionales. Validar RUT y unicidad normalizada incluso en archivados.
- **FR-003**: Contacto pertenece a exactamente una empresa inmutable. Nombre obligatorio; cargo, área externa, correo y teléfono opcionales; validar correo si se informa. No solicitar RUT personal. Área externa no concede pertenencia ni permiso interno.
- **FR-004**: Permitir varios contactos por proyecto sin duplicados, siempre de su empresa. Cada asociación puede ser común o exclusiva de un área participante. Solo gestión global administra estas relaciones; cada área ve únicamente asociaciones comunes o propias.
- **FR-005**: Proyecto pertenece a una empresa inmutable, con nombre obligatorio, código y descripción común opcionales, fechas opcionales de inicio y fin previsto, estado y al menos un área activa. Fin no anterior a inicio. Nombre normalizado y código informado únicos dentro de la empresa, incluidos archivados.
- **FR-006**: Estados Planificado, En ejecución, Finalizado y Archivado; crear en Planificado. Gestión global puede iniciar, finalizar, archivar o reabrir a Planificado/En ejecución con confirmación y auditoría. No calcular avance por estado. Archivar revoca las asignaciones cliente del proyecto; reabrir requiere nuevas asignaciones explícitas. Archivado solo permite consulta histórica interna y reapertura explícita.
- **FR-007**: Separar ficha común y descripción interna por área. Gestión autorizada de área puede editar su descripción, no la ficha común ni áreas ajenas. Quitar área con contenido o publicaciones está prohibido; quitar área vacía revoca ese alcance.
- **FR-008**: Administrador global gestiona todo. Otros usuarios necesitan permisos explícitos diferenciados de consulta, creación, edición, archivo, relaciones globales, edición de área e invitación/asignación cliente. El cargo por sí solo no concede permisos.
- **FR-009**: Sin permiso global de directorio, consulta de proyectos permite ver solo empresas y contactos relacionados con proyectos de áreas autorizadas; contactos limitados a asociaciones comunes o propias. No expone otros contactos de la misma empresa. Crear y gestionar directorios exige permiso global. Cuenta cliente no consulta directorios internos.
- **FR-010**: Aplicar alcance a listados, búsquedas, totales, selectores, detalle, escrituras y archivos. Identificador ajeno no revela existencia. Toda operación comprueba permisos vigentes.
- **FR-011**: Paginar listados y selectores: 25 por defecto, máximo 100, orden estable con desempate único. Buscar empresas por nombre/RUT, contactos por nombre/correo y proyectos por nombre/código; filtrar empresa, estado y área según entidad y autorización. Conservar contexto al volver; reiniciar página al filtrar.
- **FR-012**: Archivar en lugar de eliminar. Empresa con proyectos no archivados no puede archivarse. Al archivar empresa, archivar contactos y revocar sus accesos vinculados conjuntamente. Restaurar empresa o contacto no restaura accesos; contactos requieren empresa activa. Cambiar empresa de contacto/proyecto exige archivar y crear otro registro, sin trasladar historial.
- **FR-013**: Contacto no crea cuenta. Vinculación opcional de una cuenta cliente por contacto y un contacto por cuenta; nunca vincular cuenta interna. Invitar requiere contacto/empresa activos, correo válido y proyectos explícitos de su empresa. Correo coincidente nunca basta para vincular automáticamente.
- **FR-014**: Reutilizar aceptación de invitaciones, autenticación y revocación existentes. Acceso requiere cuenta activa y asignación vigente. Ser contacto del proyecto no concede acceso; quitar esa relación comercial no sustituye la acción explícita de revocar, salvo archivo de contacto o empresa.
- **FR-015**: Cliente solo consulta proyectos asignados no archivados y contenido publicado. Retirar publicación o asignación impide nuevas consultas y descargas; no promete borrar copias ya descargadas.
- **FR-016**: Auditar creación, edición, archivo, reapertura, relaciones y accesos con actor, entidad, fecha y acción, sin secretos. Mantener consistencia ante concurrencia, reintentos y fallos; no confirmar cambios parciales ni sobrescribir versiones antiguas silenciosamente.
- **FR-017**: Integrar módulos en navegación autorizada de escritorio y móvil/Más, reutilizando logo original, paleta y componentes existentes. Controles principales de 44 × 44 píxeles como mínimo, foco visible, etiquetas accesibles y sin desplazamiento horizontal global.
- **FR-018**: Mostrar carga, vacío, error y recuperación; conservar valores ante fallo y prevenir doble envío. Si falla la aceleración de consultas, permitir consulta persistente con límites y reintentos acotados; resultados almacenados nunca prolongan permisos revocados.

### Key Entities *(include if feature involves data)*

- **Empresa contratante**: organización que encarga proyectos, identificada por RUT y datos comerciales.
- **Contacto de la empresa**: persona de una única empresa, con cargo y área externa; independiente de una cuenta.
- **Proyecto**: encargo de una empresa con ficha común, estado, fechas y áreas participantes.
- **Apartado de área**: contenido y alcance operativo de un área interna en un proyecto.
- **Contacto de proyecto**: relación comercial común o delimitada por área.
- **Vinculación cliente**: relación explícita y opcional entre contacto y cuenta.
- **Asignación cliente-proyecto**: autorización revocable, independiente de la relación comercial.
- **Publicación**: contenido expresamente visible al cliente, diferente del contenido interno.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Un usuario formado registra empresa, dos contactos y proyecto de dos áreas en menos de cinco minutos con datos preparados y sin asistencia ni cuentas involuntarias.
- **SC-002**: Con 10.000 empresas, 30.000 contactos, 20.000 proyectos y 20 usuarios consultando durante cinco minutos, 95% de búsquedas/listados muestran resultados utilizables en menos de dos segundos. Medir también sin aceleración y registrar equipo, conexión y condiciones.
- **SC-003**: Se deniega el 100% de accesos cruzados de historias 3 y 4 y FR-008 a FR-015, incluidos totales, selectores y descargas tras revocación.
- **SC-004**: Todos los casos de duplicación, concurrencia y fallo de guardado conservan invariantes y no muestran éxito inexistente.
- **SC-005**: Crear, buscar, editar, volver y archivar funcionan a 360, 390, 768 y 1440 píxeles sin desbordamiento global, con foco y etiquetas verificables. Safari físico se registra por separado como pendiente hasta ejecutarlo.
- **SC-006**: De cinco participantes representativos, al menos cuatro distinguen correctamente contacto externo, área externa, área interna y usuario cliente leyendo la interfaz sin explicación adicional.

## Assumptions

### Decisiones confirmadas

- Base nueva sin migración histórica; proyectos multiárea con aislamiento y administrador global.
- Una empresa puede tener varios contactos; cada contacto pertenece a una sola empresa. Área externa no otorga permisos internos.
- Invitación opcional como cliente con proyectos explícitos; registrar contacto no crea acceso.
- Safari/iPhone físico está aplazado por decisión del usuario; T052 del bloque 001 sigue pendiente.

### Supuestos propuestos para planificación

- Empresas con RUT chileno como en el legado. Identificación de empresas extranjeras requiere ampliar alcance.
- Se conservan datos comerciales y campos básicos de proyecto del legado; no se traslada RUT personal de contactos porque no fue solicitado.
- Varios contactos por proyecto, opcionalmente delimitados por área; sin contacto principal ni contacto obligatorio al comenzar.
- Nombre y empresa bastan para contacto; correo obligatorio solo para invitación. Correo comercial puede compartirse, pero una cuenta no se vincula a varios contactos.
- Archivo reversible y empresa inmutable evitan trasladar historial y permisos accidentalmente. Reabrir no restaura acceso cliente.
- Descripción común no contendrá información exclusiva de un área; esta corresponde al apartado interno.
- Volúmenes, tiempos y participantes son objetivos propuestos de validación, no resultados medidos.

### Dependencias y límites

- Reutiliza identidad, MFA, invitaciones, auditoría, permisos y navegación del bloque 001; ampliar permisos antes de habilitar nuevas operaciones.
- Incluye gestión de empresas, contactos, ficha y áreas de proyectos, vinculación de cuentas cliente y asignación/revocación de proyectos.
- Usa publicaciones existentes para verificar aislamiento. Editor nuevo de avances, carga de archivos de producción, importaciones masivas, órdenes, firmas, cotizaciones, reportes, bodega y RR. HH. permanecen para bloques posteriores.
- No configura Railway, correo real ni túneles en esta etapa. No altera base de datos ni código antiguo.
- Plan, modelo de datos, contratos, tareas e implementación siguen después de esta especificación; revisión documental no equivale a pruebas del software.

