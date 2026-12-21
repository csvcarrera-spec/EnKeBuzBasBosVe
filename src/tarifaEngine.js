/**
 * Motor configurable de tarifas para "EnKeBuzBasBosVe" (Quito, 2026-2027)
 * Implementa la regla de negocio RN-01 (tarifas parametrizables) y RN-02
 * (transbordo gratuito dentro del tiempo límite en el Modelo A).
 */

const CONFIG_DEFAULT = {
  tarifaBase2027: 0.40,       // USD (vigente desde enero 2027)
  tiempoLimiteTrasbordo: 90,  // minutos (Modelo A)
  recargoPorZona: 0.15,       // USD por zona adicional (Modelo B)
  baseKm: 0.25,               // USD arranque (Modelo C)
  precioPorKm: 0.04,          // USD por km (Modelo C)
  topeKm: 0.90,               // USD tope máximo (Modelo C)
  minimoKm: 0.40,             // USD mínimo (Modelo C)
  suscripcionMensual: 15.00,  // USD plan estudiante / frecuente (Modelo D)
  viajesReferenciaMes: 44,    // 2 viajes x 22 días laborables
};

/**
 * Calcula el costo estimado de un viaje según el modelo tarifario elegido.
 * @param {object} params
 * @param {'A'|'B'|'C'|'D'} params.modelo
 * @param {Array<{modo: string, duracionMin: number, distanciaKm: number, zonas: number}>} params.tramos
 * @param {number} [params.minutoPrimerAbordo=0]
 * @param {number} [params.minutoUltimoTrasbordo=0]
 * @param {boolean} [params.tieneSuscripcion=false]
 * @param {object} [params.config=CONFIG_DEFAULT]
 */
function calcularTarifa({
  modelo,
  tramos = [],
  minutoPrimerAbordo = 0,
  minutoUltimoTrasbordo = 0,
  tieneSuscripcion = false,
  config = CONFIG_DEFAULT,
}) {
  if (!Array.isArray(tramos) || tramos.length === 0) {
    throw new Error('Debe proporcionar al menos un tramo de viaje.');
  }

  const tiempoEntreAbordos = minutoUltimoTrasbordo - minutoPrimerAbordo;
  const distanciaTotalKm = tramos.reduce((s, t) => s + (t.distanciaKm || 0), 0);
  const trasbordos = Math.max(0, tramos.length - 1);

  let costo = 0;
  let detalle = '';

  switch (modelo) {
    case 'A': {
      // Plana con transbordo gratuito dentro del límite configurado (RN-02)
      if (trasbordos === 0 || tiempoEntreAbordos <= config.tiempoLimiteTrasbordo) {
        costo = config.tarifaBase2027;
        detalle = trasbordos > 0
          ? `Tarifa plana con ${trasbordos} transbordo(s) gratis (${tiempoEntreAbordos} min <= ${config.tiempoLimiteTrasbordo} min)`
          : 'Tarifa plana de un solo tramo';
      } else {
        costo = config.tarifaBase2027 * tramos.length;
        detalle = `Transbordo fuera de ventana (${tiempoEntreAbordos} min > ${config.tiempoLimiteTrasbordo} min): se cobra cada tramo`;
      }
      break;
    }
    case 'B': {
      // Por zonas cruzadas
      const zonasTotales = tramos.reduce((s, t) => s + (t.zonas || 1), 0);
      costo = config.tarifaBase2027 + Math.max(0, zonasTotales - 1) * config.recargoPorZona;
      detalle = `${zonasTotales} zona(s) cruzadas`;
      break;
    }
    case 'C': {
      // Por kilometraje con piso y tope
      const bruto = config.baseKm + distanciaTotalKm * config.precioPorKm;
      costo = Math.min(config.topeKm, Math.max(config.minimoKm, bruto));
      detalle = `${distanciaTotalKm.toFixed(1)} km (mín. $${config.minimoKm.toFixed(2)} / máx. $${config.topeKm.toFixed(2)})`;
      break;
    }
    case 'D': {
      // Suscripción mensual
      if (tieneSuscripcion) {
        costo = 0;
        detalle = 'Cubierto por suscripción mensual activa';
      } else {
        costo = config.suscripcionMensual / config.viajesReferenciaMes;
        detalle = `Costo unitario equivalente (plan $${config.suscripcionMensual.toFixed(2)} / ${config.viajesReferenciaMes} viajes)`;
      }
      break;
    }
    default:
      throw new Error(`Modelo tarifario no válido: ${modelo}`);
  }

  return {
    modelo,
    costo: Number(costo.toFixed(2)),
    trasbordos,
    distanciaTotalKm: Number(distanciaTotalKm.toFixed(2)),
    detalle,
  };
}

/**
 * Calcula el ingreso neto mensual por usuario activo (Modelo B de monetización).
 */
function calcularArpuModeloB({
  gastoMensual = 17.60,
  comisionBruta = 0.02,
  comisionProveedorRecarga = 0.005,
  tasaConversionPremium = 0.08,
  precioPremium = 1.99,
  comisionProveedorPremium = 0.05,
  alianzasPorUsuario = 0.10,
} = {}) {
  const comisionNeta = gastoMensual * (comisionBruta - comisionProveedorRecarga);
  const ingresoPremium = tasaConversionPremium * precioPremium * (1 - comisionProveedorPremium);
  const total = comisionNeta + ingresoPremium + alianzasPorUsuario;
  return {
    comisionNeta: Number(comisionNeta.toFixed(4)),
    ingresoPremium: Number(ingresoPremium.toFixed(4)),
    alianzasPorUsuario: Number(alianzasPorUsuario.toFixed(4)),
    total: Number(total.toFixed(4)),
  };
}

module.exports = { CONFIG_DEFAULT, calcularTarifa, calcularArpuModeloB };
