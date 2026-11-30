-- 002 · Módulo risk (PULSO IA): datos, modelo predictivo y agente
-- Origen: apps/backend/schema_risk.sql (compañero). PostgreSQL 14+. Requiere 001.
-- Cambio respecto al original: created_by, assigned_user_id y approved_by pasan de
-- uuid sin FK a bigint REFERENCES public.usuarios(id) (opción A).
-- Y se agrega UNIQUE (prediction_id, client_code) en predictions para que cobranza
-- no pueda enlazar una gestión a la predicción de otro cliente.
BEGIN;
CREATE SCHEMA risk;
SET LOCAL search_path = risk, public;
SET LOCAL TIME ZONE 'UTC';

-- 01. Contratos: relacion 1:1 cliente/vehiculo durante el dataset del reto.
CREATE TABLE contracts (
    client_code varchar(8) PRIMARY KEY CHECK (client_code ~ '^CLI[0-9]{5}$'),
    vehicle_code varchar(10) NOT NULL UNIQUE CHECK (vehicle_code ~ '^[A-Z]{6}[0-9]{4}$'),
    in_prediction_template boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- 02. Resumen de cuota al corte; no equivale a transacciones individuales.
CREATE TABLE installments (
    client_code varchar(8) NOT NULL REFERENCES contracts(client_code),
    installment_number integer NOT NULL CHECK (installment_number > 0),
    due_date date NOT NULL,
    payment_count integer NOT NULL CHECK (payment_count >= 0),
    first_payment_date date,
    completed_date date,
    days_to_first_payment integer GENERATED ALWAYS AS (first_payment_date - due_date) STORED,
    delay_days integer GENERATED ALWAYS AS (completed_date - due_date) STORED,
    payment_comment text,
    source_cutoff date NOT NULL DEFAULT DATE '2026-11-01',
    PRIMARY KEY (client_code, installment_number, source_cutoff),
    CHECK (first_payment_date IS NULL OR first_payment_date <= source_cutoff),
    CHECK (completed_date IS NULL OR (first_payment_date IS NOT NULL AND completed_date BETWEEN first_payment_date AND source_cutoff)),
    CHECK (payment_count > 0 OR (first_payment_date IS NULL AND completed_date IS NULL))
);
COMMENT ON TABLE installments IS 'Importar textos Sin pagos/No completada/No aplica como NULL. Refinanciada no equivale a impaga. Conteo y comentario consolidados no son reconstruibles automaticamente en cortes anteriores.';

-- 03. Control de ingesta por unidad, ventana y pagina de eventos.
CREATE TABLE gps_ingestion_runs (
    ingestion_run_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    vehicle_code varchar(10) NOT NULL REFERENCES contracts(vehicle_code),
    requested_from timestamptz NOT NULL,
    requested_to timestamptz NOT NULL,
    actual_from timestamptz,
    actual_to timestamptz,
    event_page integer NOT NULL DEFAULT 1 CHECK (event_page >= 1),
    event_offset integer CHECK (event_offset >= 0),
    has_more_events boolean,
    http_status integer CHECK (http_status BETWEEN 100 AND 599),
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','running','success','partial','failed')),
    position_count integer CHECK (position_count >= 0),
    event_count integer CHECK (event_count >= 0),
    raw_uri text,
    payload_sha256 text,
    error_message text,
    started_at timestamptz NOT NULL DEFAULT now(),
    completed_at timestamptz,
    UNIQUE (ingestion_run_id, vehicle_code),
    CHECK (requested_to > requested_from),
    CHECK (actual_from IS NULL OR actual_to IS NULL OR actual_to >= actual_from)
);

-- 04. Puntos: t de API en America/Lima; convertir a UTC durante ETL.
-- Coordenadas opcionales: preferir no persistirlas; nunca exponer rutas personales.
CREATE TABLE gps_positions (
    position_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    vehicle_code varchar(10) NOT NULL REFERENCES contracts(vehicle_code),
    source_position_id text,
    dedup_key text NOT NULL,
    recorded_at timestamptz NOT NULL,
    speed_kmh real CHECK (speed_kmh >= 0),
    latitude double precision CHECK (latitude BETWEEN -90 AND 90),
    longitude double precision CHECK (longitude BETWEEN -180 AND 180),
    ignition_on boolean,
    movement_on boolean,
    satellites smallint CHECK (satellites >= 0),
    external_voltage real CHECK (external_voltage >= 0),
    internal_voltage real CHECK (internal_voltage >= 0),
    signal_strength real CHECK (signal_strength BETWEEN 0 AND 100),
    engine_hours double precision CHECK (engine_hours >= 0),
    odometer_km double precision CHECK (odometer_km >= 0),
    gps_active boolean,
    gnss_valid boolean,
    sensors_raw jsonb NOT NULL DEFAULT '{}',
    ingestion_run_id bigint NOT NULL,
    FOREIGN KEY (ingestion_run_id, vehicle_code) REFERENCES gps_ingestion_runs(ingestion_run_id, vehicle_code),
    UNIQUE (vehicle_code, dedup_key)
);
COMMENT ON COLUMN gps_positions.dedup_key IS 'ETL: ID fuente cuando existe; si no, hash estable del punto. No usar numero de pagina.';

-- 05. Eventos: time de API en UTC. Excluir direccion, driver_name y otros identificadores.
CREATE TABLE gps_events (
    event_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    vehicle_code varchar(10) NOT NULL REFERENCES contracts(vehicle_code),
    source_event_id text,
    dedup_key text NOT NULL,
    event_type text NOT NULL,
    event_subtype text,
    occurred_at timestamptz NOT NULL,
    duration_seconds bigint CHECK (duration_seconds >= 0),
    speed_kmh real CHECK (speed_kmh >= 0),
    additional_data jsonb NOT NULL DEFAULT '{}',
    ingestion_run_id bigint NOT NULL,
    FOREIGN KEY (ingestion_run_id, vehicle_code) REFERENCES gps_ingestion_runs(ingestion_run_id, vehicle_code),
    UNIQUE (vehicle_code, dedup_key)
);

-- 06. Agregados diarios (dia calendario de Lima). NULL = desconocido, no cero.
CREATE TABLE gps_daily (
    vehicle_code varchar(10) NOT NULL REFERENCES contracts(vehicle_code),
    observation_date date NOT NULL,
    aggregation_version text NOT NULL,
    distance_km double precision CHECK (distance_km >= 0),
    driving_minutes real CHECK (driving_minutes BETWEEN 0 AND 1440),
    observed_stop_minutes real CHECK (observed_stop_minutes BETWEEN 0 AND 1440),
    ignition_minutes real CHECK (ignition_minutes BETWEEN 0 AND 1440),
    trip_count integer CHECK (trip_count >= 0),
    position_count integer NOT NULL CHECK (position_count >= 0),
    observed_hours real CHECK (observed_hours BETWEEN 0 AND 24),
    max_signal_gap_minutes real CHECK (max_signal_gap_minutes >= 0),
    mean_signal_strength real CHECK (mean_signal_strength BETWEEN 0 AND 100),
    mean_satellites real CHECK (mean_satellites >= 0),
    gnss_valid_ratio real CHECK (gnss_valid_ratio BETWEEN 0 AND 1),
    estimated_coverage_ratio real CHECK (estimated_coverage_ratio BETWEEN 0 AND 1),
    external_voltage_mean real CHECK (external_voltage_mean >= 0),
    offline_event_count integer CHECK (offline_event_count >= 0),
    unplugged_event_count integer CHECK (unplugged_event_count >= 0),
    gps_spike_count integer CHECK (gps_spike_count >= 0),
    battery_event_count integer CHECK (battery_event_count >= 0),
    hourly_activity jsonb NOT NULL DEFAULT '{}',
    quality_flags jsonb NOT NULL DEFAULT '{}',
    source_manifest jsonb NOT NULL DEFAULT '[]',
    computed_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (vehicle_code, observation_date, aggregation_version)
);
COMMENT ON COLUMN gps_daily.estimated_coverage_ratio IS 'Estimacion basada en cadencia validada y ventanas observadas; no asumir frecuencia fija ni inferir inactividad por ausencia de puntos.';

-- 07. Mobility DNA / Signal DNA / Technical DNA
CREATE TABLE mobility_profiles (
    profile_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    vehicle_code varchar(10) NOT NULL REFERENCES contracts(vehicle_code),
    cutoff_at timestamptz NOT NULL,
    window_days integer NOT NULL CHECK (window_days > 0),
    profile_version text NOT NULL,
    typical_distance_km real CHECK (typical_distance_km >= 0),
    typical_active_minutes real CHECK (typical_active_minutes >= 0),
    typical_trip_count real CHECK (typical_trip_count >= 0),
    distance_variability real CHECK (distance_variability >= 0),
    activity_heatmap jsonb NOT NULL DEFAULT '{}',
    mobility_features jsonb NOT NULL DEFAULT '{}',
    signal_features jsonb NOT NULL DEFAULT '{}',
    technical_features jsonb NOT NULL DEFAULT '{}',
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (vehicle_code, cutoff_at, window_days, profile_version)
);

-- 08. Snapshot point-in-time: el corte es limite exclusivo de datos de entrada.
CREATE TABLE feature_snapshots (
    snapshot_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    client_code varchar(8) NOT NULL REFERENCES contracts(client_code),
    cutoff_at timestamptz NOT NULL,
    feature_version text NOT NULL,
    dataset_version text NOT NULL,
    max_input_event_at timestamptz,
    late_ratio real CHECK (late_ratio BETWEEN 0 AND 1),
    mean_delay_days real,
    previous_late_count integer CHECK (previous_late_count >= 0),
    open_installments integer CHECK (open_installments >= 0),
    next_installments_prepaid integer CHECK (next_installments_prepaid >= 0),
    days_to_due integer,
    distance_ratio_7d_28d real CHECK (distance_ratio_7d_28d >= 0),
    driving_minutes_ratio real CHECK (driving_minutes_ratio >= 0),
    mobility_anomaly_score real,
    gps_coverage_7d real CHECK (gps_coverage_7d BETWEEN 0 AND 1),
    gnss_valid_ratio real CHECK (gnss_valid_ratio BETWEEN 0 AND 1),
    additional_features jsonb NOT NULL DEFAULT '{}',
    sequence_uri text,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (client_code, cutoff_at, feature_version, dataset_version),
    UNIQUE (snapshot_id, client_code, cutoff_at),
    CHECK (max_input_event_at IS NULL OR max_input_event_at < cutoff_at)
);
COMMENT ON COLUMN feature_snapshots.cutoff_at IS 'Limite exclusivo; corte final 1 nov inclusive = 2026-11-02 00:00:00 America/Lima. El ETL debe reconstruir solo informacion conocida al corte; la restriccion temporal no sustituye esa auditoria.';

-- 09. Etiquetas independientes de las variables predictivas.
CREATE TABLE training_labels (
    label_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    snapshot_id bigint NOT NULL REFERENCES feature_snapshots(snapshot_id),
    target_definition_version text NOT NULL,
    horizon_days integer NOT NULL CHECK (horizon_days > 0),
    outcome_start_at timestamptz NOT NULL,
    outcome_end_at timestamptz NOT NULL,
    is_late boolean,
    label_status text NOT NULL CHECK (label_status IN ('observed','censored','excluded','pending')),
    observed_at timestamptz,
    label_details jsonb NOT NULL DEFAULT '{}',
    UNIQUE (snapshot_id, target_definition_version, horizon_days),
    CHECK (outcome_end_at > outcome_start_at),
    CHECK ((label_status = 'observed' AND is_late IS NOT NULL AND observed_at >= outcome_end_at AND observed_at IS NOT NULL) OR (label_status <> 'observed' AND is_late IS NULL))
);

-- 10. Politicas versionadas. No activar una definicion de objetivo sin confirmacion.
CREATE TABLE policy_versions (
    policy_version_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    policy_name text NOT NULL,
    version integer NOT NULL CHECK (version > 0),
    prioritization_ratio numeric(6,5) NOT NULL CHECK (prioritization_ratio > 0 AND prioritization_ratio <= 1),
    rounding_rule text NOT NULL CHECK (rounding_rule IN ('floor','ceil','nearest')),
    prediction_horizon_days integer NOT NULL CHECK (prediction_horizon_days > 0),
    target_definition_version text NOT NULL,
    rules jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(rules) = 'array'),
    is_active boolean NOT NULL DEFAULT false,
    effective_from timestamptz,
    created_by bigint REFERENCES public.usuarios(id), -- quién creó o editó la regla (Y4)
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (policy_name, version)
);
CREATE UNIQUE INDEX policy_one_active ON policy_versions(policy_name) WHERE is_active;

-- 11. Registro de artefactos ML; pesos externos (.cbm, .pt, etc.).
CREATE TABLE model_versions (
    model_version_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    model_name text NOT NULL,
    version text NOT NULL,
    algorithm text NOT NULL,
    feature_version text NOT NULL,
    target_definition_version text NOT NULL,
    horizon_days integer NOT NULL CHECK (horizon_days > 0),
    dataset_version text NOT NULL,
    hyperparameters jsonb NOT NULL DEFAULT '{}',
    training_cutoff_at timestamptz NOT NULL,
    artifact_uri text NOT NULL,
    artifact_hash text,
    status text NOT NULL DEFAULT 'experimental' CHECK (status IN ('experimental','validated','production','retired')),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (model_name, version)
);

-- 12. Ejecuciones reproducibles de backtest/inferencia.
CREATE TABLE model_runs (
    run_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    model_version_id bigint NOT NULL REFERENCES model_versions(model_version_id),
    policy_version_id bigint NOT NULL REFERENCES policy_versions(policy_version_id),
    run_type text NOT NULL CHECK (run_type IN ('backtest','validation','inference','simulation')),
    dataset_version text NOT NULL,
    cutoff_at timestamptz NOT NULL,
    run_status text NOT NULL DEFAULT 'pending' CHECK (run_status IN ('pending','running','success','failed')),
    run_config jsonb NOT NULL DEFAULT '{}',
    started_at timestamptz NOT NULL DEFAULT now(),
    completed_at timestamptz,
    error_message text,
    UNIQUE (run_id, cutoff_at)
);

-- 13. Una prediccion por contrato y ejecucion; corte consistente con snapshot.
CREATE TABLE predictions (
    prediction_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    run_id bigint NOT NULL,
    snapshot_id bigint NOT NULL,
    client_code varchar(8) NOT NULL,
    cutoff_at timestamptz NOT NULL,
    financial_probability real CHECK (financial_probability BETWEEN 0 AND 1),
    mobility_probability real CHECK (mobility_probability BETWEEN 0 AND 1),
    deep_learning_probability real CHECK (deep_learning_probability BETWEEN 0 AND 1),
    final_probability real NOT NULL CHECK (final_probability BETWEEN 0 AND 1),
    fusion_weight real CHECK (fusion_weight BETWEEN 0 AND 1),
    evidence_quality real CHECK (evidence_quality BETWEEN 0 AND 1),
    risk_level text CHECK (risk_level IN ('low','medium','high')),
    risk_rank integer CHECK (risk_rank > 0),
    is_prioritized boolean NOT NULL DEFAULT false,
    feature_contributions jsonb NOT NULL DEFAULT '{}',
    predicted_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (run_id, cutoff_at) REFERENCES model_runs(run_id, cutoff_at),
    FOREIGN KEY (snapshot_id, client_code, cutoff_at) REFERENCES feature_snapshots(snapshot_id, client_code, cutoff_at),
    UNIQUE (run_id, client_code),
    UNIQUE (run_id, risk_rank),
    UNIQUE (prediction_id, client_code) -- para FK compuesta desde cobranza.gestiones
);

-- 14. Metricas de evaluacion por periodo y capacidad.
CREATE TABLE model_metrics (
    metric_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    run_id bigint NOT NULL REFERENCES model_runs(run_id),
    evaluation_start timestamptz NOT NULL,
    evaluation_end timestamptz NOT NULL,
    top_k_ratio numeric(6,5) NOT NULL CHECK (top_k_ratio > 0 AND top_k_ratio <= 1),
    total_contracts integer NOT NULL CHECK (total_contracts > 0),
    selected_count integer NOT NULL CHECK (selected_count BETWEEN 0 AND total_contracts),
    actual_late_count integer NOT NULL CHECK (actual_late_count BETWEEN 0 AND total_contracts),
    captured_late_count integer NOT NULL CHECK (captured_late_count >= 0 AND captured_late_count <= actual_late_count AND captured_late_count <= selected_count),
    recall_at_k numeric GENERATED ALWAYS AS (captured_late_count::numeric / NULLIF(actual_late_count,0)) STORED,
    precision_at_k numeric GENERATED ALWAYS AS (captured_late_count::numeric / NULLIF(selected_count,0)) STORED,
    lift_at_k numeric GENERATED ALWAYS AS ((captured_late_count::numeric / NULLIF(selected_count,0)) / NULLIF(actual_late_count::numeric / total_contracts,0)) STORED,
    pr_auc real CHECK (pr_auc BETWEEN 0 AND 1),
    roc_auc real CHECK (roc_auc BETWEEN 0 AND 1),
    brier_score real CHECK (brier_score BETWEEN 0 AND 1),
    evaluated_at timestamptz NOT NULL DEFAULT now(),
    CHECK (evaluation_end > evaluation_start),
    UNIQUE (run_id, evaluation_start, evaluation_end, top_k_ratio)
);

-- 15. Expediente del agente investigador.
CREATE TABLE agent_investigations (
    investigation_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    prediction_id bigint NOT NULL REFERENCES predictions(prediction_id),
    policy_version_id bigint NOT NULL REFERENCES policy_versions(policy_version_id),
    agent_version text NOT NULL,
    llm_model text,
    investigation_status text NOT NULL DEFAULT 'pending' CHECK (investigation_status IN ('pending','running','completed','failed')),
    evidence_summary text,
    evidence_references jsonb NOT NULL DEFAULT '[]',
    recommendation jsonb NOT NULL DEFAULT '{}',
    uncertainty_summary text,
    assigned_user_id bigint REFERENCES public.usuarios(id),
    started_at timestamptz NOT NULL DEFAULT now(),
    completed_at timestamptz
);

-- 16. Trazabilidad de herramientas; sin secretos, coordenadas ni datos personales.
CREATE TABLE agent_tool_calls (
    tool_call_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    investigation_id bigint NOT NULL REFERENCES agent_investigations(investigation_id),
    tool_name text NOT NULL,
    input_parameters jsonb NOT NULL DEFAULT '{}',
    output_data jsonb NOT NULL DEFAULT '{}',
    execution_status text NOT NULL CHECK (execution_status IN ('success','failed')),
    duration_ms integer CHECK (duration_ms >= 0),
    called_at timestamptz NOT NULL DEFAULT now()
);

-- 17. Intervenciones con aprobacion humana. No se envia nada desde SQL.
CREATE TABLE interventions (
    intervention_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    investigation_id bigint NOT NULL REFERENCES agent_investigations(investigation_id),
    action_type text NOT NULL,
    communication_channel text,
    suggested_message text,
    approved_message text,
    approval_status text NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending','approved','rejected')),
    approved_by bigint REFERENCES public.usuarios(id),
    approved_at timestamptz,
    executed_at timestamptz,
    outcome jsonb NOT NULL DEFAULT '{}',
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK (approval_status <> 'approved' OR (approved_by IS NOT NULL AND approved_at IS NOT NULL)),
    CHECK (executed_at IS NULL OR (approval_status = 'approved' AND executed_at >= approved_at))
);

-- Indices de consulta temporal, ranking y relaciones.
CREATE INDEX installments_due_idx ON installments(due_date, client_code);
CREATE INDEX gps_ingestion_window_idx ON gps_ingestion_runs(vehicle_code, requested_from, requested_to);
CREATE INDEX gps_positions_time_idx ON gps_positions(vehicle_code, recorded_at);
CREATE INDEX gps_events_time_idx ON gps_events(vehicle_code, occurred_at, event_type);
CREATE INDEX gps_positions_ingest_idx ON gps_positions(ingestion_run_id);
CREATE INDEX gps_events_ingest_idx ON gps_events(ingestion_run_id);
CREATE INDEX gps_daily_date_idx ON gps_daily(observation_date);
CREATE INDEX features_cutoff_idx ON feature_snapshots(cutoff_at, feature_version);
CREATE INDEX runs_model_idx ON model_runs(model_version_id, cutoff_at);
CREATE INDEX runs_policy_idx ON model_runs(policy_version_id);
CREATE INDEX predictions_rank_idx ON predictions(run_id, final_probability DESC, client_code);
CREATE INDEX predictions_snapshot_idx ON predictions(snapshot_id);
CREATE INDEX investigations_prediction_idx ON agent_investigations(prediction_id);
CREATE INDEX investigations_policy_idx ON agent_investigations(policy_version_id);
CREATE INDEX tool_calls_investigation_idx ON agent_tool_calls(investigation_id, called_at);
CREATE INDEX interventions_investigation_idx ON interventions(investigation_id);

-- Vista de exportacion: filtrar por run_id y conservar orden del CSV original en ETL.
CREATE VIEW prediction_export AS
SELECT p.run_id, p.client_code AS codigo_cliente,
       ((p.cutoff_at AT TIME ZONE 'America/Lima')::date - 1) AS fecha_corte,
       p.final_probability AS probabilidad
FROM predictions p JOIN contracts c USING (client_code)
WHERE c.in_prediction_template;
COMMENT ON VIEW prediction_export IS 'Para cortes exclusivos a medianoche de Lima. Exportar una ejecucion final, exactamente los 492 clientes de la plantilla, en su orden original.';

-- Antes de produccion: roles de minimo privilegio, retencion de GPS y cifrado.
COMMIT;
