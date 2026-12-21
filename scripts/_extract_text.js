const fs = require('fs');
const zlib = require('zlib');
const path = require('path');

function unzip(p) {
  const b = fs.readFileSync(p);
  let i = 0;
  const files = {};
  while (i < b.length - 4) {
    if (b.readUInt32LE(i) !== 0x04034b50) break;
    const method = b.readUInt16LE(i + 8);
    const compSize = b.readUInt32LE(i + 18);
    const nameLen = b.readUInt16LE(i + 26);
    const extra = b.readUInt16LE(i + 28);
    const name = b.slice(i + 30, i + 30 + nameLen).toString('utf8');
    const start = i + 30 + nameLen + extra;
    const comp = b.slice(start, start + compSize);
    const data = method === 8 ? zlib.inflateRawSync(comp) : comp;
    files[name] = data;
    i = start + compSize;
  }
  return files;
}

const dir = path.join(__dirname, '..', 'docs');
const docs = [
  'Formato_A1_Ficha_y_Roles.docx',
  'Formato_A2_Bitacora_y_Actas.docx',
  'Formato_A3_Registro_Uso_IA.docx',
  'Formato_A4_Cierre_y_Firmas.docx',
  'Equipo_EnQueBusVasVosVe_EntregaFinal.docx',
];

const out = [];
for (const d of docs) {
  const f = unzip(path.join(dir, d));
  const xml = (f['word/document.xml'] || Buffer.from('')).toString('utf8');
  const texts = [...xml.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((m) => m[1]);
  out.push('\n===== ' + d + ' =====\n' + texts.join('\n'));
}

function xlsxStrings(file) {
  const f = unzip(file);
  const shared = f['xl/sharedStrings.xml'];
  if (!shared) return;
  const xml = shared.toString('utf8');
  const texts = [...xml.matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((m) => m[1]);
  out.push('\n===== ' + path.basename(file) + ' =====\n' + texts.join('\n'));
}

fs.writeFileSync(path.join(__dirname, '_extracted.txt'), out.join('\n'), 'utf8');

xlsxStrings(path.join(dir, '05_Plan_Financiero_EnQueBusVasVosVe.xlsx'));
xlsxStrings(path.join(dir, '05_Plan_Financiero_EnKeBuzBasBosVe.xlsx'));
