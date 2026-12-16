-- Base de datos aparte para los tests de integracion (Vitest + Supertest).
--
-- Por que una DB separada y no la misma de desarrollo:
-- los tests necesitan borrar y recrear tablas constantemente. Si compartieran
-- base con el desarrollo, cada ejecucion te borraria los datos con los que
-- estabas probando a mano.
--
-- Cuando se ejecuta este archivo:
-- SOLO la primera vez que se crea el volumen pgdata. Postgres ejecuta todo lo
-- que encuentre en /docker-entrypoint-initdb.d al inicializar el cluster, y
-- nunca mas. Si necesitas volver a lanzarlo: docker compose down -v (OJO: borra
-- todos los datos) y luego npm run db:up.
--
-- El numero del nombre (01-) marca el orden: Postgres los ejecuta alfabeticamente.

CREATE DATABASE peliculas_test OWNER peliculas;
