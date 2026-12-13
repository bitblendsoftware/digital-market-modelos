#!/usr/bin/env node
/*
 * Arma el JSON de un lote para el importador de la web (formato versión 2) a partir de las carpetas de `sets/`.
 *
 * Por cada set lee su `lote.json` (el origen y los textos de cada modelo) y busca solo los archivos de
 * `<modelo>/archivos/` y las imágenes de `<modelo>/imagenes/`, con su tamaño y su SHA-256. No hace falta escribir
 * `files`, `images`, `rawBase` ni `version`: los completa este script con el commit subido.
 *
 * Uso (desde la raíz del repo):
 *   node herramientas/armar-lote.mjs --revisar                 revisa todos los sets, sin escribir nada
 *   node herramientas/armar-lote.mjs --subir                   sube los cambios de sets/ y arma el lote con todos
 *   node herramientas/armar-lote.mjs --subir set-a set-b       solo esos sets
 *   Opciones: --titulo "Herramientas de taller"  --id herramientas-taller  --salida lotes
 *
 * Sale un archivo por cada 100 modelos en `lotes/` (no se sube al repo). Ese archivo es el que se elige en
 * Admin → Importar → "Mandar lote". Sin dependencias: solo Node 20 o más nuevo y git.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const REPO = 'bitblendsoftware/digital-market-modelos';
const SETS = 'sets';
const MAX_ITEMS = 100;
const MAX_BATCH_BYTES = 2 * 1024 * 1024;
const MAX_FILES = 20;
const MAX_FILE_BYTES = 100 * 1024 * 1024; // límite de GitHub (la web acepta hasta 500 MB)
const MAX_IMAGES = 10;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MODEL_EXT = ['.stl', '.3mf', '.obj', '.step', '.scad', '.zip'];
const IMAGE_EXT = ['.png', '.jpg', '.jpeg', '.webp'];
const LICENSES = ['public-domain', 'cc0', 'cc-by'];
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const HTTPS = /^https:\/\/\S+$/;

// ---------------------------------------------------------------------------------------------------------------
// Argumentos
// ---------------------------------------------------------------------------------------------------------------

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name) => {
  const at = args.indexOf(name);
  return at >= 0 ? args[at + 1] : undefined;
};
const WITH_VALUE = ['--titulo', '--id', '--salida'];
const named = args.filter((arg, at) => !arg.startsWith('-') && !WITH_VALUE.includes(args[at - 1]));

const onlyCheck = flag('--revisar');
const push = flag('--subir');
const outDir = option('--salida') ?? 'lotes';

if (flag('--ayuda') || flag('-h')) {
  console.log(readFileSync(new URL(import.meta.url), 'utf8').split('*/')[0]);
  process.exit(0);
}

const problems = [];
const problem = (where, text) => problems.push(`${where}: ${text}`);

// ---------------------------------------------------------------------------------------------------------------
// Ayudas
// ---------------------------------------------------------------------------------------------------------------

const git = (...gitArgs) => execFileSync('git', gitArgs, { encoding: 'utf8' }).trim();
const sha256 = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
const ext = (name) => {
  const dot = name.lastIndexOf('.');
  return dot < 0 ? '' : name.slice(dot).toLowerCase();
};
const listFiles = (dir) =>
  existsSync(dir)
    ? readdirSync(dir)
        .filter((name) => !name.startsWith('.') && statSync(join(dir, name)).isFile())
        .sort((a, b) => a.localeCompare(b, 'es', { numeric: true }))
    : [];
const isLfsPointer = (path) => {
  const size = statSync(path).size;
  if (size > 1024) return false;
  return readFileSync(path, 'utf8').startsWith('version https://git-lfs');
};
const textOk = (value, min, max) => typeof value === 'string' && value.trim().length >= min && value.trim().length <= max;

// ---------------------------------------------------------------------------------------------------------------
// Leer los sets
// ---------------------------------------------------------------------------------------------------------------

if (!existsSync(SETS)) {
  console.error('Correlo desde la raíz del repo digital-market-modelos (no encuentro la carpeta sets/).');
  process.exit(1);
}

const allSets = readdirSync(SETS).filter((name) => existsSync(join(SETS, name, 'lote.json')));
const chosen = named.length > 0 ? named : allSets;
for (const name of chosen) if (!allSets.includes(name)) problem(name, `no existe sets/${name}/lote.json`);

/** Lee un set y arma sus ítems (sin la base de descarga, que depende del commit). */
function readSet(name) {
  const dir = join(SETS, name);
  let lote;
  try {
    lote = JSON.parse(readFileSync(join(dir, 'lote.json'), 'utf8'));
  } catch (error) {
    problem(name, `lote.json no es un JSON válido (${error.message})`);
    return [];
  }
  const source = lote.source ?? {};
  if (!textOk(source.name, 1, 200)) problem(name, 'falta source.name (por ejemplo "Printables")');
  if (!textOk(source.author, 1, 300)) problem(name, 'falta source.author');
  if (!LICENSES.includes(source.licenseCode)) problem(name, `source.licenseCode tiene que ser ${LICENSES.join(', ')}`);
  if (source.notice !== undefined && !textOk(source.notice, 1, 2000)) problem(name, 'source.notice muy largo (máx. 2000)');
  if (!existsSync(join(dir, 'LICENCIA.txt'))) problem(name, 'falta LICENCIA.txt');
  if (!existsSync(join(dir, 'FUENTES.md'))) problem(name, 'falta FUENTES.md');
  if (!Array.isArray(lote.items) || lote.items.length === 0) {
    problem(name, 'lote.json no tiene items');
    return [];
  }

  return lote.items.map((entry, at) => {
    const where = `${name} › ${entry.id ?? `item ${at + 1}`}`;
    if (typeof entry.id !== 'string' || !SLUG.test(entry.id) || entry.id.length > 100)
      problem(where, 'id tiene que ser un slug (minúsculas, números y guiones)');
    if (!textOk(entry.originalTitle, 1, 300)) problem(where, 'falta originalTitle');
    if (typeof entry.sourceUrl !== 'string' || !HTTPS.test(entry.sourceUrl)) problem(where, 'sourceUrl tiene que ser https://…');
    if (!Array.isArray(entry.category) || entry.category.length < 1 || entry.category.length > 4 || !entry.category.every((slug) => SLUG.test(slug)))
      problem(where, 'category: de 1 a 4 slugs, de la categoría general a la más chica');
    if (entry.attributes !== undefined && (typeof entry.attributes !== 'object' || Array.isArray(entry.attributes)))
      problem(where, 'attributes tiene que ser un objeto');
    for (const locale of ['es', 'en']) {
      const texts = entry.texts?.[locale];
      if (!textOk(texts?.title, 5, 80)) problem(where, `texts.${locale}.title: de 5 a 80 caracteres`);
      if (!textOk(texts?.description, 20, 5000)) problem(where, `texts.${locale}.description: de 20 a 5000 caracteres`);
    }

    const modelDir = join(dir, entry.id ?? '', 'archivos');
    const imageDir = join(dir, entry.id ?? '', 'imagenes');
    const files = listFiles(modelDir).map((file) => {
      const full = join(modelDir, file);
      if (!MODEL_EXT.includes(ext(file))) problem(where, `${file}: tipo no permitido (${MODEL_EXT.join(' ')})`);
      if (statSync(full).size > MAX_FILE_BYTES) problem(where, `${file}: pesa más de 100 MB (partilo o comprimilo en zip)`);
      if (isLfsPointer(full)) problem(where, `${file}: está en Git LFS y la web no lo puede bajar`);
      return { path: relative(dir, full).split('\\').join('/'), name: file, bytes: statSync(full).size, sha256: sha256(full) };
    });
    if (files.length === 0) problem(where, `no hay archivos en ${relative('.', modelDir)}/`);
    if (files.length > MAX_FILES) problem(where, `tiene ${files.length} archivos (máx. ${MAX_FILES})`);
    const lower = files.map((file) => file.name.toLowerCase());
    if (new Set(lower).size !== lower.length) problem(where, 'hay dos archivos con el mismo nombre');

    const images = listFiles(imageDir).map((file) => {
      const full = join(imageDir, file);
      if (!IMAGE_EXT.includes(ext(file))) problem(where, `${file}: imagen no permitida (${IMAGE_EXT.join(' ')})`);
      if (statSync(full).size > MAX_IMAGE_BYTES) problem(where, `${file}: la imagen pesa más de 10 MB`);
      if (isLfsPointer(full)) problem(where, `${file}: está en Git LFS y la web no la puede bajar`);
      return { path: relative(dir, full).split('\\').join('/'), bytes: statSync(full).size, sha256: sha256(full) };
    });
    if (images.length > MAX_IMAGES) problem(where, `tiene ${images.length} imágenes (máx. ${MAX_IMAGES}); la primera por orden alfabético es la portada`);

    return {
      set: name,
      source,
      item: {
        id: entry.id,
        originalTitle: entry.originalTitle,
        sourceUrl: entry.sourceUrl,
        category: entry.category,
        attributes: entry.attributes ?? {},
        texts: { es: entry.texts?.es, en: entry.texts?.en },
        files,
        images,
      },
    };
  });
}

const entries = chosen.filter((name) => allSets.includes(name)).flatMap(readSet);

const seen = new Map();
for (const { set, item } of entries) {
  if (seen.has(item.id)) problem(`${set} › ${item.id}`, `el id ya se usa en el set ${seen.get(item.id)}`);
  seen.set(item.id, set);
}

if (problems.length > 0) {
  console.error(`Hay ${problems.length} problema(s); el lote no se armó:\n`);
  for (const text of problems) console.error(`  - ${text}`);
  process.exit(1);
}

const imagesTotal = entries.reduce((sum, { item }) => sum + item.images.length, 0);
console.log(`Revisado: ${chosen.length} set(s), ${entries.length} modelo(s), ${imagesTotal} imagen(es). Todo en orden.`);
if (onlyCheck) process.exit(0);

// ---------------------------------------------------------------------------------------------------------------
// Subir y tomar el commit
// ---------------------------------------------------------------------------------------------------------------

const paths = chosen.map((name) => join(SETS, name));
if (push) {
  git('add', '--', ...paths);
  const staged = git('diff', '--cached', '--name-only', '--', ...paths);
  if (staged) {
    git('commit', '-m', `Lotes: ${chosen.length === allSets.length ? 'todos los sets' : chosen.join(', ')}`, '--', ...paths);
    console.log('Cambios de sets/ guardados en un commit.');
  }
  try {
    execFileSync('git', ['push', '-u', 'origin', 'HEAD'], { stdio: 'inherit' });
  } catch {
    console.error('No se pudo subir a GitHub. Revisá la conexión y probá de nuevo; el lote no se armó.');
    process.exit(1);
  }
}

const dirty = git('status', '--porcelain', '--', ...paths);
if (dirty) {
  console.error('Hay cambios en sets/ sin subir. Corré el script con --subir para subirlos y armar el lote:\n');
  console.error(dirty);
  process.exit(1);
}
const commit = git('rev-parse', 'HEAD');
let pushed = false;
try {
  pushed = git('branch', '-r', '--contains', commit) !== '';
} catch {
  pushed = false;
}
if (!pushed) {
  console.error('El último commit todavía no está en GitHub. Corré el script con --subir.');
  process.exit(1);
}

// ---------------------------------------------------------------------------------------------------------------
// Escribir el lote (o los lotes, de a 100 modelos)
// ---------------------------------------------------------------------------------------------------------------

const today = new Date().toISOString().slice(0, 10);
const baseId = option('--id') ?? (chosen.length === 1 ? chosen[0] : `lote-${today}`);
const baseTitle = option('--titulo') ?? (chosen.length === 1 ? `Set ${chosen[0]}` : `Lote del ${today}`);
if (!SLUG.test(baseId)) {
  console.error('--id tiene que ser un slug (minúsculas, números y guiones).');
  process.exit(1);
}

const withSource = entries.map(({ set, source, item }) => ({
  ...item,
  source: {
    name: source.name,
    author: source.author,
    version: commit,
    rawBase: `https://raw.githubusercontent.com/${REPO}/${commit}/${SETS}/${set}/`,
    licenseCode: source.licenseCode,
    ...(source.notice ? { notice: source.notice } : {}),
  },
}));

const parts = [];
for (let at = 0; at < withSource.length; at += MAX_ITEMS) parts.push(withSource.slice(at, at + MAX_ITEMS));

mkdirSync(outDir, { recursive: true });
const written = [];
parts.forEach((items, index) => {
  const suffix = parts.length > 1 ? `-${index + 1}` : '';
  const batch = {
    version: 2,
    id: `${baseId}${suffix}`.slice(0, 100),
    title: parts.length > 1 ? `${baseTitle} (${index + 1} de ${parts.length})` : baseTitle,
    items,
  };
  const text = JSON.stringify(batch, null, 2);
  if (Buffer.byteLength(text) > MAX_BATCH_BYTES) {
    console.error(`El lote ${batch.id} pesa más de 2 MB. Armalo con menos sets por vez.`);
    process.exit(1);
  }
  const file = join(outDir, `${batch.id}.json`);
  writeFileSync(file, `${text}\n`);
  written.push(`${file} (${items.length} modelo(s))`);
});

console.log(`\nListo, con el commit ${commit.slice(0, 7)}:`);
for (const line of written) console.log(`  ${line}`);
console.log('\nSubilo en la web: Admin → Importar → elegí el archivo, marcá la casilla y tocá "Mandar lote".');
console.log('Si lo mandás de nuevo, los modelos que ya entraron no se duplican y los que fallaron se reintentan.');
