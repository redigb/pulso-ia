-- 008 · Ficha operativa del panel web (adaptador /web/contract-alerts)
-- PostgreSQL 14+. Requiere 001–007. Solo agrega: columnas NULL-ables y una tabla nueva,
-- así no rompe la ingesta (scripts/cargar_datos.py) ni la vista cobranza.alertas.
--
--   · risk.contracts            → datos operativos del contrato que muestra el panel
--   · risk.agent_investigations → borrador de WhatsApp que propone el agente (L5)
--   · cobranza.soportes_tecnicos→ tipo de falla y confirmación del conductor (Yhoy)
--   · cobranza.web_aprobaciones → firma del analista sobre cada mensaje (solo inserción)
--
-- Sin datos personales: el conductor se identifica solo por un alias interno.

BEGIN;

-- ---------------------------------------------------------------------------
-- Contrato: lo que el panel necesita y el Excel del reto no trae.
-- Códigos en minúscula; la API los traduce a las etiquetas del panel.
-- ---------------------------------------------------------------------------
ALTER TABLE risk.contracts
    ADD COLUMN vehicle_type       text CHECK (vehicle_type IN ('auto', 'moto', 'moto_electrica')),
    ADD COLUMN shifts             smallint CHECK (shifts IN (1, 2)),
    ADD COLUMN shift_label        varchar(40),
    ADD COLUMN driver_alias       varchar(40) CHECK (driver_alias !~ '@'),   -- alias interno, nunca un nombre o email
    ADD COLUMN weekly_installment numeric(10,2) CHECK (weekly_installment > 0),
    ADD COLUMN weekly_km_target   integer CHECK (weekly_km_target > 0);

COMMENT ON COLUMN risk.contracts.driver_alias IS 'Alias interno del conductor (p. ej. "Conductor A-17"). Nunca nombre real.';
COMMENT ON COLUMN risk.contracts.weekly_km_target IS 'Meta de km por semana para el gráfico de actividad del panel.';

-- ---------------------------------------------------------------------------
-- Agente (L5): borrador del mensaje preventivo. Se envía SOLO tras la firma
-- humana registrada en cobranza.web_aprobaciones.
-- ---------------------------------------------------------------------------
ALTER TABLE risk.agent_investigations
    ADD COLUMN whatsapp_draft text CHECK (char_length(whatsapp_draft) <= 2000);

-- ---------------------------------------------------------------------------
-- Soporte técnico (Yhoy): tipo de falla y si el conductor la confirmó.
-- NULL en los soportes registrados antes de esta migración.
-- ---------------------------------------------------------------------------
ALTER TABLE cobranza.soportes_tecnicos
    ADD COLUMN fault_type       text CHECK (fault_type IN
                                    ('bateria', 'gps_desconectado', 'motor_mecanica', 'llantas_frenos', 'otro')),
    ADD COLUMN driver_confirmed boolean;

-- ---------------------------------------------------------------------------
-- Aprobaciones: ningún mensaje sale sin la firma de un analista autenticado.
-- Se guarda el SHA-256 del texto EXACTO aprobado (no el texto): permite probar
-- qué se aprobó sin duplicar el mensaje en otra tabla.
-- Solo inserción: los triggers rechazan UPDATE, DELETE y TRUNCATE, también para
-- el dueño de la base y para el rol de la API (que tiene UPDATE en todo el esquema).
-- ---------------------------------------------------------------------------
CREATE TABLE cobranza.web_aprobaciones (
    id            bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    client_code   varchar(8)  NOT NULL REFERENCES risk.contracts (client_code),
    run_id        bigint      NOT NULL REFERENCES risk.model_runs (run_id),
    prediction_id bigint      NOT NULL,
    usuario_id    bigint      NOT NULL REFERENCES public.usuarios (id),
    gestion_id    bigint      NOT NULL,
    mensaje_hash  char(64)    NOT NULL CHECK (mensaje_hash ~ '^[0-9a-f]{64}$'),
    creado_en     timestamptz NOT NULL DEFAULT now(),

    -- la predicción y la gestión deben ser del mismo contrato
    FOREIGN KEY (prediction_id, client_code) REFERENCES risk.predictions (prediction_id, client_code),
    FOREIGN KEY (gestion_id, client_code)    REFERENCES cobranza.gestiones (id, client_code),
    -- el mismo texto no se firma dos veces para la misma corrida
    UNIQUE (client_code, run_id, mensaje_hash)
);

CREATE INDEX web_aprobaciones_contrato_idx ON cobranza.web_aprobaciones (client_code, run_id, creado_en DESC);
CREATE INDEX web_aprobaciones_usuario_idx  ON cobranza.web_aprobaciones (usuario_id, creado_en DESC);

CREATE FUNCTION cobranza.solo_insercion() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'cobranza.web_aprobaciones es de solo inserción (auditoría): % no permitido', TG_OP
        USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER web_aprobaciones_sin_cambios
    BEFORE UPDATE OR DELETE ON cobranza.web_aprobaciones
    FOR EACH ROW EXECUTE FUNCTION cobranza.solo_insercion();

CREATE TRIGGER web_aprobaciones_sin_truncate
    BEFORE TRUNCATE ON cobranza.web_aprobaciones
    FOR EACH STATEMENT EXECUTE FUNCTION cobranza.solo_insercion();

REVOKE UPDATE, DELETE, TRUNCATE ON cobranza.web_aprobaciones FROM PUBLIC;

COMMIT;
