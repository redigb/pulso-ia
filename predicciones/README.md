# Predicciones — Reto Fintech Millennium

| Archivo | Entregable | Filas | Columnas |
|---|---|---|---|
| `predicciones_contrato.csv` | 1 · riesgo por contrato al corte del 1 nov | 492 | `codigo_cliente, fecha_corte, probabilidad` |
| `predicciones_cuota.csv` | 2 · riesgo por cuota (vencen 2–8 nov) | 702 | `codigo_cliente, n_cuota, fecha_esperada, probabilidad` |

`probabilidad` = probabilidad de pagar con 7+ días de atraso o quedar impaga.
Mismas filas y mismo orden que las plantillas oficiales.

Generadas con `python -m modelo.entrenar` (ver [`ml/src/modelo/README.md`](../ml/src/modelo/README.md)),
usando solo datos de pagos hasta el 1 de noviembre. Los datos del reto no están en este repositorio.
