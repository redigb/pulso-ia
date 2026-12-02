# Pitch Pulso IA · 1 minuto

**Hack[CIS] UNI 2026 · Track Fintech · Reto Millennium**
Demo: https://pulso-ia.vercel.app

---

## 0:00 – 0:10 · Problema (lámina)

"Hoy cobranzas se entera del atraso cuando ya ocurrió. Y el 39 % de los atrasos viene de
clientes que nunca se habían atrasado: mirar solo a los morosos no alcanza."

## 0:10 – 0:20 · Solución (lámina)

"Pulso IA anticipa qué contrato y qué cuota se van a atrasar, explica por qué y sugiere la
acción. Nada sale sin revisión humana."

## 0:20 – 0:30 · Validación (lámina)

"Validado semana a semana sin usar datos del futuro: el 20 % que priorizamos captura el 68 %
de los atrasos por cuota. Al azar sería 20 %."

## 0:30 – 0:52 · Demo (Vercel)

1. **Contratos en riesgo** → "99 priorizados de 492."
2. **Abrir un contrato → Asistente IA → Explicar este riesgo** → "La IA explica cada alerta,
   sin recibir nunca el código, la placa ni la zona del cliente."
3. **Reglas de priorización** → "El supervisor ajusta la política sin reentrenar."

## 0:52 – 1:00 · Cierre (lámina)

"Ya está en producción. Pulso IA: del atraso que se descubre al atraso que se previene."

---

## Antes de grabar

- Sesión iniciada y un contrato del top ya abierto.
- El asistente debe mostrar **«Gemini en vivo»** (probarlo una vez antes).
- El video muestra códigos de cliente reales: subirlo **solo para el jurado**, nunca público.

## Cifras de respaldo (por si preguntan)

| Dato | Valor |
|---|---|
| Contratos / cuotas predichas | 492 / 702 |
| Priorizados (top 20 %) | 99 contratos · 141 cuotas |
| Recall@20 % por cuota (E2) | 68,3 % (4 semanas, 65–72 %) |
| Recall@20 % por contrato (E1) | 59,5 % (techo teórico 67 %) |
| Atrasos de clientes que nunca se habían atrasado | 39 % |
| Días con vehículo parado, 2–8 nov (priorizados vs resto) | 11 % vs 5 % |
| Modelos probados | Logística, CatBoost, LightGBM, red neuronal: todos ~68–70 % |
