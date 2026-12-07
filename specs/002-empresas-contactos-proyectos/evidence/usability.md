# Validación con participantes — SC-001 y SC-006

Estado: guion preparado; ejecución PENDIENTE. No hay participantes ni mediciones registradas.
Las pruebas automatizadas y la evaluación del desarrollador no sustituyen esta sesión.
Safari físico/iPhone continúa pendiente por separado (T052).

## Preparación

- Reclutar cinco personas representativas: administración, coordinación de proyectos, área técnica,
  contabilidad/RR.HH. y una persona nueva en el sistema. Registrar solo códigos P01..P05.
- Usar base aislada de prueba, cuentas sintéticas autorizadas y empresas/contactos ficticios.
  No crear registros de prueba en producción ni compartir claves o códigos MFA.
- Registrar dispositivo, navegador, ancho, conexión, versión de la aplicación y experiencia previa.
- Explicar que se evalúa la interfaz, no a la persona. Permitir abandonar la sesión.
- Realizar primero la comprensión sin formación; después dar la misma formación breve a las cinco personas
  para la tarea cronometrada. Así la explicación no altera la medición de comprensión.

## Comprensión sin explicación adicional — SC-006

Mostrar Más → Contactos de empresas, un formulario de contacto y un proyecto de dos áreas.
Pedir que respondan con sus propias palabras, sin corregirlas hasta terminar:

1. ¿Quién es un contacto de la empresa y a qué empresa pertenece?
2. ¿Qué significa “Área de la empresa”? ¿Asigna permisos en Novatecx?
3. ¿Qué significa un área participante del proyecto y qué puede ver su equipo?
4. Si registras un contacto, ¿ya puede iniciar sesión y ver avances? ¿Qué falta?

Clave del observador (no mostrar durante la prueba):

- Contacto: persona externa de la empresa contratante; no un supervisor/técnico de Novatecx.
- Área externa: departamento del contacto en su empresa; no concede acceso interno.
- Área interna: equipo participante de Novatecx con su apartado y permisos.
- Usuario cliente: cuenta y acceso explícitos; registrar un contacto no los crea.

Anotar cada respuesta como correcta/incorrecta con una cita breve anonimizada. Una persona cumple
si distingue correctamente los cuatro conceptos. SC-006 exige al menos cuatro de cinco personas.
No inferir comprensión por clics, tiempos o un comentario genérico de “está claro”.

## Flujo cronometrado — SC-001

Formación común: mostrar Más, navegación inferior, búsqueda, creación, selección de empresa y áreas,
validación y retorno. No resolver la tarea objetivo por el participante.

Entregar datos ficticios preparados y RUT válido exclusivo por participante. Ejemplos de RUT para esta
base aislada: 111111111, 222222222, 333333333, 444444444, 555555555; comprobar que estén libres antes.
Empresa: “Empresa práctica P0N”; dos contactos externos (uno de Redes y otro de Electricidad),
un proyecto “Sede P0N” con áreas internas Redes y Eléctrica. No solicitar cuentas ni invitaciones.

Inicio: decir “puedes comenzar” desde Inicio, con sesión ya iniciada y MFA resuelto.
Final: empresa, dos contactos y proyecto de dos áreas guardados correctamente.
Observar sin ayudar; registrar errores, retrocesos y solicitudes de ayuda. Si se presta ayuda,
anotarla y no considerar esa ejecución “sin asistencia”. Cronometrar el tiempo total sin descontar errores.
Detener a los diez minutos si no concluye; registrar incompleto, no asignar tiempo de éxito.
Comprobar después los registros y que no se creó ninguna cuenta involuntaria.
SC-001: ejecución correcta en menos de 300 segundos, sin ayuda y sin cuentas involuntarias.
Reportar cada persona y el total que cumple; no sustituir tiempos por estimaciones.

## Hoja de resultados — sin ejecutar

| Persona | Dispositivo/navegador | Comprensión (0..4) | Tiempo (s) | Ayuda | Flujo correcto | Cuentas involuntarias | Resultado |
|---|---|---|---|---|---|---|---|
| P01 | Pendiente | — | — | — | — | — | Sin ejecutar |
| P02 | Pendiente | — | — | — | — | — | Sin ejecutar |
| P03 | Pendiente | — | — | — | — | — | Sin ejecutar |
| P04 | Pendiente | — | — | — | — | — | Sin ejecutar |
| P05 | Pendiente | — | — | — | — | — | Sin ejecutar |

Por participante añadir respuestas, errores concretos y observaciones anonimizadas.
Después registrar fecha, versión, resultados SC-001/SC-006, ajustes propuestos y necesidad de repetir.
No marcar T023 ni estos criterios como aprobados antes de reunir evidencia de cinco personas.

Coordinación confirmada por el usuario el 4 de diciembre de 2026: se reunirán cinco participantes. Todavía no se han recibido resultados; SC-001/SC-006 siguen pendientes.
