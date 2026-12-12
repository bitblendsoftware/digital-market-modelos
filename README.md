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

## Cómo se arma la base de descarga (`rawBase`)

Después de subir un lote, se toma el SHA del commit y el lote usa:

```
https://raw.githubusercontent.com/bitblendsoftware/digital-market-modelos/<sha-del-commit>/sets/<id-del-lote>/
```

En el JSON del lote, cada `path` de archivo o imagen va relativo a esa base, por ejemplo `pinza-de-banco-60mm/archivos/pinza.stl`. El `bytes` y el `sha256` de cada uno tienen que coincidir con el archivo subido.

## Límites

- **Sin Git LFS:** `raw.githubusercontent.com` no sirve el contenido de LFS, solo el puntero.
- **Hasta 100 MB por archivo** (límite de GitHub; desde 50 MB avisa). Un archivo más grande se parte o se comprime en zip.
- **El repo tiene que ser público** para que la web pueda descargar los archivos sin credenciales.
