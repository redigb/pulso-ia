"""Importa una corrida del modelo (ml/src/modelo/entrenar.py → corrida_panel.json) como la vigente.

El backend no entrena: carga lo que produce el equipo de ML. Cualquier modelo que genere el mismo
JSON (contratos + cuotas con su probabilidad y sus aportes) se ve igual en el panel.

    python -m scripts.importar_corrida ../../ml/data/salidas/corrida_panel.json --database-url …

En el servidor (el JSON se copia a ~/pulso-ia; la data cruda nunca va):
    docker compose -f docker-compose.prod.yml run --rm -v ./corrida_panel.json:/tmp/c.json:ro \
        migrar python -m scripts.importar_corrida /tmp/c.json

Escribe en una sola transacción: risk.model_versions, model_runs (la nueva queda vigente: es la
más reciente), feature_snapshots, predictions (contrato), installment_predictions (cuota) y
model_metrics (backtest por cuota). Si no hay política activa, crea "cobranza-semanal" con la
regla Lego que excluye a los contratos en mora (aviso de Millennium del 30/11).
"""

import argparse
import json
import math
import os
import sys
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

LIMA = ZoneInfo("America/Lima")
TOP = 0.20
HORIZONTE = 14
OBJETIVO = "atraso7d-cuota-v1"
REGLA_MORA = {"nombre": "Ya en mora al corte: está en gestión", "campo": "estado_cartera", "op": "eq",
              "valor": "en_mora", "ajuste": 0.0, "excluir": True, "activa": True}


def _medianoche(d: str | date) -> datetime:
    d = date.fromisoformat(d) if isinstance(d, str) else d
    return datetime.combine(d, datetime.min.time(), LIMA)


def politica(conn) -> dict:
    p = conn.execute("SELECT policy_version_id, prioritization_ratio, rounding_rule, rules FROM risk.policy_versions "
                     "WHERE policy_name = 'cobranza-semanal' AND is_active").fetchone()
    if p:
        if not any(r.get("campo") == "estado_cartera" for r in p["rules"]):
            print("Aviso: la política activa no excluye a los contratos en mora; se puede agregar en el Policy Lab "
                  f"con la regla {json.dumps(REGLA_MORA, ensure_ascii=False)}")
        return p
    return conn.execute(
        """INSERT INTO risk.policy_versions (policy_name, version, prioritization_ratio, rounding_rule,
                   prediction_horizon_days, target_definition_version, rules, is_active, effective_from)
           VALUES ('cobranza-semanal', 1, %s, 'ceil', %s, %s, %s, true, now())
           RETURNING policy_version_id, prioritization_ratio, rounding_rule, rules""",
        (TOP, HORIZONTE, OBJETIVO, Jsonb([REGLA_MORA])),
    ).fetchone()


def gps_resumen(conn, corte: date) -> dict:
    """Cobertura y caída de actividad (7 vs 28 días) para la ficha y la vista de alertas."""
    filas = conn.execute(
        """SELECT c.client_code,
                  avg(d.estimated_coverage_ratio) FILTER (WHERE d.observation_date >= %(f)s - 7) AS cob7,
                  avg(d.gnss_valid_ratio)         FILTER (WHERE d.observation_date >= %(f)s - 7) AS gnss7,
                  avg(d.distance_km)              FILTER (WHERE d.observation_date >= %(f)s - 7) AS km7,
                  avg(d.distance_km) AS km28
           FROM risk.contracts c
           JOIN risk.gps_daily d ON d.vehicle_code = c.vehicle_code
            AND d.observation_date >= %(f)s - 28 AND d.observation_date < %(f)s
           GROUP BY c.client_code""",
        {"f": corte},
    ).fetchall()
    return {f["client_code"]: f for f in filas}


def _acotar(x, lo=0.0, hi=1.0):
    return None if x is None else min(hi, max(lo, float(x)))


def importar(conn, c: dict) -> int:
    corte_at = _medianoche(c["corte"])
    conocidos = {r["client_code"] for r in conn.execute("SELECT client_code FROM risk.contracts")}
    faltan = sorted({x["cliente"] for x in c["contratos"]} - conocidos)
    if faltan:
        sys.exit(f"{len(faltan)} contratos no están en risk.contracts (p. ej. {faltan[0]}): carga primero los datos")

    pol = politica(conn)
    mv = conn.execute(
        """INSERT INTO risk.model_versions (model_name, version, algorithm, feature_version,
                   target_definition_version, horizon_days, dataset_version, hyperparameters,
                   training_cutoff_at, artifact_uri, status)
           VALUES (%s, %s, %s, %s, %s, %s, 'millennium-1nov', %s, %s, 'ml/src/modelo/entrenar.py', 'validated')
           ON CONFLICT (model_name, version) DO UPDATE SET hyperparameters = EXCLUDED.hyperparameters
           RETURNING model_version_id""",
        (c["modelo"], c["version"], c["algoritmo"], c["modelo"], OBJETIVO, HORIZONTE,
         Jsonb({"coeficientes": c["coeficientes"], "metricas": c["metricas"]}), corte_at - timedelta(days=1)),
    ).fetchone()["model_version_id"]
    dataset = f"{c['modelo']}-{c['version']}/{c['generado']}"
    run_id = conn.execute(
        """INSERT INTO risk.model_runs (model_version_id, policy_version_id, run_type, dataset_version,
                   cutoff_at, run_status, run_config)
           VALUES (%s, %s, 'inference', %s, %s, 'running', %s) RETURNING run_id""",
        (mv, pol["policy_version_id"], dataset, corte_at,
         Jsonb({"objetivo": c["objetivo"], "metricas": c["metricas"], "generado": c["generado"]})),
    ).fetchone()["run_id"]

    # --- contratos: los en mora al final del ranking (ya están en gestión) ----------------
    gps = gps_resumen(conn, corte_at.date())
    contratos = sorted(c["contratos"], key=lambda x: (x["en_mora"], -x["p"], x["cliente"]))
    with conn.cursor() as cur:
        for i, x in enumerate(contratos, 1):
            g, v = gps.get(x["cliente"]) or {}, x["variables"]
            ratio = (float(g["km7"]) / float(g["km28"])) if g.get("km7") is not None and g.get("km28") else None
            snap = cur.execute(
                """INSERT INTO risk.feature_snapshots (client_code, cutoff_at, feature_version, dataset_version,
                           late_ratio, mean_delay_days, previous_late_count, open_installments,
                           next_installments_prepaid, distance_ratio_7d_28d, gps_coverage_7d, gnss_valid_ratio,
                           additional_features)
                   VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s) RETURNING snapshot_id""",
                (x["cliente"], corte_at, c["modelo"], dataset, _acotar(v.get("late_ratio")), v.get("mean_delay_days"),
                 v.get("previous_late_count"), v.get("open_installments"), v.get("next_installments_prepaid"),
                 ratio, _acotar(g.get("cob7")), _acotar(g.get("gnss7")), Jsonb({"en_mora_al_corte": x["en_mora"]})),
            ).fetchone()["snapshot_id"]
            p = float(x["p"])
            cur.execute(
                """INSERT INTO risk.predictions (run_id, snapshot_id, client_code, cutoff_at,
                           financial_probability, mobility_probability, final_probability, fusion_weight,
                           evidence_quality, risk_level, risk_rank, is_prioritized, feature_contributions)
                   VALUES (%s, %s, %s, %s, %s, NULL, %s, 1.0, %s, %s, %s, false, %s)""",
                (run_id, snap, x["cliente"], corte_at, p, p,
                 0.8 if g.get("cob7") is not None else 0.6,
                 "high" if p >= 0.5 else "medium" if p >= 0.25 else "low", i, Jsonb(x["aportes"])),
            )
        # Marca de priorización de referencia (el panel la recalcula con la política y sus reglas).
        sin_mora = [x for x in contratos if not x["en_mora"]]
        k = math.ceil(float(pol["prioritization_ratio"]) * len(contratos))
        cur.execute("UPDATE risk.predictions SET is_prioritized = true WHERE run_id = %s AND client_code = ANY(%s)",
                    (run_id, [x["cliente"] for x in sin_mora[:k]]))

        # --- cuotas (Entregable 2) ------------------------------------------------------------
        plantilla = sorted((q for q in c["cuotas"] if q["en_plantilla"]), key=lambda q: (-q["p"], q["cliente"], q["n"]))
        rank = {(q["cliente"], q["n"]): i for i, q in enumerate(plantilla, 1)}
        kq = math.ceil(TOP * len(plantilla))
        cur.executemany(
            """INSERT INTO risk.installment_predictions (run_id, client_code, installment_number, due_date,
                       probability, in_template, risk_rank, is_prioritized, feature_contributions)
               VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)""",
            [(run_id, q["cliente"], q["n"], q["vence"], q["p"], q["en_plantilla"], rank.get((q["cliente"], q["n"])),
              rank.get((q["cliente"], q["n"]), kq + 1) <= kq, Jsonb(q["aportes"])) for q in c["cuotas"]],
        )
        for m in c["metricas"].get("cuota", []):
            ini = _medianoche(m["corte"])
            cur.execute(
                """INSERT INTO risk.model_metrics (run_id, evaluation_start, evaluation_end, top_k_ratio,
                           total_contracts, selected_count, actual_late_count, captured_late_count, roc_auc)
                   VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)""",
                (run_id, ini, ini + timedelta(days=HORIZONTE), TOP, m["n"], m["k"], m["atrasadas"],
                 min(m["capturadas"], m["atrasadas"], m["k"]), m["auc"]),
            )
    conn.execute("UPDATE risk.model_runs SET run_status = 'success', completed_at = now() WHERE run_id = %s", (run_id,))
    return run_id


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("archivo", type=Path)
    ap.add_argument("--database-url", default=os.environ.get("DATABASE_URL"))
    a = ap.parse_args()
    if not a.database_url:
        sys.exit("Falta --database-url (o DATABASE_URL)")
    c = json.loads(a.archivo.read_text(encoding="utf-8"))
    with psycopg.connect(a.database_url, row_factory=dict_row) as conn:
        run_id = importar(conn, c)
        conn.commit()
    print(f"Corrida {run_id} importada ({c['modelo']} {c['version']}, corte {c['corte']}): "
          f"{len(c['contratos'])} contratos, {len(c['cuotas'])} cuotas. Es la vigente del panel.")


if __name__ == "__main__":
    main()
