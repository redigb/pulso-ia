"""Carga de la data del reto Millennium.

La data vive en ml/data/ (ignorada por git). Si falta, descárgala del ZIP oficial del reto.
"""

from pathlib import Path

import pandas as pd

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
CUOTAS_PAGOS_FILE = DATA_DIR / "millennium-cuotas-y-pagos-1nov.xlsx"


def _check(path: Path) -> Path:
    if not path.exists():
        raise FileNotFoundError(
            f"No se encontró {path.name} en {DATA_DIR}. "
            "Descárgalo del ZIP oficial del reto y colócalo en ml/data/."
        )
    return path


def load_all(path: Path = CUOTAS_PAGOS_FILE) -> dict[str, pd.DataFrame]:
    """Devuelve todas las hojas del Excel como {nombre_hoja: DataFrame}."""
    return pd.read_excel(_check(path), sheet_name=None)


def load_cuotas_pagos(path: Path = CUOTAS_PAGOS_FILE) -> pd.DataFrame:
    """Hoja principal 'Cuotas y pagos', con las columnas de fecha ya parseadas."""
    df = pd.read_excel(_check(path), sheet_name="Cuotas y pagos")
    for col in df.columns:
        if col.lower().startswith("fecha"):
            df[col] = pd.to_datetime(df[col], errors="coerce")
    return df


if __name__ == "__main__":
    for name, sheet in load_all().items():
        print(f"\n== {name} · {sheet.shape[0]} filas x {sheet.shape[1]} columnas")
        print(list(sheet.columns))
