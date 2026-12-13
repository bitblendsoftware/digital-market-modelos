# digital-market-modelos

Archivos de los lotes de modelos 3D que importa la web de digital-market. El importador los descarga desde `raw.githubusercontent.com`, siempre fijados a un commit.

**Acá solo entra contenido con licencia libre:** modelos que el autor publicó como **CC0**, **CC BY** o dominio público, con sus fotos solo si están bajo la misma licencia, y renders propios. Nada más: ni archivos con otra licencia, ni datos de clientes, ni secretos. Las reglas completas están en la política de lotes y en `docs/03-contenido-semilla.md` del repo `digital-market`.

## Estructura

```
sets/
  <id-del-lote>/                 un lote = un autor y una licencia
    LICENCIA.txt                 licencia y aviso de copyright exactos del autor
    FUENTES.md                   por modelo: URL original, licencia, fecha y cambios hechos
    evidencia/                   capturas de la licencia en la página original
    <id-del-modelo>/
      archivos/                  stl, 3mf, obj, step, scad o zip (máx. 20)
      imagenes/                  png o jpg, la portada primero (de 3 a 10)
```

Los ids son slugs: minúsculas, números y guiones (por ejemplo `pinza-de-banco-60mm`).

## Armar un lote para la web (lo más simple)

1. Por cada set, una carpeta en `sets/` con la estructura de arriba y un `lote.json` con el origen y los textos. **No hace falta escribir `files`, `images`, `rawBase` ni `version`:** los completa el script.
2. Revisar sin tocar nada: `node herramientas/armar-lote.mjs --revisar`
3. Subir y armar: `node herramientas/armar-lote.mjs --subir --titulo "Herramientas de taller" --id herramientas-taller`
   - Sin nombres de sets usa todos; con nombres (`… --subir set-a set-b`) solo esos.
   - Sale `lotes/<id>.json` (uno cada 100 modelos; esa carpeta no se sube al repo).
4. En la web: **Admin → Importar**, elegir ese archivo, marcar la casilla y tocar **Mandar lote**.

Mandar un lote otra vez es seguro: lo que ya entró no se duplica y lo que había fallado se reintenta. Las medidas y los formatos se sacan solos de los archivos; si el `lote.json` trae un atributo, manda ese.

Ejemplo mínimo de `lote.json`:

```json
{
  "id": "pinza-reforzada",
  "title": "Pinza reforzada en cinco tamaños",
  "source": {
    "name": "Printables",
    "author": "squinn",
    "licenseCode": "cc-by",
    "notice": "\"Strong Printable Clamp\" por squinn, https://www.printables.com/model/839279, bajo licencia CC BY 4.0. Archivos sin modificar."
  },
  "items": [
    {
      "id": "pinza-reforzada",
      "originalTitle": "Strong Printable Clamp",
      "sourceUrl": "https://www.printables.com/model/839279-strong-printable-clamp",
      "category": ["herramientas-y-taller", "herramientas"],
      "attributes": { "needs_supports": false },
      "texts": {
        "es": { "title": "Pinza reforzada en cinco tamaños", "description": "Pinza imprimible de alta fuerza en cinco tamaños…" },
        "en": { "title": "Strong printable clamp, five sizes", "description": "A strong printable clamp in five sizes…" }
      }
    }
  ]
}
```

`licenseCode` es `cc0`, `cc-by` o `public-domain`. La portada es la primera imagen por orden alfabético (`foto-1.jpg`, `foto-2.jpg`…). Títulos de 5 a 80 caracteres, descripciones de 20 a 5000, de 1 a 4 categorías, hasta 20 archivos y 10 imágenes por modelo.

## Cómo se arma la base de descarga (`rawBase`)

El script lo hace solo; esto es lo que hace por dentro.

Después de subir un lote, se toma el SHA del commit y el lote usa:

```
https://raw.githubusercontent.com/bitblendsoftware/digital-market-modelos/<sha-del-commit>/sets/<id-del-lote>/
```

En el JSON del lote, cada `path` de archivo o imagen va relativo a esa base, por ejemplo `pinza-de-banco-60mm/archivos/pinza.stl`. El `bytes` y el `sha256` de cada uno tienen que coincidir con el archivo subido.

## Límites

- **Sin Git LFS:** `raw.githubusercontent.com` no sirve el contenido de LFS, solo el puntero.
- **Hasta 100 MB por archivo** (límite de GitHub; desde 50 MB avisa). Un archivo más grande se parte o se comprime en zip.
- **El repo tiene que ser público** para que la web pueda descargar los archivos sin credenciales.
