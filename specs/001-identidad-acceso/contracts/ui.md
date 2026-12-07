# Contrato de interfaz

## Identidad visual confirmada

Usar el logo y símbolo originales entregados por el usuario, disponibles en
apps/novatecx-dashboard/public/brand, mediante el componente Brand. No sustituirlos
por una letra N ni redibujar la marca. Preservar proporciones y colores:
celeste #01AFEE, amarillo #FDC538, verde #60BB52 y rojo #EC3338.
Fondo predominantemente claro, texto oscuro y acciones #006B95 por contraste.
Usar iconos Lucide consistentes con etiquetas accesibles. El color no sustituye
texto/iconos al comunicar estados. Mantener esta identidad en módulos futuros.

## Rutas de esta entrega

- /login, /recuperar-acceso, /restablecer, /aceptar-invitacion y /seguridad/segundo-factor.
- /inicio: estado y accesos autorizados; no inventar indicadores de negocio aún no implementados.
- /perfil: nombre, correo de consulta, áreas/roles de consulta, cambio de contraseña y sesiones.
- /usuarios: tabla/tarjetas, filtros y paginación; /usuarios/:id: edición y accesos.
- /mas: módulos habilitados, perfil, seguridad y salir. No mostrar módulos inexistentes como activos.
- Pantallas de proyectos read-only mínimas contra fixtures para validar acceso; portal completo posterior.

## Navegación y responsive

Menor a 768 px: navegación inferior de 3–5 entradas autorizadas, Inicio/Perfil/Más como base;
Usuarios para administrador. Cuando se implemente Proyectos se añade según permisos.
Desde 768 px: sidebar adaptable; escritorio permite contraerla.
Usar safe-area-inset-bottom, reserva de espacio real bajo contenido y tratamiento de teclado
virtual. No fijar botones encima de campos. Áreas táctiles >=44 px, foco visible, etiquetas
accesibles, errores asociados al campo y anuncios de carga/error. Verificar 360/390/768/1440.
Tablas tienen equivalente de tarjetas móvil; acciones importantes visibles sin depender de hover.
Dialog en escritorio y panel móvil cuando facilite formularios; ambos gestionan foco y retorno.

## Estado

TanStack Query para remoto; React Hook Form para formularios; Zustand solo preferencias UI
(sidebar, área seleccionada), nunca credenciales ni autoridad de permisos. Área persistida
se revalida al cargar /me. Filtros/page/sort en URL. Volver de detalle conserva contexto y scroll.
Query keys: usuario+área+authorizationVersion+recurso+parámetros. Cancelar/limpiar al cambiar
contexto; no mostrar datos anteriores durante cambio de cuenta o área.
Reintentar lecturas como máximo 2 veces para errores transitorios; no reintentar 401/403/4xx.
Mutaciones sin retry automático salvo clave de idempotencia y flujo explícitamente diseñado.

## Formularios y fallos

Desactivar submit pendiente; conservar valores no sensibles al fallar; no persistir contraseñas.
Mostrar esqueletos iniciales, estado de actualización para cambios de página en igual contexto,
vacío con explicación y error con reintento. Recuperación siempre responde de forma genérica.
Desactivar usuario requiere confirmación que identifique usuario y revocación de sesiones.
Mostrar conflicto de edición y permitir recargar, nunca sobrescribir silenciosamente.
Cerrar sesión limpia cachés aun si falla la red, pero informar que la revocación remota no se
confirmó y bloquear navegación local; no anunciar que otras sesiones se cerraron sin respuesta.

## Cliente

Sin navegación administrativa, sin nombres de apartados no publicados ni totales internos.
Solo publicaciones explícitas. Estado vacío no revela existencia de contenido privado.
La atribución de nombres de áreas en publicaciones es contenido publicado, no acceso al apartado.

## Portal cliente de consulta — US4 implementado

- /cliente/proyectos: tarjetas de proyectos asignados, total autorizado y paginación.
- /cliente/proyectos/:id: historial paginado de avances publicados, porcentaje informado
  por cada publicación (sin cálculo global), documentos y estado vacío.
- Mis proyectos en inicio y navegación cliente (cuatro accesos móviles); sin Usuarios,
  permisos, auditoría o navegación a apartados internos. Logo y colores originales.
- Query keys incluyen usuario y authorizationVersion; gcTime=0 para no reutilizar contenido
  del portal tras abandonar la vista. Lecturas cancelables, sin placeholder de otro proyecto;
  errores de acceso ocultan datos previos. Actualizar y refoco consultan autorización vigente.
- Descarga con estado pendiente y error recuperable, cancelación al desmontar/cerrar sesión
  y devolución del foco al botón. La API entrega stream privado; en esta entrega el navegador
  recibe el Blob antes de guardarlo, sin persistirlo en caché de aplicación.

## Reglas implementadas en US5

Usuarios normaliza la página de la URL al valor acotado devuelto por la API, mantiene
filtros y posición al volver y cancela consultas reemplazadas. QueryClient descarta caché
inactiva (gcTime=0), aísla por identidad/versión y limpia contexto anterior. Sin uso de
keepPreviousData entre áreas/cuentas; error de lectura no conserva el detalle visible.
Invitaciones/Perfil y asignaciones asocian errores a campos. Confirmaciones usan modal
con descripción, ciclo de foco, Escape y retorno; presentación inferior a <768 px.
Contraste de textos secundarios corregido sin alterar activos originales de Novatecx.
Validación automática axe y teclado en cuatro tamaños; dispositivo físico pendiente.

La referencia de altura para detectar teclado se actualiza al rotar/cambiar ancho.
El zoom de pellizco no oculta la navegación. Los controles de entrada móviles,
incluidos filtros, usan texto de al menos 16 px. La emulación de visualViewport
verifica la lógica; no sustituye teclado virtual ni safe area de un dispositivo real.
