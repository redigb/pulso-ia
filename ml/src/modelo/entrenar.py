"""Entrena los dos modelos de Pulso IA y genera los entregables + la corrida para el panel.

    cd ml/src && python -m modelo.entrenar        (Python de Anaconda: pandas + scikit-learn)

Entregable 1 · predicciones_contrato.csv (regla original, solo datos al 1 nov)
    Por contrato (492, incluye los que están en mora): P(alguna de sus cuotas del 2 al 15 nov se
    paga con 7+ días de atraso o queda impaga). Regresión logística a nivel contrato.
Entregable 2 · predicciones_cuota.csv (regla del 30/11)
    Por cuota (702, sin contratos en mora al corte): P(atraso 7+ o impaga al 30/11).
    Regresión logística a nivel cuota.

Por qué logística y no boosting: con validación temporal con embargo (ver modelo/evaluar.py) la
logística regularizada gana. Hay pocos datos (~4.400 cuotas): el boosting sobreajusta.

Salidas en ml/data/salidas/ (ignorado por git):
    predicciones_contrato.csv, predicciones_cuota.csv   → en el orden exacto de las plantillas
    corrida_panel.json → la carga el backend (scripts/importar_corrida.py) como corrida vigente
"""

from __future__ import annotations

import csv
import json
import math
from datetime import date, datetime, timedelta

import numpy as np
import pandas as pd
from sklearn.metrics import roc_auc_score

from modelo.datos import (ATRASO, CORTE_FINAL, CORTES, DATA, VARIABLES_TODAS, cargar_cuotas,
                          construir)
from modelo.evaluar import logistica

SALIDAS = DATA / "salidas"
VERSION = "1.0.0"

# Variables elegidas por validación temporal (ver README de ml/src/modelo).
VAR_CUOTA = ["tarde_ratio", "tarde_ult4", "retraso_medio", "retraso_max_ult3", "retraso_ult3", "abiertas",
             "dias_abierta_max", "lag_primer_medio", "puntual_ratio", "cuota_pagada", "cuota_parcial", "semana"]
VAR_CONTRATO = ["tarde_ratio", "tarde_ult4", "retraso_medio", "retraso_max_ult3", "retraso_ult3", "abiertas",
                "dias_abierta_max", "lag_primer_medio", "puntual_ratio", "en_mora", "pagadas_obj"]
C_CUOTA, C_CONTRATO = 0.03, 0.3

# Nombres para cobranza (el motivo que ve el analista en la ficha).
LEGIBLE = {
    "tarde_ratio": "historial_de_atrasos", "tarde_ult4": "atrasos_ultimas_4_cuotas",
    "retraso_medio": "dias_de_atraso_promedio", "retraso_max_ult3": "peor_atraso_reciente",
    "retraso_ult3": "atraso_reciente", "abiertas": "cuotas_vencidas_sin_pagar",
    "dias_abierta_max": "dias_con_cuota_vencida", "lag_primer_medio": "demora_en_empezar_a_pagar",
    "puntual_ratio": "pagos_puntuales", "cuota_pagada": "cuota_ya_pagada",
    "cuota_parcial": "cuota_con_pago_parcial", "semana": "vence_en_2da_semana",
    "en_mora": "en_mora_al_corte", "pagadas_obj": "cuotas_adelantadas",
}


def _contratos(d: pd.DataFrame) -> pd.DataFrame:
    g = d.groupby(["corte", "cliente"], sort=False)
    c = g.first()[VARIABLES_TODAS + ["en_mora"]].copy()
    c["pagadas_obj"] = g["cuota_pagada"].sum()
    c["vence_max"] = g["vence"].max()
    if "y" in d:
        c["y"] = g["y"].max()
        c["obs"] = g["observable"].all()
    c = c.reset_index()
    c["en_mora"] = c["en_mora"].astype(float)
    return c


def _recall(y, p, ratio=0.2):
    k = math.ceil(ratio * len(p))
    top = np.argsort(-np.asarray(p), kind="stable")[:k]
    return float(np.asarray(y)[top].sum() / np.sum(y))


def _backtest(filas, variables, C, cortes, fecha_venc):
    """Validación temporal con embargo; devuelve métricas por corte."""
    out = []
    for corte in cortes:
        te = filas[filas["corte"] == corte]
        tr = filas[(filas["corte"] < corte) & (filas[fecha_venc] + timedelta(days=ATRASO) <= corte - timedelta(days=1))]
        if len(te) < 50 or te["y"].nunique() < 2 or tr["y"].nunique() < 2:
            continue
        p = logistica(C).fit(tr[variables], tr["y"]).predict_proba(te[variables])[:, 1]
        k = math.ceil(0.2 * len(te))
        out.append({"corte": str(corte), "n": len(te), "k": k, "atrasadas": int(te["y"].sum()),
                    "capturadas": int(round(_recall(te["y"], p) * te["y"].sum())),
                    "recall20": _recall(te["y"], p), "auc": float(roc_auc_score(te["y"], p))})
    return out


def _aportes(modelo, X: pd.DataFrame, variables) -> list[dict]:
    """Aporte de cada variable al log-odds frente a la media (las 3 que más pesan, con signo)."""
    imp, esc, lr = modelo.named_steps["simpleimputer"], modelo.named_steps["standardscaler"], modelo.named_steps["logisticregression"]
    Z = esc.transform(imp.transform(X))
    contrib = Z * lr.coef_[0]
    nombres = [LEGIBLE.get(v, v) for v in variables] + [f"sin_dato:{v}" for v in np.array(variables)[imp.indicator_.features_]] \
        if imp.add_indicator and imp.indicator_ is not None else [LEGIBLE.get(v, v) for v in variables]
    salida = []
    for fila in contrib:
        orden = np.argsort(-np.abs(fila))[:3]
        salida.append({nombres[i]: round(float(fila[i]), 3) for i in orden if abs(fila[i]) > 1e-6})
    return salida


def _coeficientes(modelo, variables) -> dict:
    lr = modelo.named_steps["logisticregression"]
    return {LEGIBLE.get(v, v): round(float(w), 4) for v, w in zip(variables, lr.coef_[0][: len(variables)])}


def _plantilla(nombre: str) -> list[dict]:
    for n in (nombre, nombre.replace(".csv", " (1).csv")):
        p = DATA / n
        if p.exists():
            with p.open(encoding="utf-8-sig", newline="") as fh:
                return list(csv.DictReader(fh))
    raise SystemExit(f"Falta la plantilla {nombre} en ml/data/")


def main() -> None:
    df = cargar_cuotas()
    hist = construir(df, CORTES)                              # todos los cortes, con mora
    final = construir(df, [CORTE_FINAL], con_etiqueta=False)  # 2 nov: lo que se predice

    # ---- Entregable 2: por cuota (sin mora) ------------------------------------------------
    cu = hist[~hist["en_mora"] & hist["observable"]].reset_index(drop=True)
    bt_cuota = _backtest(cu, VAR_CUOTA, C_CUOTA, CORTES[2:], "vence")
    m_cuota = logistica(C_CUOTA).fit(cu[VAR_CUOTA], cu["y"])
    final["p_cuota"] = m_cuota.predict_proba(final[VAR_CUOTA])[:, 1]
    final["aportes"] = _aportes(m_cuota, final[VAR_CUOTA], VAR_CUOTA)

    # ---- Entregable 1: por contrato (con mora) ---------------------------------------------
    co = _contratos(hist)
    co = co[co["obs"]].reset_index(drop=True)
    bt_contrato = _backtest(co, VAR_CONTRATO, C_CONTRATO, CORTES[2:], "vence_max")
    m_contrato = logistica(C_CONTRATO).fit(co[VAR_CONTRATO], co["y"])
    cf = _contratos(final)
    cf["p"] = m_contrato.predict_proba(cf[VAR_CONTRATO])[:, 1]
    cf["aportes"] = _aportes(m_contrato, cf[VAR_CONTRATO], VAR_CONTRATO)

    # ---- CSV oficiales, en el orden de las plantillas ----------------------------------------
    SALIDAS.mkdir(parents=True, exist_ok=True)
    pc = {(r.cliente, int(r.n_cuota)): r.p_cuota for r in final.itertuples()}
    plant_cuota = _plantilla("plantilla_predicciones_cuota.csv")
    faltan = [r for r in plant_cuota if (r["codigo_cliente"], int(r["n_cuota"])) not in pc]
    if faltan:
        raise SystemExit(f"Cuotas de la plantilla sin predicción: {faltan[:3]}")
    with (SALIDAS / "predicciones_cuota.csv").open("w", encoding="utf-8", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(["codigo_cliente", "n_cuota", "fecha_esperada", "probabilidad"])
        for r in plant_cuota:
            w.writerow([r["codigo_cliente"], r["n_cuota"], r["fecha_esperada"], f"{pc[(r['codigo_cliente'], int(r['n_cuota']))]:.6f}"])
    en_plantilla = {(r["codigo_cliente"], int(r["n_cuota"])) for r in plant_cuota}
    propia = {(r.cliente, int(r.n_cuota)) for r in final.itertuples() if not r.en_mora}
    assert propia == en_plantilla, "nuestra regla de mora no coincide con la plantilla"

    pk = dict(zip(cf["cliente"], cf["p"]))
    plant_contrato = _plantilla("plantilla_predicciones.csv")
    with (SALIDAS / "predicciones_contrato.csv").open("w", encoding="utf-8", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(["codigo_cliente", "fecha_corte", "probabilidad"])
        for r in plant_contrato:
            w.writerow([r["codigo_cliente"], r["fecha_corte"], f"{pk[r['codigo_cliente']]:.6f}"])

    # ---- Corrida para el panel --------------------------------------------------------------
    corrida = {
        "modelo": "pulso-logit", "version": VERSION, "generado": datetime.now().isoformat(timespec="seconds"),
        "corte": str(CORTE_FINAL), "algoritmo": "regresión logística regularizada (historial de pagos)",
        "objetivo": "atraso 7+ días o impaga (cuota) · alguna cuota atrasada (contrato)",
        "metricas": {"cuota": bt_cuota, "contrato": bt_contrato},
        "coeficientes": {"cuota": _coeficientes(m_cuota, VAR_CUOTA), "contrato": _coeficientes(m_contrato, VAR_CONTRATO)},
        "contratos": [{"cliente": r.cliente, "p": round(float(r.p), 6), "en_mora": bool(r.en_mora),
                       "aportes": r.aportes,
                       "variables": {"late_ratio": None if pd.isna(r.tarde_ratio) else float(r.tarde_ratio),
                                     "mean_delay_days": None if pd.isna(r.retraso_medio) else float(r.retraso_medio),
                                     "previous_late_count": 0 if pd.isna(r.tarde_ult4) else int(r.tarde_ult4),
                                     "open_installments": int(r.abiertas),
                                     "next_installments_prepaid": int(r.pagadas_obj)}}
                      for r in cf.itertuples()],
        "cuotas": [{"cliente": r.cliente, "n": int(r.n_cuota), "vence": str(r.vence), "p": round(float(r.p_cuota), 6),
                    "en_plantilla": not r.en_mora, "aportes": r.aportes} for r in final.itertuples()],
    }
    (SALIDAS / "corrida_panel.json").write_text(json.dumps(corrida, ensure_ascii=False), encoding="utf-8")

    def resumen(bt):
        cap, lat = sum(b["capturadas"] for b in bt), sum(b["atrasadas"] for b in bt)
        return f"Recall@20% {cap/lat:.1%} acumulado (" + ", ".join(f"{b['corte'][5:]}: {b['recall20']:.0%}" for b in bt) + ")"
    print(f"Entregable 2 (cuota):    {resumen(bt_cuota)}")
    print(f"Entregable 1 (contrato): {resumen(bt_contrato)}")
    print(f"→ {SALIDAS / 'predicciones_cuota.csv'} ({len(plant_cuota)} cuotas)")
    print(f"→ {SALIDAS / 'predicciones_contrato.csv'} ({len(plant_contrato)} contratos)")
    print(f"→ {SALIDAS / 'corrida_panel.json'} (para scripts/importar_corrida.py del backend)")


if __name__ == "__main__":
    main()
