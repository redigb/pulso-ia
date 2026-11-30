-- Seed 001 · Datos de DEMO (ficticios) para desarrollar la API y la web sin esperar al modelo.
-- Requiere las migraciones 001–003 en una base nueva. NO correr en producción.
--
-- Ocupa el "hueco" del modelo con las mismas filas que debe escribir el equipo de ML
-- (ver db/README.md → Contrato con el modelo). Todo va marcado con 'seed-demo'.
--   · 30 contratos CLI00001–CLI00030 (vehículos DEMOAA0001…), fuera de la plantilla de entrega
--   · 2 cortes semanales (26 oct y 2 nov 2026, medianoche de Lima), una corrida de inferencia cada uno
--   · Casos de señal: cada 7.º contrato sin señal, los de resto 3 con caída de actividad, CLI00030 sin datos
--   · Agente con explicación para el top 5 del último corte
--   · Gestiones de ejemplo: un acuerdo, una avería con soporte técnico, un "no contesta"
--
-- Los usuarios demo NO pueden iniciar sesión (hash inválido): la contraseña se asigna con el
-- script de creación de usuarios, nunca en el repo.

BEGIN;
SET LOCAL search_path = risk, cobranza, public;

-- Usuarios ------------------------------------------------------------------
INSERT INTO public.usuarios (email, nombre, password_hash, rol_id) VALUES
    ('admin@demo.local',      'Admin Demo',      '!sin-clave', 1),
    ('supervisor@demo.local', 'Supervisor Demo', '!sin-clave', 2),
    ('analista@demo.local',   'Analista Demo',   '!sin-clave', 3);

-- Contratos -----------------------------------------------------------------
INSERT INTO contracts (client_code, vehicle_code, in_prediction_template)
SELECT 'CLI' || lpad(i::text, 5, '0'), 'DEMOAA' || lpad(i::text, 4, '0'), false
FROM generate_series(1, 30) i;

-- Cuotas: 4 semanales por contrato; cada 5.º contrato no pagó la última ------
INSERT INTO installments (client_code, installment_number, due_date, payment_count,
                          first_payment_date, completed_date, source_cutoff)
SELECT 'CLI' || lpad(i::text, 5, '0'),
       n,
       DATE '2026-10-05' + 7 * (n - 1),
       CASE WHEN i % 5 = 0 AND n = 4 THEN 0 ELSE 1 END,
       CASE WHEN i % 5 = 0 AND n = 4 THEN NULL ELSE DATE '2026-10-05' + 7 * (n - 1) + (i % 4) END,
       CASE WHEN i % 5 = 0 AND n = 4 THEN NULL ELSE DATE '2026-10-05' + 7 * (n - 1) + (i % 4) END,
       DATE '2026-11-01'
FROM generate_series(1, 30) i, generate_series(1, 4) n;

-- Features por corte ----------------------------------------------------------
INSERT INTO feature_snapshots (client_code, cutoff_at, feature_version, dataset_version,
                               late_ratio, mean_delay_days, previous_late_count, open_installments,
                               days_to_due, distance_ratio_7d_28d, gps_coverage_7d, gnss_valid_ratio)
SELECT 'CLI' || lpad(i::text, 5, '0'),
       cutoff,
       'seed-demo', 'seed-demo',
       (i % 4) / 4.0,
       (i % 4)::real,
       i % 3,
       CASE WHEN i % 5 = 0 THEN 1 ELSE 0 END,
       3,
       CASE WHEN i % 7 = 3 THEN 0.45 ELSE 0.9 + (i % 3) * 0.1 END,      -- caída de actividad
       CASE WHEN i = 30 THEN NULL
            WHEN i % 7 = 0 THEN 0.3                                      -- sin señal
            ELSE 0.85 + (i % 3) * 0.05 END,
       0.95
FROM generate_series(1, 30) i,
     (VALUES (TIMESTAMPTZ '2026-10-26 00:00:00 America/Lima'),
             (TIMESTAMPTZ '2026-11-02 00:00:00 America/Lima')) AS c(cutoff);

-- Modelo, política y corridas -----------------------------------------------
INSERT INTO model_versions (model_name, version, algorithm, feature_version, target_definition_version,
                            horizon_days, dataset_version, training_cutoff_at, artifact_uri, status)
VALUES ('seed-demo', '0.0.0', 'ninguno (datos de demo)', 'seed-demo', 'atraso7d-14d-v1',
        14, 'seed-demo', TIMESTAMPTZ '2026-10-19 00:00:00 America/Lima', 'seed://sin-artefacto', 'experimental');

INSERT INTO policy_versions (policy_name, version, prioritization_ratio, rounding_rule,
                             prediction_horizon_days, target_definition_version, rules,
                             is_active, effective_from, created_by)
VALUES ('cobranza-semanal', 1, 0.10, 'ceil', 14, 'atraso7d-14d-v1', '[]',
        true, TIMESTAMPTZ '2026-10-19 00:00:00 America/Lima',
        (SELECT id FROM public.usuarios WHERE email = 'admin@demo.local'));

INSERT INTO model_runs (model_version_id, policy_version_id, run_type, dataset_version, cutoff_at,
                        run_status, started_at, completed_at)
SELECT mv.model_version_id, pv.policy_version_id, 'inference', 'seed-demo', c.cutoff,
       'success', c.cutoff, c.cutoff + interval '5 minutes'
FROM model_versions mv, policy_versions pv,
     (VALUES (TIMESTAMPTZ '2026-10-26 00:00:00 America/Lima'),
             (TIMESTAMPTZ '2026-11-02 00:00:00 America/Lima')) AS c(cutoff)
WHERE mv.model_name = 'seed-demo' AND pv.policy_name = 'cobranza-semanal';

-- Predicciones: probabilidad determinista, ranking por corrida, top 10 % priorizado
INSERT INTO predictions (run_id, snapshot_id, client_code, cutoff_at,
                         financial_probability, mobility_probability, final_probability, fusion_weight,
                         evidence_quality, risk_level, risk_rank, is_prioritized, feature_contributions)
SELECT run_id, snapshot_id, client_code, cutoff_at,
       fin, mov, fin * 0.6 + mov * 0.4, 0.6,
       CASE WHEN cobertura IS NULL THEN 0.2 WHEN cobertura < 0.5 THEN 0.4 ELSE 0.9 END,
       CASE WHEN fin * 0.6 + mov * 0.4 >= 0.6 THEN 'high'
            WHEN fin * 0.6 + mov * 0.4 >= 0.3 THEN 'medium' ELSE 'low' END,
       rango,
       rango <= ceil(0.10 * total),
       jsonb_build_object('late_ratio', round((fin * 0.35)::numeric, 3),
                          'distance_ratio_7d_28d', round((mov * 0.25)::numeric, 3),
                          'open_installments', round((fin * 0.10)::numeric, 3))
FROM (
    SELECT r.run_id, f.snapshot_id, f.client_code, f.cutoff_at, f.gps_coverage_7d AS cobertura,
           fin, mov,
           row_number() OVER (PARTITION BY r.run_id ORDER BY fin * 0.6 + mov * 0.4 DESC, f.client_code) AS rango,
           count(*) OVER (PARTITION BY r.run_id) AS total
    FROM model_runs r
    JOIN feature_snapshots f ON f.cutoff_at = r.cutoff_at AND f.dataset_version = 'seed-demo'
    CROSS JOIN LATERAL (
        SELECT ((substr(f.client_code, 4)::int * 37 + extract(day FROM f.cutoff_at)::int * 11) % 90 + 5) / 100.0 AS fin,
               CASE WHEN f.distance_ratio_7d_28d < 0.6 THEN 0.85 ELSE 0.15 + (substr(f.client_code, 4)::int % 5) * 0.1 END AS mov
    ) pr
    WHERE r.dataset_version = 'seed-demo'
) x;

-- Agente: explicación para el top 5 del último corte ----------------------------
INSERT INTO agent_investigations (prediction_id, policy_version_id, agent_version, llm_model,
                                  investigation_status, evidence_summary, recommendation,
                                  uncertainty_summary, completed_at)
SELECT p.prediction_id, r.policy_version_id, 'seed-demo', NULL, 'completed',
       'Demo: historial de pagos con atrasos recientes y actividad del vehículo por debajo de su patrón habitual.',
       jsonb_build_object('accion', 'Llamar y ofrecer un acuerdo de pago parcial',
                          'canal', 'llamada',
                          'prioridad', CASE WHEN p.risk_rank <= 2 THEN 'alta' ELSE 'media' END),
       'Demo: sin validación humana.',
       r.completed_at
FROM predictions p
JOIN model_runs r ON r.run_id = p.run_id
WHERE r.dataset_version = 'seed-demo'
  AND r.cutoff_at = TIMESTAMPTZ '2026-11-02 00:00:00 America/Lima'
  AND p.risk_rank <= 5;

-- Gestiones de ejemplo sobre el top 3 del último corte ----------------------------
WITH top AS (
    SELECT p.prediction_id, p.client_code, p.risk_rank
    FROM predictions p JOIN model_runs r ON r.run_id = p.run_id
    WHERE r.dataset_version = 'seed-demo'
      AND r.cutoff_at = TIMESTAMPTZ '2026-11-02 00:00:00 America/Lima'
      AND p.risk_rank <= 3
), g AS (
    INSERT INTO gestiones (client_code, prediction_id, usuario_id, canal, resultado, comentario)
    SELECT t.client_code, t.prediction_id,
           (SELECT id FROM public.usuarios WHERE email = 'analista@demo.local'),
           CASE t.risk_rank WHEN 1 THEN 'llamada' WHEN 2 THEN 'whatsapp' ELSE 'llamada' END,
           CASE t.risk_rank WHEN 1 THEN 'acuerdo' WHEN 2 THEN 'averia_confirmada' ELSE 'no_contesta' END,
           CASE t.risk_rank WHEN 1 THEN 'Demo: acepta pagar la mitad el viernes.'
                            WHEN 2 THEN 'Demo: el vehículo está en taller por falla eléctrica.'
                            ELSE 'Demo: no contestó, reintentar mañana.' END
    FROM top t
    RETURNING id, client_code, resultado
), a AS (
    INSERT INTO acuerdos (gestion_id, client_code, tipo, monto, fecha_compromiso, fecha_seguimiento, detalle)
    SELECT id, client_code, 'pago_parcial', 150.00, DATE '2026-11-06', DATE '2026-11-07', 'Demo: mitad de la cuota'
    FROM g WHERE resultado = 'acuerdo'
)
INSERT INTO soportes_tecnicos (gestion_id, client_code, descripcion)
SELECT id, client_code, 'Demo: falla eléctrica, derivar a taller aliado'
FROM g WHERE resultado = 'averia_confirmada';

COMMIT;
