# Modelo de Pulso IA

Predice qué cuotas (y contratos) se van a pagar con **7+ días de atraso o quedarán impagas**,
para que cobranza actúe **antes**.

## Reproducir los entregables

Requiere el Excel y las plantillas oficiales en `ml/data/` (confidenciales, ignorados por git) y
Python con pandas + scikit-learn (usamos el entorno base de Anaconda).

```bash
cd ml/src
python -m modelo.entrenar      # → ml/data/salidas/predicciones_contrato.csv, predicciones_cuota.csv, corrida_panel.json
python -m modelo.evaluar       # comparación de modelos con validación temporal
```

Los dos entregables usan **solo datos de pagos al 1 de noviembre** (Entregable 1 así lo exige).

| Entregable | Unidad | Población | Modelo |
|---|---|---|---|
| 1 · `predicciones_contrato.csv` | contrato | 492 (incluye en mora) | logística a nivel contrato |
| 2 · `predicciones_cuota.csv` | cuota | 702 (sin mora al corte) | logística a nivel cuota |

## Cómo se evita la fuga de información

- **Cortes simulados**: cada lunes del 14 sep al 19 oct se reconstruye lo que se sabía ese día
  (solo fechas de pago <= domingo anterior). El N° de pagos solo se usa en cuotas ya completadas.
- **Etiqueta observable**: una cuota entra a entrenamiento solo si su vencimiento + 7 días cae
  hasta el 1 nov.
- **Embargo en la validación**: para probar en el corte C solo se entrena con filas cuya
  etiqueta ya se conocía el día C-1.
- **Mora al corte = regla oficial** (cuota con vencimiento hasta 7 días antes sin completar,
  refinanciadas incluidas). Al corte final da exactamente las 702 cuotas de la plantilla.

## Resultados (backtest con embargo, Recall@20%)

| | Recall@20% | AUC |
|---|---|---|
| Entregable 2 · cuota (4 cortes, 2.718 cuotas) | **68,3 %** (65–72 %) | 0,85 |
| Entregable 1 · contrato (2 cortes) | **59,5 %** (techo teórico 67 %) | 0,88 |
| Al azar | 20 % | 0,50 |

## Qué aprendimos (y qué cambió con la regla del 30/11)

1. **39 % de los atrasos vienen de clientes que nunca se habían atrasado.** Lo que los delata es
   el *deterioro leve*: pagan 1–6 días tarde (dentro de la gracia), tardan más en empezar a pagar
   y dejan cuotas abiertas unos días. La variable más pesada es `demora_en_empezar_a_pagar`.
2. **Poner primero a los que están en mora es un error para el Entregable 1**: son 18 % de los
   contratos y llenan el top 20 %, pero solo 60 % de ellos se atrasa. Aprenderlo con el modelo
   sube el Recall@20% de 45 % a 59,5 %.
3. **Por cuota (Entregable 2)**, una cuota ya pagada por adelantado baja mucho el riesgo, y la de
   la segunda semana es algo más riesgosa.
4. **Logística > boosting** aquí: con ~4.400 filas el boosting sobreajusta (ver `evaluar.py`).
   Más variables o cortes diarios no mejoraron la validación: es el techo del historial de pagos.
5. **GPS**: la semana nueva (1–8 nov) no se puede validar (no hay etiquetas de esas fechas) y la
   historia descargada cubre solo del 21 al 31 oct. Lo usamos en el panel (cobertura, caída de
   actividad, zona) y no en el puntaje, para no meter una señal sin validar.

En el panel, la regla de Millennium "los que ya están en mora ya están en gestión" es una pieza
Lego de la política (`estado_cartera = en_mora → excluir`): el cupo de alertas va a quienes hoy
pagan bien y están por dejar de hacerlo.
