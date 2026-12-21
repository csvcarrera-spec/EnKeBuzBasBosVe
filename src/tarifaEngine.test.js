const test = require('node:test');
const assert = require('node:assert/strict');
const { calcularTarifa, calcularArpuModeloB } = require('./tarifaEngine');

test('Modelo A: transbordo dentro de 90 min no genera cobro adicional (RN-02)', () => {
  const res = calcularTarifa({
    modelo: 'A',
    tramos: [
      { modo: 'Bus Urbano', duracionMin: 22, distanciaKm: 5.4 },
      { modo: 'Metro de Quito', duracionMin: 12, distanciaKm: 4.1 },
    ],
    minutoPrimerAbordo: 0,
    minutoUltimoTrasbordo: 28,
  });
  assert.equal(res.costo, 0.40);
  assert.equal(res.trasbordos, 1);
});

test('Modelo A: transbordo mayor a 90 min cobra cada tramo', () => {
  const res = calcularTarifa({
    modelo: 'A',
    tramos: [
      { modo: 'Bus Urbano', duracionMin: 50, distanciaKm: 8.0 },
      { modo: 'Ecovía', duracionMin: 25, distanciaKm: 5.0 },
    ],
    minutoPrimerAbordo: 0,
    minutoUltimoTrasbordo: 95,
  });
  assert.equal(res.costo, 0.80);
});

test('Modelo B: suma tarifa base más recargo por zonas adicionales', () => {
  const res = calcularTarifa({
    modelo: 'B',
    tramos: [
      { modo: 'Bus Urbano', duracionMin: 20, distanciaKm: 4.5, zonas: 1 },
      { modo: 'Trolebús', duracionMin: 25, distanciaKm: 6.2, zonas: 2 },
    ],
  });
  assert.equal(res.costo, 0.70);
});

test('Modelo C: aplica tope máximo en recorridos largos', () => {
  const res = calcularTarifa({
    modelo: 'C',
    tramos: [{ modo: 'Bus Interparroquial', duracionMin: 60, distanciaKm: 25.0 }],
  });
  assert.equal(res.costo, 0.90);
});

test('Modelo C: aplica tarifa mínima en recorridos muy cortos', () => {
  const res = calcularTarifa({
    modelo: 'C',
    tramos: [{ modo: 'Alimentador', duracionMin: 8, distanciaKm: 1.5 }],
  });
  assert.equal(res.costo, 0.40);
});

test('Modelo D: usuario con suscripción activa paga $0 por viaje', () => {
  const res = calcularTarifa({
    modelo: 'D',
    tramos: [{ modo: 'Metro de Quito', duracionMin: 15, distanciaKm: 6.0 }],
    tieneSuscripcion: true,
  });
  assert.equal(res.costo, 0.00);
});

test('Validación: lanza error si no hay tramos', () => {
  assert.throws(() => calcularTarifa({ modelo: 'A', tramos: [] }), /al menos un tramo/);
});

test('ARPU Modelo B coincide con el plan financiero ($0.5152/usuario/mes)', () => {
  const arpu = calcularArpuModeloB();
  assert.equal(arpu.comisionNeta, 0.264);
  assert.equal(arpu.ingresoPremium, 0.1512);
  assert.equal(arpu.alianzasPorUsuario, 0.10);
  assert.equal(arpu.total, 0.5152);
});
