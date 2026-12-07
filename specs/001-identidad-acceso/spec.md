# Feature Specification: Identidad, acceso y navegación adaptable

**Feature Branch**: Sin rama creada; seguimiento por directorio 001-identidad-acceso.

**Created**: 2026-12-03

**Status**: Especificación inicial lista para planificación; software no implementado.

**Input**: Reconstruir Novatecx Systems con base vacía, seguridad y experiencia móvil;
unificar usuarios, separar áreas y roles, aislar apartados de proyectos compartidos y
permitir a clientes consultar el avance publicado de sus proyectos asignados.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Acceder de forma segura (Priority: P1)

Como usuario habilitado quiero acceder a mi espacio y cerrar mi sesión.

**Why this priority**: Todos los demás flujos dependen de una identidad verificable.

**Independent Test**: Cuentas sintéticas activas/inactivas e invitaciones de prueba.

**Acceptance Scenarios**:

1. **Given** una cuenta activa, **When** inicia sesión correctamente, **Then** ve su inicio autorizado.
2. **Given** una sesión abierta, **When** cierra sesión o es revocada, **Then** la siguiente
   solicitud protegida no permite continuar con esa sesión.
3. **Given** credenciales inválidas o cuenta inactiva, **When** intenta acceder, **Then**
   recibe un mensaje genérico sin confirmar existencia de la cuenta.
4. **Given** invitación o recuperación vigente, **When** la utiliza, **Then** puede establecer
   su contraseña y el enlace deja de ser reutilizable.
5. **Given** enlace vencido/manipulado o intentos repetidos, **When** intenta acceder,
   **Then** se rechaza el enlace o limita los intentos, sin conceder acceso.

### User Story 2 - Gestionar usuarios en un solo lugar (Priority: P1)

Como administrador quiero gestionar usuarios, áreas, roles y asignaciones desde Usuarios y accesos.

**Why this priority**: Sustituye los dos módulos antiguos y evita cuentas duplicadas.

**Independent Test**: Administrador con cuentas operativas, Contabilidad, RR. HH. y Cliente.

**Acceptance Scenarios**:

1. **Given** un administrador, **When** invita a una persona y asigna área/rol, **Then** aparece
   en el listado único como pendiente hasta activar su cuenta.
2. **Given** un correo registrado, **When** intenta registrarlo nuevamente, **Then** se impide
   duplicar y se permite gestionar la cuenta existente.
3. **Given** un usuario activo, **When** cambian sus permisos o se desactiva, **Then** la siguiente
   solicitud usa el nuevo alcance y queda auditoría del cambio sin secretos.
4. **Given** el último administrador activo, **When** se intenta desactivarlo o quitar su rol,
   **Then** se impide dejar el sistema sin administrador.
5. **Given** un usuario común, **When** intenta elevar su rol o gestionar cuentas directamente,
   **Then** se deniega. Puede editar su nombre visible, pero no sus privilegios, desde Perfil.
6. **Given** una instalación vacía, **When** se provisiona el primer administrador,
   **Then** no existe registro público ni contraseña predeterminada disponible.

### User Story 3 - Acceder solo al apartado de mi área (Priority: P1)

Como miembro de un área quiero ver mi apartado de un proyecto compartido.

**Why this priority**: El aislamiento debe existir antes de incorporar datos reales.

**Independent Test**: Proyecto sintético con apartados de Redes y Eléctrica y cuentas separadas.

**Acceptance Scenarios**:

1. **Given** un supervisor de Redes autorizado, **When** abre el proyecto, **Then** ve datos
   generales autorizados y el apartado de Redes, sin contenido privado de Eléctrica.
2. **Given** ese usuario, **When** solicita un registro, archivo, búsqueda o conteo de Eléctrica,
   **Then** no obtiene contenido ni metadatos restringidos, incluso por acceso directo.
3. **Given** una persona con dos áreas y roles distintos, **When** cambia área activa,
   **Then** se aplican los permisos de esa área sin sumar los de la otra.
4. **Given** el administrador global, **When** consulta un proyecto, **Then** ve todos sus apartados.
5. **Given** un permiso no definido, **When** un usuario no administrador usa el módulo,
   **Then** se deniega. Contabilidad y RR. HH. no heredan acceso operativo.

### User Story 4 - Consultar avances como cliente (Priority: P1)

Como cliente quiero consultar información publicada de mis proyectos asignados.

**Why this priority**: El acceso externo requiere límites distintos del acceso interno.

**Independent Test**: Dos clientes de la misma empresa con distintas asignaciones y datos de prueba.

**Acceptance Scenarios**:

1. **Given** un cliente asignado, **When** consulta su proyecto, **Then** ve solo avances generales
   y por área, hitos y documentos publicados para clientes.
2. **Given** otro proyecto de la misma empresa sin asignación, **When** intenta consultarlo,
   **Then** no aparece en su listado ni permite acceder directamente.
3. **Given** notas internas, costos o datos privados del personal, **When** consulta el proyecto,
   **Then** la información entregada no incluye esos datos.
4. **Given** un cliente, **When** intenta modificar información, **Then** se deniega.
5. **Given** asignación revocada o documento retirado de publicación, **When** vuelve a solicitarlo,
   **Then** no puede acceder, incluso utilizando un enlace anterior.

### User Story 5 - Navegar desde móvil y escritorio (Priority: P1)

Como usuario quiero usar mis pantallas autorizadas cómodamente desde cualquier tamaño previsto.

**Why this priority**: La experiencia móvil es el principal problema que motiva la reconstrucción.

**Independent Test**: Inicio, Perfil y Usuarios y accesos a 360, 390, 768 y 1440 píxeles de ancho.

**Acceptance Scenarios**:

1. **Given** un celular, **When** navega, **Then** dispone de navegación inferior y Más,
   sin ocultar campos, avisos o botones y sin accesos no autorizados.
2. **Given** un listado filtrado y paginado, **When** vuelve de un detalle, **Then** recupera
   búsqueda, filtros, orden y página; si esta desapareció se ajusta a una válida.
3. **Given** conexión lenta o interrumpida, **When** carga o guarda, **Then** muestra progreso
   o error recuperable y no anuncia guardado exitoso sin persistencia.
4. **Given** formulario inválido o doble pulsación, **When** envía, **Then** conserva datos
   no sensibles para corregir y no genera operaciones duplicadas.
5. **Given** escritorio, **When** navega con teclado, **Then** alcanza todos los controles
   con foco visible y etiquetas comprensibles.

### Edge Cases

- Sin área/permisos: inicio informativo y perfil propio, sin datos de negocio.
- Cambio de usuario o área: no reutilizar resultados del contexto anterior.
- Revocación con pantalla abierta: denegar nuevas solicitudes y limpiar el contexto al detectarla;
  no se promete borrar información ya descargada por el usuario.
- Reenvío de invitación: invalidar enlace previo, sin duplicar cuenta.
- Correo indisponible: informar entrega pendiente/fallida y permitir reintento controlado.
- Última fila eliminada de una página: ajustar página conservando filtros.
- Dependencias caídas: no convertir un error de conexión en autorización concedida.
- Cliente sin publicaciones: estado vacío sin revelar apartados privados.
- Validación externa de orden: un enlace de validación no concede sesión de Cliente.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Autenticación, cierre, recuperación e invitaciones de un solo uso, sin registro
  público, con vencimiento y protección ante intentos repetidos. Aceptación: historia 1.
- **FR-002**: Administración unificada de invitaciones, usuarios, estados, áreas, roles y
  revocación de sesiones; correo único. Aceptación: historia 2, escenarios 1–3.
- **FR-003**: Separar identidad, área, rol por área y permiso por módulo/acción. Áreas:
  Informática, Redes, Eléctrica, Contabilidad y RR. HH. Roles operativos: jefe de proyecto,
  supervisor y técnico; perfiles propios de Contabilidad y RR. HH. Aceptación: historias 2–3.
- **FR-004**: Administrador global accede a todos los módulos/áreas. Otros requieren permiso
  explícito; no se permite autoasignación de privilegios. Aceptación: historias 2–3.
- **FR-005**: Proyectos compartidos delimitan datos por apartado de área, incluyendo consultas
  directas, archivos y resultados reutilizados. Aceptación: historia 3.
- **FR-006**: Cliente es externo y de consulta; limitado a asignaciones y publicaciones,
  sin acceso automático a todos los proyectos de su empresa. Aceptación: historia 4.
- **FR-007**: Revocaciones aplican en la siguiente solicitud; desactivación invalida sesiones.
  Proteger al último administrador activo. Aceptación: historias 1–2 y 4.
- **FR-008**: Auditoría de cambios de accesos con actor, fecha, alcance y resultado, sin
  contraseñas ni enlaces secretos. Aceptación: historia 2, escenario 3.
- **FR-009**: Navegación adaptable con estados de carga/vacío/error y recuperación;
  prevención de envíos duplicados. Aceptación: historia 5.
- **FR-010**: Usuarios y accesos permite buscar nombre/correo; filtrar estado, área y rol;
  ordenar nombre/fecha y paginar de forma estable. Aceptación: historia 5, escenario 2.
- **FR-011**: Perfil propio permite consultar y editar nombre visible, no privilegios ni
  asignaciones. Cambio de correo fuera de esta entrega. Aceptación: historia 2, escenario 5.
- **FR-012**: Provisionar primer administrador sin contraseña predeterminada ni registro
  público. Aceptación: historia 2, escenario 6.

### Key Entities *(include if feature involves data)*

- **Usuario**: identidad única, correo, nombre, estado y tipo interno/externo.
- **Sesión, invitación y recuperación**: acceso con vigencia, consumo y revocación.
- **Área**: equipo organizativo, distinto de una empresa cliente.
- **Pertenencia**: usuario, área y rol correspondiente.
- **Permiso**: módulo y acción; no sustituye el alcance sobre datos.
- **Proyecto y apartado**: proyecto común y división por área; referencias mínimas en esta entrega.
- **Asignación de cliente**: relación explícita cliente–proyecto.
- **Publicación**: información compartida con clientes, privada por defecto.
- **Auditoría**: evento de seguridad con responsable y resultado.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: El 100 % de pruebas negativas entre áreas, clientes y módulos deniega acceso
  sin contenido ni metadatos restringidos, incluyendo solicitudes directas.
- **SC-002**: Revocaciones y reducciones de permisos afectan la siguiente solicitud en el
  100 % de pruebas, incluidas sesiones abiertas y resultados reutilizados.
- **SC-003**: Todos los flujos de esta entrega funcionan en los cuatro anchos definidos,
  sin desplazamiento horizontal de página ni controles tapados por navegación o teclado móvil.
- **SC-004**: Con 10.000 usuarios sintéticos, 20 usuarios concurrentes y red simulada de
  10 Mbps/100 ms durante 5 minutos, el 95 % de búsquedas y cambios de página muestra resultados
  en menos de 2 segundos. Es objetivo inicial propuesto, no medición actual.
- **SC-005**: Invitar y asignar área/rol toma menos de 2 minutos, sin contar entrega de correo,
  en tres ejecuciones consecutivas realizadas por un administrador.
- **SC-006**: El 100 % de cambios de acceso probados produce auditoría sin secretos.
- **SC-007**: Todas las pruebas de edición del perfil impiden modificar privilegios;
  la instalación vacía no ofrece credenciales predeterminadas.

## Assumptions

- Se propone correo/contraseña con invitaciones administradas. SSO y MFA se evalúan en el
  plan de seguridad, sin afirmar que estén implementados.
- Se permite pertenecer a varias áreas con un rol por área. No se combina Cliente con roles
  internos en una misma cuenta inicialmente.
- La matriz detallada se define con cada módulo; los permisos ausentes permanecen denegados.
- Se propone lectura del apartado de las áreas asignadas cuando exista permiso de módulo.
  Restricciones adicionales por técnico/proyecto se definirán antes de usar proyectos reales.
- Esta entrega cubre identidad, usuarios, perfil, navegación y límites de autorización.
  Gestión completa de proyectos, cálculo/publicación de avances, órdenes y documentos
  pertenecen a especificaciones posteriores; aquí se prueban límites con datos sintéticos.
- Se requiere conexión. PWA instalable, notificaciones push y operación sin conexión están
  fuera de esta entrega. Experiencia similar a app no implica aplicación nativa.
- Servicio de correo, vigencias exactas, límites de intentos y provisión inicial se concretan
  en el plan técnico antes de implementar.
- Base nueva vacía; el legado se usa como referencia funcional, no como origen de migración.
