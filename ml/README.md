# ml — Modelo de riesgo de atraso

Aquí empieza el proyecto: explorar la data, construir features y entrenar el modelo que predice la
probabilidad de que un contrato llegue a **7+ días de atraso en las próximas 2 semanas**.

## Estructura

```
ml/
├── data/          → Data del reto (IGNORADA por git, ver data/README.md)
├── notebooks/     → Notebook reproducible (exploración + modelo)
├── src/
│   └── load_data.py → Carga del Excel a DataFrames de pandas
└── requirements.txt
```

## Preparar entorno

```bash
cd ml
python -m venv .venv
# Windows: .venv\Scripts\activate   |   Linux/Mac: source .venv/bin/activate
pip install -r requirements.txt
```

## Cargar la data

```bash
python src/load_data.py          # muestra hojas, tamaños y columnas
```

Desde un notebook o script:

```python
from src.load_data import load_cuotas_pagos, load_all

pagos = load_cuotas_pagos()      # hoja "Cuotas y pagos"
hojas = load_all()               # dict con todas las hojas (incl. Diccionario y Definiciones)
```

## Reglas importantes

- **Sin fuga del futuro:** en cada fecha de corte, usar solo datos anteriores al corte.
- Comparar el modelo base (solo pagos) contra el combinado (GPS + pagos): % de atrasos nuevos dentro
  del top 20 % de riesgo.
- **Limpia las salidas de los notebooks antes de hacer commit**, porque pueden mostrar datos reales.
- Las salidas (CSV de predicciones, modelos) van en `ml/outputs/`, que también está ignorada.
