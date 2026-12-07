# Spec 003 — Publicaciones y avances de proyectos

## Objetivo

Permitir que el equipo de Novatecx redacte avances deliberados y los publique para clientes asignados, manteniendo separada la información interna de cada área.

## Alcance del primer incremento

- Crear avances como borrador con título, resumen, porcentaje informado y proyecto.
- Asociar opcionalmente un apartado y una etiqueta de área publicada explícita.
- Editar borradores con control de versión.
- Publicar y retirar avances con auditoría.
- Mostrar la operación en el dashboard con el logo, paleta y navegación móvil existentes.
- Reutilizar el predicado de cliente ya validado: solo asignación activa, cuenta activa, empresa/contacto/proyecto vigentes y estado publicado.

La carga de documentos queda preparada por el modelo privado existente; el selector y almacenamiento productivo de objetos se implementarán en el siguiente incremento de esta spec.

## Reglas

1. Solo usuarios internos con `projects.update_global` o administradores pueden gestionar publicaciones.
2. Crear, editar, publicar y retirar requieren sesión autenticada y reautorización reciente según la política de mutaciones.
3. Un proyecto archivado no acepta publicaciones nuevas ni cambios.
4. El apartado, cuando se indica, debe pertenecer al mismo proyecto.
5. Publicar registra `published_at`; retirar conserva el historial y elimina la visibilidad del portal.
6. El cliente nunca recibe borradores, retirados, etiquetas internas, costos ni notas privadas.
7. Toda repetición usa idempotencia y versión; los conflictos conservan el borrador actual.

## Criterios de aceptación

- Un administrador crea un borrador y lo ve en la lista administrativa.
- Publicar lo hace visible en el portal del cliente asignado.
- Retirar elimina la visibilidad en la siguiente consulta y rechaza nuevas descargas asociadas.
- Una edición con versión antigua devuelve conflicto sin sobrescribir contenido.
- Proyecto archivado, apartado cruzado o permiso ausente devuelven error sanitizado.
- Los recorridos funcionan a 360, 390, 768 y 1440 px sin overflow.
