-- 009 · Predicción por cuota (Entregable 2, cambio de regla del 30 nov)
-- PostgreSQL 14+. Requiere 002. Solo agrega una tabla: no toca risk.predictions (Entregable 1).
--
-- Regla del reto: para cada cliente de la plantilla se estima la probabilidad de atraso de cada
-- una de sus dos cuotas que vencen del 2 al 15 de noviembre. Una cuota cuenta como atrasada si se
-- paga con 7 o más días de atraso o sigue impaga al 30 de noviembre. Métrica: Recall@20 %.
--
-- La escribe el ML (una corrida de inferencia propia, con su cutoff_at); la API solo la lee.
-- Sin datos personales ni ubicaciones: solo códigos anonimizados, fechas y probabilidades.

BEGIN;

CREATE TABLE risk.installment_predictions (
    installment_prediction_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    run_id                bigint      NOT NULL,
    cutoff_at             timestamptz NOT NULL,
    client_code           varchar(8)  NOT NULL REFERENCES risk.contracts (client_code),
    installment_number    integer     NOT NULL CHECK (installment_number > 0),
    due_date              date        NOT NULL,
    probability           real        NOT NULL CHECK (probability BETWEEN 0 AND 1),
    risk_level            text        CHECK (risk_level IN ('low', 'medium', 'high')),
    risk_rank             integer     CHECK (risk_rank > 0),
    is_prioritized        boolean     NOT NULL DEFAULT false,
    feature_contributions jsonb       NOT NULL DEFAULT '{}',
    predicted_at          timestamptz NOT NULL DEFAULT now(),

    FOREIGN KEY (run_id, cutoff_at) REFERENCES risk.model_runs (run_id, cutoff_at),
    UNIQUE (run_id, client_code, installment_number),
    UNIQUE (run_id, risk_rank)
);

COMMENT ON TABLE risk.installment_predictions IS
    'Entregable 2: riesgo de atraso por cuota (pago con 7+ días de atraso o impaga al 30/11). Una fila por cuota y corrida.';
COMMENT ON COLUMN risk.installment_predictions.risk_rank IS '1 = la cuota más riesgosa de la corrida.';
COMMENT ON COLUMN risk.installment_predictions.is_prioritized IS 'true si entra en el top 20 % (Recall@20 %).';

CREATE INDEX installment_predictions_vencimiento_idx
    ON risk.installment_predictions (run_id, due_date, risk_rank);
CREATE INDEX installment_predictions_contrato_idx
    ON risk.installment_predictions (client_code, run_id DESC);

COMMIT;
