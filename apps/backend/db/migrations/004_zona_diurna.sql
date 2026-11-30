-- 004 · Zona diurna de operación (mapa por zonas, sin ubicaciones individuales)
-- PostgreSQL 14+. Requiere 002 y 003.
--
-- Los datos del reto prohíben "reconstruir domicilios o rutinas personales". Por eso:
--   · No se guardan coordenadas: solo la CELDA de 0.1° (~11 km) donde el vehículo pasó más
--     tiempo entre las 06:00 y las 20:00 de Lima. La noche (donde duerme el vehículo) no cuenta.
--   · La zona de un contrato es la celda más frecuente en los 28 días previos al corte.
--   · La API no muestra zonas con menos de 5 contratos (k-anonimato).
-- Identificador de celda: "<i>_<j>" con i = floor(lat / 0.1), j = floor(lng / 0.1).

BEGIN;

ALTER TABLE risk.gps_daily
    ADD COLUMN zona_diurna text CHECK (zona_diurna ~ '^-?[0-9]+_-?[0-9]+$');

COMMENT ON COLUMN risk.gps_daily.zona_diurna IS
    'Celda de 0.1° con más posiciones entre 06:00 y 20:00 (Lima). Nunca coordenadas. NULL si no hubo señal de día.';

-- La vista de alertas se recrea igual que en 003, con zona_id al final.
CREATE OR REPLACE VIEW cobranza.alertas AS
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
       sop.estado             AS soporte_estado,
       zona.zona_id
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
    FROM cobranza.gestiones g
    WHERE g.client_code = p.client_code
    ORDER BY g.creado_en DESC, g.id DESC
    LIMIT 1
) ult ON true
LEFT JOIN LATERAL (
    SELECT a.fecha_seguimiento
    FROM cobranza.acuerdos a
    WHERE a.client_code = p.client_code AND a.estado = 'pendiente'
    ORDER BY a.fecha_seguimiento
    LIMIT 1
) ac ON true
LEFT JOIN LATERAL (
    SELECT s.estado
    FROM cobranza.soportes_tecnicos s
    WHERE s.client_code = p.client_code AND s.estado IN ('solicitado', 'en_atencion')
    ORDER BY s.creado_en DESC, s.id DESC
    LIMIT 1
) sop ON true
LEFT JOIN LATERAL (
    -- Zona más frecuente en los 28 días anteriores al corte (cutoff_at es límite exclusivo).
    SELECT mode() WITHIN GROUP (ORDER BY d.zona_diurna) AS zona_id
    FROM risk.gps_daily d
    WHERE d.vehicle_code = c.vehicle_code
      AND d.zona_diurna IS NOT NULL
      AND d.observation_date >= (p.cutoff_at AT TIME ZONE 'America/Lima')::date - 28
      AND d.observation_date <  (p.cutoff_at AT TIME ZONE 'America/Lima')::date
) zona ON true;

COMMIT;
