# Recuperación y persistencia — 4 de diciembre de 2026

Ejecutados desde la raíz con Node 24.23.0 y PostgreSQL 17 local:

- `pnpm exec tsx infra/scripts/restore-test.ts`: aprobado. Dos bases efímeras distintas,
  pg_dump custom + pg_restore --exit-on-error. 15 migraciones y 31 tablas (incluye restore_probe),
  relaciones comerciales, ocho índices GIN y extensión pg_trgm preservados.
- Tras restaurar: última área protegida, empresa con proyecto vigente no archivable,
  vínculo cliente inmutable, cuatro FK de asignación presentes, revocación de asignaciones,
  invitaciones y payloads al archivar; restaurar no concede acceso.
- Rol efímero NOLOGIN: grants mínimos de vínculos y asignaciones comprobados;
  DELETE sobre vínculos no concedido. Rol y bases eliminados al terminar.
- `pnpm exec tsx infra/scripts/business-persistence.ts`: aprobado. Contenedor y volumen
  nuevos etiquetados para esta ejecución, imagen PostgreSQL fijada ya presente localmente.
  Reinicio real; empresa sintética y 15 migraciones conservadas. Evidencia: persistence.json.
  La primera ejecución del comprobador no reencontró el puerto dinámico tras reiniciar;
  se corrigió la lectura del nuevo puerto y se repitió con éxito. Los datos no se perdieron.
- Base de desarrollo: preflight cero proyectos sin empresa/cero asignaciones sin contacto;
  respaldo .local-backups/novatecx-before-client-access-002.dump antes de migrar 0013/0014.
  `pnpm db:migrate` aprobado. El respaldo está excluido de Git y de imágenes Docker.
- `pnpm exec tsx infra/scripts/verify-project-runtime.ts`: aprobado con rol de ejecución
  sin propiedad; alta de vínculos, asignaciones, invitación/outbox y archivo con revocación.
  Todas las escrituras finalizaron en ROLLBACK, sin nuevas cuentas reales.

Límites: esta prueba acredita recuperación local y persistencia del volumen al reiniciar.
No valida pérdida del disco, respaldo remoto, tiempos RPO/RTO ni infraestructura Railway.
No se reiniciaron los contenedores que utiliza el usuario.
