# Contrato de interfaz

- Rutas /empresas, /empresas/:id, /contactos, /contactos/:id, /proyectos y /proyectos/:id; conservar enlaces de área existentes. No renombrar rutas del portal cliente.
- Directorio global solo cuando exista permiso global; vista contextual exige selector de área autorizada. El selector nunca ofrece áreas ajenas. Sin permisos mostrar acceso denegado, sin consultas de datos.
- Empresas: búsqueda por nombre/RUT; tarjetas móviles y listado de escritorio; ficha con Datos, Contactos y Proyectos paginados independientemente. No mostrar totales globales a usuarios de área.
- Contactos: título Contactos de empresas; ayuda exacta de FR-001, empresa visible, campos Área de la empresa y Cargo. Distinguir claramente Estado del contacto de Acceso al portal. Crear no ofrece contraseña. Vinculación y asignación son acciones explícitas separadas.
- Proyectos: ficha común separada de pestañas autorizadas de área; selector de contactos filtrado por empresa. Etiqueta Contacto de la empresa contratante; indicar si asociación es común o exclusiva del área. No mostrar pestañas vacías de otras áreas.
- Campos inmutables muestran empresa en lectura después de crear. Archivar confirma alcance y revocaciones; conflicto conserva formulario y ofrece recargar/revisar, no sobrescribe automáticamente.
- Formularios React Hook Form con esquemas compartidos; correo/telefono con tipos de teclado adecuados, texto >=16px, foco en primer error. Botones pendientes bloquean doble envío; Idempotency-Key persiste durante reintento del mismo formulario.
- TanStack Query almacena datos remotos; claves incluyen usuario, autorización, área y filtros. Limpiar al salir/cambiar permisos. URL conserva página/filtros/orden; detalle vuelve al contexto previo. Zustand solo preferencias de interfaz.
- Reutilizar Brand y originales public/brand, paleta existente, Button/Input/Dialog, Pagination y Feedback. Iconos Lucide Building2, ContactRound, FolderKanban con texto accesible; verificar exportaciones instaladas antes de usar.
- Mantener barra inferior sin añadir una pestaña por módulo: Inicio, Proyectos y Más según permisos existentes; Empresas y Contactos accesibles desde Más. Mantener perfil/salida según shell actual. Safe area, teclado y rotación no deben cubrir acciones.
- Estados: carga, vacío inicial, sin coincidencias, fallo recuperable; crear solo con permiso. Anchos 360/390/768/1440, controles principales >=44px, foco visible y sin scroll global horizontal.
- Validación física Safari/iPhone aplazada: conservar T052, no marcarla aprobada con emulación. Prueba de comprensión SC-006 requiere personas; no sustituir por evaluación del agente.
