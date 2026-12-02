-- Seed 004 · Predicción por cuota (Entregable 2) para la corrida sintética 'seed-web'.
-- Requiere 003_demo_web y la migración 009. NO correr en producción. Cero datos reales.
--
-- Dos cuotas por contrato que vencen en los 14 días después del corte (lunes 30 nov y 7 dic),
-- igual que el reto (dos cuotas del 2 al 15 nov). La probabilidad sale del riesgo del contrato:
-- la primera cuota pesa más el historial de pagos y la segunda la caída de movilidad.

BEGIN;
SET LOCAL search_path = risk, public;

INSERT INTO installment_predictions (run_id, cutoff_at, client_code, installment_number, due_date,
                                     probability, risk_level, risk_rank, is_prioritized,
                                     feature_contributions)
SELECT run_id, cutoff_at, client_code, n_cuota, vence, prob,
       CASE WHEN prob >= 0.6 THEN 'high' WHEN prob >= 0.35 THEN 'medium' ELSE 'low' END,
       rango, rango <= ceil(0.20 * total),
       jsonb_build_object('late_ratio', round((fin * peso_fin)::numeric, 3),
                          'distance_ratio_7d_28d', round((mob * (1 - peso_fin))::numeric, 3))
FROM (
    SELECT y.*,
           row_number() OVER (ORDER BY prob DESC, client_code, n_cuota) AS rango,
           count(*) OVER () AS total
    FROM (
        SELECT p.run_id, p.cutoff_at, p.client_code, p.financial_probability AS fin,
               p.mobility_probability AS mob, k.peso_fin,
               COALESCE((SELECT max(i.installment_number) FROM installments i
                         WHERE i.client_code = p.client_code), 0) + k.orden AS n_cuota,
               (p.cutoff_at AT TIME ZONE 'America/Lima')::date + k.dias AS vence,
               LEAST(0.99, GREATEST(0.01,
                   p.financial_probability * k.peso_fin + p.mobility_probability * (1 - k.peso_fin)
               ))::real AS prob
        FROM predictions p
        JOIN model_runs r ON r.run_id = p.run_id AND r.dataset_version = 'seed-web'
        CROSS JOIN (VALUES (1, 0, 0.60), (2, 7, 0.35)) AS k (orden, dias, peso_fin)
    ) y
) x;

COMMIT;
