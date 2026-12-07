# Validación

## Implementado

- `pnpm typecheck` aprobado después de integrar contratos, API y frontend.
- `pnpm test:unit` aprobado: 32 pruebas.
- `pnpm lint` y `pnpm build` aprobados; el bundle conserva el aviso existente sobre 528 kB.
- El adaptador local almacena archivos fuera de `public/`, usa claves UUID opacas, bloquea traversal y limita la carga a 20 MB.
- `S3PrivateDocuments` usa `PutObject`, `GetObject` y `DeleteObject` del SDK S3; Railway Bucket puede conectarse sin cambiar las rutas HTTP.
- `pnpm exec tsx infra/scripts/storage-smoke.ts` aprobado contra el Bucket configurado: subida, descarga, verificación de contenido y eliminación del objeto sintético.
- La descarga conserva `no-store`, `nosniff` y revalida permisos/publicación justo antes de entregar el stream.
- Pruebas unitarias de almacenamiento cubren round-trip de bytes y rechazo de `../`.
- La API rechaza proyectos archivados y apartados que no pertenecen al proyecto.
- Las mutaciones usan `businessMutation`, MFA reciente, control de versión, idempotencia y auditoría.
- El cliente continúa leyendo únicamente publicaciones `published` mediante el predicado de acceso ya existente.

## Pendiente

El almacenamiento local sirve para desarrollo. El Bucket Railway ya fue probado con credenciales locales sin imprimirlas. Antes de producción hay que repetir una subida/descarga desde el servicio desplegado y revisar límites/retención.

La revisión física en Safari/iPhone se completó en la red local y fue confirmada por el usuario sin incidencias reportadas. La validación remota del Bucket en Railway y la prueba formal con participantes permanecen pendientes.
