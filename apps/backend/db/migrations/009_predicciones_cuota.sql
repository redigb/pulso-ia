-- 009 · Predicción por cuota (Entregable 2, regla del 30/11).
--
-- Millennium cambió el Entregable 2: ahora se evalúa por CUOTA (las 2 de cada cliente que vencen
-- del 2 al 15 nov), con Recall@20% sobre las 702 cuotas de la plantilla. Una cuota cuenta como
-- atrasada si se paga con 7+ días de atraso o sigue impaga al 30/11.
--
-- Cada corrida del modelo (risk.model_runs) guarda aquí sus probabilidades por cuota; la de
-- contrato (risk.predictions) se deriva de estas: P(al menos una cuota atrasada).
BEGIN;

CREATE TABLE risk.installment_predictions (
    run_id             bigint     NOT NULL REFERENCES risk.model_runs (run_id),
    client_code        varchar(8) NOT NULL REFERENCES risk.contracts (client_code),
    installment_number integer    NOT NULL CHECK (installment_number > 0),
    due_date           date       NOT NULL,
    probability        real       NOT NULL CHECK (probability BETWEEN 0 AND 1),
    -- En la plantilla = el contrato NO estaba en mora al corte (cuota impaga con 7+ días).
    in_template        boolean    NOT NULL,
    -- Ranking y priorización solo dentro de la plantilla (NULL fuera de ella).
    risk_rank          integer    CHECK (risk_rank > 0),
    is_prioritized     boolean    NOT NULL DEFAULT false,
    feature_contributions jsonb   NOT NULL DEFAULT '{}',
    PRIMARY KEY (run_id, client_code, installment_number),
    UNIQUE (run_id, risk_rank),
    CHECK (in_template OR (risk_rank IS NULL AND NOT is_prioritized))
);
CREATE INDEX installment_predictions_cliente_idx ON risk.installment_predictions (client_code, run_id);

COMMENT ON TABLE risk.installment_predictions IS
    'Probabilidad de atraso 7+ días por cuota (Entregable 2). Sin datos personales ni ubicación.';

COMMIT;
