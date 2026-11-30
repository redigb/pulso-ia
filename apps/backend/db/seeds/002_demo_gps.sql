-- Seed 002 · GPS de DEMO (ficticio) para la ficha y el mapa por zonas. Requiere 001_demo y la migración 004.
-- 28 días (5 oct – 1 nov 2026) para los 30 vehículos demo, coherentes con el seed 001:
--   · cada 7.º vehículo casi sin señal; los de resto 3 con caída de km en la última semana
--   · zonas: 3 zonas con ≥ 5 contratos (visibles) y 2 vehículos en zonas raras (se ocultan)
-- Sin coordenadas: solo celdas de 0.1° de zonas genéricas de Lima.

BEGIN;
SET LOCAL search_path = risk, public;

INSERT INTO gps_ingestion_runs (vehicle_code, requested_from, requested_to, status, position_count,
                                event_count, raw_uri, completed_at)
SELECT 'DEMOAA' || lpad(i::text, 4, '0'),
       TIMESTAMPTZ '2026-10-05 00:00 America/Lima', TIMESTAMPTZ '2026-11-02 00:00 America/Lima',
       'success', 0, 0, 'seed://demo', now()
FROM generate_series(1, 30) i;

INSERT INTO gps_daily (vehicle_code, observation_date, aggregation_version, distance_km, driving_minutes,
                       observed_stop_minutes, ignition_minutes, trip_count, position_count, observed_hours,
                       max_signal_gap_minutes, estimated_coverage_ratio, gnss_valid_ratio,
                       offline_event_count, unplugged_event_count, gps_spike_count, battery_event_count,
                       zona_diurna, source_manifest)
SELECT v.code, d::date, 'v1',
       CASE WHEN v.sin_senal THEN 8 + v.i % 5
            WHEN v.caida AND d >= DATE '2026-10-26' THEN 45 + v.i % 10
            ELSE 120 + (v.i * 7 + extract(day FROM d)::int * 3) % 60 END,
       CASE WHEN v.sin_senal THEN 20 ELSE 300 + v.i % 120 END,
       600, 420, 12, CASE WHEN v.sin_senal THEN 40 ELSE 8000 END,
       CASE WHEN v.sin_senal THEN 3 ELSE 22 END,
       CASE WHEN v.sin_senal THEN 600 ELSE 25 END,
       CASE WHEN v.sin_senal THEN 0.15 ELSE 0.93 END,
       0.99,
       CASE WHEN v.sin_senal THEN 1 ELSE 0 END,
       CASE WHEN v.sin_senal AND extract(day FROM d)::int % 6 = 0 THEN 1 ELSE 0 END,
       0, 0,
       v.zona, '["seed://demo"]'
FROM (
    SELECT i, 'DEMOAA' || lpad(i::text, 4, '0') AS code,
           i % 7 = 0 AS sin_senal, i % 7 = 3 AS caida,
           CASE WHEN i IN (29, 30) THEN '-125_-768'          -- zona rara: 2 contratos, se oculta
                WHEN i % 3 = 0     THEN '-121_-771'
                WHEN i % 3 = 1     THEN '-120_-771'
                ELSE                    '-122_-770' END AS zona
    FROM generate_series(1, 30) i
) v
CROSS JOIN generate_series(DATE '2026-10-05', DATE '2026-11-01', interval '1 day') d
WHERE v.i <> 30;   -- CLI00030 queda sin GPS (estado 'sin_datos' en el seed 001)

INSERT INTO gps_events (vehicle_code, dedup_key, event_type, event_subtype, occurred_at, ingestion_run_id)
SELECT r.vehicle_code, 'seed-' || r.vehicle_code || '-' || n, 'custom', 'Posible Manipulacion',
       TIMESTAMPTZ '2026-10-20 03:00 UTC' + n * interval '1 day', r.ingestion_run_id
FROM gps_ingestion_runs r, generate_series(1, 3) n
WHERE r.raw_uri = 'seed://demo' AND r.vehicle_code IN ('DEMOAA0007', 'DEMOAA0014');

COMMIT;
