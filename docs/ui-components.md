# Componentes de interfaz Novatecx

La base shadcn/ui vive en `apps/novatecx-dashboard/src/components/ui` y se configura
mediante `components.json`. Adaptación manual del patrón new-york/Radix, con código
en el repositorio y colores originales de Novatecx. No ejecutar init para reemplazar
el tema existente. Los alias `@/` están configurados tanto en TypeScript como en Vite.

- `Button`: variantes default/outline/ghost y tamaños default/icon/compact mediante
  class-variance-authority; Slot permite composición asChild. Conservar un nombre accesible
  en botones de solo icono y un área táctil mínima de 44 px. El tipo submit se declara
  explícitamente en formularios; las acciones auxiliares usan type=button.
- `Input`: props nativas y ref compatibles con React Hook Form; tokens Tailwind 4,
  foco y aria-invalid. PasswordInput lo compone sin almacenar la contraseña.
- `Dialog`: composición Radix con portal, fondo, título y descripción; ConfirmAction
  enfoca Cancelar, conserva Escape, limita foco y lo devuelve al disparador.
  Presentación centrada en escritorio e inferior en móvil, con safe area.
- Los selects y checkboxes siguen siendo controles nativos, manteniendo sus etiquetas
  y comportamiento del sistema operativo. La navegación mantiene sus componentes propios.

Los botones de acción y campos de texto de autenticación, usuarios, perfil, permisos,
proyectos y consulta cliente consumen esta base. La marca usa los archivos originales
en `public/brand`; no se recreó ni sustituyó el logo.

Fuentes: [Button](https://ui.shadcn.com/docs/components/radix/button),
[Dialog](https://ui.shadcn.com/docs/components/radix/dialog).
Licencia original conservada en [licenses/shadcn-ui.txt](licenses/shadcn-ui.txt).

## Revisión pendiente en iPhone

Estado: aplazada por decisión explícita del usuario. No iniciar túneles ni despliegues
para esta revisión por ahora. T052 sigue pendiente; se puede continuar el siguiente
bloque SDD sin presentar la revisión física como aprobada.

Dispositivo confirmado por el usuario: iPhone. Usar Safari con una cuenta sintética,
en un entorno de pruebas HTTPS accesible desde el teléfono. localhost del PC no es
localhost del iPhone; no introducir credenciales reales en un túnel público improvisado.

Registrar modelo, versión de iOS/Safari, tamaño y orientación. Recorrer login/MFA,
Usuarios y accesos, perfil, Más y consulta cliente según permisos. Comprobar:

1. Abrir el teclado en campos altos y bajos: campo, error y acción permanecen alcanzables.
2. Rotar con teclado abierto/cerrado; recuperar navegación al cerrarlo.
3. Desplegar/contraer barras de Safari; la barra inferior respeta el indicador de inicio.
4. Hacer zoom: texto legible y navegación disponible, sin bloqueo del zoom.
5. Abrir/cancelar una confirmación: título anunciado, foco dentro y retorno correcto.
6. VoiceOver: etiquetas, errores y orden de lectura; las acciones no dependen del color.
7. Filtrar, paginar, abrir detalle y volver: conservar filtros y posición.

Esta guía es un procedimiento pendiente, no evidencia de una revisión física realizada.
