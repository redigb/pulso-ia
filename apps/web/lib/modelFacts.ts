/**
 * Hechos verificados del modelo Pulso IA (fase 4 · cambio de reglas Millennium del 30/11).
 * Fuente: ml/src/modelo/README.md (backtest con embargo). Si ML publica cifras nuevas, se cambian solo aquí.
 * Única fuente para la landing y el panel: nada proyectado ni inventado.
 */

export const METRICA_OFICIAL = "Recall@20%";

export const MODELO = {
  algoritmo: "Regresión logística regularizada",
  datos: "Historial de pagos al 01/11/2026",
  variableClave: "Demora en empezar a pagar",
  /** Por qué no boosting: con ~4.400 filas sobreajusta (ml/src/modelo/evaluar.py). */
  porQue: "Con ~4,400 filas, la logística generaliza mejor que el boosting, que sobreajusta.",
};

export interface Entregable {
  id: "E1" | "E2";
  nombre: string;
  unidad: string;
  filas: number;
  /** Qué cuenta como positivo. */
  etiqueta: string;
  /** Con qué datos se predice. */
  informacion: string;
  recallTest: number;
  /** Rango entre cortes de prueba, si el reporte lo publica. */
  rango?: string;
  /** Mejor Recall@20% posible con esa prevalencia y ese k (null si el reporte no lo publica). */
  techo: number | null;
  auc: number;
  k: number;
  /** Cómo se validó (cortes de prueba). */
  validacion: string;
  lectura: string;
}

export const ENTREGABLES: [Entregable, Entregable] = [
  {
    id: "E1",
    nombre: "Riesgo por contrato",
    unidad: "contrato",
    filas: 492,
    etiqueta: "Alguna cuota de las próximas 2 semanas se paga con 7 o más días de atraso o queda impaga.",
    informacion: "Solo pagos hasta el 01/11/2026 · incluye contratos en mora.",
    recallTest: 0.595,
    techo: 0.67,
    auc: 0.88,
    k: 99,
    validacion: "2 cortes de prueba",
    lectura:
      "Poner primero a los que ya están en mora llena el top 20 %, pero solo 6 de cada 10 se atrasan. Aprenderlo con el modelo sube el Recall de 45 % a 59.5 %, cerca del techo de 67 %.",
  },
  {
    id: "E2",
    nombre: "Riesgo por cuota",
    unidad: "cuota",
    filas: 702,
    etiqueta: "La cuota (vence del 02 al 15 nov) se paga con 7 o más días de atraso o sigue impaga al 30/11.",
    informacion: "Solo pagos hasta el 01/11/2026 · sin contratos en mora al corte.",
    recallTest: 0.683,
    rango: "65–72 %",
    techo: null,
    auc: 0.85,
    k: 141,
    validacion: "4 cortes de prueba · 2,718 cuotas",
    lectura:
      "El top 20 % de cuotas captura casi 7 de cada 10 que terminan en atraso. Una cuota pagada por adelantado baja mucho el riesgo; la de la segunda semana es algo más riesgosa.",
  },
];

/** Cómo se evita que el modelo use datos del futuro (backtest con embargo). */
export const VALIDACION = {
  cortesSimulados: 6,
  periodoCortes: "14 sep – 19 oct 2026",
  cortesPrueba: 4,
  cuotasBacktest: 2718,
  /** Atrasos que vienen de clientes que nunca se habían atrasado. */
  atrasosNuevos: 0.39,
};

export const DATOS_GPS = {
  contratos: 498,
  cuotas: 5457,
  historico: "21 – 31 oct 2026",
  incremental: "01 – 08 nov 2026",
  uso: "En el panel (cobertura, caída de actividad y zona), no en el puntaje: la semana nueva aún no tiene etiquetas para validarla.",
};

/** Las tres huellas del GPS que usa el panel para separar una caída real de una falla de señal. */
export const HUELLAS_GPS = [
  { nombre: "Huella de movilidad", detalle: "Kilómetros, horas de manejo y rutina del vehículo." },
  { nombre: "Signal DNA", detalle: "Calidad de señal y GNSS: cuándo el dato es confiable." },
  { nombre: "Technical DNA", detalle: "Batería y desconexiones del equipo GPS." },
] as const;

/** Decisiones del modelo y la evidencia que las respalda (antes: "por confirmar con Millennium"). */
export const DECISIONES_MODELO = [
  {
    decision: "Top 20 % redondeado hacia arriba",
    respaldo: "99 de 492 contratos (E1) y 141 de 702 cuotas (E2): ningún caso en el borde queda fuera. El cupo se ajusta en Reglas de priorización.",
  },
  {
    decision: "El GPS es contexto, no puntaje",
    respaldo: "En el backtest no mejora la predicción de forma estable. Aun así es coherente: del 2 al 8 nov, los contratos priorizados pasaron el doble de días con el vehículo parado (11 % vs 5 %), una señal que el modelo nunca vio.",
  },
  {
    decision: "Evalúa toda la cartera, también la que ya está en mora",
    respaldo: "No pone arriba a un contrato solo por estar en mora: 4 de cada 10 no vuelven a atrasarse 7+ días, y aprenderlo sube el Recall de 45 % a 59,5 %. Su fuerza es la prevención: el 39 % de los atrasos viene de clientes que nunca se habían atrasado. No predice si una mora ya existente se recupera; con la regla «en mora → excluir» el cupo queda solo para prevención.",
  },
  {
    decision: "Validación con backtest temporal, sin inventar etiquetas",
    respaldo: "Entrenando solo con lo que se sabía cada semana, el 20 % priorizado capturó el 68 % de los atrasos por cuota (E2) y el 59,5 % por contrato (E1). Las cuotas de noviembre se medirán con los pagos reales cuando lleguen.",
  },
] as const;

export const pct = (r: number, digits = 1) =>
  `${(r * 100).toLocaleString("es-PE", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
