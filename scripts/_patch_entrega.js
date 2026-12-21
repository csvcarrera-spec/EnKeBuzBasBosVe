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
    files[name] = method === 8 ? zlib.inflateRawSync(comp) : comp;
    i = start + compSize;
  }
  return files;
}

const src = path.join(__dirname, '..', 'docs', 'Equipo_EnQueBusVasVosVe_EntregaFinal.docx');
const files = unzip(src);
const needles = [
  '¿En qué bus vas vos ve?',
  'En qué bus vas vos ve',
  'EnQueBusVasVosVe',
  'en-que-bus-vas-vos-ve',
  'consolidación documental',
  'cumplimiento normativo LOPDP',
  'motor tarifario) y despliegue',
];
for (const [name, data] of Object.entries(files)) {
  if (!name.endsWith('.xml')) continue;
  const xml = data.toString('utf8');
  const hits = needles.filter((n) => xml.includes(n));
  if (hits.length) console.log(name, hits.join(' | '));
}
