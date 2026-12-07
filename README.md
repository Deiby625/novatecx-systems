# Novatecx Systems

Reconstrucción del sistema interno con portal de consulta para clientes.

## Estado

Inicializado con GitHub Spec Kit 1.3.1, integración Codex en modo skills y scripts PowerShell.
Entorno local funcional para identidad: invitaciones, MFA TOTP y códigos de recuperación,
Usuarios y accesos, Perfil, permisos por rol, auditoría y navegación inferior móvil.
PostgreSQL/Redis/Mailpit operativos; frontend conserva logo y paleta originales de Novatecx.
Gestión de proyectos disponible en `/proyectos`: empresa, áreas, contactos, edición, estados,
búsqueda y paginación. Autorización por área y permisos globales explícitos; administrador con vista global.
Portal de consulta del cliente disponible en `/cliente/proyectos`: proyectos asignados,
historial paginado de avances publicados y descarga protegida. El proveedor privado de
documentos productivo todavía no está configurado; las descargas se validaron con fixtures.
US5: listados con contexto/posición conservados, paginación ajustada, validación de campos,
diálogos adaptables y comprobaciones automatizadas de teclado/axe. WebKit automatizado y
revisión física móvil/Safari completadas sin incidencias reportadas; VoiceOver no se certifica.
Creación/edición de publicaciones y despliegue Railway quedan para bloques posteriores. Ver métricas y límites de carga en la evidencia del bloque 002.
El proyecto antiguo se conserva en la carpeta hermana `NovatecxSystems_antiguo`.

## Documentos

- [Constitución 1.0.0](.specify/memory/constitution.md)
- [Primera especificación: identidad, acceso y navegación](specs/001-identidad-acceso/spec.md)
- [Revisión de requisitos](specs/001-identidad-acceso/checklists/requirements.md)
- [Plan técnico](specs/001-identidad-acceso/plan.md)
- [Investigación y fuentes](specs/001-identidad-acceso/research.md)
- [Modelo de datos](specs/001-identidad-acceso/data-model.md)
- [Contrato HTTP](specs/001-identidad-acceso/contracts/api.md) y [contrato de interfaz](specs/001-identidad-acceso/contracts/ui.md)
- [Guía prevista de validación](specs/001-identidad-acceso/quickstart.md)
- [Tareas de implementación](specs/001-identidad-acceso/tasks.md)
- [Estado y evidencia de implementación](specs/001-identidad-acceso/validation.md)

## Flujo de trabajo

Usar esta carpeta como raíz del nuevo proyecto. Spec Kit instaló sus skills en `.agents/skills`.
La funcionalidad activa se registra en `.specify/feature.json`.
Plan técnico y 58 tareas definidos. Consultar tasks.md y validation.md
para evidencia y limitaciones. El resto conserva sus casillas abiertas hasta verificar
todos sus criterios. Vista local: http://localhost:5173/login mediante pnpm dev.

Primer administrador: invitación creada por CLI y entregada a Mailpit local. Abrir
http://localhost:8025, aceptar el enlace de «Tu acceso a Novatecx Systems», crear contraseña
y configurar el autenticador al ingresar. El correo no se envió a un proveedor externo.
No hay contraseña predeterminada. `pnpm admin:bootstrap "Nombre" "correo"` rechaza
provisión si ya existe un administrador activo; reemite la invitación pendiente sin duplicar.

La matriz detallada de permisos se completará módulo a módulo. Hasta entonces los accesos
no definidos se deniegan. Se comienza con base vacía y sin migración histórica.

El cierre local de seguridad verifica login por fallos (sin descontar accesos correctos),
recuperación concurrente de un solo uso, revocación de sesiones y permisos, y fallos de DB
con respuesta 503 sanitizada y rollback. Evidencia y límites operativos en
`specs/001-identidad-acceso/validation.md` y `docs/operations.md`.

Última revisión móvil: rotación/teclado corregidos, filtros legibles y capturas en
[evidence/mobile](specs/001-identidad-acceso/evidence/mobile). T012/T016/T026 cerradas.

Incremento más reciente: base shadcn integrada, matriz de autenticación completada y
GIN/pg_trgm aplicado localmente. 135 pruebas aprobadas; respaldo/restauración verifica
nueve migraciones. T014/T015/T030/T052 cerradas; la prueba formal con participantes sigue pendiente.
Ver [guía de componentes y revisión iPhone](docs/ui-components.md) y la evidencia detallada.

Bloque SDD activo: [Empresas, contactos de empresas y proyectos por áreas](specs/002-empresas-contactos-proyectos/spec.md).
Especificación y [plan técnico](specs/002-empresas-contactos-proyectos/plan.md) revisados documentalmente,
con [modelo de datos](specs/002-empresas-contactos-proyectos/data-model.md), contratos y
[tareas del bloque](specs/002-empresas-contactos-proyectos/tasks.md): T001..T022 y T024..T028 implementadas y verificadas; T023 pendiente de resultados de cinco participantes. Empresas y Contactos de empresas disponibles desde Más; Proyectos permite crear, editar, administrar áreas/contactos y cambiar estados. Consolidación móvil US5 implementada; guion de validación con cinco participantes preparado (ejecución pendiente). US4 implementado: invitaciones, vinculación administrativa y asignación/revocación explícita desde Contactos. Verificación transversal en ejecución.
Los incrementos Empresas, Contactos y Proyectos por áreas están implementados localmente; ver [evidencia y límites](specs/002-empresas-contactos-proyectos/validation.md). Restauración, persistencia Docker y carga final verificadas; solo la validación humana T023 sigue pendiente.

Siguiente bloque SDD: [Publicaciones y avances de proyectos](specs/003-publicaciones-avances/spec.md). El primer incremento permite crear borradores, publicarlos y retirarlos desde Más > Avances y publicaciones, con permisos globales, versiones y auditoría. El segundo incremento agrega adjuntos privados de hasta 20 MB, claves opacas y descarga revalidada; para Railway falta conectar un bucket privado o volumen persistente.

## Empresas y contactos: acuerdos del bloque 002

Decisión confirmada por el usuario el 2026-12-04: reemplazar el término «Responsable»
del módulo antiguo por «Contacto de la empresa». Las referencias históricas a responsables
en ese módulo se interpretan como contactos externos, no como responsables internos de ejecución.

- Módulo: **Contactos de empresas**.
- Dentro de una empresa: **Contactos**.
- Acción: **Agregar contacto**.
- En un proyecto: **Contacto de la empresa contratante**.
- Descripción: «Personas de la empresa contratante con quienes coordinamos proyectos
  y compartimos avances».

Una empresa puede tener varios contactos; cada contacto pertenece a una sola empresa.
Sus datos incluyen nombre, cargo, área, correo y teléfono. El área corresponde a la empresa
contratante (por ejemplo Electricidad, Redes, Informática o Inmobiliaria); no representa una
pertenencia a las áreas internas de Novatecx ni concede permisos sobre sus apartados.

Registrar un contacto no crea automáticamente una cuenta ni acceso al portal. Cuando
necesite consultar avances, se le invita como cliente y se asignan explícitamente los
proyectos que puede consultar. Ser contacto y disponer de una cuenta son conceptos separados.

Estos acuerdos están aplicados en el módulo de Contactos de empresas. La invitación y vinculación explícitas con cuentas cliente ya están implementadas en US4. La revisión física de Safari/iPhone quedó validada sin incidencias reportadas.

## Infraestructura local y preparación Railway

Imágenes Docker para API/worker y Web, proxy y configuraciones Railway en `infra/railway/`.
PostgreSQL separado y Redis opcional; sesiones/permisos/límites siempre se verifican en DB.
En producción el correo usa `node dist/worker.js`, separado de API. No hay despliegue remoto.
Consultar [operación y pruebas](docs/operations.md) para variables, límites, restauración,
contenedores y carga. No se requieren credenciales Railway para estas verificaciones.

```powershell
pnpm test:unit
pnpm test:integration
pnpm test:e2e
./infra/scripts/restore-test.ps1
```

CI preparada en `.github/workflows/ci.yml`; su ejecución remota queda pendiente de conectar
el repositorio. Las pruebas de carga tienen fixture/configuración separados; no se incluyen
en el E2E normal. Ver resultados y pendientes en `specs/001-identidad-acceso/validation.md`.



