"""Dataset point-in-time para predecir atraso por CUOTA (regla del 30/11).

Cada fila = (corte T, cuota que vence en [T, T+14)). Las variables usan SOLO lo conocido hasta
el domingo anterior al corte (fechas <= T-1). La etiqueta: pagada con 7+ días de atraso o
impaga 7 días después del vencimiento (observable al 1 nov si vence hasta el 25 oct).

Excluidos (regla oficial): contratos en mora al corte = alguna cuota con vencimiento <= T-8
sin completar a T-1 (refinanciadas incluidas). Al corte final da exactamente las 702 cuotas.

Uso:  python -m modelo.datos        (desde ml/src, con el Python de Anaconda)
"""

from __future__ import annotations

from datetime import date, timedelta
from pathlib import Path

import numpy as np
import pandas as pd

DATA = Path(__file__).resolve().parents[2] / "data"
EXCEL = DATA / "millennium-cuotas-y-pagos-1nov.xlsx"

CORTE_DATOS = date(2026, 11, 1)    # último día con pagos
CORTE_FINAL = date(2026, 11, 2)    # lunes: corte de la predicción entregable
HORIZONTE, ATRASO = 14, 7
# Lunes con al menos 2 semanas de historia; el último con alguna cuota observable es el 19 oct.
CORTES = [date(2026, 9, 14) + timedelta(weeks=i) for i in range(6)]


def cargar_cuotas(ruta: Path = EXCEL) -> pd.DataFrame:
    df = pd.read_excel(ruta, sheet_name="Cuotas y pagos")
    df = df.rename(columns={
        df.columns[0]: "cliente", df.columns[1]: "unidad", df.columns[2]: "n", df.columns[3]: "vence",
        df.columns[4]: "pagos", df.columns[5]: "primer_pago", df.columns[6]: "completada",
        df.columns[9]: "comentario",
    })[["cliente", "unidad", "n", "vence", "pagos", "primer_pago", "completada", "comentario"]]
    for c in ("vence", "primer_pago", "completada"):
        df[c] = pd.to_datetime(df[c], errors="coerce").dt.date
    df["comentario"] = df["comentario"].fillna("")
    return df.sort_values(["cliente", "vence", "n"]).reset_index(drop=True)


def _antes(f, hasta: date):
    return f if (f is not None and not pd.isna(f) and f <= hasta) else None


def en_mora(q: pd.DataFrame, corte: date) -> bool:
    hasta = corte - timedelta(days=1)
    vencidas = q[q["vence"] <= hasta - timedelta(days=ATRASO)]
    return any(_antes(c, hasta) is None for c in vencidas["completada"])


def _variables_cliente(q: pd.DataFrame, corte: date) -> dict:
    """Historial del cliente al corte (igual para sus 2 cuotas objetivo)."""
    hasta = corte - timedelta(days=1)
    pas = q[q["vence"] <= hasta]
    comp = [_antes(c, hasta) for c in pas["completada"]]
    prim = [_antes(p, hasta) for p in pas["primer_pago"]]
    vence = list(pas["vence"])
    retraso = [(c - v).days for c, v in zip(comp, vence) if c is not None]
    lag_primer = [(p - v).days for p, v in zip(prim, vence) if p is not None]
    evaluable = [(hasta - v).days >= ATRASO for v in vence]
    tarde = [c is None or (c - v).days >= ATRASO for c, v, e in zip(comp, vence, evaluable) if e]
    abiertas = [v for c, v in zip(comp, vence) if c is None]
    # Pagos (conteo final) solo es "conocido" si la cuota se completó antes del corte.
    pagos_ok = [p for p, c in zip(pas["pagos"], comp) if c is not None]
    # "Refinanciada" deducible al corte: sin pagos, pero una cuota posterior ya tiene pago.
    sin_pago = [p is None for p in prim]
    refin = sum(1 for i, s in enumerate(sin_pago) if s and any(not x for x in sin_pago[i + 1:]))
    fechas_pago = sorted({f for f in prim + comp if f is not None})
    r = np.array(retraso, dtype=float) if retraso else np.array([0.0])
    racha = 0
    for c, v in zip(reversed(comp), reversed(vence)):
        if c is not None and (c - v).days <= 0:
            racha += 1
        else:
            break
    fut = q[q["vence"] >= corte]
    # Deterioro leve: atrasos de 1 a 6 días (no cuentan como "tarde", pero anticipan el atraso).
    leve = [1.0 if 1 <= x < ATRASO else 0.0 for x in retraso]
    lag = np.array(lag_primer, dtype=float) if lag_primer else np.array([0.0])
    return {
        "leve_ratio": float(np.mean(leve)) if leve else np.nan,
        "leve_ult4": float(sum(leve[-4:])) if leve else np.nan,
        "retraso_max_ult3": float(np.max(r[-3:])) if retraso else np.nan,
        "ultimo_vs_medio": float(r[-1] - np.mean(r)) if len(retraso) >= 3 else np.nan,
        "lag_primer_ultimo": float(lag[-1]) if lag_primer else np.nan,
        "lag_primer_tendencia": float(np.mean(lag[-2:]) - np.mean(lag)) if len(lag_primer) >= 4 else np.nan,
        "adelantado_ratio": float(np.mean(r < 0)) if retraso else np.nan,
        "dias_adelanto_medio": float(np.mean(np.clip(-r, 0, 14))) if retraso else np.nan,
        "n_historia": len(pas),
        "tarde_ratio": np.mean(tarde) if tarde else np.nan,
        "tarde_ult4": float(sum(tarde[-4:])) if tarde else np.nan,
        "tarde_ult2": float(sum(tarde[-2:])) if tarde else np.nan,
        "retraso_medio": float(np.mean(np.clip(r, -7, 30))) if retraso else np.nan,
        "retraso_mediana": float(np.median(r)) if retraso else np.nan,
        "retraso_std": float(np.std(r)) if len(retraso) > 1 else np.nan,
        "retraso_max8": float(np.max(r[-8:])) if retraso else np.nan,
        "retraso_ultimo": float(r[-1]) if retraso else np.nan,
        "retraso_ult3": float(np.mean(r[-3:])) if retraso else np.nan,
        "tendencia": float(np.mean(r[-3:]) - np.mean(r)) if len(retraso) >= 4 else np.nan,
        "lag_primer_medio": float(np.mean(lag_primer)) if lag_primer else np.nan,
        "puntual_ratio": float(np.mean(r <= 0)) if retraso else np.nan,
        "racha_puntual": float(racha),
        "abiertas": float(len(abiertas)),
        "dias_abierta_max": float(max(((hasta - v).days for v in abiertas), default=0)),
        "pagos_por_cuota": float(np.mean(pagos_ok)) if pagos_ok else np.nan,
        "fraccionadas": float(sum(p > 1 for p in pagos_ok)),
        "refinanciadas": float(refin),
        "dias_desde_ult_pago": float((hasta - fechas_pago[-1]).days) if fechas_pago else np.nan,
        "pagos_ult14": float(sum(f > hasta - timedelta(days=14) for f in fechas_pago)),
        "adelantadas_futuras": float(sum(_antes(p, hasta) is not None for p in fut["primer_pago"])),
        "antiguedad": float(q["n"].max()),
    }


def construir(df: pd.DataFrame, cortes: list[date], con_etiqueta: bool = True) -> pd.DataFrame:
    filas = []
    for cliente, q in df.groupby("cliente", sort=False):
        for corte in cortes:
            hasta = corte - timedelta(days=1)
            objetivo = q[(q["vence"] >= corte) & (q["vence"] < corte + timedelta(days=HORIZONTE))]
            if objetivo.empty:
                continue
            mora = en_mora(q, corte)
            base = _variables_cliente(q, corte)
            for _, c in objetivo.iterrows():
                fila = {
                    "corte": corte, "cliente": cliente, "n_cuota": int(c["n"]), "vence": c["vence"],
                    "en_mora": mora,
                    **base,
                    "cuota_pagada": float(_antes(c["completada"], hasta) is not None),
                    "cuota_parcial": float(_antes(c["primer_pago"], hasta) is not None
                                           and _antes(c["completada"], hasta) is None),
                    "semana": float((c["vence"] - corte).days // 7),
                    "dia_semana": float(c["vence"].weekday()),
                }
                if con_etiqueta:
                    observable = c["vence"] + timedelta(days=ATRASO) <= CORTE_DATOS
                    comp = c["completada"]
                    fila["observable"] = observable
                    fila["y"] = (float(pd.isna(comp) or (comp - c["vence"]).days >= ATRASO)
                                 if observable else np.nan)
                filas.append(fila)
    return pd.DataFrame(filas)


VARIABLES = [
    "n_historia", "tarde_ratio", "tarde_ult4", "tarde_ult2", "retraso_medio", "retraso_mediana",
    "retraso_std", "retraso_max8", "retraso_ultimo", "retraso_ult3", "tendencia", "lag_primer_medio",
    "puntual_ratio", "racha_puntual", "abiertas", "dias_abierta_max", "pagos_por_cuota",
    "fraccionadas", "refinanciadas", "dias_desde_ult_pago", "pagos_ult14", "adelantadas_futuras",
    "antiguedad", "cuota_pagada", "cuota_parcial", "semana", "dia_semana",
]
# Deterioro leve (buenos pagadores que empiezan a fallar: 39% de los atrasos).
VARIABLES_LEVES = [
    "leve_ratio", "leve_ult4", "retraso_max_ult3", "ultimo_vs_medio", "lag_primer_ultimo",
    "lag_primer_tendencia", "adelantado_ratio", "dias_adelanto_medio",
]
VARIABLES_TODAS = VARIABLES + VARIABLES_LEVES


if __name__ == "__main__":
    df = cargar_cuotas()
    d = construir(df, CORTES)
    d = d[~d["en_mora"] & d["observable"]]
    print(f"{len(d)} filas de entrenamiento · tasa de atraso {d['y'].mean():.1%}")
    print(d.groupby("corte")["y"].agg(["size", "mean"]))
    f = construir(df, [CORTE_FINAL], con_etiqueta=False)
    print(f"corte final: {len(f)} cuotas · {(~f['en_mora']).sum()} en la plantilla")
