-- 010 · Estado de cartera en la vista de alertas (regla de Millennium del 30/11).
--
-- "Los clientes que ya están en mora ya están en gestión. El mayor valor está en anticipar a
-- quienes hoy pagan bien." → la vista expone estado_cartera ('al_dia' | 'en_mora') y la política
-- puede excluir a los que están en mora con una regla Lego (campo estado_cartera), visible y
-- editable en el Policy Lab. Se calcula desde las cuotas, así vale para cualquier modelo.
-- Al corte del 1 nov (cutoff 2 nov 00:00 Lima): cuota con vencimiento <= 25 oct sin completar al 1 nov.

BEGIN;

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
       zona.zona_id,
       cartera.estado_cartera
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
) zona ON true
LEFT JOIN LATERAL (
    -- Regla de Millennium (30/11): "en mora al corte" = al menos una cuota con fecha esperada
    -- 7+ días antes del último día de datos, sin completar a esa fecha (refinanciadas incluidas).
    SELECT CASE WHEN EXISTS (
               SELECT 1 FROM risk.installments i
               WHERE i.client_code = p.client_code
                 AND i.due_date <= (p.cutoff_at AT TIME ZONE 'America/Lima')::date - 8
                 AND (i.completed_date IS NULL
                      OR i.completed_date > (p.cutoff_at AT TIME ZONE 'America/Lima')::date - 1)
           ) THEN 'en_mora' ELSE 'al_dia' END AS estado_cartera
) cartera ON true;

COMMIT;
