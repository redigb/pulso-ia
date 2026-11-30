-- 007 · Cerrar las sesiones de un usuario al instante
--
-- Revocar los refresh tokens no basta: el access token (JWT de 15 min) seguiría sirviendo hasta
-- vencer. Con esta marca, la API rechaza todo access token emitido ANTES de ella. Se fija al
-- cerrar sesiones, restablecer la clave o desactivar al usuario. Se compara en milisegundos con
-- el claim "ems" del JWT, así corta aunque el token se haya emitido en el mismo segundo.

BEGIN;

ALTER TABLE usuarios ADD COLUMN sesiones_cerradas_en timestamptz;

COMMIT;
