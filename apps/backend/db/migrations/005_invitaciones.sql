-- 005 · Invitaciones: alta de usuarios y restablecimiento de clave desde el panel
--
-- El admin crea al usuario sin contraseña y recibe un enlace de un solo uso; el usuario abre
-- el enlace y elige su clave. Nadie más la conoce. Se guarda solo el hash del token (SHA-256),
-- igual que los refresh tokens. Un usuario sin clave tiene password_hash que empieza con '!'
-- (no es un hash argon2 válido: no puede iniciar sesión).

BEGIN;

CREATE TABLE invitaciones (
    id          bigint       GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id  bigint       NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
    tipo        varchar(15)  NOT NULL CHECK (tipo IN ('activacion', 'restablecer')),
    token_hash  char(64)     NOT NULL UNIQUE,
    creado_por  bigint       REFERENCES usuarios (id),   -- NULL si se creó por consola
    creado_en   timestamptz  NOT NULL DEFAULT now(),
    expira_en   timestamptz  NOT NULL,
    usado_en    timestamptz,                              -- el usuario eligió su clave
    anulado_en  timestamptz,                              -- reemplazada por otra o usuario desactivado

    CONSTRAINT invitaciones_expira_despues CHECK (expira_en > creado_en),
    CONSTRAINT invitaciones_usada_o_anulada CHECK (usado_en IS NULL OR anulado_en IS NULL)
);

-- Como máximo un enlace pendiente por usuario: emitir uno nuevo anula el anterior.
CREATE UNIQUE INDEX invitaciones_una_pendiente
    ON invitaciones (usuario_id) WHERE usado_en IS NULL AND anulado_en IS NULL;

COMMIT;
