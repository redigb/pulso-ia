-- Seed 003 · Panel web: los 12 contratos SINTÉTICOS de apps/web/data/mockContracts.ts.
-- Requiere 001_demo y la migración 008. NO correr en producción. Cero datos reales.
--
-- Crea una corrida de inferencia propia (dataset 'seed-web') al corte S48: 30 nov 2026 00:00 de
-- Lima, es decir fecha_corte 29 nov 2026 como en el mock. Es la corrida MÁS RECIENTE, así
-- GET /web/contract-alerts la devuelve por defecto (las pruebas de tests/flujo.py fijan la suya).
--
-- Equivalencias con el mock (contractId "ML-0241" → client_code CLI00241, unitId "VEH-104" →
-- vehicle_code SIMVEH0104) porque el esquema exige ^CLI[0-9]{5}$ y ^[A-Z]{6}[0-9]{4}$.
--   · km y cobertura GPS de 6 semanas (S43–S48) → risk.gps_daily, repartidos en días con la
--     misma suma semanal y la misma cobertura promedio del mock
--   · basePaymentScore / mobilityDropScore      → financial / mobility_probability
--   · daysPastDue                              → una cuota impaga vencida hace N días
--   · batteryAlert                             → battery_event_count en la última semana
--   · agentReason / tags / acción / WhatsApp   → risk.agent_investigations
--   · ML-0389 con acuerdo vigente              → gestión + acuerdo del analista demo

BEGIN;
SET LOCAL search_path = risk, cobranza, public;

CREATE TEMP TABLE web_demo (
    client_code   text, vehicle_code text, vehicle_type text, shifts smallint, shift_label text,
    driver_alias  text, installment numeric, days_past_due int, fin real, mob real, battery boolean,
    meta int, km int[], gps int[], reason text, tags text[], action text, draft text
) ON COMMIT DROP;

INSERT INTO web_demo VALUES
('CLI00241', 'SIMVEH0104', 'auto', 2, 'Día y noche', 'Conductor A-17', 420, 0, 0.71, 0.82, false, 1400,
 '{1460,1420,1480,1440,1010,760}', '{97,96,96,97,96,96}',
 'La unidad recorre 48% menos que su línea base con GPS confiable y el turno noche desapareció hace dos semanas. Sumado a dos pagos parciales en octubre, la cuota del 7 de diciembre está en riesgo.',
 '{"Km −48% vs. línea base","GPS 96% cobertura","Turno noche ausente 2 semanas","2 pagos parciales en octubre"}',
 'Llamada preventiva hoy y ofrecer dividir la próxima cuota en dos pagos.',
 'Hola, te saluda el equipo de cobranza preventiva. Vimos que en las últimas semanas la unidad SIMVEH0104 está trabajando menos en la noche. ¿Todo bien con el auto? Si te ayuda, podemos dividir la cuota del lunes en dos partes. Respóndenos por aquí y lo coordinamos.'),
('CLI00187', 'SIMVEH0311', 'moto', 1, 'Día', 'Conductor B-04', 180, 2, 0.78, 0.55, false, 900,
 '{880,910,870,850,520,330}', '{95,94,92,88,52,31}',
 'Lleva 2 días de atraso y tres semanas con pagos fuera de fecha. La caída de kilómetros coincide con una cobertura GPS de 31%: no se interpreta como inactividad, el riesgo viene del historial de pagos.',
 '{"2 días de atraso","3 pagos fuera de fecha","GPS 31% cobertura","Sin señal ≠ inactividad"}',
 'Confirmar con el conductor si la moto está operando y agendar revisión del equipo GPS.',
 'Hola, te escribe el equipo de cobranza preventiva. Notamos que la cuota de esta semana sigue pendiente y que el GPS de tu moto SIMVEH0311 casi no envía señal. ¿Sigues trabajando con normalidad? Cuéntanos y vemos juntos una fecha de pago que te acomode.'),
('CLI00312', 'SIMVEH0218', 'moto_electrica', 2, 'Mañana y tarde', 'Conductor C-22', 210, 0, 0.44, 0.74, false, 700,
 '{720,700,710,690,520,415}', '{93,92,94,91,92,92}',
 'Recorre 41% menos y las paradas de recarga se alargaron de 40 a 95 minutos. Patrón compatible con degradación de batería de tracción: menos viajes, menos ingresos antes del cobro.',
 '{"Km −41% vs. línea base","Recarga 95 min promedio","GPS 92% cobertura","Pagos al día"}',
 'Ofrecer revisión de batería en taller aliado antes del cobro del lunes.',
 'Hola, te saluda el equipo de PULSE. Vimos que tu moto SIMVEH0218 está pasando más tiempo cargando de lo normal. Podemos agendarte una revisión de batería sin costo en un taller aliado esta semana. ¿Qué día te queda mejor?'),
('CLI00098', 'SIMVEH0045', 'auto', 1, 'Día', 'Conductor A-03', 390, 0, 0.22, 0.18, false, 1300,
 '{1290,1310,1320,1280,1270,1240}', '{98,98,97,98,98,98}',
 'Actividad estable dentro de la meta semanal y 14 cuotas consecutivas pagadas a tiempo. No requiere gestión esta semana.',
 '{"Km −5% vs. línea base","GPS 98% cobertura","14 cuotas puntuales"}',
 'Sin acción. Mantener monitoreo semanal.',
 'Hola, gracias por mantener tus cuotas al día. Si en algún momento necesitas apoyo con tu unidad SIMVEH0045, escríbenos por aquí.'),
('CLI00420', 'SIMVEH0502', 'moto', 2, 'Día y noche', 'Conductor B-19', 175, 1, 0.61, 0.67, true, 850,
 '{860,840,830,850,610,252}', '{96,95,94,90,48,12}',
 'La señal cayó a 12% junto con alertas de bajo voltaje desde el martes. Es una falla de batería, no abandono de la unidad; si la moto no opera, el conductor pierde ingresos y la cuota se compromete.',
 '{"GPS 12% cobertura","Bajo voltaje desde el martes","1 día de atraso","Turno noche activo hasta S46"}',
 'Derivar a soporte técnico y confirmar con el conductor el estado de la batería.',
 'Hola, te escribe el equipo de PULSE. El equipo de tu moto SIMVEH0502 nos reporta batería baja desde el martes. ¿La moto está funcionando? Si necesitas, te derivamos hoy mismo a un taller aliado para revisarla.'),
('CLI00156', 'SIMVEH0133', 'auto', 2, 'Día y noche', 'Conductor A-28', 450, 0, 0.35, 0.40, false, 1450,
 '{1430,1450,1460,1420,1300,1130}', '{95,96,95,94,95,95}',
 'Baja moderada de 22% en kilómetros, concentrada en el turno de día. Pagos regulares. Vigilar si la tendencia continúa la próxima semana.',
 '{"Km −22% vs. línea base","GPS 95% cobertura","Pagos regulares"}',
 'Monitorear. Sin contacto esta semana.',
 'Hola, te saluda el equipo de PULSE. Queríamos saber cómo va la semana con la unidad SIMVEH0133. Si necesitas algo, escríbenos por aquí.'),
('CLI00275', 'SIMVEH0390', 'moto_electrica', 1, 'Tarde', 'Conductor C-09', 205, 3, 0.85, 0.38, false, 650,
 '{640,660,630,650,600,525}', '{90,89,91,89,88,89}',
 'La movilidad se mantiene cerca de la meta, pero acumula 3 días de atraso y cuatro cuotas pagadas tarde en el último mes. El riesgo es de flujo de caja, no de actividad.',
 '{"3 días de atraso","4 cuotas tardías en 30 días","Km −18% vs. línea base","GPS 89% cobertura"}',
 'Proponer acuerdo de pago con fecha compromiso esta semana.',
 'Hola, te escribe el equipo de cobranza preventiva. Tu cuota de la moto SIMVEH0390 lleva 3 días pendiente. Queremos ayudarte a ponerte al día: ¿te parece si acordamos una fecha de pago para esta semana?'),
('CLI00333', 'SIMVEH0271', 'auto', 1, 'Noche', 'Conductor A-11', 400, 0, 0.30, 0.62, false, 1200,
 '{1190,1210,1180,1220,800,590}', '{97,96,95,94,60,44}',
 'Los kilómetros registrados bajan 51%, pero la cobertura GPS también cayó a 44%. Con pagos puntuales, la evidencia apunta a un problema de señal y no a inactividad.',
 '{"GPS 44% cobertura","Sin señal ≠ inactividad","Pagos puntuales","Km registrados −51%"}',
 'Revisar instalación del GPS en el próximo mantenimiento. Sin gestión de cobranza.',
 'Hola, te saluda el equipo de PULSE. El GPS de tu unidad SIMVEH0271 está enviando poca señal. ¿Podemos coordinar una revisión rápida del equipo en tu próximo mantenimiento?'),
('CLI00061', 'SIMVEH0018', 'moto', 1, 'Día', 'Conductor B-01', 165, 0, 0.15, 0.12, false, 800,
 '{780,790,800,790,810,825}', '{96,97,96,95,96,96}',
 'Actividad por encima de su línea base y pagos puntuales desde el inicio del contrato.',
 '{"Km +4% vs. línea base","GPS 96% cobertura","Pagos puntuales"}',
 'Sin acción. Candidato a beneficio por buen pagador.',
 'Hola, gracias por tu puntualidad con las cuotas de la moto SIMVEH0018. Pronto te contaremos sobre beneficios para buenos pagadores.'),
('CLI00389', 'SIMVEH0447', 'moto_electrica', 2, 'Mañana y tarde', 'Conductor C-14', 215, 0, 0.52, 0.58, false, 700,
 '{710,690,700,720,560,450}', '{92,91,90,92,91,91}',
 'Caída de 37% en kilómetros tras perder el turno de tarde. El conductor ya aceptó un acuerdo de pago parcial; el seguimiento está agendado.',
 '{"Km −37% vs. línea base","Turno tarde ausente","GPS 91% cobertura","Acuerdo vigente"}',
 'Cumplir el seguimiento agendado del acuerdo.',
 'Hola, te recordamos que el miércoles 2 de diciembre vence el pago acordado de S/ 110 por la moto SIMVEH0447. Cualquier cambio, avísanos por aquí.'),
('CLI00212', 'SIMVEH0260', 'auto', 2, 'Día y noche', 'Conductor A-35', 430, 0, 0.48, 0.28, false, 1350,
 '{1340,1360,1330,1370,1250,1185}', '{94,95,95,94,95,95}',
 'Movilidad estable con una baja leve de 12%. Un pago parcial en noviembre eleva el riesgo de pagos, aún por debajo del corte.',
 '{"Km −12% vs. línea base","1 pago parcial en noviembre","GPS 95% cobertura"}',
 'Monitorear. Recordatorio amable antes del cobro.',
 'Hola, te recordamos que el lunes vence la cuota de la unidad SIMVEH0260. Si necesitas coordinar algo, escríbenos por aquí.'),
('CLI00144', 'SIMVEH0089', 'moto', 2, 'Día y noche', 'Conductor B-26', 170, 0, 0.26, 0.46, false, 880,
 '{870,860,880,860,640,485}', '{94,93,92,90,55,38}',
 'La señal GPS bajó a 38% en las dos últimas semanas. Los kilómetros registrados caen 44%, pero sin señal confiable no se puede afirmar inactividad.',
 '{"GPS 38% cobertura","Sin señal ≠ inactividad","Pagos puntuales"}',
 'Verificar el equipo GPS. Sin gestión de cobranza por ahora.',
 'Hola, te saluda el equipo de PULSE. El GPS de tu moto SIMVEH0089 casi no está enviando señal. ¿Podemos coordinar una revisión rápida del equipo esta semana?');

-- Contratos con su ficha operativa ----------------------------------------------
INSERT INTO contracts (client_code, vehicle_code, in_prediction_template, vehicle_type, shifts, shift_label,
                       driver_alias, weekly_installment, weekly_km_target)
SELECT client_code, vehicle_code, false, vehicle_type, shifts, shift_label, driver_alias, installment, meta
FROM web_demo;

-- Cuotas semanales (lunes): 4 pagadas y, si hay atraso, una impaga vencida hace N días --------
INSERT INTO installments (client_code, installment_number, due_date, payment_count,
                          first_payment_date, completed_date, source_cutoff)
SELECT w.client_code, n, DATE '2026-11-02' + 7 * (n - 1), 1,
       DATE '2026-11-02' + 7 * (n - 1) + CASE WHEN w.fin >= 0.6 THEN 2 ELSE 0 END,
       DATE '2026-11-02' + 7 * (n - 1) + CASE WHEN w.fin >= 0.6 THEN 2 ELSE 0 END,
       DATE '2026-11-29'
FROM web_demo w, generate_series(1, 4) n;

INSERT INTO installments (client_code, installment_number, due_date, payment_count, source_cutoff)
SELECT client_code, 5, DATE '2026-11-29' - days_past_due, 0, DATE '2026-11-29'
FROM web_demo WHERE days_past_due > 0;

-- GPS diario de 6 semanas (19 oct – 29 nov): suma semanal y cobertura iguales al mock --------
-- Semana k (1..6) termina el domingo 29 nov − 7·(6−k). Sin zona diurna: no aparecen en el mapa.
INSERT INTO gps_daily (vehicle_code, observation_date, aggregation_version, distance_km, driving_minutes,
                       trip_count, position_count, observed_hours, estimated_coverage_ratio, gnss_valid_ratio,
                       battery_event_count, source_manifest)
SELECT w.vehicle_code,
       DATE '2026-11-29' - 7 * (6 - k) - (6 - j),
       'v1',
       w.km[k] / 7 + CASE WHEN j < w.km[k] % 7 THEN 1 ELSE 0 END,
       240, 10,
       (w.gps[k] * 80)::int,
       round(w.gps[k] * 0.24, 1),
       w.gps[k] / 100.0,
       0.98,
       CASE WHEN w.battery AND k = 6 THEN 1 ELSE 0 END,
       '["seed://demo-web"]'
FROM web_demo w, generate_series(1, 6) k, generate_series(0, 6) j;

-- Features, corrida y predicciones al corte S48 -------------------------------------------
INSERT INTO feature_snapshots (client_code, cutoff_at, feature_version, dataset_version,
                               late_ratio, previous_late_count, open_installments, days_to_due,
                               distance_ratio_7d_28d, gps_coverage_7d, gnss_valid_ratio)
SELECT client_code, TIMESTAMPTZ '2026-11-30 00:00:00 America/Lima', 'seed-web', 'seed-web',
       fin, CASE WHEN fin >= 0.6 THEN 4 ELSE 0 END, CASE WHEN days_past_due > 0 THEN 1 ELSE 0 END, 1,
       km[6] / ((km[2] + km[3] + km[4] + km[5]) / 4.0),
       gps[6] / 100.0, 0.98
FROM web_demo;

INSERT INTO model_runs (model_version_id, policy_version_id, run_type, dataset_version, cutoff_at,
                        run_status, started_at, completed_at)
SELECT mv.model_version_id, pv.policy_version_id, 'inference', 'seed-web',
       TIMESTAMPTZ '2026-11-30 00:00:00 America/Lima', 'success',
       TIMESTAMPTZ '2026-11-30 00:00:00 America/Lima', TIMESTAMPTZ '2026-11-30 00:05:00 America/Lima'
FROM model_versions mv, policy_versions pv
WHERE mv.model_name = 'seed-demo' AND pv.policy_name = 'cobranza-semanal' AND pv.is_active;

-- final = 45 % pagos + 55 % movilidad (DEFAULT_POLICY del panel); top 20 % priorizado
INSERT INTO predictions (run_id, snapshot_id, client_code, cutoff_at,
                         financial_probability, mobility_probability, final_probability, fusion_weight,
                         evidence_quality, risk_level, risk_rank, is_prioritized, feature_contributions)
SELECT run_id, snapshot_id, client_code, cutoff_at, fin, mob, final, 0.45,
       CASE WHEN cobertura < 0.6 THEN 0.4 ELSE 0.9 END,
       CASE WHEN final >= 0.6 THEN 'high' WHEN final >= 0.35 THEN 'medium' ELSE 'low' END,
       rango, rango <= ceil(0.20 * total),
       jsonb_build_object('late_ratio', round((fin * 0.45)::numeric, 3),
                          'distance_ratio_7d_28d', round((mob * 0.55)::numeric, 3))
FROM (
    SELECT r.run_id, f.snapshot_id, f.client_code, f.cutoff_at, f.gps_coverage_7d AS cobertura,
           w.fin, w.mob, (w.fin * 0.45 + w.mob * 0.55)::real AS final,
           row_number() OVER (ORDER BY w.fin * 0.45 + w.mob * 0.55 DESC, f.client_code) AS rango,
           count(*) OVER () AS total
    FROM model_runs r
    JOIN feature_snapshots f ON f.cutoff_at = r.cutoff_at AND f.dataset_version = 'seed-web'
    JOIN web_demo w ON w.client_code = f.client_code
    WHERE r.dataset_version = 'seed-web'
) x;

-- Agente (L5): explicación, evidencias, acción y borrador de WhatsApp ------------------------
INSERT INTO agent_investigations (prediction_id, policy_version_id, agent_version, llm_model,
                                  investigation_status, evidence_summary, recommendation,
                                  uncertainty_summary, whatsapp_draft, completed_at)
SELECT p.prediction_id, r.policy_version_id, 'seed-web', NULL, 'completed', w.reason,
       jsonb_build_object('accion', w.action, 'evidencias', to_jsonb(w.tags), 'canal', 'whatsapp'),
       'Demo web: datos simulados, sin validación humana.',
       w.draft, r.completed_at
FROM predictions p
JOIN model_runs r ON r.run_id = p.run_id AND r.dataset_version = 'seed-web'
JOIN web_demo w ON w.client_code = p.client_code;

-- ML-0389: acuerdo vigente registrado por el analista demo ----------------------------------
WITH g AS (
    INSERT INTO gestiones (client_code, prediction_id, usuario_id, canal, resultado, comentario)
    SELECT p.client_code, p.prediction_id,
           (SELECT id FROM public.usuarios WHERE email = 'analista@demo.local'),
           'llamada', 'acuerdo', 'Demo web: acepta pago parcial.'
    FROM predictions p JOIN model_runs r ON r.run_id = p.run_id AND r.dataset_version = 'seed-web'
    WHERE p.client_code = 'CLI00389'
    RETURNING id, client_code
)
INSERT INTO acuerdos (gestion_id, client_code, tipo, monto, fecha_compromiso, fecha_seguimiento, detalle)
SELECT id, client_code, 'pago_parcial', 110.00, DATE '2026-12-02', DATE '2026-12-03',
       'Paga la mitad el miércoles y el resto con la cuota del lunes.'
FROM g;

COMMIT;
