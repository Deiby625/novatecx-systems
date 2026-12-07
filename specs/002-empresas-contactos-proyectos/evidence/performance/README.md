# Rendimiento — bloque 002

## Procedimiento

`pnpm build`, seguido de `NOVATECX_BUSINESS_LOAD=1` y
`pnpm exec playwright test --config tests/load/business.config.ts`.
Una instancia API aislada (3003), preview de build (5176), esquema temporal en novatecx_test.
10.000 empresas, 30.000 contactos, 20.000 proyectos y 40.000 apartados;
20 sesiones independientes de usuarios internos con permisos de lectura explícitos.
Chromium 1280×900, red emulada por navegador: 10 Mbps, 100 ms de latencia.
Cinco minutos por escenario, 20 usuarios concurrentes, distribuidos entre los tres módulos.
Tiempo desde escribir en el buscador hasta resultados coincidentes visibles; incluye debounce,
red, autorización, SQL y renderizado. Las muestras fallidas se conservan y hacen fallar la prueba.
Se registran p50/p95 por módulo, número de muestras y fallos en JSON.

El primer arranque/carga de assets ocurre antes de medir las búsquedas SPA. No se equipara
este resultado al tiempo de abrir inicialmente la aplicación. Paginación 200→201 y búsqueda
sin coincidencias se verifican adicionalmente en edge-cases.json, fuera de los intervalos de carga.

## Redis y límites

available verifica PING al Redis local. unavailable verifica conexión rechazada a un puerto
local aislado, sin detener Redis del usuario. Los directorios usan PostgreSQL directamente y
no consultan caché de aplicación en ninguno de los dos escenarios (applicationCache:false).
Por tanto se prueba independencia de Redis, no una ganancia de caché ni recuperación de una
caída de PostgreSQL. Autorización y sesiones no dependen de resultados cacheados.

Servidor y 20 navegadores comparten este equipo. Docker Desktop 29.10.1, Linux x86_64,
8 CPU y 8.157.564.928 bytes de memoria asignados; hardware anfitrión en environment.json.
Durante la medición final no se ejecutan otras suites ni builds. Se mantienen servicios
locales habituales. No representa un benchmark de Railway ni una garantía para cualquier red.

## Índices y diagnóstico inicial

0014 añade seis GIN: nombre/RUT de empresa, nombre/correo de contacto y nombre/código de proyecto.
Después de carga masiva sintética se ejecuta VACUUM ANALYZE. Índices reales en indexes.json;
planes representativos de búsqueda por nombre en plans.json (EXPLAIN ANALYZE BUFFERS, sin
forzar el planificador). Son consultas de diagnóstico, no todos los joins del endpoint.

Antes de estos índices, los planes de nombre de contacto/proyecto registraron 13,167/8,369 ms;
después registraron 0,261/0,214 ms y usaron sus GIN. Empresa: 0,090 ms antes y 0,218 ms después
para ese parámetro particular; no se afirma mejora universal.

La medición diagnóstica inicial recargaba el documento entero en cada iteración. Se conserva
baseline-reload-available.json: 5 minutos, 20 usuarios, cero fallos, p95 empresa 2313 ms,
contactos 2512 ms, proyectos 2747 ms. Supera 2 s; no se presenta como aprobado.
Se interrumpió la segunda fase de ese diagnóstico al detectar el incumplimiento y se limpió
su esquema. La prueba final mide interacciones de búsqueda habituales, no recargas completas;
los números de ambos procedimientos no constituyen una comparación directa antes/después.
El bundle inicial de 528,05 kB sigue siendo una oportunidad de optimización posterior.

## Resultado final

Ambos intervalos de cinco minutos terminaron sin errores:

| Redis | Empresas p95 | Contactos p95 | Proyectos p95 | Muestras |
|---|---:|---:|---:|---:|
| Disponible | 760 ms | 757 ms | 753 ms | 5.349 |
| No disponible | 984 ms | 981 ms | 981 ms | 4.276 |

Todos los módulos quedaron bajo el objetivo de 2 segundos para la interacción medida.
La indisponibilidad de Redis elevó el p95, pero no produjo errores porque estos listados
no dependen del caché de aplicación. La medición de apertura completa sigue separada y
supera el objetivo en el baseline documentado; queda como optimización posterior del bundle
inicial y de la carga en frío.
