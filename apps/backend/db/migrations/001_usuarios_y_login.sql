-- 001 · Usuarios y login
-- PostgreSQL 13+ (usa gen_random_uuid() nativo).
-- Ver apps/backend/db/README.md para el flujo de login.

BEGIN;

-- ---------------------------------------------------------------------------
-- Roles: catálogo fijo. Cada usuario tiene un solo rol.
-- ---------------------------------------------------------------------------
CREATE TABLE roles (
    id          smallint     PRIMARY KEY,
    codigo      varchar(30)  NOT NULL UNIQUE,
    nombre      varchar(60)  NOT NULL,
    descripcion text
);

INSERT INTO roles (id, codigo, nombre, descripcion) VALUES
    (1, 'admin',      'Administrador',           'Crea y desactiva usuarios; acceso total'),
    (2, 'supervisor', 'Supervisor de cobranzas', 'Ve todas las alertas y las gestiones del equipo'),
    (3, 'analista',   'Analista de cobranzas',   'Ve alertas y registra sus gestiones');

-- ---------------------------------------------------------------------------
-- Usuarios: personal de Millennium que usa el panel. No hay registro público;
-- los crea un admin.
-- ---------------------------------------------------------------------------
CREATE TABLE usuarios (
    id                bigint       GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email             varchar(254) NOT NULL UNIQUE,
    nombre            varchar(120) NOT NULL,
    password_hash     text         NOT NULL,             -- argon2id; nunca la contraseña
    rol_id            smallint     NOT NULL REFERENCES roles (id),
    activo            boolean      NOT NULL DEFAULT true, -- desactivar en vez de borrar
    intentos_fallidos smallint     NOT NULL DEFAULT 0,
    bloqueado_hasta   timestamptz,                        -- bloqueo temporal por intentos
    ultimo_login      timestamptz,
    creado_en         timestamptz  NOT NULL DEFAULT now(),
    actualizado_en    timestamptz  NOT NULL DEFAULT now(),

    CONSTRAINT usuarios_email_minusculas CHECK (email = lower(email)),
    CONSTRAINT usuarios_intentos_no_negativos CHECK (intentos_fallidos >= 0)
);

CREATE INDEX usuarios_rol_idx ON usuarios (rol_id);

CREATE FUNCTION fijar_actualizado_en() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    NEW.actualizado_en := now();
    RETURN NEW;
END;
$$;

CREATE TRIGGER usuarios_actualizado_en
    BEFORE UPDATE ON usuarios
    FOR EACH ROW EXECUTE FUNCTION fijar_actualizado_en();

-- ---------------------------------------------------------------------------
-- Sesiones: una fila por refresh token emitido. Se guarda solo su hash
-- (SHA-256 en hex), así una filtración de la BD no permite iniciar sesión.
-- ---------------------------------------------------------------------------
CREATE TABLE sesiones (
    id                 uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id         bigint      NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
    refresh_token_hash char(64)    NOT NULL UNIQUE,
    creado_en          timestamptz NOT NULL DEFAULT now(),
    expira_en          timestamptz NOT NULL,
    revocado_en        timestamptz,                  -- logout o rotación
    ip                 inet,
    user_agent         text,

    CONSTRAINT sesiones_expira_despues CHECK (expira_en > creado_en)
);

-- Sesiones vigentes de un usuario (para "cerrar todas" al desactivarlo).
CREATE INDEX sesiones_usuario_activas_idx ON sesiones (usuario_id) WHERE revocado_en IS NULL;

COMMIT;
