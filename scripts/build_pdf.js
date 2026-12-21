const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

// Compute exact financial metrics synchronized with build_xlsx.js and the user's attached workbook
const P = {
  tarifa2027: 0.40,
  viajesMes: 44,
  gastoMes: 17.60,
  comBruta: 0.02,
  comProv: 0.005,
  premPct: 0.08,
  premPrecio: 1.99,
  premProv: 0.05,
  alianzas: 0.10,
  cac: 2.00,
  tasaDesc: 0.25,
  invPreopProd: 5000,
  invPreopLegal: 2500,
  reserva: 17500,
  cfMes: 1095,
  cfAnio: 13140,
};
const arpuCom = P.gastoMes * (P.comBruta - P.comProv); // 0.264
const arpuPrem = P.premPct * P.premPrecio * (1 - P.premProv); // 0.15124
const arpuTotal = arpuCom + arpuPrem + P.alianzas; // 0.51524
const invTotal = P.invPreopProd + P.invPreopLegal + P.reserva; // 25000

// Simplified operating cash-flow model (no unverified churn or annual CAC yet; -$25.000 Year 0)
function computeScenario(u, overrides = {}) {
  const cn = overrides.comNeta ?? (P.comBruta - P.comProv);
  const pp = overrides.premPct ?? P.premPct;
  const pr = overrides.premPrecio ?? P.premPrecio;
  const al = overrides.alianzas ?? P.alianzas;
  const rows = [];
  const cfs = [-invTotal];
  let cumS = -invTotal, cumD = -invTotal;
  let pbS = 'No recupera', pbD = 'No recupera';
  for (let i = 0; i < 5; i++) {
    const y = i + 1;
    const endU = u[i];
    const rCom = endU * P.gastoMes * cn * 12;
    const rPrem = endU * pp * pr * (1 - P.premProv) * 12;
    const rAli = endU * al * 12;
    const rev = rCom + rPrem + rAli;
    const net = rev - P.cfAnio;
    const disc = net / Math.pow(1 + P.tasaDesc, y);
    const prevS = cumS; cumS += net;
    const prevD = cumD; cumD += disc;
    if (pbS === 'No recupera' && cumS >= 0) pbS = `${(i + (-prevS) / net).toFixed(2).replace('.', ',')} años`;
    if (pbD === 'No recupera' && cumD >= 0) pbD = `${(i + (-prevD) / disc).toFixed(2).replace('.', ',')} años`;
    cfs.push(net);
    rows.push({ y, endU, rCom, rPrem, rAli, rev, net, cumS, disc, cumD });
  }
  const npv = cfs.reduce((a, c, i) => a + c / Math.pow(1 + P.tasaDesc, i), 0);
  const hasPos = cfs.slice(1).some((x) => x > 0);
  let irr = NaN;
  if (hasPos) {
    let lo = -0.95, hi = 5;
    for (let k = 0; k < 200; k++) {
      const m = (lo + hi) / 2;
      const v = cfs.reduce((a, c, i) => a + c / Math.pow(1 + m, i), 0);
      if (v > 0) lo = m; else hi = m;
    }
    irr = (lo + hi) / 2;
  }
  const roi = (cfs.slice(1).reduce((a, b) => a + b, 0) - invTotal) / invTotal;
  return { rows, npv, irr, roi, pbS, pbD };
}

const fmtUSD = (n) => {
  const neg = n < 0;
  const abs = Math.round(Math.abs(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${neg ? '−' : ''}$${abs}`;
};
const fmtPct = (n) => `${(n * 100).toFixed(1).replace('.', ',')}%`;
const fmtPct2 = (n) => `${(n * 100).toFixed(2).replace('.', ',')}%`;

const uPes = [600, 1000, 1500, 1800, 2000];
const uBas = [1800, 3000, 4000, 4800, 5500];
const uOpt = [3000, 5500, 8000, 10000, 11500];

const scPes = computeScenario(uPes);
const scBas = computeScenario(uBas);
const scOpt = computeScenario(uOpt);

// Sensitivity helper (simplified Base model)
const sens = [
  ['Comisión neta por recarga', '1,0%', fmtUSD(computeScenario(uBas, { comNeta: 0.01 }).npv), '1,5%', '2,0%', fmtUSD(computeScenario(uBas, { comNeta: 0.02 }).npv)],
  ['Volumen de usuarios vs Base', '70%', fmtUSD(computeScenario(uBas.map(x => x * 0.7)).npv), '100%', '150%', fmtUSD(computeScenario(uBas.map(x => x * 1.5)).npv)],
  ['Adopción Plan Premium', '5%', fmtUSD(computeScenario(uBas, { premPct: 0.05 }).npv), '8%', '15%', fmtUSD(computeScenario(uBas, { premPct: 0.15 }).npv)],
  ['Precio Plan Premium', '$0,99', fmtUSD(computeScenario(uBas, { premPrecio: 0.99 }).npv), '$1,99', '$2,99', fmtUSD(computeScenario(uBas, { premPrecio: 2.99 }).npv)],
  ['Alianzas locales / usuario / mes', '$0,00', fmtUSD(computeScenario(uBas, { alianzas: 0 }).npv), '$0,10', '$0,20', fmtUSD(computeScenario(uBas, { alianzas: 0.20 }).npv)],
];

const combos = [
  [0.12, 1.99, 0.15],
  [0.15, 1.99, 0.20],
  [0.12, 2.99, 0.10],
  [0.15, 2.99, 0.10],
  [0.12, 2.99, 0.20],
].map(([pp, pr, al]) => {
  const r = computeScenario(uBas, { premPct: pp, premPrecio: pr, alianzas: al });
  return `<tr><td>${Math.round(pp * 100)}%</td><td>$${pr.toFixed(2).replace('.', ',')}</td><td>$${al.toFixed(2).replace('.', ',')}</td><td class="${r.npv >= 0 ? 'pos' : 'neg'}"><strong>${r.npv > 0 ? '+' : ''}${fmtUSD(r.npv)}</strong></td><td>${fmtPct(r.irr)}</td><td>${r.pbD}</td></tr>`;
}).join('');

// Build cash flow SVG chart (5 years net CF comparison)
function buildCashFlowSvg() {
  const W = 680, H = 220, padL = 62, padR = 20, padT = 24, padB = 34;
  const maxV = 62000, minV = -14000;
  const xOf = (i) => padL + (i / 4) * (W - padL - padR - 44) + 22;
  const yOf = (v) => padT + ((maxV - v) / (maxV - minV)) * (H - padT - padB);
  const y0 = yOf(0);
  const gridVals = [-10000, 0, 20000, 40000, 60000];
  const grid = gridVals.map(v => `
    <line x1="${padL}" y1="${yOf(v)}" x2="${W - padR}" y2="${yOf(v)}" stroke="${v === 0 ? '#CBD5E1' : '#E2E8F0'}" stroke-width="${v === 0 ? 1.2 : 0.8}"/>
    <text x="${padL - 6}" y="${yOf(v) + 4}" font-size="9" text-anchor="end" fill="#475569">${fmtUSD(v)}</text>
  `).join('');
  const bars = [0, 1, 2, 3, 4].map(i => {
    const cx = xOf(i);
    const drawBar = (val, dx, color) => {
      const y = val >= 0 ? yOf(val) : y0;
      const h = Math.max(2, Math.abs(yOf(val) - y0));
      return `<rect x="${cx + dx}" y="${y}" width="14" height="${h}" fill="${color}" rx="2"/>`;
    };
    return `
      ${drawBar(scPes.rows[i].net, -24, '#DC2626')}
      ${drawBar(scBas.rows[i].net, -7, '#0B4F9C')}
      ${drawBar(scOpt.rows[i].net, 10, '#15803D')}
      <text x="${cx}" y="${H - 12}" font-size="10" font-weight="600" text-anchor="middle" fill="#1E293B">Año ${i + 1}</text>
    `;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="svg-fig" style="max-height:92px;margin:2px auto;">
    ${grid}${bars}
    <rect x="440" y="6" width="10" height="10" fill="#DC2626" rx="2"/><text x="454" y="15" font-size="9.5" fill="#1E293B">Pesimista</text>
    <rect x="515" y="6" width="10" height="10" fill="#0B4F9C" rx="2"/><text x="529" y="15" font-size="9.5" fill="#1E293B">Base</text>
    <rect x="572" y="6" width="10" height="10" fill="#15803D" rx="2"/><text x="586" y="15" font-size="9.5" fill="#1E293B">Optimista</text>
  </svg>`;
}

// Build Burndown SVG
function buildBurndownSvg() {
  const ideal = [21, 18.9, 16.8, 14.7, 12.6, 10.5, 8.4, 6.3, 4.2, 2.1, 0];
  const real = [21, 21, 18, 16, 13, 13, 8, 5, 5, 2, 0];
  const W = 500, H = 190, pL = 42, pR = 20, pT = 22, pB = 30;
  const x = (d) => pL + (d / 10) * (W - pL - pR);
  const y = (v) => pT + ((22 - v) / 22) * (H - pT - pB);
  const pathOf = (arr) => arr.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const grid = [0, 5, 10, 15, 21].map(v => `
    <line x1="${pL}" y1="${y(v)}" x2="${W - pR}" y2="${y(v)}" stroke="#E2E8F0" stroke-width="0.8"/>
    <text x="${pL - 6}" y="${y(v) + 3}" font-size="8.5" text-anchor="end" fill="#475569">${v}</text>
  `).join('');
  const labels = [0, 2, 4, 5, 6, 8, 10].map(d => `<text x="${x(d)}" y="${H - 10}" font-size="8.5" text-anchor="middle" fill="#475569">D${d}</text>`).join('');
  const dots = real.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="3.2" fill="#F26522"/>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="svg-fig">
    ${grid}${labels}
    <path d="${pathOf(ideal)}" fill="none" stroke="#0B4F9C" stroke-width="2" stroke-dasharray="5,4"/>
    <path d="${pathOf(real)}" fill="none" stroke="#F26522" stroke-width="2.4"/>
    ${dots}
    <line x1="300" y1="12" x2="322" y2="12" stroke="#0B4F9C" stroke-width="2" stroke-dasharray="5,4"/>
    <text x="326" y="15" font-size="9" fill="#1E293B">Ideal (21 SP)</text>
    <line x1="402" y1="12" x2="424" y2="12" stroke="#F26522" stroke-width="2.4"/>
    <text x="428" y="15" font-size="9" fill="#1E293B">Real Sprint 2</text>
  </svg>`;
}

const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<title>Equipo_EnKeBuzBasBosVe_EntregaFinal</title>
<style>
  @page { size: letter;
    margin: 18mm 16mm 18mm 16mm;
    @top-left {
      content: "METODOLOGÍAS DE DESARROLLO DE SOFTWARE · PERÍODO 2026-2";
      font-family: 'Segoe UI', Arial, sans-serif;
      font-size: 7.2pt;
      color: #64748B;
      border-bottom: 1px solid #CBD5E1;
      padding-bottom: 3px;
    }
    @top-right {
      content: "EnKeBuzBasBosVe";
      font-family: 'Segoe UI', Arial, sans-serif;
      font-size: 7.2pt;
      font-weight: 700;
      color: #0B4F9C;
      border-bottom: 1px solid #CBD5E1;
      padding-bottom: 3px;
    }
    @bottom-left {
      content: "Instituto Superior Tecnológico de Turismo y Patrimonio Yavirac · MSc. Diego Yánez";
      font-family: 'Segoe UI', Arial, sans-serif;
      font-size: 7.2pt;
      color: #64748B;
      border-top: 1px solid #E2E8F0;
      padding-top: 3px;
    }
    @bottom-right {
      content: "Página " counter(page) " de " counter(pages);
      font-family: 'Segoe UI', Arial, sans-serif;
      font-size: 7.5pt;
      font-weight: 700;
      color: #0B4F9C;
      border-top: 1px solid #E2E8F0;
      padding-top: 3px;
    }
  }
  @page :first {
    margin: 0;
    @top-left { content: none; }
    @top-right { content: none; }
    @bottom-left { content: none; }
    @bottom-right { content: none; }
  }
  * { box-sizing: border-box; }
  body { font-family: 'Segoe UI', Arial, Helvetica, sans-serif; font-size: 9pt; line-height: 1.42; color: #1E293B; margin: 0; }
  /* Cover */
  .cover { width: 100%; height: 279mm; display: flex; flex-direction: column; justify-content: space-between; page-break-after: always; }
  .cover-top { background: #0B4F9C; color: #fff; padding: 38mm 22mm 22mm; border-bottom: 8px solid #F26522; text-align: center; }
  .cover-logo { display: inline-block; background: #fff; color: #0B4F9C; padding: 14px 28px; border-radius: 14px; font-weight: 800; font-size: 16pt; letter-spacing: .5px; margin-bottom: 18px; border: 3px solid #F26522; }
  .cover-logo span { display: block; font-size: 8.5pt; color: #F26522; letter-spacing: 1px; margin-top: 2px; }
  .cover-top h3 { font-size: 10.5pt; letter-spacing: 1.8px; color: #FFD8C2; margin: 0 0 8px; text-transform: uppercase; }
  .cover-top h1 { font-size: 30pt; margin: 0 0 10px; line-height: 1.15; }
  .cover-top p { font-size: 12pt; color: #E2E8F0; margin: 0; }
  .cover-body { padding: 16mm 22mm; flex: 1; }
  .cover-card { border: 1.5px solid #CBD5E1; border-left: 6px solid #0B4F9C; border-radius: 8px; padding: 14px 18px; background: #F8FAFC; margin-bottom: 14px; }
  .cover-card h4 { margin: 0 0 8px; font-size: 9.5pt; color: #0B4F9C; text-transform: uppercase; letter-spacing: .6px; }
  .cover-table { width: 100%; border-collapse: collapse; font-size: 9.3pt; }
  .cover-table th { text-align: left; color: #0B4F9C; padding: 5px 8px; border-bottom: 1.5px solid #0B4F9C; font-size: 8.5pt; }
  .cover-table td { padding: 6px 8px; border-bottom: 1px solid #E2E8F0; }
  .cover-footer { background: #F26522; color: #fff; text-align: center; padding: 11px; font-size: 9.5pt; font-weight: 700; }

  /* Headings & Sections */
  h1.sec { background: #0B4F9C; color: #fff; padding: 7px 12px; font-size: 12.5pt; border-left: 6px solid #F26522; border-radius: 3px; margin: 14px 0 8px; page-break-after: avoid; }
  h2.sub { color: #0B4F9C; font-size: 10.5pt; border-bottom: 1.8px solid #F26522; padding-bottom: 2px; margin: 11px 0 6px; page-break-after: avoid; }
  h3.mini { color: #1E3A8A; font-size: 9.3pt; margin: 8px 0 4px; page-break-after: avoid; }
  p { margin: 0 0 6px; text-align: justify; }
  ul, ol { margin: 3px 0 7px; padding-left: 18px; }
  li { margin-bottom: 2.5px; }
  .pb { page-break-before: always; }
  .avoid { page-break-inside: avoid; }

  /* Tables */
  table.dt { width: 100%; border-collapse: collapse; font-size: 7.7pt; margin: 5px 0 8px; }
  table.dt.compact { font-size: 7.2pt; }
  table.dt th { background: #0B4F9C; color: #fff; padding: 4.5px 6px; border: 0.7px solid #0B4F9C; text-align: left; font-weight: 700; }
  table.dt td { padding: 3.8px 6px; border: 0.6px solid #CBD5E1; vertical-align: top; }
  table.dt tr:nth-child(even) td { background: #F8FAFC; }
  table.dt tr.tot td { background: #E8F0FA !important; font-weight: 700; color: #0F172A; }
  table.dt td.num, table.dt th.num { text-align: right; white-space: nowrap; }
  table.dt td.pos { background: #DCFCE7 !important; color: #166534; }
  table.dt td.neg { background: #FEE2E2 !important; color: #991B1B; }

  /* Boxes & KPI */
  .callout { background: #EFF6FF; border-left: 4px solid #0B4F9C; padding: 7px 10px; border-radius: 3px; margin: 6px 0; font-size: 8.4pt; }
  .callout.orange { background: #FFF7ED; border-left-color: #F26522; }
  .callout.green { background: #F0FDF4; border-left-color: #15803D; }
  .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 8px 0; }
  .kpi { border: 1px solid #CBD5E1; border-top: 3.5px solid #0B4F9C; border-radius: 5px; padding: 7px 9px; background: #fff; text-align: center; }
  .kpi.orange { border-top-color: #F26522; }
  .kpi.green { border-top-color: #15803D; }
  .kpi .val { font-size: 13.5pt; font-weight: 800; color: #0B4F9C; }
  .kpi.orange .val { color: #C2410C; }
  .kpi.green .val { color: #15803D; }
  .kpi .lbl { font-size: 7.2pt; color: #475569; margin-top: 2px; }
  .svg-fig { width: 100%; height: auto; display: block; margin: 5px auto; border: 1px solid #E2E8F0; border-radius: 6px; background: #fff; padding: 4px; }
  .fig-cap { text-align: center; font-size: 7.5pt; color: #475569; font-style: italic; margin: 2px 0 8px; }
  code, pre { font-family: 'Consolas', 'Courier New', monospace; font-size: 7.5pt; }
  pre.term { background: #0F172A; color: #E2E8F0; padding: 8px 10px; border-radius: 6px; overflow: hidden; line-height: 1.38; margin: 5px 0; }
  pre.term .ok { color: #4ADE80; }
  pre.term .err { color: #F87171; }
  .toc-item { display: flex; justify-content: space-between; border-bottom: 1px dotted #94A3B8; padding: 3.5px 0; font-size: 9pt; }
  .toc-item.sub { padding-left: 16px; font-size: 8.4pt; color: #334155; }
  .toc-item strong { color: #0B4F9C; }
  .badge { display: inline-block; padding: 1.5px 5px; border-radius: 4px; font-size: 6.9pt; font-weight: 700; }
  .b-alta { background: #FEE2E2; color: #991B1B; }
  .b-media { background: #FEF3C7; color: #92400E; }
  .b-baja { background: #E2E8F0; color: #334155; }
  .b-ok { background: #DCFCE7; color: #166534; }
  .proto-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin: 4px 0; }
  .mock { border: 1.5px solid #0F172A; border-radius: 10px; overflow: hidden; background: #F1F5F9; font-size: 6.4pt; }
  .mock-hd { background: #0B4F9C; color: #fff; padding: 3.5px 6px; font-weight: 700; font-size: 6.8pt; display: flex; justify-content: space-between; }
  .mock-bd { padding: 4px 5px; }
  .mock-box { background: #fff; border: 1px solid #CBD5E1; border-radius: 4px; padding: 3px 4px; margin-bottom: 3px; }
  .mock-btn { background: #F26522; color: #fff; text-align: center; padding: 2px; border-radius: 4px; font-weight: 700; margin-top: 2px; }
  .sig-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-top: 8px; }
  .sig-box { border: 1px solid #CBD5E1; border-radius: 6px; padding: 5px 6px; text-align: center; font-size: 7.4pt; background: #F8FAFC; }
  .sig-line { border-top: 1px solid #0F172A; margin: 16px 10px 3px; }
</style>
</head>
<body>

<!-- ==================== PORTADA ==================== -->
<div class="cover">
  <div class="cover-top">
    <div class="cover-logo">YAVIRAC<span>EDUCACIÓN SUPERIOR · TURISMO Y PATRIMONIO</span></div>
    <h3>Proyecto Final · Expediente de la Oficina de Proyectos</h3>
    <h1>EnKeBuzBasBosVe</h1>
    <p>Aplicación web/móvil para planificación de rutas, estimación de tarifas, seguridad ciudadana<br>y pago digital simulado en el transporte público de Quito</p>
  </div>

  <div class="cover-body">
    <div class="cover-card">
      <h4>Datos de la Entrega Académica</h4>
      <table class="cover-table">
        <tr><td style="width:34%"><strong>Asignatura</strong></td><td>Metodologías de Desarrollo de Software (Período 2026-2 · Segundo Parcial)</td></tr>
        <tr><td><strong>Carrera</strong></td><td>Tecnología Superior en Desarrollo de Software</td></tr>
        <tr><td><strong>Docente</strong></td><td>MSc. Diego Yánez</td></tr>
        <tr><td><strong>Fecha límite de entrega</strong></td><td>Lunes 21 de diciembre de 2026, 23:59 (Quito – Ecuador)</td></tr>
        <tr><td><strong>Archivo / Versión</strong></td><td>Equipo_EnKeBuzBasBosVe_EntregaFinal.pdf (Entrega Final Consolidada)</td></tr>
        <tr><td><strong>Repositorio GitHub</strong></td><td><code>https://github.com/equipo-yavirac/EnKeBuzBasBosVe</code> <em>(actualizar con enlace público)</em></td></tr>
        <tr><td><strong>Tablero Kanban / Scrum</strong></td><td><code>https://trello.com/b/Brd8OIJO</code> <em>(Trello público · "investigacion": 3 listas, 9 tarjetas)</em></td></tr>
      </table>
    </div>

    <div class="cover-card">
      <h4>Integrantes del Equipo y Roles Asignados</h4>
      <table class="cover-table">
        <thead>
          <tr><th>Integrante</th><th>Rol Scrum / Técnico</th><th>Responsabilidades Clave</th></tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>Calixto Saúl Carrera Vega</strong></td>
            <td>Product Owner / QA y Documentación</td>
            <td>Priorización del Product Backlog, criterios de aceptación, plan financiero (05), encuesta y consolidación documental.<br><strong>Horario:</strong> 10:30 p. m. a 1:00 a. m.</td>
          </tr>
          <tr>
            <td><strong>Diego Armando Pilataxi Sinche</strong></td>
            <td>Scrum Master / Backend y Seguridad</td>
            <td>Ceremonias Scrum, control Kanban/WIP, diseño API REST, PostgreSQL+PostGIS y cumplimiento normativo LOPDP.<br><strong>Horario:</strong> 7:30 p. m. a 10:00 p. m.</td>
          </tr>
          <tr>
            <td><strong>Emilio Alejandro Sandoval Lema</strong></td>
            <td>Líder Técnico / Frontend, UX y DevOps</td>
            <td>Prototipo interactivo (6 pantallas), diagramas PlantUML, pruebas unitarias TDD (motor tarifario) y despliegue.<br><strong>Horario:</strong> 8:00 p. m. a 10:00 p. m.</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="callout orange" style="margin-top:10px;font-size:8.6pt;">
      <strong>Nota de alcance y entrega:</strong> Este expediente integra la Entrega 1 corregida con el producto completo de la asignatura (Scrum, Kanban, XP, UML con PlantUML e IA, prototipo interactivo) y la evaluación económica/financiera reconciliada con el archivo editable <code>05_Plan_Financiero_EnKeBuzBasBosVe.xlsx</code> y los formatos editables <code>A1</code>–<code>A4</code>.
    </div>
  </div>

  <div class="cover-footer">Instituto Superior Tecnológico de Turismo y Patrimonio Yavirac · Quito – Ecuador · 2026</div>
</div>

<!-- ==================== ÍNDICE ==================== -->
<div class="pb">
  <h1 class="sec" style="margin-top:0;">Índice de Contenidos</h1>
  <p style="font-size:8.2pt;color:#475569;margin-bottom:10px;">Orden oficial establecido en la Sección 2 de la Guía de Entrega Final (Metodologías de Desarrollo de Software, 2026-2).</p>
  <div class="toc-item"><strong>Resumen Ejecutivo</strong><span>Página 3</span></div>
  <div class="toc-item"><strong>1. Análisis Tecnológico, Metodología, Arquitectura y Planificación</strong><span>Página 4</span></div>
  <div class="toc-item sub">1.1 Análisis tecnológico y justificación (problema, objetivos, alcance, RF/RNF, competencia)<span>Página 4</span></div>
  <div class="toc-item sub">1.2 Metodología de trabajo del equipo (roles, coordinación, evidencias)<span>Página 5</span></div>
  <div class="toc-item sub">1.3 Tecnologías, arquitectura de software, alojamiento y LOPDP<span>Página 6</span></div>
  <div class="toc-item sub">1.4 Planificación de tiempo: Gantt, hitos y valoración de horas del equipo<span>Página 6</span></div>
  <div class="toc-item"><strong>2. Producto de la Asignatura: Expediente de la Oficina de Proyectos</strong><span>Página 7</span></div>
  <div class="toc-item sub">2.1 Fundamentos y decisión metodológica (tradicional vs ágil, Manifiesto Ágil)<span>Página 7</span></div>
  <div class="toc-item sub">2.2 Scrum: Product Backlog (18 HU), Sprint Backlog, DoD, simulación y métricas<span>Página 7</span></div>
  <div class="toc-item sub">2.3 Kanban (WIP), Crystal Clear y prácticas XP con evidencia real (TDD y Pair Programming)<span>Página 8</span></div>
  <div class="toc-item sub">2.4 UML con PlantUML e IA (3 diagramas, revisión crítica) y Prototipo (6 pantallas)<span>Página 9</span></div>
  <div class="toc-item"><strong>3. Análisis Económico, Viabilidad y Financiamiento</strong><span>Página 10</span></div>
  <div class="toc-item sub">3.1 Modelo de negocio (TAM/SAM/SOM, Modelo B), precio, margen, CAPEX, OPEX y proyección<span>Página 10</span></div>
  <div class="toc-item sub">3.2 Indicadores financieros, sensibilidad, unit economics, runway y las 4 viabilidades<span>Página 11</span></div>
  <div class="toc-item sub">3.3 Fondos y financiamiento verificados (FonQuito, BanEcuador y alternativas)<span>Página 11</span></div>
  <div class="toc-item"><strong>4. Conclusiones y Próximos Pasos</strong><span>Página 12</span></div>
  <div class="toc-item"><strong>5. Referencias Bibliográficas</strong><span>Página 12</span></div>
  <div class="toc-item"><strong>Anexos</strong><span>Página 12</span></div>
  <div class="toc-item sub">Anexo A. Encuesta a usuarios (instrumento + resultados piloto, n=26)<span>Página 12</span></div>
  <div class="toc-item sub">Anexo B. Resumen de Formatos A1 (Ficha), A2 (Bitácora/Actas), A3 (Uso de IA) y A4 (Cierre/Firmas)<span>Página 12</span></div>
  <div class="toc-item sub">Anexo C. Matriz de trazabilidad integral y firmas de responsabilidad<span>Página 12</span></div>

  <div class="callout" style="margin-top:16px;">
    <strong>Lista rápida de archivos entregables en la carpeta <code>docs/</code>, <code>uml/</code>, <code>prototipo/</code> y <code>src/</code>:</strong>
    <ul style="margin-top:4px;font-size:8.2pt;">
      <li><code>docs/Equipo_EnKeBuzBasBosVe_EntregaFinal.pdf</code> — Informe final consolidado (este documento).</li>
      <li><code>docs/05_Plan_Financiero_EnKeBuzBasBosVe.xlsx</code> — Libro Excel editable de 8 hojas con fórmulas vivas (<code>=SUM</code>, <code>=IRR</code>, <code>=IF</code>, <code>=ROUNDUP</code>) y hoja <code>Origen_Publicado</code>.</li>
      <li><code>docs/Formato_A1_Ficha_y_Roles.docx</code> · <code>A2</code> · <code>A3</code> · <code>A4</code> — Formatos editables listos para firma.</li>
      <li><code>uml/01_casos_de_uso.puml</code> · <code>02_actividades_planificar_ruta.puml</code> · <code>03_secuencia_boton_panico.puml</code> · <code>04_arquitectura_sistema.puml</code>.</li>
      <li><code>prototipo/index.html</code> — Prototipo móvil clicable de 6 pantallas sin dependencias externas.</li>
      <li><code>src/tarifaEngine.js</code> y <code>src/tarifaEngine.test.js</code> — Motor de tarifas (Modelos A–D) y 8 pruebas TDD en verde.</li>
    </ul>
  </div>
</div>

<!-- ==================== RESUMEN EJECUTIVO (1 PÁGINA) ==================== -->
<div class="pb">
  <h1 class="sec" style="margin-top:0;">Resumen Ejecutivo</h1>
  <p><strong>EnKeBuzBasBosVe</strong> es una aplicación web/móvil ciudadana concebida en el Instituto Superior Tecnológico de Turismo y Patrimonio Yavirac para resolver la incertidumbre diaria del usuario del transporte público en el Distrito Metropolitano de Quito (DMQ). Actualmente, Quito cuenta con cerca de <strong>3.000 buses urbanos</strong> privados además de los sistemas municipales (Metro, Trolebús y Ecovía), pero <strong>110 de 262 rutas</strong> requieren cambios urgentes, el <strong>15% de los barrios</strong> carece de cobertura y los usuarios enfrentan alta inseguridad (30,1% reportó violencia; entre 6 y 7 de cada 10 mujeres reportan acoso). A esto se suma el alza de pasaje a <strong>$0,40 desde enero de 2027</strong> y la transición hacia recaudo electrónico y monitoreo GPS.</p>

  <p><strong>Solución propuesta (MVP):</strong> Centrada en el corredor piloto <em>Parque Inglés – La Marín</em>, la aplicación integra cuatro capacidades que hoy no coexisten en una sola herramienta local: (1) <strong>planificador multimodal con transbordos</strong> (bus, Metro, Trolebús y Ecovía), (2) <strong>motor configurable de tarifas</strong> que estima el costo antes de salir y simula cuatro modelos (plana con transbordo, zonas, kilometraje y suscripción), (3) <strong>seguridad personal integrada</strong> (botón de pánico con confirmación contra falsas alarmas, viaje compartido y respaldo SMS offline en plan premium), y (4) <strong>reportes comunitarios + pago QR simulado</strong> como antesala de integración municipal.</p>

  <div class="kpi-grid">
    <div class="kpi"><div class="val">$0,52</div><div class="lbl">ARPU neto mensual<br>(Modelo B · 3 fuentes)</div></div>
    <div class="kpi orange"><div class="val">2.126</div><div class="lbl">Usuarios punto equilibrio<br>(OPEX exacto $1.095/mes)</div></div>
    <div class="kpi"><div class="val">16,0 meses</div><div class="lbl">Runway inicial<br>(reserva $17.500)</div></div>
    <div class="kpi green"><div class="val">+${fmtUSD(scOpt.npv)}</div><div class="lbl">VAN Optimista simp.<br>(tasa 25% · TIR ${fmtPct2(scOpt.irr)})</div></div>
  </div>

  <p><strong>Metodología y producto académico:</strong> El equipo (Calixto Carrera, Diego Pilataxi y Emilio Sandoval) aplicó un enfoque híbrido <strong>Scrumban con prácticas de XP</strong> en un horizonte de 16 semanas (<strong>360 horas totales valoradas en $2.160,00</strong> a $6,00/h). El expediente documenta <strong>18 historias de usuario</strong> priorizadas en Product Backlog, un Sprint 2 simulado (21 SP, costo <strong>$360,00</strong>, velocidad media <strong>20,5 SP/sprint</strong>), tablero Kanban con límites WIP justificados, evidencia real de <strong>TDD (8/8 pruebas unitarias verdes en Node.js)</strong>, programación en parejas, <strong>3 diagramas UML en PlantUML</strong> con revisión crítica de errores de IA y un prototipo interactivo de <strong>6 pantallas</strong>.</p>

  <p><strong>Modelo económico y veredicto financiero honesto:</strong> Se adopta el <strong>Modelo B de monetización</strong> (comisión neta por recarga 1,5% ≈ $0,264 + Plan Premium de seguridad $1,99 al 8% de adopción ≈ $0,1512 + alianzas locales $0,10 = <strong>$0,5152/usuario/mes</strong>). Con una inversión inicial total de <strong>$25.000</strong> ($5.000 producción + $2.500 preoperativos legales/LOPDP + $17.500 reserva operativa), costos fijos exactos de <strong>$1.095/mes ($13.140/año)</strong> y CAC supuesto de $2,00 (<strong>payback CAC 3,88 meses</strong>; <strong>churn mensual: NO OBSERVADO — LTV y LTV/CAC pendientes del piloto</strong>), el <em>modelo operativo simplificado</em> muestra:</p>
  <table class="dt">
    <thead><tr><th>Escenario (5 años · simp.)</th><th class="num">Usuarios Año 5</th><th class="num">VAN simp. (25%)</th><th class="num">TIR simp.</th><th class="num">ROI (5 años)</th><th>Payback simple / desc.</th><th class="num">VAN orig. pub.</th></tr></thead>
    <tbody>
      <tr><td><strong>Pesimista</strong></td><td class="num">2.000</td><td class="num neg">${fmtUSD(scPes.npv)}</td><td class="num">No aplicable</td><td class="num">${fmtPct(scPes.roi)}</td><td>No recupera / No recupera</td><td class="num">−$30.662</td></tr>
      <tr><td><strong>Base</strong></td><td class="num">5.500</td><td class="num neg">${fmtUSD(scBas.npv)}</td><td class="num">${fmtPct2(scBas.irr)}</td><td class="num">${fmtPct(scBas.roi)}</td><td>${scBas.pbS} / ${scBas.pbD}</td><td class="num">−$12.081</td></tr>
      <tr><td><strong>Optimista</strong></td><td class="num">11.500</td><td class="num pos">+${fmtUSD(scOpt.npv)}</td><td class="num">${fmtPct2(scOpt.irr)}</td><td class="num">${fmtPct(scOpt.roi)}</td><td>${scOpt.pbS} / ${scOpt.pbD}</td><td class="num">+$9.068</td></tr>
    </tbody>
  </table>

  <p>En el escenario <strong>Base simplificado</strong> el VAN es negativo (<strong>${fmtUSD(scBas.npv)}</strong>, TIR <strong>${fmtPct2(scBas.irr)}</strong>). Para cruzar a VAN positivo sin sumar usuarios, basta elevar la adopción premium al <strong>12%</strong> con precio <strong>$2,99</strong> o alcanzar <strong>15%</strong> a <strong>$1,99</strong> con alianzas de <strong>$0,20/usuario/mes</strong> (VAN entre <strong>+${fmtUSD(computeScenario(uBas, { premPct: 0.12, premPrecio: 2.99, alianzas: 0.10 }).npv)} y +${fmtUSD(computeScenario(uBas, { premPct: 0.12, premPrecio: 2.99, alianzas: 0.20 }).npv)}</strong>). <em>Aviso de rigor: este modelo es simplificado (no incluye churn observado ni CAC anual); los valores previos (Origen publicado) no son replicables sin flujos completos.</em></p>

  <p><strong>Financiamiento recomendado:</strong> En lugar de buscar capital de riesgo en etapa temprana, se plantea una estrategia escalonada: (1) <strong>Autofinanciamiento académico y piloto</strong> para validar encuestas y métricas de disposición a pagar; (2) <strong>FonQuito · ConQuito</strong> (capital semilla no reembolsable de $25.000–$40.000, preparando carpeta para la edición 2027); y (3) <strong>Crédito Joven Productivo · BanEcuador</strong> ($10.000 al 15% anual con 6 meses de gracia) como complemento de capital de trabajo una vez cumplidos requisitos de RUC/RIMPE y título SENESCYT.</p>

  <div class="callout green" style="margin-top:8px;">
    <strong>Conclusión ejecutiva:</strong> El proyecto es <strong>técnica, operativa y socialmente viable</strong> como MVP piloto, con una propuesta diferenciada para Quito y un riesgo financiero claramente acotado y cuantificado. El paso crítico inmediato antes de escalar es ampliar la encuesta piloto (Anexo A, n=26, marzo de 2026) a 100 usuarios y validar el corredor Parque Inglés–La Marín con usuarios reales y comercios/universidades aliadas.
  </div>
</div>

<!-- ==================== SECCIÓN 1 (GUÍA SECCIÓN 3) ==================== -->
<div class="pb">
  <h1 class="sec" style="margin-top:0;">1. Análisis Tecnológico, Metodología, Arquitectura y Planificación</h1>
  <p style="font-size:8pt;color:#64748B;"><em>Corresponde a la Sección 3 de la Guía de Entrega Final (integra la Entrega 1 corregida).</em></p>

  <h2 class="sub">1.1 Análisis Tecnológico y Justificación</h2>
  <h3 class="mini">Problema central y evidencia con datos</h3>
  <p>Los ciudadanos de Quito no cuentan con una herramienta sencilla, integrada y confiable para saber qué bus o combinación tomar, cuánto les costará el viaje completo y qué nivel de seguridad presenta el recorrido. Hoy resuelven el problema preguntando en paradas, usando mapas genéricos desactualizados o asumiendo costos por prueba y error, lo que genera pérdida de tiempo, gasto adicional en transbordos y mayor exposición a incidentes.</p>

  <table class="dt compact">
    <thead><tr><th style="width:20%">Aspecto</th><th style="width:52%">Evidencia documentada (dato observado)</th><th style="width:28%">Fuente</th></tr></thead>
    <tbody>
      <tr><td><strong>Rutas desordenadas</strong></td><td>De 262 rutas existentes, al menos <strong>110 requieren cambios urgentes</strong> por obsolescencia y duplicidad.</td><td>El Diario / Primicias (mayo 2025)</td></tr>
      <tr><td><strong>Cobertura este-oeste</strong></td><td>Solo <strong>93 buses de más de 3.000</strong> cubren la demanda en sentido este-oeste.</td><td>Primicias</td></tr>
      <tr><td><strong>Barrios sin servicio</strong></td><td>El <strong>15%</strong> de los barrios de Quito no tiene acceso a transporte público.</td><td>Primicias (Sec. de Movilidad)</td></tr>
      <tr><td><strong>Infracciones</strong></td><td><strong>2.408 conductores</strong> sancionados en 2026; <strong>849 casos</strong> por circular con puertas abiertas.</td><td>El Diario / AMT (abril 2026)</td></tr>
      <tr><td><strong>Siniestralidad</strong></td><td>De enero a mayo 2026: <strong>79 siniestros</strong>, 68 lesionados, 8 fallecidos y 3.121 citaciones.</td><td>Primicias / AMT</td></tr>
      <tr><td><strong>Violencia y acoso</strong></td><td><strong>30,1%</strong> de habitantes sufrió violencia en el transporte; <strong>6 a 7 de cada 10 mujeres</strong> reportan acoso.</td><td>Primicias; El Diario (junio 2026)</td></tr>
      <tr><td><strong>Demanda masiva</strong></td><td>Sistema municipal (Trolebús, Ecovía, alimentadores): <strong>370.000 usuarios/día</strong> (9,6 M viajes/mes). Metro: <strong>205.251–209.000+ viajes/día laboral</strong> (44% llega en bus).</td><td>Quito Informa; Metro de Quito (2026)</td></tr>
      <tr><td><strong>Impacto tarifario</strong></td><td>Pasaje sube a <strong>$0,40 desde enero 2027</strong>. Familia de 2 personas ($500–$700/mes) pasa de gastar $45–$60 (8%–12%) a <strong>$58–$77/mes (10%–14%)</strong>.</td><td>Expreso (sep. 2026); estimación propia</td></tr>
    </tbody>
  </table>

  <h3 class="mini">Justificación y Objetivos Medibles</h3>
  <p>La transición de Quito hacia recaudo electrónico, validadores y monitoreo GPS abre una ventana única para aportar una capa digital centrada en el usuario. Desde lo <strong>social</strong> mejora el acceso y la seguridad; desde lo <strong>tecnológico</strong> integra geolocalización, algoritmos de grafos (Dijkstra) y arquitectura segura; desde lo <strong>académico</strong> permite aplicar Scrum, Kanban, XP, UML e ingeniería financiera en un caso real.</p>
  <ul>
    <li><strong>Objetivo general:</strong> Diseñar y validar un prototipo funcional de aplicación de movilidad para Quito que permita planificar rutas multimodales con transbordos, estimar el costo del viaje y ofrecer mecanismos de seguridad ciudadana, aplicando un enfoque híbrido Scrumban + XP durante el período 2026-2.</li>
    <li><strong>Objetivos específicos (medibles):</strong> (1) Documentar al menos 15 requerimientos funcionales y 8 no funcionales alineados con datos reales de Quito; (2) Construir un motor de tarifas configurable con <strong>4 modelos</strong> y ≥80% de cobertura de casos de borde mediante pruebas TDD; (3) Elaborar 3 diagramas UML en PlantUML y un prototipo navegable de <strong>≥4 pantallas</strong> (logradas: 6); (4) Validar la viabilidad económica proyectada a 5 años con 3 escenarios y ≥2 fuentes de financiamiento verificadas; (5) Ejecutar y analizar un instrumento de encuesta (Anexo A, piloto n=26 aplicado en marzo de 2026) sobre el corredor piloto para calibrar disposición a pagar.</li>
  </ul>

  <h3 class="mini">Alcance de la Versión Actual (MVP) y Exclusiones</h3>
  <table class="dt compact">
    <thead><tr><th style="width:50%">Dentro del alcance (MVP · Piloto Parque Inglés–La Marín)</th><th style="width:50%">Fuera del alcance (Trabajo futuro / Fase 2+)</th></tr></thead>
    <tbody>
      <tr>
        <td>• Planificador origen-destino en corredor piloto con transbordos (bus, Metro, Trolebús, Ecovía).<br>• Estimación de tiempo, paradas cercanas y costo bajo 4 modelos tarifarios.<br>• Botón de pánico con confirmación rápida y alerta a contactos registrados.<br>• Reportes comunitarios (bus lleno, puertas abiertas, retraso, acoso) con moderación.<br>• Pago QR simulado (prototipo sin custodia de dinero) y comparador tarifario.</td>
        <td>• Integración productiva con Tarjeta Ciudad, Sistema Integrado de Recaudo o pasarelas bancarias.<br>• Conexión oficial con ECU 911 u organismos de emergencia.<br>• GPS en tiempo real de las ~3.000 unidades del DMQ.<br>• Cobertura total del Distrito Metropolitano (expansión gradual tras el piloto).<br>• Registro comercial de marca/patentes y constitución societaria real.</td>
      </tr>
    </tbody>
  </table>

  <h3 class="mini">Requerimientos Funcionales (RF-01 a RF-23), No Funcionales (RNF) y Reglas de Negocio (RN)</h3>
  <p style="font-size:7.6pt;color:#475569;"><em>La guía exige mínimo 8 RF y 4 RNF; este proyecto documenta <strong>23 RF</strong>, <strong>10 RNF</strong> y <strong>5 RN</strong> (prioridad Alta = MVP, Media = Fase 2, Baja = trabajo futuro).</em></p>
  <table class="dt compact">
    <thead><tr><th style="width:7%">ID</th><th style="width:65%">Requerimiento Funcional</th><th style="width:17%">Módulo</th><th style="width:11%">Prioridad</th></tr></thead>
    <tbody>
      <tr><td>RF-01</td><td>Ingresar origen y destino por búsqueda de texto o selección en mapa.</td><td>Rutas</td><td><span class="badge b-alta">Alta</span></td></tr>
      <tr><td>RF-02</td><td>Usar la ubicación GPS actual del usuario como origen opcional.</td><td>Rutas</td><td><span class="badge b-alta">Alta</span></td></tr>
      <tr><td>RF-03</td><td>Sugerir al menos dos opciones de ruta cuando existan alternativas.</td><td>Rutas</td><td><span class="badge b-alta">Alta</span></td></tr>
      <tr><td>RF-04</td><td>Considerar transbordos entre buses urbanos, Metro, Trolebús y Ecovía.</td><td>Rutas</td><td><span class="badge b-alta">Alta</span></td></tr>
      <tr><td>RF-05</td><td>Mostrar tiempo estimado, número de transbordos y costo estimado por opción.</td><td>Rutas / Tarifas</td><td><span class="badge b-alta">Alta</span></td></tr>
      <tr><td>RF-06</td><td>Ordenar opciones por menor tiempo, menor costo, transbordos o seguridad.</td><td>Rutas</td><td><span class="badge b-media">Media</span></td></tr>
      <tr><td>RF-07</td><td>Mostrar paradas cercanas y distancia caminando.</td><td>Rutas</td><td><span class="badge b-alta">Alta</span></td></tr>
      <tr><td>RF-08</td><td>Calcular tarifa según el modelo configurado por el administrador.</td><td>Tarifas</td><td><span class="badge b-alta">Alta</span></td></tr>
      <tr><td>RF-09</td><td>Simular distintos modelos tarifarios (plana, zonas, km, suscripción).</td><td>Tarifas</td><td><span class="badge b-media">Media</span></td></tr>
      <tr><td>RF-10</td><td>Generar código QR de pago de prueba (simulado) para un viaje.</td><td>Pagos</td><td><span class="badge b-media">Media</span></td></tr>
      <tr><td>RF-11</td><td>Permitir registro e inicio de sesión seguro de usuarios.</td><td>Usuario</td><td><span class="badge b-alta">Alta</span></td></tr>
      <tr><td>RF-12</td><td>Guardar rutas favoritas (casa, estudio, trabajo).</td><td>Usuario</td><td><span class="badge b-media">Media</span></td></tr>
      <tr><td>RF-13</td><td>Registrar contactos de confianza autorizados.</td><td>Seguridad</td><td><span class="badge b-alta">Alta</span></td></tr>
      <tr><td>RF-14</td><td>Incluir botón de pánico que envíe ubicación y datos del bus a contactos.</td><td>Seguridad</td><td><span class="badge b-alta">Alta</span></td></tr>
      <tr><td>RF-15</td><td>Compartir viaje en tiempo real con un contacto (Plan Premium).</td><td>Seguridad</td><td><span class="badge b-media">Media</span></td></tr>
      <tr><td>RF-16</td><td>Identificar el bus mediante código QR al abordar.</td><td>Seguridad / Pagos</td><td><span class="badge b-media">Media</span></td></tr>
      <tr><td>RF-17</td><td>Reportar incidentes (bus lleno, retraso, puertas abiertas, acoso, imprudencia).</td><td>Comunidad</td><td><span class="badge b-alta">Alta</span></td></tr>
      <tr><td>RF-18</td><td>Calificar una ruta u operadora.</td><td>Comunidad</td><td><span class="badge b-media">Media</span></td></tr>
      <tr><td>RF-19</td><td>Mostrar alertas de paros, cambios de horario o desvíos.</td><td>Comunidad</td><td><span class="badge b-media">Media</span></td></tr>
      <tr><td>RF-20</td><td>Gestionar rutas, paradas y parámetros tarifarios (administrador).</td><td>Administración</td><td><span class="badge b-alta">Alta</span></td></tr>
      <tr><td>RF-21</td><td>Moderar reportes de usuarios antes de publicarlos/calificar.</td><td>Administración</td><td><span class="badge b-media">Media</span></td></tr>
      <tr><td>RF-22</td><td>Integrarse con el Sistema Integrado de Recaudo y Tarjeta Ciudad.</td><td>Pagos</td><td><span class="badge b-baja">Baja</span></td></tr>
      <tr><td>RF-23</td><td>Integrarse con servicios de emergencia (ECU 911).</td><td>Seguridad</td><td><span class="badge b-baja">Baja</span></td></tr>
    </tbody>
  </table>

  <table class="dt compact">
    <thead><tr><th style="width:9%">ID</th><th style="width:20%">Categoría</th><th style="width:71%">Requerimiento No Funcional</th></tr></thead>
    <tbody>
      <tr><td>RNF-01</td><td>Rendimiento</td><td>Búsqueda de rutas en menos de 5 segundos en el corredor piloto.</td></tr>
      <tr><td>RNF-02</td><td>Usabilidad</td><td>Un usuario nuevo planifica una ruta en menos de 1 minuto sin instrucciones.</td></tr>
      <tr><td>RNF-03</td><td>Seguridad</td><td>Contraseñas con hash (bcrypt/argon2) y comunicación cifrada HTTPS (TLS 1.3).</td></tr>
      <tr><td>RNF-04</td><td>Privacidad (LOPDP)</td><td>Ubicación compartida solo con consentimiento y anonimizada/eliminada tras el viaje.</td></tr>
      <tr><td>RNF-05</td><td>Disponibilidad</td><td>Disponibilidad mínima del 95% durante pruebas piloto.</td></tr>
      <tr><td>RNF-06</td><td>Compatibilidad</td><td>Funcionamiento en Android y navegadores modernos (enfoque PWA responsivo).</td></tr>
      <tr><td>RNF-07</td><td>Escalabilidad</td><td>Arquitectura modular que permita sumar nuevos corredores y rutas sin rediseño.</td></tr>
      <tr><td>RNF-08</td><td>Mantenibilidad</td><td>Código documentado y tarifas parametrizables en base de datos (sin recompilar).</td></tr>
      <tr><td>RNF-09</td><td>Accesibilidad</td><td>Tamaños de texto legibles y alto contraste (WCAG AA).</td></tr>
      <tr><td>RNF-10</td><td>Conectividad</td><td>Respaldo por SMS para el botón de pánico cuando no exista conexión de datos.</td></tr>
    </tbody>
  </table>

  <p><strong>Reglas de negocio clave:</strong> <strong>RN-01</strong> Tarifas oficiales definidas por el Municipio (el sistema solo parametriza y estima); <strong>RN-02</strong> Transbordo dentro de 90 min sin cobro adicional en Modelo A; <strong>RN-03</strong> Reportes moderados antes de afectar calificación de una operadora; <strong>RN-04</strong> Alertas SOS solo a contactos registrados; <strong>RN-05</strong> Ubicación recopilada únicamente con viaje activo o alerta.</p>

  <h3 class="mini">Alternativas Existentes (Competencia / Sustitutos) y Diferenciador</h3>
  <table class="dt compact">
    <thead><tr><th>Alternativa</th><th>Fortalezas actuales</th><th>Brecha frente a la realidad de Quito</th><th>Qué hace diferente a nuestro proyecto</th></tr></thead>
    <tbody>
      <tr><td><strong>Google Maps</strong></td><td>Mapas actualizados, tráfico general.</td><td>Cobertura incompleta de buses privados de Quito; no calcula tarifas locales ni tiene pánico/reportes.</td><td>Enfocado en Quito (cooperativas + municipales) con motor tarifario y seguridad integrada.</td></tr>
      <tr><td><strong>Moovit</strong></td><td>Planificación de rutas en varias ciudades.</td><td>Dependencia de datos oficiales GTFS incompletos; sin botón de pánico ni simulador de modelos de tarifa.</td><td>Reportes comunitarios moderados, botón de pánico con respaldo SMS e identificación QR del bus.</td></tr>
      <tr><td><strong>Quito Nos Mueve</strong></td><td>App oficial del Municipio para recarga y Metro/Trole/Ecovía.</td><td>No integra reportes ciudadanos de acoso/imprudencia ni comparación de rutas privadas con simulación tarifaria.</td><td>Complementa el ecosistema oficial como capa de seguridad, comunidad y transparencia tarifaria.</td></tr>
    </tbody>
  </table>

  <h2 class="sub">1.2 Metodología de Trabajo del Equipo</h2>
  <p>El equipo trabajó con un esquema híbrido <strong>Scrumban</strong> (iteraciones Scrum de 2 semanas combinadas con flujo continuo Kanban y límites WIP) reforzado con prácticas de <strong>Extreme Programming (XP)</strong> como TDD y programación en parejas. Esta combinación encaja porque el equipo es pequeño (3 personas con dedicación parcial de 7,5 h/semana promedio), los requisitos de transporte y tarifas evolucionan según la evidencia recopilada, y se necesita calidad verificable en la lógica crítica (transbordos y privacidad).</p>
  <ul>
    <li><strong>Ritmo y coordinación:</strong> Dos sincronizaciones ágiles breves por semana (lunes y miércoles, 20 min) más Sprint Review y Retrospectiva al cierre de cada iteración de 2 semanas. Herramientas: <strong>GitHub</strong> (código, <code>.puml</code>, ramas y PRs), <strong>Trello/GitHub Projects</strong> (tablero visual con WIP), <strong>WhatsApp/Discord</strong> (comunicación diaria).</li>
    <li><strong>Evidencias:</strong> Tablero Kanban (sección 2.3), bitácora semanal y actas del Sprint 2 simulado (Formato A2 editable adjunto).</li>
  </ul>

  <h2 class="sub">1.3 Tecnologías, Arquitectura, Alojamiento y Protección de Datos (LOPDP)</h2>
  <table class="dt compact">
    <thead><tr><th>Capa / Uso</th><th>Tecnología y Versión</th><th>Licencia / Costo</th><th>Justificación frente a alternativa</th></tr></thead>
    <tbody>
      <tr><td>Frontend / PWA</td><td>React 18 + Vite 5 + Leaflet (OSM)</td><td>MIT / Gratis</td><td>Más ligero y rápido para prototipar móvil+web que Flutter nativo en etapa MVP.</td></tr>
      <tr><td>Backend API</td><td>Node.js 22/26 LTS + Express 4</td><td>MIT / Gratis</td><td>Mismo lenguaje JS/TS que el frontend; ideal para equipo de 3 estudiantes.</td></tr>
      <tr><td>Base de datos</td><td>PostgreSQL 16 + PostGIS 3.4</td><td>PostgreSQL / Gratis</td><td>Consultas geoespaciales nativas (paradas cercanas, rutas) frente a MySQL.</td></tr>
      <tr><td>Pruebas (TDD)</td><td>Node.js test runner (<code>node:test</code>)</td><td>Incluido / Gratis</td><td>Cero dependencias externas; ejecución inmediata en CI/CD.</td></tr>
      <tr><td>Modelado UML</td><td>PlantUML 1.2024+</td><td>GPL / Gratis</td><td>Diagramas como código versionables en Git, a diferencia de Draw.io binario.</td></tr>
      <tr><td>Mapas y rutas</td><td>OpenStreetMap + algoritmo Dijkstra propio</td><td>ODbL / Gratis</td><td>Evita altos costos por petición de Google Maps Platform en MVP.</td></tr>
      <tr><td>Alertas / SMS</td><td>FCM (Push) + Twilio SMS (respaldo)</td><td>Push gratis; SMS pago</td><td>Incluye presupuesto de <strong>$80/mes</strong> compartido con cuotas de mapas en OPEX.</td></tr>
      <tr><td>Alojamiento cloud</td><td>VPS Linux (2 vCPU, 4 GB RAM) + Nginx + TLS</td><td><strong>$60/mes</strong> + dominio <strong>$5/mes</strong></td><td>Costo predecible y control total de PostGIS vs Serverless con arranques en frío.</td></tr>
    </tbody>
  </table>

  <svg viewBox="0 0 680 218" class="svg-fig">
    <rect x="8" y="10" width="150" height="196" rx="8" fill="#EFF6FF" stroke="#0B4F9C" stroke-width="1.5"/>
    <text x="83" y="27" text-anchor="middle" font-size="9" font-weight="700" fill="#0B4F9C">DISPOSITIVO USUARIO</text>
    <rect x="22" y="42" width="122" height="58" rx="6" fill="#fff" stroke="#0B4F9C"/>
    <text x="83" y="64" text-anchor="middle" font-size="8.5" font-weight="700" fill="#1E293B">App Web / PWA</text>
    <text x="83" y="77" text-anchor="middle" font-size="7.5" fill="#475569">React + Vite + Leaflet</text>
    <text x="83" y="89" text-anchor="middle" font-size="7" fill="#64748B">(Rutas, Pánico, QR, Alertas)</text>
    <rect x="22" y="122" width="122" height="62" rx="6" fill="#FFF7ED" stroke="#F26522"/>
    <text x="83" y="145" text-anchor="middle" font-size="8.5" font-weight="700" fill="#9A3412">Módulo Offline</text>
    <text x="83" y="158" text-anchor="middle" font-size="7.3" fill="#475569">Service Worker +</text>
    <text x="83" y="170" text-anchor="middle" font-size="7.3" fill="#475569">Disparo SMS (RNF-10)</text>

    <rect x="195" y="10" width="290" height="196" rx="8" fill="#F8FAFC" stroke="#334155" stroke-width="1.5"/>
    <text x="340" y="27" text-anchor="middle" font-size="9" font-weight="700" fill="#0F172A">SERVIDOR CLOUD (VPS · DOCKER · $60/MES)</text>
    <rect x="210" y="40" width="260" height="28" rx="5" fill="#0B4F9C"/>
    <text x="340" y="57" text-anchor="middle" font-size="8.3" font-weight="700" fill="#fff">Nginx Reverse Proxy · HTTPS (TLS 1.3) · JWT Auth</text>
    <rect x="210" y="78" width="80" height="58" rx="5" fill="#fff" stroke="#0B4F9C"/>
    <text x="250" y="99" text-anchor="middle" font-size="7.8" font-weight="700" fill="#0B4F9C">Motor Rutas</text>
    <text x="250" y="112" text-anchor="middle" font-size="7" fill="#475569">Dijkstra +</text>
    <text x="250" y="123" text-anchor="middle" font-size="7" fill="#475569">Transbordos</text>
    <rect x="300" y="78" width="80" height="58" rx="5" fill="#fff" stroke="#F26522"/>
    <text x="340" y="99" text-anchor="middle" font-size="7.8" font-weight="700" fill="#C2410C">Motor Tarifas</text>
    <text x="340" y="112" text-anchor="middle" font-size="7" fill="#475569">Modelos A/B/C/D</text>
    <text x="340" y="123" text-anchor="middle" font-size="7" fill="#475569">(RN-01 / RN-02)</text>
    <rect x="390" y="78" width="80" height="58" rx="5" fill="#fff" stroke="#15803D"/>
    <text x="430" y="99" text-anchor="middle" font-size="7.8" font-weight="700" fill="#166534">Seguridad</text>
    <text x="430" y="112" text-anchor="middle" font-size="7" fill="#475569">Alertas SOS +</text>
    <text x="430" y="123" text-anchor="middle" font-size="7" fill="#475569">Moderación</text>
    <rect x="240" y="150" width="200" height="44" rx="6" fill="#E8F0FA" stroke="#0B4F9C" stroke-width="1.3"/>
    <text x="340" y="169" text-anchor="middle" font-size="8.5" font-weight="700" fill="#0B4F9C">PostgreSQL 16 + PostGIS 3.4</text>
    <text x="340" y="182" text-anchor="middle" font-size="7.2" fill="#334155">Grafos, paradas, tarifas, usuarios y alertas cifradas</text>

    <rect x="520" y="10" width="152" height="196" rx="8" fill="#F0FDF4" stroke="#15803D" stroke-width="1.5"/>
    <text x="596" y="27" text-anchor="middle" font-size="9" font-weight="700" fill="#166534">SERVICIOS EXTERNOS</text>
    <rect x="534" y="42" width="124" height="40" rx="5" fill="#fff" stroke="#15803D"/>
    <text x="596" y="60" text-anchor="middle" font-size="8" font-weight="700" fill="#1E293B">OpenStreetMap</text>
    <text x="596" y="72" text-anchor="middle" font-size="7" fill="#475569">Teselas de mapa (gratis)</text>
    <rect x="534" y="96" width="124" height="42" rx="5" fill="#fff" stroke="#F26522"/>
    <text x="596" y="114" text-anchor="middle" font-size="8" font-weight="700" fill="#1E293B">FCM / Twilio SMS</text>
    <text x="596" y="126" text-anchor="middle" font-size="7" fill="#475569">Push y SMS respaldo</text>
    <rect x="534" y="152" width="124" height="40" rx="5" fill="#fff" stroke="#64748B" stroke-dasharray="4,3"/>
    <text x="596" y="170" text-anchor="middle" font-size="8" font-weight="700" fill="#475569">Pasarela / Recaudo</text>
    <text x="596" y="182" text-anchor="middle" font-size="7" fill="#64748B">Simulado en MVP</text>

    <line x1="144" y1="60" x2="210" y2="54" stroke="#0B4F9C" stroke-width="1.6"/>
    <text x="177" y="49" text-anchor="middle" font-size="6.8" fill="#0B4F9C">HTTPS/JSON</text>
    <line x1="83" y1="100" x2="83" y2="122" stroke="#F26522" stroke-width="1.5"/>
    <line x1="470" y1="108" x2="534" y2="115" stroke="#F26522" stroke-width="1.5"/>
    <line x1="470" y1="126" x2="534" y2="170" stroke="#64748B" stroke-width="1.3" stroke-dasharray="4,3"/>
    <line x1="250" y1="136" x2="290" y2="150" stroke="#0B4F9C" stroke-width="1.2"/>
    <line x1="340" y1="136" x2="340" y2="150" stroke="#0B4F9C" stroke-width="1.2"/>
    <line x1="430" y1="136" x2="390" y2="150" stroke="#0B4F9C" stroke-width="1.2"/>
  </svg>
  <div class="fig-cap">Figura 1. Arquitectura lógica y de despliegue (archivo fuente: <code>uml/04_arquitectura_sistema.puml</code>). Costo mensual estimado de infraestructura: nube $60 + dominio $5 + SMS/APIs $80 = $145/mes.</div>

  <p><strong>Seguridad y cumplimiento de la LOPDP (Ecuador):</strong> Los datos personales tratados son correo/nombre, hash de contraseña, teléfono de contactos de confianza y ubicación GPS temporal durante un viaje o alerta. Se cumple la Ley Orgánica de Protección de Datos Personales mediante: (a) <strong>consentimiento expreso e informado</strong> al activar GPS; (b) <strong>minimización y finalidad</strong> (no se rastrea en segundo plano fuera de un viaje activo, RN-05); (c) <strong>cifrado en tránsito (TLS 1.3) y en reposo</strong> para contactos y alertas; (d) <strong>eliminación o anonimización automática</strong> de coordenadas al cerrar el viaje (RNF-04); y (e) ejercicio de derechos ARCO (acceso, rectificación, cancelación) desde el perfil de usuario.</p>

  <h2 class="sub">1.4 Planificación de Tiempo: Gantt, Hitos y Valoración de Horas</h2>
  <svg viewBox="0 0 680 185" class="svg-fig">
    <text x="8" y="18" font-size="8.5" font-weight="700" fill="#0B4F9C">Fase / Actividad (Semestre 2026-2 + Puesta en marcha 2027)</text>
    <text x="278" y="18" font-size="7.5" fill="#475569">S1-4</text>
    <text x="342" y="18" font-size="7.5" fill="#475569">S5-6</text>
    <text x="394" y="18" font-size="7.5" fill="#475569">S7-8</text>
    <text x="446" y="18" font-size="7.5" fill="#475569">S9-12</text>
    <text x="515" y="18" font-size="7.5" fill="#475569">S13-16</text>
    <text x="576" y="18" font-size="7.5" font-weight="700" fill="#C2410C">2027 Q1–Q2</text>
    <line x1="265" y1="24" x2="668" y2="24" stroke="#94A3B8" stroke-width="1"/>
    <text x="8" y="42" font-size="7.8" fill="#1E293B">Fase 0: Problemática, RF/RNF y decisión ágil (Todos)</text>
    <rect x="268" y="32" width="60" height="13" rx="3" fill="#0B4F9C"/>
    <text x="8" y="62" font-size="7.8" fill="#1E293B">Sprint 1: Backlog 18 HU, DB PostGIS, DoD (Calixto/Diego)</text>
    <rect x="328" y="52" width="52" height="13" rx="3" fill="#1D4ED8"/>
    <text x="8" y="82" font-size="7.8" fill="#1E293B">Sprint 2: Rutas, tarifas TDD, pánico, UML (Emilio/Diego)</text>
    <rect x="380" y="72" width="52" height="13" rx="3" fill="#F26522"/>
    <text x="8" y="102" font-size="7.8" fill="#1E293B">Sprints 3–4: QR simulado, comunidad y QA (Todos)</text>
    <rect x="432" y="92" width="76" height="13" rx="3" fill="#0B4F9C"/>
    <text x="8" y="122" font-size="7.8" fill="#1E293B">Cierre: Finanzas, fondos, A1–A4 y PDF (Calixto/Todos)</text>
    <rect x="508" y="112" width="60" height="13" rx="3" fill="#15803D"/>
    <text x="8" y="142" font-size="7.8" fill="#9A3412">Puesta en marcha: Encuesta, piloto real y RNE</text>
    <rect x="572" y="132" width="48" height="13" rx="3" fill="#FB923C"/>
    <text x="8" y="162" font-size="7.8" fill="#9A3412">Escala: Postulación FonQuito 2027 y convenios</text>
    <rect x="612" y="152" width="52" height="13" rx="3" fill="#FDBA74"/>
    <line x1="568" y1="24" x2="568" y2="172" stroke="#DC2626" stroke-width="1.3" stroke-dasharray="4,3"/>
    <text x="568" y="180" text-anchor="middle" font-size="7" font-weight="700" fill="#DC2626">Entrega 21/12/2026</text>
  </svg>
  <div class="fig-cap">Figura 2. Diagrama de Gantt del semestre realizado (semanas 1–16) y hoja de ruta de puesta en marcha (2027 Q1–Q2).</div>

  <table class="dt compact">
    <thead><tr><th>Integrante</th><th>Rol</th><th class="num">Horario de trabajo</th><th class="num">Tarifa Ref. (USD/h)</th><th class="num">Valoración Económica</th><th>Hito principal liderado</th></tr></thead>
    <tbody>
      <tr><td><strong>Calixto Carrera</strong></td><td>Product Owner / QA y Documentación</td><td class="num">10:30 p. m. a 1:00 a. m.<br><span style="font-size:6.5pt;color:#475569;">(2 h 30 min/día)</span></td><td class="num">$6,00</td><td class="num">$720,00</td><td>Backlog, plan financiero (05), informe final</td></tr>
      <tr><td><strong>Diego Pilataxi</strong></td><td>Scrum Master / Backend y Seguridad</td><td class="num">7:30 p. m. a 10:00 p. m.<br><span style="font-size:6.5pt;color:#475569;">(2 h 30 min/día)</span></td><td class="num">$6,00</td><td class="num">$720,00</td><td>API, base de datos, LOPDP, tablero y ceremonias</td></tr>
      <tr><td><strong>Emilio Sandoval</strong></td><td>Líder Técnico / Frontend y DevOps</td><td class="num">8:00 p. m. a 10:00 p. m.<br><span style="font-size:6.5pt;color:#475569;">(2 h/día)</span></td><td class="num">$6,00</td><td class="num">$720,00</td><td>Prototipo, UML, pruebas TDD, despliegue</td></tr>
      <tr class="tot"><td>TOTAL (aporte en especie)</td><td>3 integrantes</td><td class="num">Horario definido por integrante</td><td class="num">Ref. junior</td><td class="num">$2.160,00</td><td>16 semanas de trabajo por integrante</td></tr>
    </tbody>
  </table>
</div>

<!-- ==================== SECCIÓN 2 (GUÍA SECCIÓN 5) ==================== -->
<div class="pb">
  <h1 class="sec" style="margin-top:0;">2. Producto de la Asignatura: Expediente de la Oficina de Proyectos</h1>
  <p style="font-size:8pt;color:#64748B;"><em>Corresponde a la Sección 5 de la Guía de Entrega Final (semanas 1 a 8 + integración MVP).</em></p>

  <h2 class="sub">2.1 Fundamentos y Decisión Metodológica (Semanas 1 a 4, corregido)</h2>
  <table class="dt compact">
    <thead><tr><th>Modelo</th><th>Enfoque</th><th>Ventajas</th><th>Limitaciones para este proyecto</th><th>Decisión</th></tr></thead>
    <tbody>
      <tr><td><strong>Cascada (Waterfall)</strong></td><td>Tradicional secuencial</td><td>Documentación exhaustiva y hitos rígidos.</td><td>No permite ajustar tarifas o flujos tras encuestas sin rehacer fases.</td><td>Descartado</td></tr>
      <tr><td><strong>Modelo en V / Espiral</strong></td><td>Tradicional / Riesgos</td><td>Buen control de verificación o riesgos grandes.</td><td>Sobrecarga documental excesiva para un equipo de 3 estudiantes.</td><td>Descartado</td></tr>
      <tr><td><strong>Scrum</strong></td><td>Ágil iterativo</td><td>Sprints cortos, priorización por valor, retroalimentación.</td><td>Por sí solo no fija límites al trabajo simultáneo ni prácticas técnicas.</td><td><strong>Base elegida</strong></td></tr>
      <tr><td><strong>Kanban</strong></td><td>Ágil flujo continuo</td><td>Visualiza cuellos de botella con límites WIP.</td><td>No aporta cadencia formal de entrega académica sin sprints.</td><td><strong>Complemento</strong></td></tr>
      <tr><td><strong>XP</strong></td><td>Ágil ingeniería</td><td>Calidad vía TDD y programación en parejas.</td><td>No cubre gestión de producto ni stakeholders por sí sola.</td><td><strong>Prácticas clave</strong></td></tr>
    </tbody>
  </table>
  <p><strong>Alineación con el Manifiesto Ágil y decisión justificada:</strong> Se adopta un enfoque híbrido <strong>Scrumban + prácticas XP</strong> porque prioriza <em>individuos e interacciones</em> (daily/revisión directa entre los 3), <em>software funcionando</em> (prototipo clicable y motor de tarifas probado), <em>colaboración con el usuario</em> (encuesta y corredor piloto) y <em>respuesta ante el cambio</em> (parámetros tarifarios RN-01 sin recompilar).</p>

  <h2 class="sub">2.2 Scrum: Backlog (18 HU), Sprint Backlog, DoD, Simulación y Métricas</h2>
  <p><strong>Product Backlog Priorizado (18 historias de usuario — mínimo exigido: 15):</strong> Estimado en escala Fibonacci (Story Points, SP) y priorizado con MoSCoW (M = Must/Alta, S = Should/Media, C = Could/Baja).</p>
  <table class="dt compact">
    <thead><tr><th style="width:7%">ID</th><th style="width:52%">Historia de Usuario (Como / Quiero / Para)</th><th style="width:6%">SP</th><th style="width:8%">MoSCoW</th><th style="width:27%">Criterio de aceptación principal</th></tr></thead>
    <tbody>
      <tr><td>HU-01</td><td>Como estudiante, quiero ingresar origen y destino para saber qué bus tomar.</td><td class="num">5</td><td>M</td><td>≥2 opciones con tiempo y costo.</td></tr>
      <tr><td>HU-02</td><td>Como usuario, quiero ver el número de transbordos para elegir la ruta cómoda.</td><td class="num">5</td><td>M</td><td>Muestra transbordos y paradas.</td></tr>
      <tr><td>HU-03</td><td>Como usuaria, quiero activar un botón de pánico para avisar si estoy en peligro.</td><td class="num">5</td><td>M</td><td>Confirmación rápida y alerta &lt;10 s.</td></tr>
      <tr><td>HU-04</td><td>Como usuario, quiero reportar un bus con puertas abiertas para dejar registro.</td><td class="num">3</td><td>M</td><td>Guarda fecha, ruta, unidad y estado.</td></tr>
      <tr><td>HU-05</td><td>Como usuario frecuente, quiero guardar rutas favoritas para consultar rápido.</td><td class="num">3</td><td>S</td><td>Hasta 3 gratis; ilimitadas Premium.</td></tr>
      <tr><td>HU-06</td><td>Como usuario, quiero ver el costo total antes de salir para llevar dinero exacto.</td><td class="num">3</td><td>M</td><td>Aplica RN-01 / RN-02 correctamente.</td></tr>
      <tr><td>HU-07</td><td>Como administrador, quiero editar tarifas sin cambiar código para actualizar reglas.</td><td class="num">3</td><td>M</td><td>Cambios visibles de inmediato.</td></tr>
      <tr><td>HU-08</td><td>Como usuario, quiero compartir mi viaje en vivo para que sepan que llegué bien.</td><td class="num">5</td><td>S</td><td>Enlace activo solo durante el viaje.</td></tr>
      <tr><td>HU-09</td><td>Como pasajero, quiero ver paradas cercanas a pie para llegar sin perderme.</td><td class="num">3</td><td>M</td><td>Muestra distancia caminando (m).</td></tr>
      <tr><td>HU-10</td><td>Como usuario, quiero registrarme e iniciar sesión para guardar mis datos.</td><td class="num">5</td><td>M</td><td>Hash seguro + sesión JWT/HTTPS.</td></tr>
      <tr><td>HU-11</td><td>Como usuario, quiero registrar contactos de confianza para alertas SOS.</td><td class="num">3</td><td>M</td><td>Solo envía alertas a contactos (RN-04).</td></tr>
      <tr><td>HU-12</td><td>Como pasajero, quiero filtrar rutas por seguridad o costo según mi prioridad.</td><td class="num">3</td><td>S</td><td>Reordena lista en &lt;1 segundo.</td></tr>
      <tr><td>HU-13</td><td>Como usuario, quiero generar un QR de pago simulado para probar el flujo digital.</td><td class="num">5</td><td>S</td><td>QR temporal con aviso de simulación.</td></tr>
      <tr><td>HU-14</td><td>Como usuaria Premium, quiero respaldo por SMS sin datos para emergencias.</td><td class="num">5</td><td>S</td><td>Dispara SMS con lat/lng y busId.</td></tr>
      <tr><td>HU-15</td><td>Como ciudadano, quiero ver alertas de paros o desvíos antes de salir.</td><td class="num">3</td><td>S</td><td>Solo alertas verificadas visibles.</td></tr>
      <tr><td>HU-16</td><td>Como administrador, quiero moderar reportes antes de afectar calificaciones.</td><td class="num">5</td><td>S</td><td>Aplica regla RN-03 en cola.</td></tr>
      <tr><td>HU-17</td><td>Como analista, quiero simular modelos A, B, C y D para evaluar impacto tarifario.</td><td class="num">5</td><td>S</td><td>Comparación lado a lado de 4 modelos.</td></tr>
      <tr><td>HU-18</td><td>Como usuario, quiero pagar con Tarjeta Ciudad / ECU 911 en futuras fases.</td><td class="num">8</td><td>C</td><td>Documentado como trabajo futuro.</td></tr>
    </tbody>
  </table>

  <div class="avoid">
    <h3 class="mini">Sprint Backlog del Sprint 2 Simulado (2 semanas · Capacidad: 60 h · Compromiso: 21 SP)</h3>
    <p><strong>Objetivo del Sprint:</strong> Entregar la búsqueda de rutas del corredor piloto, el cálculo tarifario configurable probado con TDD y el flujo completo del botón de pánico básico. <strong>Definición de Terminado (DoD):</strong> (1) código revisado en PR por otro integrante; (2) pruebas unitarias verdes sin fallos; (3) criterios de aceptación verificados por PO; (4) cumplimiento LOPDP revisado; (5) documentación / tablero actualizados.</p>
    <table class="dt compact">
      <thead><tr><th>Evento / Métrica</th><th>Registro de la Simulación del Sprint 2</th><th class="num">Costo / Valor</th></tr></thead>
      <tbody>
        <tr><td><strong>Daily Scrum (Día 5)</strong></td><td>Avance 8/21 SP. <strong>Bloqueo:</strong> envío real de SMS (RNF-10) requiere cuenta paga y convenio. <strong>Decisión:</strong> crear adaptador simulado y documentar Twilio para producción.</td><td class="num">60 h × $6,00/h</td></tr>
        <tr><td><strong>Sprint Review (Día 10)</strong></td><td>Incremento demostrado: buscador Parque Inglés–La Marín, motor tarifario (8/8 tests TDD verdes) y pantalla SOS con confirmación de 2 s. 21/21 SP aceptados.</td><td class="num"><strong>$360,00 / sprint</strong></td></tr>
        <tr><td><strong>Retrospectiva (Día 10)</strong></td><td><strong>Bien:</strong> TDD evitó errores de borde en transbordos &gt;90 min. <strong>Mejorar:</strong> unificar cifras exactas ($1.095 vs $1.100). <strong>Acuerdo:</strong> usar el Excel 05 como fuente única de verdad.</td><td class="num">Vel.: <strong>20,5 SP</strong></td></tr>
      </tbody>
    </table>
    <div style="display:grid;grid-template-columns:1.35fr 1fr;gap:10px;align-items:center;">
      <div>${buildBurndownSvg()}<div class="fig-cap">Figura 3. Burndown Chart del Sprint 2 simulado (21 SP en 10 días laborables).</div></div>
      <div>
        <table class="dt compact">
          <thead><tr><th>Sprint</th><th class="num">SP</th><th class="num">Horas</th><th class="num">Costo</th></tr></thead>
          <tbody>
            <tr><td>Sprint 1</td><td class="num">18</td><td class="num">60 h</td><td class="num">$360</td></tr>
            <tr><td>Sprint 2 (sim.)</td><td class="num">21</td><td class="num">60 h</td><td class="num">$360</td></tr>
            <tr><td>Sprint 3</td><td class="num">23</td><td class="num">60 h</td><td class="num">$360</td></tr>
            <tr><td>Sprint 4</td><td class="num">20</td><td class="num">60 h</td><td class="num">$360</td></tr>
            <tr class="tot"><td>Total / Prom.</td><td class="num">82 (20,5)</td><td class="num">240 h</td><td class="num">$1.440</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>

  <h2 class="sub">2.3 Kanban (WIP), Crystal Clear y Prácticas XP con Evidencia</h2>
  <svg viewBox="0 0 680 130" class="svg-fig">
    <rect x="6" y="6" width="128" height="118" rx="6" fill="#F1F5F9" stroke="#94A3B8"/>
    <rect x="6" y="6" width="128" height="22" rx="6" fill="#475569"/>
    <text x="70" y="21" text-anchor="middle" font-size="8" font-weight="700" fill="#fff">POR HACER (sin WIP)</text>
    <rect x="14" y="34" width="112" height="26" rx="4" fill="#fff" stroke="#CBD5E1"/><text x="20" y="45" font-size="7" font-weight="700" fill="#0B4F9C">HU-13 · QR simulado</text><text x="20" y="55" font-size="6.4" fill="#475569">5 SP · Emilio</text>
    <rect x="14" y="66" width="112" height="26" rx="4" fill="#fff" stroke="#CBD5E1"/><text x="20" y="77" font-size="7" font-weight="700" fill="#0B4F9C">HU-15 · Alertas desvíos</text><text x="20" y="87" font-size="6.4" fill="#475569">3 SP · Calixto</text>
    <rect x="14" y="98" width="112" height="20" rx="4" fill="#fff" stroke="#CBD5E1"/><text x="20" y="111" font-size="7" fill="#475569">HU-16 · Moderación (5 SP)</text>

    <rect x="142" y="6" width="128" height="118" rx="6" fill="#EFF6FF" stroke="#0B4F9C"/>
    <rect x="142" y="6" width="128" height="22" rx="6" fill="#0B4F9C"/>
    <text x="206" y="21" text-anchor="middle" font-size="8" font-weight="700" fill="#fff">EN PROGRESO (WIP ≤ 3)</text>
    <rect x="150" y="34" width="112" height="28" rx="4" fill="#fff" stroke="#0B4F9C"/><text x="156" y="46" font-size="7" font-weight="700" fill="#0B4F9C">HU-03 · Botón pánico</text><text x="156" y="56" font-size="6.4" fill="#475569">5 SP · Diego · Día 8</text>
    <rect x="150" y="68" width="112" height="28" rx="4" fill="#fff" stroke="#0B4F9C"/><text x="156" y="80" font-size="7" font-weight="700" fill="#0B4F9C">HU-14 · Respaldo SMS</text><text x="156" y="90" font-size="6.4" fill="#475569">5 SP · Emilio · Día 8</text>
    <text x="206" y="114" text-anchor="middle" font-size="6.5" fill="#1E40AF">1 cupo libre (evita multitarea)</text>

    <rect x="278" y="6" width="128" height="118" rx="6" fill="#FFF7ED" stroke="#F26522"/>
    <rect x="278" y="6" width="128" height="22" rx="6" fill="#F26522"/>
    <text x="342" y="21" text-anchor="middle" font-size="8" font-weight="700" fill="#fff">REVISIÓN / QA (WIP ≤ 2)</text>
    <rect x="286" y="34" width="112" height="30" rx="4" fill="#fff" stroke="#F26522"/><text x="292" y="46" font-size="7" font-weight="700" fill="#9A3412">HU-02 · Transbordos</text><text x="292" y="57" font-size="6.4" fill="#475569">PR #12 · Revisa Calixto</text>

    <rect x="414" y="6" width="128" height="118" rx="6" fill="#FEF2F2" stroke="#DC2626"/>
    <rect x="414" y="6" width="128" height="22" rx="6" fill="#DC2626"/>
    <text x="478" y="21" text-anchor="middle" font-size="8" font-weight="700" fill="#fff">BLOQUEADO (WIP ≤ 1)</text>
    <text x="478" y="65" text-anchor="middle" font-size="7" fill="#991B1B">Sin bloqueos activos</text>
    <text x="478" y="77" text-anchor="middle" font-size="6.4" fill="#475569">(Twilio mitigado vía mock)</text>

    <rect x="550" y="6" width="124" height="118" rx="6" fill="#F0FDF4" stroke="#15803D"/>
    <rect x="550" y="6" width="124" height="22" rx="6" fill="#15803D"/>
    <text x="612" y="21" text-anchor="middle" font-size="8" font-weight="700" fill="#fff">HECHO (DoD OK)</text>
    <rect x="558" y="34" width="108" height="22" rx="4" fill="#fff" stroke="#15803D"/><text x="564" y="48" font-size="7" fill="#166534">✓ HU-01 · Buscar ruta</text>
    <rect x="558" y="60" width="108" height="22" rx="4" fill="#fff" stroke="#15803D"/><text x="564" y="74" font-size="7" fill="#166534">✓ HU-06 · Costo viaje</text>
    <rect x="558" y="86" width="108" height="22" rx="4" fill="#fff" stroke="#15803D"/><text x="564" y="100" font-size="7" fill="#166534">✓ HU-11 · Contactos</text>
  </svg>
  <div class="fig-cap">Figura 4. Tablero Kanban con límites WIP justificados (En progreso ≤ 3 = máx. 1 tarea por integrante; Revisión ≤ 2 para evitar cuellos de botella de QA; Bloqueado ≤ 1 para forzar resolución inmediata). En <strong>Crystal</strong>, el proyecto clasifica como <strong>Crystal Clear</strong> (equipo de 3 personas &lt; 8, criticidad de confort/seguridad media-alta con mitigación LOPDP).<br><strong>Estado real en Trello público (<code>https://trello.com/b/Brd8OIJO</code> · tablero «investigacion» · 3 listas, 9 tarjetas):</strong> <em>Lista de tareas (2):</em> transbordo PR (Calixto), análisis económico (por asignar) · <em>En proceso (3):</em> encuesta (todos), alertas de desvíos (Calixto), QR simulador (Emilio) · <em>Hecho (4):</em> resumen del plan financiero (Calixto, Diego), investigación del proyecto (todos), botón de pánico (Diego), respaldo de SMS (Emilio).</div>

  <p><strong>Práctica XP 1 — TDD (Test-Driven Development, Rojo → Verde):</strong> En <code>src/tarifaEngine.js</code> y <code>src/tarifaEngine.test.js</code> se implementó la regla RN-02 (transbordo gratis ≤ 90 min en Modelo A) y los Modelos B/C/D. En la fase <strong>Rojo</strong> inicial, el motor no evaluaba la ventana de 90 min (fallaba el caso de 95 min cobrando $0,40 en vez de $0,80). Tras refactorizar la condición <code>tiempoEntreAbordos &lt;= config.tiempoLimiteTrasbordo</code>, se ejecutó la suite real en Node.js obteniendo <strong>8/8 pruebas en Verde</strong>:</p>
  <pre class="term">$ node --test src/tarifaEngine.test.js
<span class="err">✖ [FASE ROJO previa] Modelo A: transbordo mayor a 90 min cobra cada tramo → AssertionError: 0.4 !== 0.8</span>
<span class="ok">✔ [FASE VERDE actual] Modelo A: transbordo dentro de 90 min no genera cobro adicional (RN-02) (2.08ms)
✔ Modelo A: transbordo mayor a 90 min cobra cada tramo (0.21ms)
✔ Modelo B: suma tarifa base más recargo por zonas adicionales (0.13ms)
✔ Modelo C: aplica tope máximo en recorridos largos (0.99ms)
✔ Modelo C: aplica tarifa mínima en recorridos muy cortos (0.29ms)
✔ Modelo D: usuario con suscripción activa paga $0 por viaje (0.14ms)
✔ Validación: lanza error si no hay tramos (0.46ms)
✔ ARPU Modelo B coincide con el plan financiero ($0.5152/usuario/mes) (0.18ms)
ℹ tests 8 | pass 8 | fail 0 | duration_ms 155.26ms</span></pre>
  <p><strong>Práctica XP 2 — Programación en Parejas (Pair Programming):</strong> Sesión de 2 horas (Diego Pilataxi como <em>driver</em> + Emilio Sandoval como <em>navigator</em>) para diseñar la validación de consentimiento LOPDP y la cola de alertas offline en <code>03_secuencia_boton_panico.puml</code>. Resultado: se eliminó un posible envío duplicado de alertas SOS y se añadió la confirmación rápida de 2 segundos para evitar falsas alarmas.</p>

  <h2 class="sub pb">2.4 UML con PlantUML e IA (Semana 8) y Prototipo de Interfaz (6 Pantallas)</h2>
  <p>Se generaron tres diagramas UML en formato PlantUML (<code>uml/*.puml</code>) con apoyo de IA y luego fueron revisados y corregidos por el equipo para garantizar coherencia total con el Product Backlog y la LOPDP.</p>

  <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
    <div class="avoid">
      <svg viewBox="0 0 330 220" class="svg-fig" style="max-height:158px;">
        <rect x="64" y="8" width="198" height="204" rx="5" fill="#F8FAFC" stroke="#0B4F9C" stroke-width="1.2"/>
        <text x="163" y="21" text-anchor="middle" font-size="7.2" font-weight="700" fill="#0B4F9C">EnKeBuzBasBosVe (MVP+F2)</text>
        <!-- Actors -->
        <circle cx="24" cy="65" r="7" fill="#fff" stroke="#0B4F9C" stroke-width="1.4"/><line x1="24" y1="72" x2="24" y2="90" stroke="#0B4F9C" stroke-width="1.4"/><line x1="12" y1="79" x2="36" y2="79" stroke="#0B4F9C" stroke-width="1.4"/><line x1="24" y1="90" x2="15" y2="102" stroke="#0B4F9C" stroke-width="1.4"/><line x1="24" y1="90" x2="33" y2="102" stroke="#0B4F9C" stroke-width="1.4"/><text x="24" y="112" text-anchor="middle" font-size="6.4" font-weight="700">Pasajero</text>
        <circle cx="24" cy="148" r="7" fill="#fff" stroke="#F26522" stroke-width="1.4"/><line x1="24" y1="155" x2="24" y2="173" stroke="#F26522" stroke-width="1.4"/><line x1="12" y1="162" x2="36" y2="162" stroke="#F26522" stroke-width="1.4"/><line x1="24" y1="173" x2="15" y2="185" stroke="#F26522" stroke-width="1.4"/><line x1="24" y1="173" x2="33" y2="185" stroke="#F26522" stroke-width="1.4"/><text x="24" y="195" text-anchor="middle" font-size="6.4" font-weight="700" fill="#C2410C">Premium</text>
        <line x1="24" y1="140" x2="24" y2="115" stroke="#F26522" stroke-width="1.1"/>
        <circle cx="298" cy="65" r="7" fill="#fff" stroke="#15803D" stroke-width="1.4"/><line x1="298" y1="72" x2="298" y2="90" stroke="#15803D" stroke-width="1.4"/><line x1="286" y1="79" x2="310" y2="79" stroke="#15803D" stroke-width="1.4"/><line x1="298" y1="90" x2="289" y2="102" stroke="#15803D" stroke-width="1.4"/><line x1="298" y1="90" x2="307" y2="102" stroke="#15803D" stroke-width="1.4"/><text x="298" y="112" text-anchor="middle" font-size="6.2" font-weight="700" fill="#166534">Contacto</text>
        <circle cx="298" cy="155" r="7" fill="#fff" stroke="#475569" stroke-width="1.4"/><line x1="298" y1="162" x2="298" y2="180" stroke="#475569" stroke-width="1.4"/><line x1="286" y1="169" x2="310" y2="169" stroke="#475569" stroke-width="1.4"/><line x1="298" y1="180" x2="289" y2="192" stroke="#475569" stroke-width="1.4"/><line x1="298" y1="180" x2="307" y2="192" stroke="#475569" stroke-width="1.4"/><text x="298" y="202" text-anchor="middle" font-size="6.2" font-weight="700">Admin</text>
        <!-- Use Cases -->
        <ellipse cx="122" cy="43" rx="48" ry="12" fill="#E8F0FA" stroke="#0B4F9C"/><text x="122" y="45" text-anchor="middle" font-size="6.2">CU-01 Buscar ruta</text>
        <ellipse cx="212" cy="43" rx="44" ry="12" fill="#E8F0FA" stroke="#0B4F9C"/><text x="212" y="45" text-anchor="middle" font-size="6.2">CU-02 Costo viaje</text>
        <ellipse cx="122" cy="76" rx="48" ry="12" fill="#FEE2E2" stroke="#DC2626"/><text x="122" y="78" text-anchor="middle" font-size="6.2">CU-03 Pánico básico</text>
        <ellipse cx="122" cy="109" rx="48" ry="12" fill="#E8F0FA" stroke="#0B4F9C"/><text x="122" y="111" text-anchor="middle" font-size="6.2">CU-06 Reportar/Alertas</text>
        <ellipse cx="122" cy="142" rx="48" ry="12" fill="#FFF7ED" stroke="#F26522"/><text x="122" y="144" text-anchor="middle" font-size="6.2">CU-04 Alerta SMS</text>
        <ellipse cx="212" cy="142" rx="44" ry="12" fill="#FFF7ED" stroke="#F26522"/><text x="212" y="144" text-anchor="middle" font-size="6.2">CU-05 Viaje vivo</text>
        <ellipse cx="155" cy="180" rx="52" ry="12" fill="#E2E8F0" stroke="#475569"/><text x="155" y="182" text-anchor="middle" font-size="6">CU-09/10 Tarifas y Mod.</text>
        <line x1="37" y1="74" x2="74" y2="45" stroke="#334155" stroke-width="0.9"/>
        <line x1="37" y1="79" x2="74" y2="76" stroke="#334155" stroke-width="0.9"/>
        <line x1="37" y1="84" x2="74" y2="109" stroke="#334155" stroke-width="0.9"/>
        <line x1="37" y1="158" x2="74" y2="142" stroke="#F26522" stroke-width="0.9"/>
        <line x1="170" y1="43" x2="168" y2="43" stroke="#0B4F9C" stroke-dasharray="3,2"/>
        <line x1="170" y1="76" x2="286" y2="76" stroke="#15803D" stroke-width="0.9"/>
        <line x1="256" y1="142" x2="286" y2="82" stroke="#15803D" stroke-width="0.9" stroke-dasharray="3,2"/>
        <line x1="286" y1="174" x2="207" y2="180" stroke="#475569" stroke-width="0.9"/>
        <line x1="122" y1="130" x2="122" y2="88" stroke="#F26522" stroke-width="0.9" stroke-dasharray="3,2"/>
        <text x="139" y="124" font-size="5.3" fill="#C2410C">&lt;&lt;extend&gt;&gt;</text>
      </svg>
      <div class="fig-cap">Figura 5. Casos de Uso (<code>uml/01_casos_de_uso.puml</code>).</div>
    </div>
    <div class="avoid">
      <svg viewBox="0 0 330 220" class="svg-fig" style="max-height:158px;">
        <text x="165" y="14" text-anchor="middle" font-size="7.2" font-weight="700" fill="#0B4F9C">Actividades: Planificación, costo y seguridad</text>
        <circle cx="165" cy="27" r="5" fill="#0F172A"/>
        <rect x="85" y="39" width="160" height="19" rx="5" fill="#E8F0FA" stroke="#0B4F9C"/><text x="165" y="51" text-anchor="middle" font-size="6.1">Ingresar origen y destino (GPS / texto)</text>
        <polygon points="165,64 220,76 165,88 110,76" fill="#FEF3C7" stroke="#D97706"/><text x="165" y="78" text-anchor="middle" font-size="5.8">¿Corredor piloto?</text>
        <rect x="18" y="68" width="76" height="16" rx="4" fill="#FEE2E2" stroke="#DC2626"/><text x="56" y="78" text-anchor="middle" font-size="5.3">Sugerir piloto</text>
        <rect x="85" y="96" width="160" height="19" rx="5" fill="#E8F0FA" stroke="#0B4F9C"/><text x="165" y="108" text-anchor="middle" font-size="6.1">Calcular grafo + tarifa RN-01/RN-02</text>
        <rect x="85" y="122" width="160" height="19" rx="5" fill="#F0FDF4" stroke="#15803D"/><text x="165" y="134" text-anchor="middle" font-size="6.1">Adjuntar alertas comunitarias y mostrar ≥2</text>
        <rect x="85" y="148" width="160" height="19" rx="5" fill="#FFF7ED" stroke="#F26522"/><text x="165" y="160" text-anchor="middle" font-size="6">QR simulado / Monitoreo LOPDP opcional</text>
        <polygon points="165,173 215,184 165,195 115,184" fill="#FEE2E2" stroke="#DC2626"/><text x="165" y="186" text-anchor="middle" font-size="5.6">¿Pánico? → HTTPS/SMS</text>
        <rect x="228" y="176" width="90" height="18" rx="4" fill="#DCFCE7" stroke="#15803D"/><text x="273" y="187" text-anchor="middle" font-size="5.3">Anonimizar GPS (RNF-04)</text>
        <circle cx="165" cy="208" r="5" fill="#fff" stroke="#0F172A" stroke-width="1.5"/><circle cx="165" cy="208" r="2.5" fill="#0F172A"/>
        <line x1="165" y1="32" x2="165" y2="39" stroke="#334155"/><line x1="165" y1="58" x2="165" y2="64" stroke="#334155"/>
        <line x1="110" y1="76" x2="94" y2="76" stroke="#DC2626"/><line x1="165" y1="88" x2="165" y2="96" stroke="#15803D"/>
        <line x1="165" y1="115" x2="165" y2="122" stroke="#334155"/><line x1="165" y1="141" x2="165" y2="148" stroke="#334155"/>
        <line x1="165" y1="167" x2="165" y2="173" stroke="#334155"/><line x1="215" y1="184" x2="228" y2="184" stroke="#15803D"/>
        <line x1="165" y1="195" x2="165" y2="203" stroke="#334155"/>
      </svg>
      <div class="fig-cap">Figura 6. Diagrama de Actividades (<code>uml/02_actividades_planificar_ruta.puml</code>).</div>
    </div>
  </div>

  <svg viewBox="0 0 680 162" class="svg-fig" style="max-height:132px;">
    <text x="340" y="13" text-anchor="middle" font-size="8" font-weight="700" fill="#0B4F9C">Secuencia: Activación del Botón de Pánico con Respaldo SMS (HU-03 / RN-04 / RNF-10)</text>
    <rect x="20" y="20" width="76" height="19" rx="4" fill="#0B4F9C"/><text x="58" y="32" text-anchor="middle" font-size="7" font-weight="700" fill="#fff">Pasajero</text>
    <rect x="148" y="20" width="84" height="19" rx="4" fill="#0B4F9C"/><text x="190" y="32" text-anchor="middle" font-size="7" font-weight="700" fill="#fff">App PWA</text>
    <rect x="282" y="20" width="94" height="19" rx="4" fill="#0B4F9C"/><text x="329" y="32" text-anchor="middle" font-size="7" font-weight="700" fill="#fff">API / Seguridad</text>
    <rect x="424" y="20" width="92" height="19" rx="4" fill="#0B4F9C"/><text x="470" y="32" text-anchor="middle" font-size="7" font-weight="700" fill="#fff">PostgreSQL</text>
    <rect x="562" y="20" width="96" height="19" rx="4" fill="#15803D"/><text x="610" y="32" text-anchor="middle" font-size="7" font-weight="700" fill="#fff">Contacto / SMS</text>
    <line x1="58" y1="39" x2="58" y2="156" stroke="#94A3B8" stroke-dasharray="3,2"/>
    <line x1="190" y1="39" x2="190" y2="156" stroke="#94A3B8" stroke-dasharray="3,2"/>
    <line x1="329" y1="39" x2="329" y2="156" stroke="#94A3B8" stroke-dasharray="3,2"/>
    <line x1="470" y1="39" x2="470" y2="156" stroke="#94A3B8" stroke-dasharray="3,2"/>
    <line x1="610" y1="39" x2="610" y2="156" stroke="#94A3B8" stroke-dasharray="3,2"/>
    <line x1="58" y1="53" x2="188" y2="53" stroke="#0F172A" stroke-width="1.2"/><text x="123" y="50" text-anchor="middle" font-size="6.4">1. Mantener SOS (2 s) + Confirmar</text>
    <rect x="148" y="61" width="504" height="54" rx="4" fill="none" stroke="#0B4F9C" stroke-dasharray="3,2"/>
    <text x="154" y="71" font-size="6.2" font-weight="700" fill="#0B4F9C">[alt: Con conexión de datos]</text>
    <line x1="190" y1="84" x2="327" y2="84" stroke="#0B4F9C" stroke-width="1.2"/><text x="259" y="80" text-anchor="middle" font-size="6.2">2. POST /alertas (JWT, lat, lng, busId)</text>
    <line x1="329" y1="96" x2="468" y2="96" stroke="#0B4F9C" stroke-width="1.2"/><text x="399" y="92" text-anchor="middle" font-size="6.2">3. Validar RN-04 y guardar cifrada</text>
    <line x1="329" y1="109" x2="608" y2="109" stroke="#15803D" stroke-width="1.2"/><text x="468" y="105" text-anchor="middle" font-size="6.2">4. Push + enlace GPS en vivo (&lt; 10 s)</text>
    <rect x="148" y="121" width="504" height="28" rx="4" fill="#FFF7ED" stroke="#F26522" stroke-dasharray="3,2"/>
    <text x="154" y="131" font-size="6.2" font-weight="700" fill="#C2410C">[else: Sin conexión móvil — RNF-10]</text>
    <line x1="190" y1="142" x2="608" y2="142" stroke="#F26522" stroke-width="1.2"/><text x="399" y="138" text-anchor="middle" font-size="6.2">5. Enviar SMS local con coordenadas + busId (Premium) y encolar sync</text>
  </svg>
  <div class="fig-cap" style="margin-bottom:4px;">Figura 7. Diagrama de Secuencia del Botón de Pánico (<code>uml/03_secuencia_boton_panico.puml</code>).</div>

  <h3 class="mini" style="margin-top:4px;">Revisión Crítica de la IA (qué hizo mal y cómo lo corrigió el equipo)</h3>
  <table class="dt compact">
    <thead><tr><th>Diagrama</th><th>Error cometido por el borrador inicial de la IA</th><th>Corrección aplicada por el equipo</th></tr></thead>
    <tbody>
      <tr><td>Casos de Uso</td><td>Omitió al actor <em>Usuario Premium</em>, al <em>Administrador</em> y la separación de pánico básico vs SMS.</td><td>Se modeló herencia <code>Pasajero &lt;|-- Premium</code>, <code>&lt;&lt;extend&gt;&gt;</code> para SMS y casos CU-09..11 de administración.</td></tr>
      <tr><td>Actividades</td><td>Asumió cobertura en todo Quito e ignoró alertas comunitarias y la eliminación de datos GPS.</td><td>Se agregó validación de corredor piloto, aviso de alertas activas y paso explícito de anonimización (RNF-04).</td></tr>
      <tr><td>Secuencia</td><td>Enviaba alerta directa al ECU 911 (fuera de alcance) y sin confirmación contra falsas alarmas ni fallback offline.</td><td>Se cambió destino a Contacto de Confianza (RN-04), se añadió confirmación de 2 s y bloque <code>alt/else</code> para SMS (RNF-10).</td></tr>
    </tbody>
  </table>

  <h3 class="mini">Prototipo de Interfaz (6 Pantallas coherentes con el Backlog — interactivo en <code>prototipo/index.html</code>)</h3>
  <div class="proto-grid">
    <div class="mock"><div class="mock-hd"><span>1. Inicio / Buscador</span><span>BETA</span></div><div class="mock-bd"><div class="mock-box"><strong>Origen:</strong> Parque Inglés (GPS)</div><div class="mock-box"><strong>Destino:</strong> La Marín</div><div class="mock-btn">Buscar rutas y costo →</div><div class="mock-box" style="margin-top:4px;background:#FFF7ED;">⚠ Retraso Av. 10 de Agosto</div></div></div>
    <div class="mock"><div class="mock-hd"><span>2. Rutas y Tarifas</span><span>A/B/C/D</span></div><div class="mock-bd"><div class="mock-box" style="border-left:3px solid #15803D;"><strong>Opción 1 · $0,40</strong><br>29 min · 1 transbordo · Segura</div><div class="mock-box"><strong>Opción 2 · $0,40</strong><br>41 min · Directa · Bus lleno</div><div class="mock-box"><strong>Opción 3 · $0,40</strong><br>38 min · Trolebús</div></div></div>
    <div class="mock"><div class="mock-hd"><span>3. Mapa y Viaje</span><span>GPS</span></div><div class="mock-bd"><div class="mock-box" style="height:46px;background:#DCE8F5;text-align:center;line-height:36px;color:#0B4F9C;font-weight:700;">[Mapa Parque Inglés → La Marín]</div><div class="mock-box"><strong>Bus #U-418</strong> · Llega 08:44<br>Compartir | <span style="color:#DC2626;">Pánico</span></div></div></div>
    <div class="mock"><div class="mock-hd" style="background:#B91C1C;"><span>4. Botón de Pánico</span><span>SOS</span></div><div class="mock-bd" style="text-align:center;"><div style="width:46px;height:46px;border-radius:50%;background:#DC2626;color:#fff;margin:3px auto;line-height:46px;font-weight:800;">SOS</div><div class="mock-box">María C. (Push) · Carlos P. (SMS)</div></div></div>
    <div class="mock"><div class="mock-hd"><span>5. Pago QR Simulado</span><span>MVP</span></div><div class="mock-bd" style="text-align:center;"><div class="mock-box"><strong>[QR #QTO-2026-8841]</strong><br>Tarifa: $0,40 · Saldo: $12,40</div><div class="mock-btn">Simular validación en bus</div></div></div>
    <div class="mock"><div class="mock-hd"><span>6. Comunidad</span><span>RN-03</span></div><div class="mock-bd"><div class="mock-box"><strong>Reportar:</strong> Puertas abiertas<br>Unidad #U-418</div><div class="mock-btn" style="background:#0B4F9C;">Enviar a moderación</div><div class="mock-box" style="margin-top:4px;">Metro Quito: Normal (5 min)</div></div></div>
  </div>
</div>

<!-- ==================== SECCIÓN 3 (GUÍA SECCIÓN 4) ==================== -->
<div class="pb">
  <h1 class="sec" style="margin:0 0 4px;padding:6px 10px;">3. Análisis Económico, Viabilidad y Financiamiento</h1>
  <p style="font-size:7.6pt;color:#64748B;margin-bottom:3px;"><em>Corresponde a la Sección 4 de la Guía. Cifras 100% reconciliadas con el archivo editable <code>05_Plan_Financiero_EnKeBuzBasBosVe.xlsx</code>.</em></p>

  <h2 class="sub" style="margin:4px 0 3px;">3.1 Modelo de Negocio, Mercado (TAM/SAM/SOM) y Modelo Económico</h2>
  <p style="font-size:8pt;margin-bottom:3px;"><strong>Separación de fondos (clave regulatoria):</strong> El usuario recarga saldo para sus pasajes; ese dinero es de <strong>terceros</strong> y debe conciliarse/liquidarse hacia operadoras o la Cuenta Ciudad (no es ingreso de la app). Ejemplo: si 3.000 usuarios recargan $20/mes ($60.000 transitan por la app), nuestro ingreso es únicamente la comisión.</p>
  <table class="dt compact" style="margin:3px 0 4px;">
    <thead><tr><th style="width:16%">Nivel Mercado</th><th style="width:84%">Dimensión en Quito y respaldo estadístico (datos observados)</th></tr></thead>
    <tbody>
      <tr><td><strong>TAM</strong> (Total)</td><td>Alrededor de <strong>2.000.000 pasajeros/día</strong> en Quito (51% de viajes totales; 73% motorizados) y &gt;1.000.000 cuentas en el sistema integrado. [Ecuador Verifica, 2023]</td></tr>
      <tr><td><strong>SAM</strong> (Servible)</td><td>~<strong>1.500.000 pasajeros/día</strong> en ~270 rutas de buses convencionales + ~<strong>530.000/día</strong> en sistemas municipales (Trolebús/Ecovía 370.000/día; Metro 209.000+/día laboral, 44% llega en bus). [Quito Informa; Metro de Quito, 2026]</td></tr>
      <tr><td><strong>SOM</strong> (Alcanzable)</td><td>Usuarios del corredor piloto <strong>Parque Inglés – La Marín</strong>; primer segmento en estudiantes y mujeres (59% mujeres, 45% entre 18–29 años, 40,5% usa el sistema varias veces al día). [Metro de Quito, 2026]</td></tr>
    </tbody>
  </table>

  <div style="display:grid;grid-template-columns:1.15fr 1fr;gap:8px;font-size:0.95em;">
    <div>
      <h3 class="mini" style="margin:3px 0 2px;">Fuentes de Ingreso — Modelo B elegido (Supuestos)</h3>
      <table class="dt compact">
        <thead><tr><th>Fuente</th><th>Cálculo por usuario activo / mes</th><th class="num">USD/mes</th></tr></thead>
        <tbody>
          <tr><td>Comisión recarga</td><td>$17,60 × (2,0% − 0,5% prov.) = 1,5% neto</td><td class="num">$0,264</td></tr>
          <tr><td>Plan Premium ($1,99)</td><td>8% conv. × $1,99 × (1 − 5% prov.)</td><td class="num">$0,151</td></tr>
          <tr><td>Alianzas locales</td><td>Negocios / universidades cerca de paradas</td><td class="num">$0,100</td></tr>
          <tr class="tot"><td colspan="2">ARPU neto combinado (Ingreso / usuario / mes)</td><td class="num">$0,5152</td></tr>
        </tbody>
      </table>
      <p style="font-size:7.6pt;"><strong>Precio, margen bruto y markup (Plan Premium $1,99):</strong> Fijado por valor percibido en seguridad (sujeto a encuesta). Costo variable directo (pasarela 5%) = <strong>$0,10</strong>; margen contribución = <strong>$1,89</strong>; <strong>margen bruto = 95,0%</strong>; <strong>markup = 1.900%</strong> sobre CV.</p>
    </div>
    <div>
      <h3 class="mini">Plan Gratuito vs Plan Premium ($1,99/mes)</h3>
      <table class="dt compact">
        <thead><tr><th>Función</th><th>Gratis</th><th>Premium</th></tr></thead>
        <tbody>
          <tr><td>Rutas con transbordos y costo</td><td>Sí</td><td>Sí</td></tr>
          <tr><td>Reportes de comunidad</td><td>Sí</td><td>Sí</td></tr>
          <tr><td>Botón de pánico básico (1 contacto)</td><td>Sí</td><td>Sí</td></tr>
          <tr><td>Pánico avanzado + respaldo SMS</td><td>No</td><td><strong>Sí</strong></td></tr>
          <tr><td>Viaje compartido en vivo</td><td>No</td><td><strong>Sí</strong></td></tr>
          <tr><td>Alertas de rutas con incidentes</td><td>No</td><td><strong>Sí</strong></td></tr>
          <tr><td>Rutas favoritas</td><td>Hasta 3</td><td>Ilimitadas</td></tr>
        </tbody>
      </table>
    </div>
  </div>

  <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
    <div>
      <h3 class="mini">Inversión Inicial Consolidada (CAPEX + Preop. + Reserva)</h3>
      <table class="dt compact">
        <thead><tr><th>Rubro (consolidado)</th><th class="num">USD</th><th class="num">%</th><th>Tratamiento</th></tr></thead>
        <tbody>
          <tr><td>MVP a producción (incl. equipos)</td><td class="num">$5.000</td><td class="num">20%</td><td>CAPEX / Preop.</td></tr>
          <tr><td>Legal, marca, SENADI y LOPDP</td><td class="num">$2.500</td><td class="num">10%</td><td>Preoperativo</td></tr>
          <tr><td>Reserva operativa (capital trab.)</td><td class="num">$17.500</td><td class="num">70%</td><td>Capital trabajo</td></tr>
          <tr class="tot"><td>TOTAL INVERSIÓN (20% equity)</td><td class="num">$25.000</td><td class="num">100%</td><td>Pre-money $100k</td></tr>
        </tbody>
      </table>
      <p style="font-size:7pt;color:#475569;"><em>Nota de reconciliación: el borrador inicial distribuía los $25.000 en 5 rubros (equipos $2.700, legal $1.200, MVP $4.500, publicidad $2.000, reserva $14.600). Adicionalmente se valoran 360 h de desarrollo académico ($2.160) como aporte en especie.</em></p>
    </div>
    <div>
      <h3 class="mini">Costos Fijos Mensuales Exactos (OPEX)</h3>
      <table class="dt compact">
        <thead><tr><th>Rubro mensual</th><th class="num">USD/mes</th><th class="num">USD/año</th></tr></thead>
        <tbody>
          <tr><td>Nube / VPS + PostgreSQL</td><td class="num">$60</td><td class="num">$720</td></tr>
          <tr><td>Contador / SRI</td><td class="num">$100</td><td class="num">$1.200</td></tr>
          <tr><td>Herramientas / SaaS</td><td class="num">$50</td><td class="num">$600</td></tr>
          <tr><td>SMS respaldo y API mapas</td><td class="num">$80</td><td class="num">$960</td></tr>
          <tr><td>Dominio y certificados</td><td class="num">$5</td><td class="num">$60</td></tr>
          <tr><td>Sueldos base fundadores</td><td class="num">$800</td><td class="num">$9.600</td></tr>
          <tr class="tot"><td>TOTAL OPEX FIJO (exacto)</td><td class="num">$1.095</td><td class="num">$13.140</td></tr>
        </tbody>
      </table>
      <p style="font-size:7pt;color:#475569;"><em>El borrador previo redondeaba a $1.100/mes ($13.200/año). Aquí y en el Excel 05 se usa la suma exacta ($1.095/mes). Variable: 0,5% recargas / 5% premium.</em></p>
    </div>
  </div>

  <h3 class="mini">Proyección de Flujo Operativo Simplificado a 5 Años — Escenario Base (sin churn ni CAC anual · inversión inicial $25.000)</h3>
  <table class="dt compact">
    <thead><tr><th>Concepto (USD)</th><th class="num">Año 0</th><th class="num">Año 1</th><th class="num">Año 2</th><th class="num">Año 3</th><th class="num">Año 4</th><th class="num">Año 5</th></tr></thead>
    <tbody>
      <tr><td>Usuarios activos</td><td class="num">0</td><td class="num">1.800</td><td class="num">3.000</td><td class="num">4.000</td><td class="num">4.800</td><td class="num">5.500</td></tr>
      <tr><td>Ingreso comisiones netas</td><td class="num">$0</td>${scBas.rows.map(r => `<td class="num">${fmtUSD(r.rCom)}</td>`).join('')}</tr>
      <tr><td>Ingreso Plan Premium</td><td class="num">$0</td>${scBas.rows.map(r => `<td class="num">${fmtUSD(r.rPrem)}</td>`).join('')}</tr>
      <tr><td>Ingreso alianzas locales</td><td class="num">$0</td>${scBas.rows.map(r => `<td class="num">${fmtUSD(r.rAli)}</td>`).join('')}</tr>
      <tr><td><strong>Total ingreso neto</strong></td><td class="num">$0</td>${scBas.rows.map(r => `<td class="num"><strong>${fmtUSD(r.rev)}</strong></td>`).join('')}</tr>
      <tr><td>Costo fijo anual ($1.095 × 12)</td><td class="num">$0</td>${scBas.rows.map(() => `<td class="num">−$13.140</td>`).join('')}</tr>
      <tr class="tot"><td>Flujo operativo simplificado</td><td class="num">−$25.000</td>${scBas.rows.map(r => `<td class="num">${fmtUSD(r.net)}</td>`).join('')}</tr>
      <tr><td>Flujo descontado (tasa 25%)</td><td class="num">−$25.000</td>${scBas.rows.map(r => `<td class="num">${fmtUSD(r.disc)}</td>`).join('')}</tr>
      <tr><td>Flujo acumulado (desde −$25.000)</td><td class="num">−$25.000</td>${scBas.rows.map(r => `<td class="num">${fmtUSD(r.cumS)}</td>`).join('')}</tr>
    </tbody>
  </table>
  ${buildCashFlowSvg()}
  <div class="fig-cap">Figura 8. Flujo operativo simplificado anual (Año 1 a Año 5) en los tres escenarios (Excel 05). <em>Aviso: no incluye churn ni CAC anual hasta medir resultados reales en piloto.</em></div>

  <h2 class="sub pb">3.2 Indicadores de Viabilidad, Unit Economics, Sensibilidad y las 4 Viabilidades</h2>
  <table class="dt compact">
    <thead><tr><th style="width:22%">Indicador</th><th style="width:30%">Fórmula aplicada</th><th style="width:20%">Resultado (Base)</th><th style="width:28%">Interpretación</th></tr></thead>
    <tbody>
      <tr><td><strong>Punto de equilibrio</strong></td><td><code>OPEX fijo ÷ ARPU neto</code> = $1.095 ÷ $0,5152</td><td><strong>2.126 usuarios</strong> (real: 2.125,22)</td><td>Solo con comisión se requerirían 4.148 usuarios.</td></tr>
      <tr><td><strong>VAN simplificado (25%)</strong></td><td><code>Σ FCₜ/(1,25)ᵗ − $25.000</code> (sin churn/CAC)</td><td><strong>${fmtUSD(scBas.npv)}</strong> (Opt: +${fmtUSD(scOpt.npv)})</td><td>Pesimista: ${fmtUSD(scPes.npv)}. Base requiere mayor ARPU.</td></tr>
      <tr><td><strong>TIR simplificada</strong></td><td>Tasa que hace VAN = 0 (Año 0 = −$25.000)</td><td><strong>${fmtPct2(scBas.irr)}</strong> (Opt: ${fmtPct2(scOpt.irr)})</td><td>Pesimista: No aplicable. Base bajo 25%.</td></tr>
      <tr><td><strong>Payback simple / desc.</strong></td><td>Año acumulado ≥ 0 (desde −$25.000)</td><td><strong>${scBas.pbS} / ${scBas.pbD}</strong></td><td>En Optimista: ${scOpt.pbS} simple / ${scOpt.pbD} desc.</td></tr>
      <tr><td><strong>ROI (5 años)</strong></td><td><code>(Σ FC₁..₅ − $25.000) ÷ $25.000</code></td><td><strong>${fmtPct(scBas.roi)}</strong> (Opt: ${fmtPct(scOpt.roi)})</td><td>Pesimista: ${fmtPct(scPes.roi)} (no recupera).</td></tr>
      <tr><td><strong>CAC / LTV / Churn</strong></td><td>CAC supuesto $2 · Churn: <em>NO OBSERVADO</em></td><td><strong>Payback CAC 3,88 m · Pendiente churn</strong></td><td><code>LTV</code> y <code>LTV/CAC</code> se activan al medir churn piloto.</td></tr>
      <tr><td><strong>Runway sin ingresos</strong></td><td><code>Reserva ÷ OPEX fijo</code> = $17.500 ÷ $1.095</td><td><strong>15,98 meses</strong> (≈ 16,0 meses)</td><td>Inversión inicial total consolidada: <strong>$25.000</strong>.</td></tr>
    </tbody>
  </table>

  <h3 class="mini">Referencia de Auditoría: Comparación con Origen Publicado (hoja <code>Origen_Publicado</code>)</h3>
  <table class="dt compact">
    <thead><tr><th>Escenario</th><th class="num">VAN publicado</th><th>TIR publicada</th><th>Payback publicado</th><th class="num">ROI publicado</th><th>Observación de auditoría</th></tr></thead>
    <tbody>
      <tr><td><strong>Pesimista</strong></td><td class="num neg">−$30.662</td><td>No existe</td><td>No recupera</td><td class="num">−6,04</td><td>No replicable sin flujos completos</td></tr>
      <tr><td><strong>Base</strong></td><td class="num neg">−$12.081</td><td>−6,8%</td><td>No recupera</td><td class="num">−0,65</td><td>No replicable sin flujos completos</td></tr>
      <tr><td><strong>Optimista</strong></td><td class="num pos">+$9.068</td><td>42,6%</td><td>3,2 años</td><td class="num">5,88</td><td>No replicable sin flujos completos</td></tr>
    </tbody>
  </table>

  <div style="display:grid;grid-template-columns:1.15fr 1fr;gap:10px;">
    <div>
      <h3 class="mini">Sensibilidad Univariable del Caso Base Simp. (VAN: ${fmtUSD(scBas.npv)})</h3>
      <table class="dt compact">
        <thead><tr><th>Variable</th><th>Bajo</th><th class="num">VAN bajo</th><th>Base</th><th>Alto</th><th class="num">VAN alto</th></tr></thead>
        <tbody>
          ${sens.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td><td class="num">${r[2]}</td><td>${r[3]}</td><td>${r[4]}</td><td class="num">${r[5]}</td></tr>`).join('')}
        </tbody>
      </table>
    </div>
    <div>
      <h3 class="mini">Combinaciones Rentables (Mismos usuarios Base)</h3>
      <table class="dt compact">
        <thead><tr><th>% Prem.</th><th>Precio</th><th>Alianzas</th><th class="num">VAN 25%</th><th>TIR</th><th>PB desc.</th></tr></thead>
        <tbody>${combos}</tbody>
      </table>
    </div>
  </div>

  <h3 class="mini">Evaluación Integral de las 4 Viabilidades</h3>
  <table class="dt compact">
    <thead><tr><th style="width:16%">Dimensión</th><th style="width:66%">Evidencia concreta</th><th style="width:18%">Conclusión</th></tr></thead>
    <tbody>
      <tr><td><strong>Técnica</strong></td><td>Motor tarifario operativo con 8/8 pruebas TDD verdes, 4 diagramas PlantUML, arquitectura cloud con tecnologías libres (React/Node/PostGIS/OSM) y prototipo interactivo de 6 pantallas.</td><td><span class="badge b-ok">VIABLE</span></td></tr>
      <tr><td><strong>Comercial</strong></td><td>Mercado masivo comprobado (2M viajes/día DMQ; 59% mujeres, 45% jóvenes 18–29 años). Diferenciador claro en seguridad y simulación tarifaria frente a apps genéricas.</td><td><span class="badge b-ok">VIABLE (validar)</span></td></tr>
      <tr><td><strong>Operativa</strong></td><td>Equipo de 3 personas con roles definidos, proceso Scrumban+XP, cumplimiento LOPDP y mitigación de dependencias (corredor piloto y QR simulado sin custodia bancaria).</td><td><span class="badge b-ok">VIABLE</span></td></tr>
      <tr><td><strong>Financiera</strong></td><td>Reserva de $17.500 da 15,98 meses de runway sin ingresos. En el modelo operativo simplificado (sin churn ni CAC), Base da VAN <strong>${fmtUSD(scBas.npv)}</strong> y Optimista <strong>+${fmtUSD(scOpt.npv)}</strong>. Se requiere medir churn en piloto y elevar adopción Premium o alianzas.</td><td><span class="badge b-media">CONDICIONADA</span></td></tr>
    </tbody>
  </table>

  <h2 class="sub">3.3 Fondos y Financiamiento Verificados (Diciembre 2026)</h2>
  <p>Por el tamaño del proyecto ($25.000) y la etapa académica/piloto, <strong>no corresponde buscar capital de riesgo</strong> (como 500 Global LatAm, que pide visión regional y tickets de $300k). Se eligen <strong>dos fuentes principales verificadas en sitios oficiales</strong>, complementadas con autofinanciamiento para el piloto:</p>
  <table class="dt compact">
    <thead><tr><th style="width:18%">Fuente (verificada)</th><th style="width:15%">Monto / Uso</th><th style="width:27%">Requisitos ya cumplidos</th><th style="width:24%">Qué nos falta</th><th style="width:16%">Cronograma</th></tr></thead>
    <tbody>
      <tr>
        <td><strong>1. FonQuito · ConQuito</strong><br>(Capital semilla)<br><span style="font-size:6.5pt;color:#0B4F9C;">conquito.org.ec</span><br><em>Edición 2026 cerrada en abril; preparar 2027.</em></td>
        <td><strong>$25.000</strong> (rango $25k–$40k).<br>Uso: $5k prod., $2,5k legal/LOPDP, $17,5k reserva operativa.</td>
        <td>• Equipo mínimo de 3 personas domiciliadas en DMQ.<br>• Sector estratégico: Servicios Tecnológicos Digitales.<br>• Prototipo funcional y plan financiero listo.</td>
        <td>• Registro Nacional de Emprendimiento (RNE).<br>• Ventas reales comprobables / piloto facturando.<br>• Video pitch de 1 min y certificados al día (SRI, Patente, IESS).</td>
        <td>Ene–Feb 2027: Piloto + RNE.<br>Mar 2027: Video pitch y carpeta.<br>Abr 2027: Postular apertura.</td>
      </tr>
      <tr>
        <td><strong>2. Crédito Joven Productivo · BanEcuador</strong><br><span style="font-size:6.5pt;color:#0B4F9C;">banecuador.fin.ec</span><br><em>Vigente a dic. 2026 (tasa 15%, 6 m gracia).</em></td>
        <td><strong>$7.500–$10.000</strong> (plazo hasta 3 años).<br>Uso: puesta en marcha, legal y marketing piloto.</td>
        <td>• Plan de negocio y flujo de caja demostrando capacidad.<br>• Prototipo validable y estructura de costos clara.</td>
        <td>• Edad 22–29 años y título de tercer nivel registrado en SENESCYT.<br>• RUC o RIMPE activo.<br>• Garante personal (&gt;$3.000) y planilla básica.</td>
        <td>Tras graduación / registro SENESCYT: abrir RIMPE, presentar solicitud y formato plan en agencia.</td>
      </tr>
      <tr>
        <td><strong>Complemento: Autofinanciamiento</strong></td>
        <td>Aportes mínimos / preventas piloto ($145/mes infra).</td>
        <td>• Disponible inmediatamente; mantiene 100% de control.</td>
        <td>• Conseguir 2–3 negocios o universidad aliada para piloto.</td>
        <td>Inmediato (2027 Q1).</td>
      </tr>
    </tbody>
  </table>
  <p style="font-size:7.6pt;color:#475569;"><em>Nota: también se investigó el programa de incentivos <strong>CONAFIPS</strong> para jóvenes de 18–29 años (<code>finanzaspopulares.gob.ec</code>), que opera como banca de segundo piso a través de cooperativas socias; es una alternativa útil si algún integrante aún no tiene título SENESCYT registrado.</em></p>
</div>

<!-- ==================== CONCLUSIONES, REFERENCIAS Y ANEXOS ==================== -->
<div class="pb">
  <h1 class="sec" style="margin-top:0;">4. Conclusiones y Próximos Pasos</h1>
  <ol>
    <li><strong>Pertinencia real en Quito:</strong> Con 110 de 262 rutas obsoletas/duplicadas, 15% de barrios sin servicio, alta percepción de inseguridad y el alza del pasaje a $0,40 en enero 2027, <em>EnKeBuzBasBosVe</em> responde a una necesidad cotidiana documentada con fuentes oficiales y de prensa.</li>
    <li><strong>Rigor metodológico e ingenieril:</strong> El enfoque híbrido Scrumban + XP permitió estructurar 18 historias de usuario, simular métricas reales (velocidad 20,5 SP, costo Sprint 2 $360), demostrar TDD con pruebas unitarias reales (8/8 verdes), auditar los diagramas PlantUML generados por IA y construir un prototipo clicable de 6 pantallas.</li>
    <li><strong>Lectura financiera honesta:</strong> El Modelo B reduce el punto de equilibrio de 4.148 a <strong>2.126 usuarios activos</strong> y ofrece 15,98 meses de runway con la reserva de $17.500. Con el modelo operativo simplificado (churn aún <em>no observado</em>; LTV y LTV/CAC pendientes de piloto), el escenario Optimista proyecta <strong>VAN +${fmtUSD(scOpt.npv)} (TIR ${fmtPct2(scOpt.irr)})</strong> y el Base <strong>VAN ${fmtUSD(scBas.npv)} (TIR ${fmtPct2(scBas.irr)})</strong>, exigiendo validar retención real, conversión al Plan Premium (12%–15%) o mejores alianzas ($0,15–$0,20) para cruzar a VAN positivo.</li>
    <li><strong>Próximos pasos (Hoja de ruta 2027):</strong> (a) ampliar la encuesta piloto del Anexo A (n=26, marzo de 2026) a 100 usuarios del corredor Parque Inglés–La Marín para validar conversión real; (b) concretar 2 cartas de intención de comercios/universidades aliadas; (c) tramitar RNE y validar piloto real sin custodia de fondos; (d) postular a <strong>FonQuito 2027</strong> y evaluar <strong>Crédito Joven Productivo</strong> tras el registro SENESCYT.</li>
  </ol>

  <h1 class="sec" style="margin:6px 0 4px;padding:5px 10px;font-size:11pt;">5. Referencias Bibliográficas (APA 7.ª edición)</h1>
  <ul style="font-size:7.2pt;line-height:1.28;margin:2px 0 4px;">
    <li>BanEcuador B.P. (2026). <em>Crédito Joven Productivo: montos, tasas y requisitos</em>. https://www.banecuador.fin.ec</li>
    <li>ConQuito — Corporación de Promoción Económica. (2026). <em>FonQuito · Capital semilla Quito Dinámico: bases y requisitos</em>. https://www.conquito.org.ec</li>
    <li>CONAFIPS. (2026). <em>Programa de incentivos financieros para jóvenes emprendedores (18 a 29 años)</em>. https://www.finanzaspopulares.gob.ec</li>
    <li>Ecuador Verifica. (2023, 3 de febrero). <em>Mayoría de la población que vive en Quito usa transporte público</em>. https://ecuadorverifica.org/2023/02/03/mayoria-de-la-poblacion-que-vive-en-quito-usa-transporte-publico/</li>
    <li>El Diario. (2025, mayo). <em>Sistema de buses urbanos en Quito cambiará recorridos y forma de cobro</em>. eldiario.ec</li>
    <li>El Diario. (2026, abril). <em>Sanciones al transporte público en Quito, datos de la AMT</em>. eldiario.ec</li>
    <li>El Diario. (2026, junio). <em>El acoso en buses exige sanciones ya</em>. eldiario.ec</li>
    <li>Empresa Pública Metropolitana Metro de Quito. (2026, 24 de abril). <em>El Metro de Quito supera los 138 millones de viajes</em>. Boletín mensual «Metro en cifras». https://metrodequito.gob.ec/boletin-marzo-2026/</li>
    <li>Expreso. (2026, septiembre). <em>Alza del pasaje en Quito trae nuevos controles y tecnología para las operadoras de buses</em>. expreso.ec</li>
    <li>Primicias. (2025–2026). <em>Cooperativas de buses más multadas, siniestros AMT y cobertura este-oeste en Quito</em>. primicias.ec</li>
    <li>Quito Informa. (2026, 24 de enero). <em>370 mil personas usan el transporte público municipal todos los días</em>. https://quitoinforma.quito.gob.ec/2026/01/24/370-mil-personas-usan-el-transporte-publico-municipal-todos-los-dias/</li>
    <li>Asamblea Nacional del Ecuador. (2021). <em>Ley Orgánica de Protección de Datos Personales (LOPDP)</em>. Registro Oficial Suplemento 459.</li>
  </ul>

    <h1 class="sec" style="margin:6px 0 4px;padding:5px 10px;font-size:11pt;">Anexo A. Encuesta a Usuarios (Instrumento + Resultados Piloto, n=26)</h1>
  <p style="font-size:7.6pt;margin-bottom:4px;"><strong>Instrumento aplicado:</strong> formulario Google Forms difundido en marzo de 2026 (muestra piloto por conveniencia, n=26; 24 respuestas completas al bloque de uso). <strong>Evidencia:</strong> hoja de respuestas <em>"EnKeBuzBasBosVe — Encuesta sobre transporte público en Quito (respuestas).xlsx"</em> (archivo de respaldo del equipo; datos personales anonimizados en este informe).</p>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:7.0pt;line-height:1.25;">
    <div>
      <p style="margin:0 0 3px;"><strong>Instrumento (preguntas clave):</strong></p>
      <ol style="margin:0;padding-left:14px;">
        <li>Frecuencia de uso del transporte público en Quito.</li>
        <li>Medios usados (bus, Metro, Trolebús, Ecovía).</li>
        <li>Cómo decide qué bus tomar.</li>
        <li>Dificultad para saber qué combinación tomar (1–5).</li>
        <li>Transbordos por viaje / gasto mensual en pasajes.</li>
        <li>Problemas vividos (robo, acoso, retrasos, etc.).</li>
        <li>Funciones más útiles (máx. 3).</li>
        <li>Forma de pago preferida.</li>
        <li>Disposición a pagar un plan premium de seguridad (mensual).</li>
        <li>Qué le haría usar la app / qué no debería faltar (abierta).</li>
        <li>Edad, ocupación y zona (opcional, anonimizado).</li>
      </ol>
      <p style="margin:4px 0 2px;"><strong>Hallazgos clave (n=26):</strong></p>
      <ul style="margin:0;padding-left:14px;">
        <li><strong>Uso:</strong> 65,4% usa todos los días; 15,4% varias veces/semana (81% uso frecuente).</li>
        <li><strong>Perfil:</strong> 65% entre 18–34 años; 65% zona Norte (corredor piloto relevante).</li>
        <li><strong>Dolor:</strong> 58% reporta dificultad media-alta (3–5/5) para planificar combinaciones.</li>
        <li><strong>Inseguridad/servicio:</strong> conducción imprudente/puertas abiertas (15), buses llenos (15), retrasos (13), robo (10), acoso (5).</li>
        <li><strong>Pago:</strong> Tarjeta Cuenta Ciudad 38%, efectivo 38%, QR celular 15% (n=24).</li>
      </ul>
    </div>
    <div>
      <table class="dt compact" style="margin:0;font-size:6.7pt;">
        <thead><tr><th>Variable</th><th>Resultado principal (n=26)</th></tr></thead>
        <tbody>
          <tr><td>Frecuencia de uso</td><td>Diario 17 (65%); varias veces/sem. 4 (15%); ocasional 3; casi nunca 2.</td></tr>
          <tr><td>Gasto mensual</td><td>$10–$20: 9; &gt;$40: 5; $20–$30: 4; $30–$40: 3; &lt;$10: 3; NR: 2.</td></tr>
          <tr><td>Cómo decide la ruta</td><td>Ya conoce rutas 20; Google Maps 11; pregunta 5; app Quito Nos Mueve 4.</td></tr>
          <tr><td>Funciones más pedidas</td><td>Rutas con transbordos 12; pagar desde celular 11; alertas paros/cambios 11; compartir viaje en vivo 9; botón de pánico 8.</td></tr>
          <tr><td>Disposición a pagar (premium)</td><td>Solo gratis 12 (50%); hasta $0,99: 5; hasta $1,99: 5; hasta $2,99: 1; &gt;$3: 1. <strong>50% pagaría algo; 29% pagaría ≥$1,99.</strong></td></tr>
          <tr><td>Conclusión para el MVP</td><td>Valida demanda de rutas con transbordos, alertas y seguridad. La conversión real debe validarse con un piloto (el modelo financiero usa 8%, conservador frente al 29%–50% declarado).</td></tr>
        </tbody>
      </table>
    </div>
  </div>

<h1 class="sec" style="margin:6px 0 4px;padding:5px 10px;font-size:11pt;">Anexo B. Resumen de Formatos A1 a A4 (Editables adjuntos en <code>docs/</code>)</h1>
  <table class="dt compact">
    <thead><tr><th>Formato</th><th>Contenido incluido en el archivo <code>.docx</code> editable</th><th>Estado</th></tr></thead>
    <tbody>
      <tr><td><strong>A1 · Ficha y Roles</strong></td><td>Datos del proyecto, corredor piloto, asignación de roles (Calixto, Diego, Emilio), canales y enlaces.</td><td>Completo (pendiente de firma)</td></tr>
      <tr><td><strong>A2 · Bitácora y Actas</strong></td><td>Bitácora Sem. 1–16 + actas de Sprint Planning, Daily (día 5), Review y Retrospectiva del Sprint 2.</td><td>Completo (pendiente de firma)</td></tr>
      <tr><td><strong>A3 · Registro Uso de IA</strong></td><td>Declaración honesta de uso de IA (UML, TDD, verificación financiera, fondos, maquetación) y correcciones del equipo.</td><td>Completo (pendiente de firma)</td></tr>
      <tr><td><strong>A4 · Cierre y Firmas</strong></td><td>Lista de verificación de los 7 ítems de la guía, inventario de archivos entregables y firmas de responsabilidad.</td><td>Completo (pendiente de firma)</td></tr>
    </tbody>
  </table>

  <h1 class="sec" style="margin:6px 0 4px;padding:5px 10px;font-size:11pt;">Anexo C. Matriz de Trazabilidad Integral (Problema → RF → HU → Prueba)</h1>
  <table class="dt compact">
    <thead><tr><th>Problema identificado</th><th>RF / RNF asociados</th><th>Historias de Usuario</th><th>Casos de Uso / Verificación</th></tr></thead>
    <tbody>
      <tr><td>Rutas confusas y falta de información</td><td>RF-01 a RF-07, RNF-01, RNF-02</td><td>HU-01, HU-02, HU-05, HU-09, HU-12</td><td>CU-01 / Prototipo pantallas 1–3</td></tr>
      <tr><td>Costo incierto del viaje</td><td>RF-05, RF-08, RF-09, RN-01, RN-02</td><td>HU-06, HU-07, HU-17</td><td>CU-02 / <strong>TDD 8/8 pass</strong></td></tr>
      <tr><td>Inseguridad, acoso y violencia</td><td>RF-13 a RF-16, RNF-04, RNF-10</td><td>HU-03, HU-08, HU-11, HU-14</td><td>CU-03..05 / Secuencia SMS</td></tr>
      <tr><td>Falta de canales de reporte</td><td>RF-17 a RF-19, RF-21, RN-03</td><td>HU-04, HU-15, HU-16</td><td>CU-06, CU-10 / Pantalla 6</td></tr>
      <tr><td>Pago poco integrado</td><td>RF-10, RF-22</td><td>HU-13, HU-18 (Fase 2)</td><td>CU-08 / Pantalla 5 (simulado)</td></tr>
    </tbody>
  </table>

  <div class="sig-grid avoid">
    <div class="sig-box"><div class="sig-line"></div><strong>Calixto Carrera</strong><br>Product Owner / QA y Doc.</div>
    <div class="sig-box"><div class="sig-line"></div><strong>Diego Pilataxi</strong><br>Scrum Master / Backend y LOPDP</div>
    <div class="sig-box"><div class="sig-line"></div><strong>Emilio Sandoval</strong><br>Líder Técnico / Frontend, UX y DevOps</div>
  </div>
</div>

</body>
</html>`;

const outHtml = path.join(__dirname, 'report_render.html');
const outPdf = path.join(__dirname, '..', 'docs', 'Equipo_EnKeBuzBasBosVe_EntregaFinal.pdf');
fs.writeFileSync(outHtml, html, 'utf8');

const chromeCandidates = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
];
const browser = chromeCandidates.find((p) => fs.existsSync(p));
if (!browser) throw new Error('No Chrome/Edge found!');

execFileSync(browser, [
  '--headless=new',
  '--disable-gpu',
  '--no-sandbox',
  '--no-pdf-header-footer',
  `--print-to-pdf=${outPdf}`,
  'file:///' + outHtml.replace(/\\/g, '/'),
], { stdio: 'inherit' });

console.log('Generated PDF:', outPdf, 'Size:', fs.statSync(outPdf).size, 'bytes');
