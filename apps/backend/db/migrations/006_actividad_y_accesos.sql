-- 006 · Control de usuarios: quién está en línea, desde qué IP y su historial de accesos
--
-- Solo lo ve el admin. No se registra qué contratos consulta cada usuario: solo actividad
-- (última petición) e intentos de inicio de sesión.

BEGIN;

-- Última petición autenticada de cada usuario. Tabla aparte para no tocar usuarios.actualizado_en
-- en cada petición. La API la actualiza como máximo una vez por minuto (o si cambia la IP).
CREATE TABLE actividad_usuarios (
    usuario_id        bigint      PRIMARY KEY REFERENCES usuarios (id) ON DELETE CASCADE,
    ultima_actividad  timestamptz NOT NULL,
    ultima_ip         inet
);

-- Un registro por intento de inicio de sesión de una cuenta existente (los emails que no existen
-- no se guardan: podrían ser claves tipeadas en el campo equivocado).
CREATE TABLE accesos (
    id          bigint       GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id  bigint       NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
    resultado   varchar(20)  NOT NULL CHECK (resultado IN
                    ('exitoso', 'activacion', 'clave_incorrecta', 'bloqueado', 'inactivo')),
    ip          inet,
    user_agent  text,
    creado_en   timestamptz  NOT NULL DEFAULT now()
);

CREATE INDEX accesos_usuario_idx ON accesos (usuario_id, creado_en DESC);

COMMIT;
