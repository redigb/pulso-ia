-- 003 · Módulo cobranza: lo que usa el gestor en el panel
-- PostgreSQL 14+. Requiere 001 (usuarios) y 002 (risk).
--
-- Prototipo = lista de alertas + ficha por contrato:
--   · Alerta semanal priorizada (Renzo)             → vista cobranza.alertas
--   · Señal GPS vs caída real (Leo)                 → columna estado_senal de la vista
--   · Explicación del agente (Leo L5)               → columnas *_agente de la vista
--   · Ficha: acuerdo + fecha de seguimiento (Sarai) → gestiones + acuerdos
--   · Apoyo técnico si confirma avería (Yhoy)       → soportes_tecnicos

BEGIN;

CREATE SCHEMA cobranza;
SET LOCAL search_path = cobranza, public;

-- ---------------------------------------------------------------------------
-- Gestiones: cada contacto que el gestor registra en la ficha del contrato.
-- La FK compuesta impide enlazar la gestión a la predicción de otro cliente.
-- ---------------------------------------------------------------------------
CREATE TABLE gestiones (
    id            bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    client_code   varchar(8)  NOT NULL REFERENCES risk.contracts (client_code),
    prediction_id bigint,                                     -- alerta que la originó (opcional)
    usuario_id    bigint      NOT NULL REFERENCES public.usuarios (id),
    canal         text        NOT NULL CHECK (canal IN ('llamada', 'whatsapp', 'sms', 'visita', 'otro')),
    resultado     text        NOT NULL CHECK (resultado IN (
                                  'contactado', 'no_contesta', 'acuerdo', 'averia_confirmada',
                                  'rechaza', 'otro')),
    comentario    text,
    creado_en     timestamptz NOT NULL DEFAULT now(),

    FOREIGN KEY (prediction_id, client_code) REFERENCES risk.predictions (prediction_id, client_code),
    UNIQUE (id, client_code)                                  -- destino de las FK de acuerdos/soportes
);

CREATE INDEX gestiones_contrato_idx   ON gestiones (client_code, creado_en DESC, id DESC);
CREATE INDEX gestiones_usuario_idx    ON gestiones (usuario_id, creado_en DESC);
CREATE INDEX gestiones_prediccion_idx ON gestiones (prediction_id) WHERE prediction_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- Acuerdos (Sarai): lo pactado con el cliente y cuándo volver a revisarlo.
-- Nace de una gestión con resultado 'acuerdo' (lo valida la API).
-- ---------------------------------------------------------------------------
CREATE TABLE acuerdos (
    id                bigint        GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    gestion_id        bigint        NOT NULL UNIQUE,
    client_code       varchar(8)    NOT NULL,
    tipo              text          NOT NULL CHECK (tipo IN ('pago_total', 'pago_parcial', 'reprogramacion', 'otro')),
    monto             numeric(12,2) CHECK (monto > 0),
    fecha_compromiso  date,                    -- cuándo el cliente dice que paga
    fecha_seguimiento date          NOT NULL,  -- cuándo el gestor vuelve a revisar
    estado            text          NOT NULL DEFAULT 'pendiente'
                                    CHECK (estado IN ('pendiente', 'cumplido', 'incumplido', 'cancelado')),
    detalle           text,
    creado_en         timestamptz   NOT NULL DEFAULT now(),
    actualizado_en    timestamptz   NOT NULL DEFAULT now(),

    FOREIGN KEY (gestion_id, client_code) REFERENCES gestiones (id, client_code)
);

-- Agenda del gestor: seguimientos pendientes por fecha.
CREATE INDEX acuerdos_seguimiento_idx ON acuerdos (fecha_seguimiento) WHERE estado = 'pendiente';
CREATE INDEX acuerdos_contrato_idx    ON acuerdos (client_code, fecha_seguimiento);

CREATE TRIGGER acuerdos_actualizado_en
    BEFORE UPDATE ON acuerdos
    FOR EACH ROW EXECUTE FUNCTION public.fijar_actualizado_en();

-- ---------------------------------------------------------------------------
-- Soporte técnico (Yhoy): se ofrece cuando el cliente confirma una avería.
-- Nace de una gestión con resultado 'averia_confirmada' (lo valida la API).
-- ---------------------------------------------------------------------------
CREATE TABLE soportes_tecnicos (
    id             bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    gestion_id     bigint      NOT NULL UNIQUE,
    client_code    varchar(8)  NOT NULL,
    descripcion    text        NOT NULL,
    estado         text        NOT NULL DEFAULT 'solicitado'
                               CHECK (estado IN ('solicitado', 'en_atencion', 'resuelto', 'descartado')),
    creado_en      timestamptz NOT NULL DEFAULT now(),
    actualizado_en timestamptz NOT NULL DEFAULT now(),
    resuelto_en    timestamptz,

    FOREIGN KEY (gestion_id, client_code) REFERENCES gestiones (id, client_code),
    CHECK ((estado = 'resuelto') = (resuelto_en IS NOT NULL))
);

CREATE INDEX soportes_abiertos_idx ON soportes_tecnicos (client_code) WHERE estado IN ('solicitado', 'en_atencion');

CREATE TRIGGER soportes_actualizado_en
    BEFORE UPDATE ON soportes_tecnicos
    FOR EACH ROW EXECUTE FUNCTION public.fijar_actualizado_en();

-- ---------------------------------------------------------------------------
-- Vista de alertas: lo que lista el panel y abre la ficha.
-- Solo corridas de inferencia. La API filtra por run_id (o por la última corrida
-- 'success' de un corte) y ordena por risk_rank.
--
-- estado_senal (Leo): distingue "no vemos el vehículo" de "el vehículo se mueve menos".
--   Umbrales PROVISIONALES (cobertura < 0.5, distancia 7d/28d < 0.6): el equipo de ML
--   los confirma; si deben ser editables, pasan a policy_versions.rules (Y4).
-- ---------------------------------------------------------------------------
CREATE VIEW alertas AS
SELECT p.prediction_id,
       p.run_id,
       r.run_status,
       r.policy_version_id,
       p.cutoff_at,
       p.client_code,
       c.vehicle_code,
       p.final_probability,
       p.financial_probability,
       p.mobility_probability,
       p.risk_level,
       p.risk_rank,
       p.is_prioritized,
       p.evidence_quality,
       p.feature_contributions,
       f.gps_coverage_7d,
       f.distance_ratio_7d_28d,
       CASE
           WHEN f.gps_coverage_7d IS NULL       THEN 'sin_datos'
           WHEN f.gps_coverage_7d < 0.5         THEN 'sin_senal'
           WHEN f.distance_ratio_7d_28d < 0.6   THEN 'caida_actividad'
           ELSE 'normal'
       END AS estado_senal,
       ai.evidence_summary    AS explicacion_agente,
       ai.recommendation      AS recomendacion_agente,
       ai.uncertainty_summary AS incertidumbre_agente,
       ult.creado_en          AS ultima_gestion_en,
       ult.resultado          AS ultima_gestion_resultado,
       ac.fecha_seguimiento   AS proximo_seguimiento,
       sop.estado             AS soporte_estado
FROM risk.predictions p
JOIN risk.model_runs r         ON r.run_id = p.run_id AND r.run_type = 'inference'
JOIN risk.contracts c          ON c.client_code = p.client_code
JOIN risk.feature_snapshots f  ON f.snapshot_id = p.snapshot_id
LEFT JOIN LATERAL (
    SELECT i.evidence_summary, i.recommendation, i.uncertainty_summary
    FROM risk.agent_investigations i
    WHERE i.prediction_id = p.prediction_id AND i.investigation_status = 'completed'
    ORDER BY i.completed_at DESC, i.investigation_id DESC
    LIMIT 1
) ai ON true
LEFT JOIN LATERAL (
    SELECT g.creado_en, g.resultado
    FROM gestiones g
    WHERE g.client_code = p.client_code
    ORDER BY g.creado_en DESC, g.id DESC
    LIMIT 1
) ult ON true
LEFT JOIN LATERAL (
    SELECT a.fecha_seguimiento
    FROM acuerdos a
    WHERE a.client_code = p.client_code AND a.estado = 'pendiente'
    ORDER BY a.fecha_seguimiento
    LIMIT 1
) ac ON true
LEFT JOIN LATERAL (
    SELECT s.estado
    FROM soportes_tecnicos s
    WHERE s.client_code = p.client_code AND s.estado IN ('solicitado', 'en_atencion')
    ORDER BY s.creado_en DESC, s.id DESC
    LIMIT 1
) sop ON true;

COMMIT;
