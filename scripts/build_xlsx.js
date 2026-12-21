const path = require('path');
const { writeZip, xmlEsc } = require('./ooxml_zip');

// Style indices:
// 0: default
// 1: title (white on navy #0B4F9C, bold 13pt)
// 2: section header (navy #0B4F9C bold on #E8F0FA)
// 3: table header (white bold on #0B4F9C, wrapped, centered)
// 4: text left, thin border
// 5: bold text left, thin border, light gray fill
// 6: currency USD $#,##0.00, thin border
// 7: currency USD integer $#,##0, thin border
// 8: currency USD bold integer $#,##0, thin border, light gray fill
// 9: percent 0.0%, thin border
// 10: integer #,##0, thin border
// 11: decimal 0.00, thin border
// 12: orange accent header (white bold on #F26522)
// 13: highlight green currency bold (#E6F4EA bg, #137333 text)
// 14: highlight red currency bold (#FCE8E6 bg, #C5221F text)
// 15: currency USD bold 2dec (#F1F5F9 bg)
// 16: percent bold 0.0% (#F1F5F9 bg)
// 17: decimal bold 0.00 (#F1F5F9 bg)
// 18: integer bold #,##0 (#F1F5F9 bg)
// 19: note italic gray text
// 20: percent 0.00% bold (#F1F5F9 bg)
// 21: yellow input/warning highlight (#FEF3C7 bg, #92400E text)

function colLetter(idx) {
  let s = '';
  let n = idx + 1;
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function cellXml(r, c, spec) {
  const ref = `${colLetter(c)}${r + 1}`;
  if (spec === null || spec === undefined) return '';
  if (typeof spec === 'string' || typeof spec === 'number') {
    if (typeof spec === 'number') return `<c r="${ref}" s="4"><v>${spec}</v></c>`;
    return `<c r="${ref}" t="inlineStr" s="4"><is><t xml:space="preserve">${xmlEsc(spec)}</t></is></c>`;
  }
  const s = spec.s ?? 4;
  if (spec.blank) {
    return `<c r="${ref}" s="${s}"/>`;
  }
  if (spec.f !== undefined) {
    const valTag = spec.v !== undefined ? `<v>${xmlEsc(spec.v)}</v>` : '';
    const tAttr = typeof spec.v === 'string' ? ' t="str"' : '';
    return `<c r="${ref}" s="${s}"${tAttr}><f>${xmlEsc(spec.f)}</f>${valTag}</c>`;
  }
  if (typeof spec.v === 'number') {
    return `<c r="${ref}" s="${s}"><v>${spec.v}</v></c>`;
  }
  return `<c r="${ref}" t="inlineStr" s="${s}"><is><t xml:space="preserve">${xmlEsc(spec.v)}</t></is></c>`;
}

function buildSheetXml(rows, colWidths, merges = []) {
  const colsXml = colWidths
    .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
    .join('');

  const rowsXml = rows
    .map((row, r) => {
      if (!row || !row.cells || row.cells.length === 0) return '';
      const ht = row.height ? ` ht="${row.height}" customHeight="1"` : '';
      const cells = row.cells.map((spec, c) => cellXml(r, c, spec)).filter(Boolean).join('');
      return `<row r="${r + 1}"${ht}>${cells}</row>`;
    })
    .filter(Boolean)
    .join('');

  const mergesXml = merges.length
    ? `<mergeCells count="${merges.length}">${merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`
    : '';

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <cols>${colsXml}</cols>
  <sheetData>${rowsXml}</sheetData>
  ${mergesXml}
  <pageMargins left="0.5" right="0.5" top="0.5" bottom="0.5" header="0.2" footer="0.2"/>
</worksheet>`;
}

const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="6">
    <numFmt numFmtId="164" formatCode="$#,##0.00;-$#,##0.00;$0.00"/>
    <numFmt numFmtId="165" formatCode="$#,##0;-$#,##0;$0"/>
    <numFmt numFmtId="166" formatCode="0.0%"/>
    <numFmt numFmtId="167" formatCode="#,##0"/>
    <numFmt numFmtId="168" formatCode="0.00"/>
    <numFmt numFmtId="169" formatCode="0.00%"/>
  </numFmts>
  <fonts count="9">
    <font><sz val="10"/><name val="Calibri"/><color rgb="FF1F2937"/></font>
    <font><b/><sz val="13"/><name val="Calibri"/><color rgb="FFFFFFFF"/></font>
    <font><b/><sz val="10.5"/><name val="Calibri"/><color rgb="FF0B4F9C"/></font>
    <font><b/><sz val="10"/><name val="Calibri"/><color rgb="FFFFFFFF"/></font>
    <font><b/><sz val="10"/><name val="Calibri"/><color rgb="FF111827"/></font>
    <font><b/><sz val="10"/><name val="Calibri"/><color rgb="FF137333"/></font>
    <font><b/><sz val="10"/><name val="Calibri"/><color rgb="FFC5221F"/></font>
    <font><i/><sz val="9.5"/><name val="Calibri"/><color rgb="FF4B5563"/></font>
    <font><b/><sz val="10"/><name val="Calibri"/><color rgb="FF92400E"/></font>
  </fonts>
  <fills count="9">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0B4F9C"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE8F0FA"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF26522"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE6F4EA"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFCE8E6"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEF3C7"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="22">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" indent="1"/></xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="4" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="165" fontId="4" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="167" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="168" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="165" fontId="5" fillId="6" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="165" fontId="6" fillId="7" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="164" fontId="4" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="166" fontId="4" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="168" fontId="4" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="167" fontId="4" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="7" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="169" fontId="4" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="8" fillId="8" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
  </cellXfs>
</styleSheet>`;

function buildRow(cells, height) {
  return { cells, height };
}

// Exact parameters synchronized with the user-provided financial workbook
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
  nube: 60,
  contador: 100,
  herramientas: 50,
  smsMapas: 80,
  dominio: 5,
  sueldosBase: 800,
  costoHoraEquipo: 6.00,
};
const arpuCom = P.gastoMes * (P.comBruta - P.comProv); // 0.264
const arpuPrem = P.premPct * P.premPrecio * (1 - P.premProv); // 0.15124
const arpuTotal = arpuCom + arpuPrem + P.alianzas; // 0.51524
const cfMes = P.nube + P.contador + P.herramientas + P.smsMapas + P.dominio + P.sueldosBase; // 1095
const cfAnio = cfMes * 12; // 13140
const invTotal = P.invPreopProd + P.invPreopLegal + P.reserva; // 25000

// SHEET 1: Supuestos
const supRows = [
  buildRow([{ v: 'PLAN FINANCIERO — EnKeBuzBasBosVe · YAVIRAC 2026-2', s: 1 }, null, null, null, null], 30),
  buildRow([{ v: 'Integrantes: Calixto Saúl Carrera Vega · Diego Armando Pilataxi Sinche · Emilio Alejandro Sandoval Lema  |  Docente: MSc. Diego Yánez  |  Moneda: USD', s: 19 }], 18),
  buildRow([]),
  buildRow([{ v: 'Parámetro', s: 3 }, { v: 'Valor', s: 3 }, { v: 'Unidad', s: 3 }, { v: 'Origen / categoría', s: 3 }, { v: 'Fuente / Justificación', s: 3 }], 26),
  buildRow([{ v: 'Tarifa referencial Quito 2027', s: 4 }, { v: P.tarifa2027, s: 6 }, { v: 'USD/viaje', s: 4 }, { v: 'Dato observado', s: 4 }, { v: 'Expreso (sep. 2026) / Secretaría de Movilidad', s: 4 }]), // Row 5
  buildRow([{ v: 'Viajes laborables al mes', s: 4 }, { v: P.viajesMes, s: 10 }, { v: 'viajes/mes', s: 4 }, { v: 'Supuesto', s: 4 }, { v: '2 viajes diarios × 22 días laborables', s: 4 }]), // Row 6
  buildRow([{ v: 'Gasto mensual en transporte', s: 5 }, { f: 'B5*B6', v: P.gastoMes, s: 15 }, { v: 'USD/mes', s: 4 }, { v: 'Supuesto PDF económico', s: 4 }, { v: 'Tarifa × viajes laborables', s: 4 }]), // Row 7
  buildRow([{ v: 'Comisión bruta por recarga', s: 4 }, { v: P.comBruta, s: 9 }, { v: '% recarga', s: 4 }, { v: 'Supuesto PDF económico', s: 4 }, { v: 'Modelo B elegido por el equipo', s: 4 }]), // Row 8
  buildRow([{ v: 'Comisión pasarela de pago (recarga)', s: 4 }, { v: P.comProv, s: 9 }, { v: '% recarga', s: 4 }, { v: 'Supuesto PDF económico', s: 4 }, { v: 'Transferencia / débito directo negociado', s: 4 }]), // Row 9
  buildRow([{ v: 'Comisión neta por recarga', s: 5 }, { f: 'B8-B9', v: P.comBruta - P.comProv, s: 16 }, { v: '% recarga', s: 4 }, { v: 'Cálculo', s: 4 }, { v: 'Comisión bruta − costo proveedor', s: 4 }]), // Row 10
  buildRow([{ v: 'Adopción Plan Premium seguridad', s: 4 }, { v: P.premPct, s: 9 }, { v: '% usuarios', s: 4 }, { v: 'Supuesto PDF económico', s: 4 }, { v: 'Conversión freemium conservadora (validar en piloto)', s: 4 }]), // Row 11
  buildRow([{ v: 'Precio mensual Plan Premium', s: 4 }, { v: P.premPrecio, s: 6 }, { v: 'USD/mes', s: 4 }, { v: 'Supuesto PDF económico', s: 4 }, { v: 'Definido por el equipo ($1,99/mes)', s: 4 }]), // Row 12
  buildRow([{ v: 'Comisión pasarela (Plan Premium)', s: 4 }, { v: P.premProv, s: 9 }, { v: '% cobro', s: 4 }, { v: 'Supuesto PDF económico', s: 4 }, { v: 'Pasarela tarjeta / débito recurrente', s: 4 }]), // Row 13
  buildRow([{ v: 'Ingreso alianzas por usuario activo', s: 4 }, { v: P.alianzas, s: 6 }, { v: 'USD/mes', s: 4 }, { v: 'Supuesto PDF económico', s: 4 }, { v: 'Promociones de negocios / universidades cercanas', s: 4 }]), // Row 14
  buildRow([{ v: 'Costo de adquisición de cliente (CAC)', s: 4 }, { v: P.cac, s: 6 }, { v: 'USD/usuario', s: 4 }, { v: 'Supuesto de sensibilidad', s: 4 }, { v: 'Activación en paradas, campus y redes', s: 4 }]), // Row 15
  buildRow([{ v: 'Churn mensual (tasa de abandono)', s: 21 }, { blank: true, s: 21 }, { v: '% mensual', s: 21 }, { v: 'NO OBSERVADO — introducir resultado piloto', s: 21 }, { v: 'Dejar vacío hasta medir retención real en el piloto', s: 21 }]), // Row 16
  buildRow([{ v: 'Tasa de descuento', s: 4 }, { v: P.tasaDesc, s: 9 }, { v: '% anual', s: 4 }, { v: 'Supuesto evaluación previa', s: 4 }, { v: 'Tasa exigida para startups tecnológicas en etapa semilla', s: 4 }]), // Row 17
  buildRow([{ v: 'Costo por hora del equipo (desarrollo MVP)', s: 4 }, { v: P.costoHoraEquipo, s: 6 }, { v: 'USD/hora', s: 4 }, { v: 'Supuesto', s: 4 }, { v: 'Referencia junior Quito (~$960/160 h)', s: 4 }]), // Row 18
  buildRow([]),
  buildRow([{ v: 'INVERSIÓN INICIAL CONSOLIDADA (PRESUPUESTO)', s: 2 }, null, null, null, null], 22), // Row 20
  buildRow([{ v: 'Rubro de inversión consolidado', s: 3 }, { v: 'Monto USD', s: 3 }, { v: '% del total', s: 3 }, { v: 'Origen / categoría', s: 3 }, { v: 'Detalle', s: 3 }], 24), // Row 21
  buildRow([{ v: 'Inversión producción (incl. equipos)', s: 4 }, { v: P.invPreopProd, s: 7 }, { f: 'B22/$B$25', v: P.invPreopProd / invTotal, s: 9 }, { v: 'Presupuesto consolidado', s: 4 }, { v: 'Infraestructura inicial, equipos y puesta en marcha', s: 4 }]), // Row 22
  buildRow([{ v: 'Preoperativos legales, marca y LOPDP', s: 4 }, { v: P.invPreopLegal, s: 7 }, { f: 'B23/$B$25', v: P.invPreopLegal / invTotal, s: 9 }, { v: 'Presupuesto consolidado', s: 4 }, { v: 'Registro legal, SENADI y convenio financiero', s: 4 }]), // Row 23
  buildRow([{ v: 'Reserva operativa (capital de trabajo)', s: 4 }, { v: P.reserva, s: 7 }, { f: 'B24/$B$25', v: P.reserva / invTotal, s: 9 }, { v: 'Presupuesto consolidado', s: 4 }, { v: 'Cubre pérdidas iniciales (~16 meses de OPEX fijo)', s: 4 }]), // Row 24
  buildRow([{ v: 'TOTAL INVERSIÓN INICIAL', s: 5 }, { f: 'SUM(B22:B24)', v: invTotal, s: 8 }, { f: 'SUM(C22:C24)', v: 1, s: 16 }, { v: 'Flujo Año 0 (simplificado)', s: 5 }, { v: 'Evaluado íntegramente en Año 0 del modelo simplificado', s: 5 }]), // Row 25
  buildRow([]),
  buildRow([{ v: 'COSTOS FIJOS MENSUALES (OPEX OPERATIVO)', s: 2 }, null, null, null, null], 22), // Row 27
  buildRow([{ v: 'Rubro mensual', s: 3 }, { v: 'USD / mes', s: 3 }, { v: 'USD / año', s: 3 }, { v: 'Tipo', s: 3 }, { v: 'Proveedor / Referencia', s: 3 }], 24), // Row 28
  buildRow([{ v: 'Nube / hosting (VPS + PostgreSQL)', s: 4 }, { v: P.nube, s: 6 }, { f: 'B29*12', v: P.nube * 12, s: 7 }, { v: 'Fijo OPEX', s: 4 }, { v: 'DigitalOcean / Railway / VPS administrado', s: 4 }]), // Row 29
  buildRow([{ v: 'Contador y cumplimiento tributario', s: 4 }, { v: P.contador, s: 6 }, { f: 'B30*12', v: P.contador * 12, s: 7 }, { v: 'Fijo OPEX', s: 4 }, { v: 'Contabilidad mensual SRI / conciliación', s: 4 }]), // Row 30
  buildRow([{ v: 'Herramientas / SaaS', s: 4 }, { v: P.herramientas, s: 6 }, { f: 'B31*12', v: P.herramientas * 12, s: 7 }, { v: 'Fijo OPEX', s: 4 }, { v: 'Correo transaccional, monitoreo, diseño', s: 4 }]), // Row 31
  buildRow([{ v: 'SMS y API de mapas', s: 4 }, { v: P.smsMapas, s: 6 }, { f: 'B32*12', v: P.smsMapas * 12, s: 7 }, { v: 'Fijo OPEX', s: 4 }, { v: 'Twilio SMS respaldo + cuotas mapas', s: 4 }]), // Row 32
  buildRow([{ v: 'Dominio y certificados', s: 4 }, { v: P.dominio, s: 6 }, { f: 'B33*12', v: P.dominio * 12, s: 7 }, { v: 'Fijo OPEX', s: 4 }, { v: 'Dominio .ec/.com anual prorrateado (TLS gratis)', s: 4 }]), // Row 33
  buildRow([{ v: 'Sueldos base fundadores (post-lanzamiento)', s: 4 }, { v: P.sueldosBase, s: 6 }, { f: 'B34*12', v: P.sueldosBase * 12, s: 7 }, { v: 'Fijo OPEX', s: 4 }, { v: 'Dedicación operativa inicial del equipo', s: 4 }]), // Row 34
  buildRow([{ v: 'TOTAL COSTOS FIJOS (OPEX)', s: 5 }, { f: 'SUM(B29:B34)', v: cfMes, s: 15 }, { f: 'SUM(C29:C34)', v: cfAnio, s: 8 }, { v: 'Exacto', s: 5 }, { v: 'Suma de desglose; PDF económico ($1.095/mes)', s: 5 }]), // Row 35
  buildRow([]),
  buildRow([{ v: 'Nota: ingrese el churn mensual observado en B16 para activar el cálculo automático de LTV y LTV/CAC en la hoja Unit_Economics.', s: 19 }], 18), // Row 37
];

// SHEET 2: Equipo_y_Sprints
const eqRows = [
  buildRow([{ v: 'HORAS DEL EQUIPO, HORARIOS Y TABLERO TRELLO PÚBLICO', s: 1 }, null, null, null, null, null], 30),
  buildRow([]),
  buildRow([{ v: 'Integrante', s: 3 }, { v: 'Rol', s: 3 }, { v: 'Horario de trabajo', s: 3 }, { v: 'Tarifa USD/h', s: 3 }, { v: 'Valoración USD', s: 3 }, { v: '% dedicación', s: 3 }], 26),
  buildRow([{ v: 'Calixto Saúl Carrera Vega', s: 4 }, { v: 'Product Owner / QA y Documentación', s: 4 }, { v: '10:30 p. m. a 1:00 a. m. (2 h 30 min)', s: 4 }, { f: 'Supuestos!$B$18', v: 6, s: 6 }, { v: 720, s: 7 }, { v: 1 / 3, s: 9 }]),
  buildRow([{ v: 'Diego Armando Pilataxi Sinche', s: 4 }, { v: 'Scrum Master / Backend y Seguridad', s: 4 }, { v: '7:30 p. m. a 10:00 p. m. (2 h 30 min)', s: 4 }, { f: 'Supuestos!$B$18', v: 6, s: 6 }, { v: 720, s: 7 }, { v: 1 / 3, s: 9 }]),
  buildRow([{ v: 'Emilio Alejandro Sandoval Lema', s: 4 }, { v: 'Líder Técnico / Frontend, UX y DevOps', s: 4 }, { v: '8:00 p. m. a 10:00 p. m. (2 h)', s: 4 }, { f: 'Supuestos!$B$18', v: 6, s: 6 }, { v: 720, s: 7 }, { v: 1 / 3, s: 9 }]),
  buildRow([{ v: 'TOTAL EQUIPO (SEMESTRE 2026-2)', s: 5 }, { v: '3 integrantes (16 semanas)', s: 5 }, { v: '360 h totales aporte en especie', s: 4 }, { f: 'Supuestos!$B$18', v: 6, s: 15 }, { f: 'SUM(E4:E6)', v: 2160, s: 8 }, { f: 'SUM(F4:F6)', v: 1, s: 16 }]),
  buildRow([]),
  buildRow([{ v: 'DISTRIBUCIÓN POR FASE / SPRINT (VELOCIDAD Y COSTO)', s: 2 }, null, null, null, null, null], 22),
  buildRow([{ v: 'Fase / Sprint', s: 3 }, { v: 'Semanas', s: 3 }, { v: 'Story Points', s: 3 }, { v: 'Horas equipo', s: 3 }, { v: 'Costo USD', s: 3 }, { v: 'USD / Story Point', s: 3 }], 26),
  buildRow([{ v: 'Fase 0: Análisis y fundamentos', s: 4 }, { v: 'Sem. 1–4', s: 4 }, { v: 0, s: 10 }, { v: 60, s: 10 }, { f: 'D11*Supuestos!$B$18', v: 360, s: 7 }, { v: 'N/A', s: 4 }]),
  buildRow([{ v: 'Sprint 1: Base, Auth y Corredor Piloto', s: 4 }, { v: 'Sem. 5–6', s: 4 }, { v: 18, s: 10 }, { v: 60, s: 10 }, { f: 'D12*Supuestos!$B$18', v: 360, s: 7 }, { f: 'E12/C12', v: 20, s: 6 }]),
  buildRow([{ v: 'Sprint 2 (Simulado): Rutas, Tarifas y Pánico', s: 4 }, { v: 'Sem. 7–8', s: 4 }, { v: 21, s: 10 }, { v: 60, s: 10 }, { f: 'D13*Supuestos!$B$18', v: 360, s: 7 }, { f: 'E13/C13', v: 17.14, s: 6 }]),
  buildRow([{ v: 'Sprint 3: QR Simulado y Comunidad', s: 4 }, { v: 'Sem. 9–10', s: 4 }, { v: 23, s: 10 }, { v: 60, s: 10 }, { f: 'D14*Supuestos!$B$18', v: 360, s: 7 }, { f: 'E14/C14', v: 15.65, s: 6 }]),
  buildRow([{ v: 'Sprint 4: Admin, Pruebas y Validación', s: 4 }, { v: 'Sem. 11–12', s: 4 }, { v: 20, s: 10 }, { v: 60, s: 10 }, { f: 'D15*Supuestos!$B$18', v: 360, s: 7 }, { f: 'E15/C15', v: 18, s: 6 }]),
  buildRow([{ v: 'Cierre: Financiero, UML, Docs y Entrega', s: 4 }, { v: 'Sem. 13–16', s: 4 }, { v: 0, s: 10 }, { v: 60, s: 10 }, { f: 'D16*Supuestos!$B$18', v: 360, s: 7 }, { v: 'N/A', s: 4 }]),
  buildRow([{ v: 'TOTAL / PROMEDIO VELOCIDAD', s: 5 }, { v: '16 semanas', s: 5 }, { f: 'SUM(C11:C16)', v: 82, s: 18 }, { f: 'SUM(D11:D16)', v: 360, s: 18 }, { f: 'SUM(E11:E16)', v: 2160, s: 8 }, { f: 'AVERAGE(C12:C15)', v: 20.5, s: 17 }]),
  buildRow([]),
  buildRow([{ v: 'TABLERO KANBAN REAL EN TRELLO (PÚBLICO: https://trello.com/b/Brd8OIJO)', s: 2 }, null, null, null, null, null], 22),
  buildRow([{ v: 'Lista / Columna', s: 3 }, { v: 'Tarjeta', s: 3 }, { v: 'Responsables', s: 3 }, { v: 'N.°', s: 3 }, { v: 'Estado', s: 3 }, { v: 'Nota', s: 3 }], 24),
  buildRow([{ v: 'Lista de tareas', s: 4 }, { v: 'transbordo PR', s: 4 }, { v: 'Calixto', s: 4 }, { v: 1, s: 10 }, { v: 'Por hacer', s: 4 }, { v: 'En Trello aparece como "trasbordo PR"', s: 4 }]),
  buildRow([{ v: 'Lista de tareas', s: 4 }, { v: 'análisis económico', s: 4 }, { v: 'Por asignar', s: 4 }, { v: 2, s: 10 }, { v: 'Por hacer', s: 4 }, { v: 'Asignar responsable', s: 4 }]),
  buildRow([{ v: 'En proceso', s: 4 }, { v: 'encuesta', s: 4 }, { v: 'Calixto, Diego, Emilio', s: 4 }, { v: 3, s: 10 }, { v: 'En curso', s: 4 }, { v: 'Piloto n=26; ampliar a 100', s: 4 }]),
  buildRow([{ v: 'En proceso', s: 4 }, { v: 'alertas de desvíos', s: 4 }, { v: 'Calixto', s: 4 }, { v: 4, s: 10 }, { v: 'En curso', s: 4 }, { v: 'En Trello sin tilde ("desvios")', s: 4 }]),
  buildRow([{ v: 'En proceso', s: 4 }, { v: 'QR simulador', s: 4 }, { v: 'Emilio', s: 4 }, { v: 5, s: 10 }, { v: 'En curso', s: 4 }, { v: 'Pantalla 5 prototipo', s: 4 }]),
  buildRow([{ v: 'Hecho', s: 4 }, { v: 'resumen del plan financiero', s: 4 }, { v: 'Calixto, Diego', s: 4 }, { v: 6, s: 10 }, { v: 'Completado', s: 4 }, { v: 'Reconciliado con este libro', s: 4 }]),
  buildRow([{ v: 'Hecho', s: 4 }, { v: 'investigación del proyecto', s: 4 }, { v: 'Calixto, Diego, Emilio', s: 4 }, { v: 7, s: 10 }, { v: 'Completado', s: 4 }, { v: 'Etiqueta verde; completar descripción', s: 4 }]),
  buildRow([{ v: 'Hecho', s: 4 }, { v: 'botón de pánico', s: 4 }, { v: 'Diego', s: 4 }, { v: 8, s: 10 }, { v: 'Completado', s: 4 }, { v: 'Secuencia UML + pantalla 4', s: 4 }]),
  buildRow([{ v: 'Hecho', s: 4 }, { v: 'respaldo de SMS', s: 4 }, { v: 'Emilio', s: 4 }, { v: 9, s: 10 }, { v: 'Completado', s: 4 }, { v: 'Adaptador simulado (RNF-10)', s: 4 }]),
];

// SHEET 3: Unit_Economics (matches Modelo unitario verbatim)
const ueRows = [
  buildRow([{ v: 'MODELO UNITARIO, MARGEN, MARKUP Y PUNTO DE EQUILIBRIO (MODELO B)', s: 1 }, null, null, null], 30),
  buildRow([]),
  buildRow([{ v: 'Indicador unitario', s: 3 }, { v: 'Fórmula / Supuesto', s: 3 }, { v: 'USD / mes', s: 3 }, { v: '% del ARPU', s: 3 }], 26),
  buildRow([{ v: 'Comisión neta por recargas', s: 4 }, { v: 'Gasto ($17,60) × (2,0% − 0,5%)', s: 4 }, { f: 'Supuestos!B7*Supuestos!B10', v: arpuCom, s: 6 }, { f: 'C4/$C$7', v: arpuCom / arpuTotal, s: 9 }]),
  buildRow([{ v: 'Plan Premium neto por usuario ($1,99)', s: 4 }, { v: '8% × $1,99 × (1 − 5%)', s: 4 }, { f: 'Supuestos!B11*Supuestos!B12*(1-Supuestos!B13)', v: arpuPrem, s: 6 }, { f: 'C5/$C$7', v: arpuPrem / arpuTotal, s: 9 }]),
  buildRow([{ v: 'Alianzas locales (comercios / universidades)', s: 4 }, { v: 'Ingreso fijo estimado por usuario', s: 4 }, { f: 'Supuestos!B14', v: P.alianzas, s: 6 }, { f: 'C6/$C$7', v: P.alianzas / arpuTotal, s: 9 }]),
  buildRow([{ v: 'ARPU NETO MENSUAL', s: 5 }, { v: 'Suma de las 3 fuentes netas', s: 5 }, { f: 'SUM(C4:C6)', v: arpuTotal, s: 15 }, { f: 'SUM(D4:D6)', v: 1, s: 16 }]),
  buildRow([]),
  buildRow([{ v: 'ANÁLISIS DE PRECIO, MARGEN BRUTO Y MARKUP (PLAN PREMIUM $1,99)', s: 2 }, null, null, null], 22),
  buildRow([{ v: 'Concepto', s: 3 }, { v: 'Fórmula', s: 3 }, { v: 'Valor', s: 3 }, { v: 'Interpretación', s: 3 }], 24),
  buildRow([{ v: 'Precio venta Plan Premium (por usuario)', s: 4 }, { v: 'Supuestos!B12', s: 4 }, { f: 'Supuestos!B12', v: P.premPrecio, s: 6 }, { v: 'Fijado por valor percibido', s: 4 }]),
  buildRow([{ v: 'Costo variable directo (pasarela 5%)', s: 4 }, { v: 'Precio × 5%', s: 4 }, { f: 'C11*Supuestos!B13', v: P.premPrecio * P.premProv, s: 6 }, { v: 'Comisión proveedor de cobro', s: 4 }]),
  buildRow([{ v: 'Margen de contribución unitario', s: 4 }, { v: 'Precio − costo variable', s: 4 }, { f: 'C11-C12', v: P.premPrecio * (1 - P.premProv), s: 6 }, { v: 'Ingreso neto por suscriptor', s: 4 }]),
  buildRow([{ v: 'Margen bruto (%)', s: 5 }, { v: '(Precio − CV) ÷ Precio', s: 5 }, { f: 'C13/C11', v: 1 - P.premProv, s: 16 }, { v: '95,0% antes de costos fijos', s: 5 }]),
  buildRow([{ v: 'Markup sobre costo variable (%)', s: 5 }, { v: '(Precio − CV) ÷ CV', s: 5 }, { f: 'C13/C12', v: (1 - P.premProv) / P.premProv, s: 16 }, { v: 'Alto por naturaleza SaaS digital', s: 5 }]),
  buildRow([]),
  buildRow([{ v: 'INDICADORES DE EQUILIBRIO, CAC, LTV Y RUNWAY', s: 2 }, null, null, null], 22),
  buildRow([{ v: 'Indicador', s: 3 }, { v: 'Fórmula', s: 3 }, { v: 'Valor', s: 3 }, { v: 'Interpretación', s: 3 }], 24),
  buildRow([{ v: 'Usuarios equilibrio (real)', s: 4 }, { v: 'Costos fijos ÷ ARPU neto', s: 4 }, { f: 'Supuestos!B35/C7', v: cfMes / arpuTotal, s: 11 }, { v: 'Valor exacto antes de redondear', s: 4 }]),
  buildRow([{ v: 'Usuarios equilibrio (entero)', s: 5 }, { v: 'ROUNDUP(real, 0)', s: 4 }, { f: 'ROUNDUP(C19,0)', v: Math.ceil(cfMes / arpuTotal), s: 18 }, { v: 'Con $1.095/mes exactos', s: 4 }]),
  buildRow([{ v: 'Solo con comisión de recarga (usuarios)', s: 4 }, { v: 'Costos fijos ÷ $0,264', s: 4 }, { f: 'Supuestos!B35/C4', v: cfMes / arpuCom, s: 10 }, { v: 'Modelo B reduce PE a casi la mitad', s: 4 }]),
  buildRow([{ v: 'CAC supuesto (USD)', s: 4 }, { v: 'Supuestos!B15', s: 4 }, { f: 'Supuestos!B15', v: P.cac, s: 6 }, { v: 'Supuesto de sensibilidad (validar en piloto)', s: 4 }]),
  buildRow([{ v: 'Payback del CAC (meses)', s: 4 }, { v: 'CAC ÷ ARPU neto', s: 4 }, { f: 'IF(C7>0,C22/C7,"")', v: P.cac / arpuTotal, s: 11 }, { v: '3,88 meses con ARPU actual', s: 4 }]),
  buildRow([{ v: 'LTV estimado (USD)', s: 21 }, { v: 'ARPU ÷ Churn (si > 0)', s: 4 }, { f: 'IF(AND(ISNUMBER(Supuestos!B16),Supuestos!B16>0),C7/Supuestos!B16,"Pendiente churn")', v: 'Pendiente churn', s: 21 }, { v: 'Se calcula al ingresar churn piloto en Supuestos!B16', s: 4 }]),
  buildRow([{ v: 'Relación LTV / CAC', s: 21 }, { v: 'LTV ÷ CAC', s: 4 }, { f: 'IF(ISNUMBER(C24),C24/C22,"Pendiente churn")', v: 'Pendiente churn', s: 21 }, { v: 'No se afirma hasta medir churn real', s: 4 }]),
  buildRow([{ v: 'Runway sin ingresos (meses)', s: 5 }, { v: 'Reserva ÷ OPEX fijo mensual', s: 4 }, { f: 'Supuestos!B24/Supuestos!B35', v: P.reserva / cfMes, s: 17 }, { v: '≈ 16,0 meses de operación sin ingresos', s: 4 }]),
  buildRow([{ v: 'Inversión inicial total (USD)', s: 5 }, { v: 'Producción + Legal + Reserva', s: 4 }, { f: 'SUM(Supuestos!B22:B24)', v: invTotal, s: 8 }, { v: 'Usada en el modelo operativo simplificado', s: 4 }]),
];

// Helper: Simplified operating cash flow model matching user's attached workbook verbatim
function buildScenarioSheet(title, usersArr) {
  // usersArr = [Y1, Y2, Y3, Y4, Y5]
  const u = usersArr;
  const cols = ['B', 'C', 'D', 'E', 'F']; // Año 1..5
  const revCom = u.map((x) => x * 12 * arpuCom);
  const revPrem = u.map((x) => x * 12 * arpuPrem);
  const revAli = u.map((x) => x * 12 * P.alianzas);
  const revTot = u.map((_, i) => revCom[i] + revPrem[i] + revAli[i]);
  const netCf = revTot.map((r) => r - cfAnio);
  const discCf = netCf.map((f, i) => f / Math.pow(1 + P.tasaDesc, i + 1));
  const cumCf = [];
  let cS = -invTotal;
  for (let i = 0; i < 5; i++) { cS += netCf[i]; cumCf.push(cS); }
  const npv = discCf.reduce((a, b) => a + b, 0) - invTotal;
  const hasPos = netCf.some((x) => x > 0);
  let irrVal = NaN;
  if (hasPos) {
    const cfs = [-invTotal, ...netCf];
    let lo = -0.95, hi = 5;
    for (let k = 0; k < 200; k++) {
      const m = (lo + hi) / 2;
      const v = cfs.reduce((a, c, i) => a + c / Math.pow(1 + m, i), 0);
      if (v > 0) lo = m; else hi = m;
    }
    irrVal = (lo + hi) / 2;
  }
  const roi = (netCf.reduce((a, b) => a + b, 0) - invTotal) / invTotal;
  let pbS = 'No recupera', pbD = 'No recupera', cD = -invTotal;
  cS = -invTotal;
  for (let i = 0; i < 5; i++) {
    const pS = cS; cS += netCf[i];
    if (pbS === 'No recupera' && cS >= 0) pbS = `${(i + (-pS) / netCf[i]).toFixed(2).replace('.', ',')} años`;
    const pD = cD; cD += discCf[i];
    if (pbD === 'No recupera' && cD >= 0) pbD = `${(i + (-pD) / discCf[i]).toFixed(2).replace('.', ',')} años`;
  }

  const rows = [
    buildRow([{ v: `FLUJO OPERATIVO SIMPLIFICADO — ESCENARIO ${title.toUpperCase()} (USD)`, s: 1 }, null, null, null, null, null], 30),
    buildRow([{ v: 'Modelo unitario sin churn ni CAC anual · Inversión inicial evaluada = $25.000 · Tasa de descuento = 25,0%', s: 19 }], 18),
    buildRow([]),
    buildRow([
      { v: 'Concepto', s: 3 },
      { v: 'Año 1', s: 3 },
      { v: 'Año 2', s: 3 },
      { v: 'Año 3', s: 3 },
      { v: 'Año 4', s: 3 },
      { v: 'Año 5', s: 3 },
    ], 26),
    buildRow([{ v: 'Usuarios activos', s: 4 }, ...u.map((x) => ({ v: x, s: 10 }))]), // Row 5
    buildRow([{ v: 'Ingreso comisiones netas', s: 4 }, ...cols.map((col, i) => ({ f: `${col}5*12*Unit_Economics!$C$4`, v: revCom[i], s: 7 }))]), // Row 6
    buildRow([{ v: 'Ingreso Plan Premium', s: 4 }, ...cols.map((col, i) => ({ f: `${col}5*12*Unit_Economics!$C$5`, v: revPrem[i], s: 7 }))]), // Row 7
    buildRow([{ v: 'Ingreso alianzas locales', s: 4 }, ...cols.map((col, i) => ({ f: `${col}5*12*Unit_Economics!$C$6`, v: revAli[i], s: 7 }))]), // Row 8
    buildRow([{ v: 'Total ingreso neto', s: 5 }, ...cols.map((col, i) => ({ f: `SUM(${col}6:${col}8)`, v: revTot[i], s: 8 }))]), // Row 9
    buildRow([{ v: 'Costo fijo anual (OPEX)', s: 4 }, ...cols.map(() => ({ f: `Supuestos!$B$35*12`, v: cfAnio, s: 7 }))]), // Row 10
    buildRow([{ v: 'Flujo operativo simplificado', s: 5 }, ...cols.map((col, i) => ({ f: `${col}9-${col}10`, v: netCf[i], s: 8 }))]), // Row 11
    buildRow([{ v: 'Flujo descontado (25%)', s: 4 }, ...cols.map((col, i) => ({ f: `${col}11/(1+Supuestos!$B$17)^${i + 1}`, v: discCf[i], s: 7 }))]), // Row 12
    buildRow([{ v: 'Flujo acumulado (desde −$25.000)', s: 4 }, ...cols.map((col, i) => ({ f: `SUM($B11:${col}11)-Unit_Economics!$C$27`, v: cumCf[i], s: 7 }))]), // Row 13
    buildRow([]),
    buildRow([{ v: 'VAN operativo simplificado', s: 5 }, { f: 'SUM(B12:F12)-Unit_Economics!C27', v: npv, s: npv >= 0 ? 13 : 14 }, { v: npv >= 0 ? 'Crea valor en el modelo simplificado' : 'Negativo en el modelo simplificado', s: 4 }]), // Row 15
    buildRow([{ v: 'TIR simplificada', s: 5 }, hasPos ? { f: 'IFERROR(IRR(A19:F19),"No aplicable")', v: irrVal, s: 20 } : { f: 'IFERROR(IRR(A19:F19),"No aplicable")', v: 'No aplicable', s: 5 }, { v: 'Comparar con tasa de descuento 25,0%', s: 4 }]), // Row 16
    buildRow([{ v: 'ROI simplificado (5 años)', s: 5 }, { f: '(SUM(B11:F11)-Unit_Economics!C27)/Unit_Economics!C27', v: roi, s: 16 }, { v: `Payback simple: ${pbS} | desc.: ${pbD}`, s: 4 }]), // Row 17
    buildRow([{ v: 'Flujos para TIR (Año 0 a Año 5)', s: 4 }]), // Row 18
    buildRow([
      { f: '-Unit_Economics!C27', v: -invTotal, s: 7 },
      ...cols.map((col, i) => ({ f: `${col}11`, v: netCf[i], s: 7 })),
    ]), // Row 19
    buildRow([]),
    buildRow([{ v: 'Aviso: modelo operativo simplificado (no reproduce los VAN publicados sin flujos originales, churn observado ni CAC anual).', s: 21 }, null, null, null, null, null], 24), // Row 21
  ];

  return { rows, npv, irrVal, roi, pbS, pbD, netCf, revTot, discCf };
}

const pes = buildScenarioSheet('Pesimista', [600, 1000, 1500, 1800, 2000]);
const bas = buildScenarioSheet('Base', [1800, 3000, 4000, 4800, 5500]);
const opt = buildScenarioSheet('Optimista', [3000, 5500, 8000, 10000, 11500]);

// SHEET 7: Origen_Publicado (verbatim from user's attached workbook)
const origRows = [
  buildRow([{ v: 'REFERENCIA: RESULTADOS PUBLICADOS PREVIAMENTE (NO REPLICABLES)', s: 1 }, null, null, null, null, null], 30),
  buildRow([{ v: 'Valores reportados en el borrador previo sin desglose completo de flujos, churn ni CAC anual.', s: 19 }], 18),
  buildRow([]),
  buildRow([{ v: 'Escenario', s: 3 }, { v: 'VAN publicado', s: 3 }, { v: 'TIR publicada', s: 3 }, { v: 'Payback publicado', s: 3 }, { v: 'ROI publicado', s: 3 }, { v: 'Nota de auditoría', s: 3 }], 26),
  buildRow([{ v: 'Pesimista', s: 5 }, { v: -30662, s: 14 }, { v: 'No existe', s: 4 }, { v: 'No recupera', s: 4 }, { v: -6.04, s: 11 }, { v: 'No replicable sin flujos completos', s: 4 }]),
  buildRow([{ v: 'Base', s: 5 }, { v: -12081, s: 14 }, { v: -0.068, s: 9 }, { v: 'No recupera', s: 4 }, { v: -0.65, s: 11 }, { v: 'No replicable sin flujos completos', s: 4 }]),
  buildRow([{ v: 'Optimista', s: 5 }, { v: 9068, s: 13 }, { v: 0.426, s: 9 }, { v: '3,2 años', s: 4 }, { v: 5.88, s: 11 }, { v: 'No replicable sin flujos completos', s: 4 }]),
];

// Sensitivity helper under simplified model
function evalBaseSimp(overrides = {}) {
  const cn = overrides.comNeta ?? (P.comBruta - P.comProv);
  const pp = overrides.premPct ?? P.premPct;
  const pr = overrides.premPrecio ?? P.premPrecio;
  const al = overrides.alianzas ?? P.alianzas;
  const uf = overrides.uFactor ?? 1;
  const u = [1800, 3000, 4000, 4800, 5500].map((x) => x * uf);
  const arpu = P.gastoMes * cn + pp * pr * (1 - P.premProv) + al;
  const f = u.map((x) => x * 12 * arpu - cfAnio);
  const disc = f.map((v, i) => v / Math.pow(1 + P.tasaDesc, i + 1));
  const npv = disc.reduce((a, b) => a + b, 0) - invTotal;
  const cfs = [-invTotal, ...f];
  let lo = -0.95, hi = 5;
  for (let k = 0; k < 200; k++) {
    const m = (lo + hi) / 2;
    if (cfs.reduce((a, c, i) => a + c / Math.pow(1 + m, i), 0) > 0) lo = m; else hi = m;
  }
  const irr = (lo + hi) / 2;
  let pbD = 'No recupera', cD = -invTotal;
  for (let i = 0; i < 5; i++) {
    const pD = cD; cD += disc[i];
    if (pbD === 'No recupera' && cD >= 0) pbD = `${(i + (-pD) / disc[i]).toFixed(2).replace('.', ',')} años`;
  }
  return { npv, irr, pbD };
}

// SHEET 8: Sensibilidad_y_Resumen
const sumRows = [
  buildRow([{ v: 'RESUMEN FINANCIERO COMPARATIVO Y SENSIBILIDAD (MODELO SIMPLIFICADO)', s: 1 }, null, null, null, null, null], 30),
  buildRow([]),
  buildRow([{ v: 'Escenario', s: 3 }, { v: 'Usuarios Año 5', s: 3 }, { v: 'VAN simp. (25%)', s: 3 }, { v: 'TIR simp.', s: 3 }, { v: 'VAN orig. pub.', s: 3 }, { v: 'ROI simp.', s: 3 }], 26),
  buildRow([
    { v: 'Pesimista', s: 5 },
    { f: 'Flujo_Pesimista!F5', v: 2000, s: 10 },
    { f: 'Flujo_Pesimista!B15', v: pes.npv, s: 14 },
    { f: 'Flujo_Pesimista!B16', v: 'No aplicable', s: 4 },
    { f: 'Origen_Publicado!B5', v: -30662, s: 7 },
    { f: 'Flujo_Pesimista!B17', v: pes.roi, s: 9 },
  ]),
  buildRow([
    { v: 'Base', s: 5 },
    { f: 'Flujo_Base!F5', v: 5500, s: 10 },
    { f: 'Flujo_Base!B15', v: bas.npv, s: 14 },
    { f: 'Flujo_Base!B16', v: bas.irrVal, s: 20 },
    { f: 'Origen_Publicado!B6', v: -12081, s: 7 },
    { f: 'Flujo_Base!B17', v: bas.roi, s: 9 },
  ]),
  buildRow([
    { v: 'Optimista', s: 5 },
    { f: 'Flujo_Optimista!F5', v: 11500, s: 10 },
    { f: 'Flujo_Optimista!B15', v: opt.npv, s: 13 },
    { f: 'Flujo_Optimista!B16', v: opt.irrVal, s: 20 },
    { f: 'Origen_Publicado!B7', v: 9068, s: 7 },
    { f: 'Flujo_Optimista!B17', v: opt.roi, s: 9 },
  ]),
  buildRow([]),
  buildRow([{ v: 'SENSIBILIDAD UNIVARIABLE (CASO BASE SIMPLIFICADO · VAN BASE = −$3.601)', s: 2 }, null, null, null, null, null], 22),
  buildRow([{ v: 'Variable evaluada', s: 3 }, { v: 'Valor bajo', s: 3 }, { v: 'VAN bajo', s: 3 }, { v: 'Valor base', s: 3 }, { v: 'Valor alto', s: 3 }, { v: 'VAN alto', s: 3 }], 26),
  buildRow([{ v: 'Comisión neta por recarga', s: 4 }, { v: '1,0%', s: 4 }, { v: evalBaseSimp({ comNeta: 0.01 }).npv, s: 7 }, { v: '1,5%', s: 4 }, { v: '2,0%', s: 4 }, { v: evalBaseSimp({ comNeta: 0.02 }).npv, s: 7 }]),
  buildRow([{ v: 'Volumen de usuarios vs Base', s: 4 }, { v: '70%', s: 4 }, { v: evalBaseSimp({ uFactor: 0.7 }).npv, s: 7 }, { v: '100%', s: 4 }, { v: '150%', s: 4 }, { v: evalBaseSimp({ uFactor: 1.5 }).npv, s: 7 }]),
  buildRow([{ v: 'Adopción Plan Premium', s: 4 }, { v: '5%', s: 4 }, { v: evalBaseSimp({ premPct: 0.05 }).npv, s: 7 }, { v: '8%', s: 4 }, { v: '15%', s: 4 }, { v: evalBaseSimp({ premPct: 0.15 }).npv, s: 7 }]),
  buildRow([{ v: 'Precio Plan Premium', s: 4 }, { v: '$0,99', s: 4 }, { v: evalBaseSimp({ premPrecio: 0.99 }).npv, s: 7 }, { v: '$1,99', s: 4 }, { v: '$2,99', s: 4 }, { v: evalBaseSimp({ premPrecio: 2.99 }).npv, s: 7 }]),
  buildRow([{ v: 'Alianzas locales / usuario / mes', s: 4 }, { v: '$0,00', s: 4 }, { v: evalBaseSimp({ alianzas: 0 }).npv, s: 7 }, { v: '$0,10', s: 4 }, { v: '$0,20', s: 4 }, { v: evalBaseSimp({ alianzas: 0.20 }).npv, s: 7 }]),
  buildRow([]),
  buildRow([{ v: 'COMBINACIONES RENTABLES PARA EL CASO BASE (MISMA BASE DE USUARIOS)', s: 12 }, null, null, null, null, null], 22),
  buildRow([{ v: 'Adopción Premium', s: 3 }, { v: 'Precio Premium', s: 3 }, { v: 'Alianzas / mes', s: 3 }, { v: 'VAN (25%)', s: 3 }, { v: 'TIR', s: 3 }, { v: 'Payback desc.', s: 3 }], 24),
  ...[
    [0.12, 1.99, 0.15],
    [0.15, 1.99, 0.20],
    [0.12, 2.99, 0.10],
    [0.15, 2.99, 0.10],
    [0.12, 2.99, 0.20],
  ].map(([pp, pr, al]) => {
    const r = evalBaseSimp({ premPct: pp, premPrecio: pr, alianzas: al });
    return buildRow([
      { v: pp, s: 9 },
      { v: pr, s: 6 },
      { v: al, s: 6 },
      { v: r.npv, s: r.npv >= 0 ? 13 : 14 },
      { v: r.irr, s: 9 },
      { v: r.pbD, s: 4 },
    ]);
  }),
];

const sheets = [
  { name: 'Supuestos', xml: buildSheetXml(supRows, [40, 16, 15, 38, 46], ['A1:E1', 'A2:E2', 'A20:E20', 'A27:E27', 'A37:E37']) },
  { name: 'Equipo_y_Sprints', xml: buildSheetXml(eqRows, [38, 30, 34, 14, 15, 30], ['A1:F1', 'A9:F9', 'A19:F19']) },
  { name: 'Unit_Economics', xml: buildSheetXml(ueRows, [42, 34, 18, 46], ['A1:D1', 'A9:D9', 'A17:D17']) },
  { name: 'Flujo_Pesimista', xml: buildSheetXml(pes.rows, [38, 15, 15, 15, 15, 15], ['A1:F1', 'A2:F2', 'A21:F21']) },
  { name: 'Flujo_Base', xml: buildSheetXml(bas.rows, [38, 15, 15, 15, 15, 15], ['A1:F1', 'A2:F2', 'A21:F21']) },
  { name: 'Flujo_Optimista', xml: buildSheetXml(opt.rows, [38, 15, 15, 15, 15, 15], ['A1:F1', 'A2:F2', 'A21:F21']) },
  { name: 'Origen_Publicado', xml: buildSheetXml(origRows, [18, 16, 16, 18, 15, 36], ['A1:F1', 'A2:F2']) },
  { name: 'Sensibilidad_y_Resumen', xml: buildSheetXml(sumRows, [34, 16, 16, 16, 16, 18], ['A1:F1', 'A8:F8', 'A16:F16']) },
];

const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('\n  ')}
</Types>`;

const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    ${sheets.map((s, i) => `<sheet name="${xmlEsc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('\n    ')}
  </sheets>
  <calcPr fullCalcOnLoad="1"/>
</workbook>`;

const wbRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('\n  ')}
  <Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

const outPath = path.join(__dirname, '..', 'docs', '05_Plan_Financiero_EnKeBuzBasBosVe.xlsx');
writeZip(outPath, [
  { name: '[Content_Types].xml', data: contentTypesXml },
  { name: '_rels/.rels', data: rootRelsXml },
  { name: 'xl/workbook.xml', data: workbookXml },
  { name: 'xl/_rels/workbook.xml.rels', data: wbRelsXml },
  { name: 'xl/styles.xml', data: STYLES_XML },
  ...sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: s.xml })),
]);

console.log('Generated XLSX:', outPath);
console.log(JSON.stringify({
  arpuCom, arpuPrem, arpuTotal, cfMes, cfAnio, invTotal,
  peExact: cfMes / arpuTotal,
  peRoundUp: Math.ceil(cfMes / arpuTotal),
  cacPayback: P.cac / arpuTotal,
  runway: P.reserva / cfMes,
  pes: { npv: Math.round(pes.npv), roi: (pes.roi * 100).toFixed(1) },
  bas: { npv: Math.round(bas.npv), irr: (bas.irrVal * 100).toFixed(2), roi: (bas.roi * 100).toFixed(1), pbS: bas.pbS, pbD: bas.pbD },
  opt: { npv: Math.round(opt.npv), irr: (opt.irrVal * 100).toFixed(2), roi: (opt.roi * 100).toFixed(1), pbS: opt.pbS, pbD: opt.pbD },
}, null, 2));
