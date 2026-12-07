<!-- Sync Impact Report
Versión: plantilla → 1.0.0, primera constitución.
Principios incorporados: seguridad, experiencia móvil, integridad, rendimiento y SDD.
Secciones nuevas: restricciones y flujo de entrega. Sin secciones eliminadas ni marcadores pendientes.
Las plantillas se consumen en ejecución y no se modificaron.
-->
# Novatecx Systems Constitution

## Core Principles

### I. Seguridad y aislamiento desde el diseño

Toda operación protegida DEBE autenticar y autorizar la acción y los datos en el backend.
La ausencia de permiso implica denegación; ocultar controles no constituye autorización.
Los usuarios solo acceden a los apartados de sus áreas asignadas, según sus permisos.
El administrador global accede a todos los módulos y áreas, incluidos módulos nuevos,
sin omitir validaciones de negocio. Los clientes solo consultan proyectos asignados y
contenido publicado expresamente para ellos. Estas reglas incluyen listados, conteos,
búsquedas, reportes, archivos y caché. Los cambios de acceso DEBEN ser auditables sin secretos.

### II. Experiencia móvil como criterio de entrega

Cada flujo DEBE funcionar en móvil, tableta y escritorio. La navegación móvil será inferior,
con accesos autorizados y Más. Los controles táctiles principales tendrán al menos 44 × 44
píxeles CSS. Se verifican anchos de 360, 390, 768 y 1440 píxeles CSS, foco visible, teclado
 y etiquetas accesibles. No se permite desplazamiento horizontal de toda la página.
Los listados DEBEN conservar filtros, orden y página al volver del detalle. Cada pantalla
incluye carga, vacío, error y recuperación. Los formularios previenen envíos duplicados.

### III. Integridad y persistencia

PostgreSQL es la fuente de verdad. Las escrituras relacionadas que deban completarse juntas
DEBEN usar transacciones. Relaciones, unicidad e invariantes se protegen también en la base.
Los cambios del esquema se entregan mediante migraciones versionadas. No se confirma una
escritura antes de persistirla. Los archivos requieren almacenamiento persistente y acceso
controlado. Antes de producción se prueba recuperación desde respaldos. Se comienza con
base vacía; no se migran datos históricos.

### IV. Rendimiento medido y fallos controlados

Los listados DEBEN paginar, filtrar y ordenar en el servidor, con límites y orden estable.
Cada especificación DEBE fijar volumen y objetivo medible para sus listados.
Redis es caché prescindible: su fallo permite consultar PostgreSQL con carga y tiempos
acotados. No sustituye la disponibilidad de la API ni la base. La caché respeta el alcance
de autorización, caduca y se invalida tras cambios. Una revocación no puede conservar
privilegios mediante resultados cacheados. Los reintentos son limitados y no duplican
operaciones. Se requieren registros estructurados, comprobaciones de salud y pruebas de fallo.

### V. Especificar antes de implementar

Cada funcionalidad DEBE tener especificación, aceptación, plan y tareas trazables antes de
implementarse. Se valida mediante flujos completos y pruebas adecuadas al riesgo, incluyendo
autorización negativa e integridad. Una revisión documental no equivale a pruebas de software.
Se distinguen decisiones confirmadas, supuestos propuestos y pendientes.

## Restricciones del proyecto

- Backend: Node.js, TypeScript, Hono, PostgreSQL, Drizzle y Better Auth.
- Frontend: TypeScript, React, React Hook Form, TanStack Query con Axios, shadcn/ui,
  Tailwind CSS y Zustand. Estado remoto en TanStack Query; estado de interfaz en Zustand.
- Docker forma parte del stack. Railway es el destino previsto; topología y recursos se
  concretan en planificación. No se ha desplegado infraestructura en esta etapa.
- Sistema interno con portal de consulta para clientes externos.
- Áreas: Informática, Redes, Eléctrica, Contabilidad y RR. HH.
- Roles operativos por área: jefe de proyecto, supervisor y técnico. Contabilidad y RR. HH.
  tienen perfiles propios; no se les imponen cargos operativos.
- Usuarios y accesos unifica Supervisores y técnicos y Creación de usuarios.
- Alcance completo: dashboard, órdenes (creación, detalle, firmas y validación externa),
  perfil, proyectos, reportes, empresas, responsables/clientes, productos, bodega, servicios,
  cotizaciones, usuarios y accesos, RR. HH. y consulta de avances por clientes.
- RR. HH. es una maqueta en el legado: sus funciones requieren especificación propia.

## Flujo de entrega

Constitución → especificación y aclaraciones → plan → tareas → implementación → validación.
Primero identidad y navegación; después empresas/responsables/proyectos, órdenes,
catálogos/bodega/cotizaciones, reportes/dashboard y funciones restantes. RR. HH. tendrá
especificación propia. Todos los módulos permanecen en alcance.

La matriz definitiva de permisos se completa con los módulos. Mientras tanto solo se
habilitan permisos explícitos de cada entrega; no se difiere la autorización del backend.
Cada revisión comprueba esta constitución y registra evidencias y limitaciones.
El código antiguo permanece separado como referencia funcional.

## Governance

Esta constitución gobierna especificaciones y planes. Cada modificación registra motivo,
impacto y fecha. Los cambios del alcance acordado se contrastan con el usuario.
Versionado semántico: MAJOR para reglas incompatibles, MINOR para principios nuevos y PATCH
para aclaraciones. Toda excepción requiere justificación y alcance documentados; ninguna
puede autorizar exposición de información de otra área o cliente.

**Version**: 1.0.0 | **Ratified**: 2026-12-03 | **Last Amended**: 2026-12-03
