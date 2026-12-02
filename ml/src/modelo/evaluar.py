"""Validación temporal honesta (con embargo) y comparación de modelos.

Para cada corte de prueba C se entrena SOLO con filas de cortes anteriores cuya etiqueta ya se
conocía el día C-1 (vencimiento + 7 <= C-1). Métrica oficial: Recall@20% (de las cuotas que se
atrasan, cuántas quedan en el 20% más riesgoso). También AUC y AP.

    python -m modelo.evaluar
"""

from __future__ import annotations

import math
import warnings
from datetime import timedelta

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, roc_auc_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from modelo.datos import ATRASO, CORTES, DATA, VARIABLES, cargar_cuotas, construir

warnings.filterwarnings("ignore")
CACHE = DATA / "salidas" / "dataset_cuotas.pkl"
PRUEBAS = CORTES[2:]          # 28 sep, 5, 12 y 19 oct


def recall_top(y, p, ratio=0.20) -> float:
    y, p = np.asarray(y), np.asarray(p)
    k = math.ceil(ratio * len(p))
    top = np.argsort(-p, kind="stable")[:k]
    return y[top].sum() / y.sum() if y.sum() else np.nan


def dataset(refrescar: bool = False) -> pd.DataFrame:
    if CACHE.exists() and not refrescar:
        return pd.read_pickle(CACHE)
    d = construir(cargar_cuotas(), CORTES)
    d = d[~d["en_mora"] & d["observable"]].reset_index(drop=True)
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    d.to_pickle(CACHE)
    return d


def logistica(C=0.3):
    return make_pipeline(SimpleImputer(strategy="median", add_indicator=True), StandardScaler(),
                         LogisticRegression(C=C, max_iter=2000))


def boosting(**kw):
    base = dict(learning_rate=0.04, max_iter=300, max_leaf_nodes=15, min_samples_leaf=40,
                l2_regularization=1.0, random_state=7)
    return HistGradientBoostingClassifier(**(base | kw))


class Promedio:
    """Promedio de rangos de varios modelos (robusto a escalas distintas)."""
    def __init__(self, *modelos):
        self.modelos = modelos

    def fit(self, X, y):
        for m in self.modelos:
            m.fit(X, y)
        return self

    def predict_proba(self, X):
        rs = [pd.Series(m.predict_proba(X)[:, 1]).rank(pct=True).to_numpy() for m in self.modelos]
        p = np.mean(rs, axis=0)
        return np.c_[1 - p, p]


def candidatos(variables):
    return {
        "regla: tarde_ratio": None,
        "logística": lambda: logistica(),
        "boosting": lambda: boosting(),
        "boosting lento": lambda: boosting(learning_rate=0.02, max_iter=600, min_samples_leaf=60),
        "log + boosting": lambda: Promedio(logistica(), boosting()),
    }


def evaluar(d: pd.DataFrame, variables=VARIABLES, verbose=True) -> pd.DataFrame:
    res = []
    for nombre, hacer in candidatos(variables).items():
        for C in PRUEBAS:
            te = d[d["corte"] == C]
            tr = d[(d["corte"] < C) & (d["vence"] + timedelta(days=ATRASO) <= C - timedelta(days=1))]
            if hacer is None:
                p = te["tarde_ratio"].fillna(0).to_numpy() + 0.001 * te["retraso_medio"].fillna(0).to_numpy()
            else:
                m = hacer().fit(tr[variables], tr["y"])
                p = m.predict_proba(te[variables])[:, 1]
            res.append({"modelo": nombre, "corte": C, "n_train": len(tr), "n_test": len(te),
                        "recall20": recall_top(te["y"], p), "auc": roc_auc_score(te["y"], p),
                        "ap": average_precision_score(te["y"], p)})
    r = pd.DataFrame(res)
    if verbose:
        tabla = r.pivot_table(index="modelo", columns="corte", values="recall20")
        tabla["PROMEDIO"] = tabla.mean(axis=1)
        tabla["AUC"] = r.groupby("modelo")["auc"].mean()
        tabla["AP"] = r.groupby("modelo")["ap"].mean()
        print(tabla.sort_values("PROMEDIO", ascending=False).round(3).to_string())
    return r


if __name__ == "__main__":
    d = dataset()
    print(f"{len(d)} filas · cortes de prueba: {[str(c) for c in PRUEBAS]}")
    for C in PRUEBAS:
        tr = d[(d["corte"] < C) & (d["vence"] + timedelta(days=ATRASO) <= C - timedelta(days=1))]
        print(f"  prueba {C}: entrena con {len(tr)} filas (embargo), prueba con {(d['corte'] == C).sum()}")
    evaluar(d)
