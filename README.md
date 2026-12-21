# Utils — Antarquía

Caja de herramientas de **[utils.antarquia.cl](https://utils.antarquia.cl)**: utilidades breves, estáticas y 100 % locales. Nada se envía a un servidor.

Un panal de hexágonos. Cada celda es una herramienta.

## Herramientas

| Util | Qué hace |
| --- | --- |
| Base64 | Codifica / decodifica texto en Base64 (UTF-8, URL-safe al decodificar) |
| Hash | MD5, SHA-1, SHA-256, SHA-384 y SHA-512 de un texto |
| JSON | Formatea, minifica, ordena claves y valida JSON |
| Passwords | Generador de contraseñas con entropía y medidor de fuerza |
| Timestamp | Epoch ↔ fecha legible (local, UTC, ISO, relativo) |
| URL | Encode / decode de URLs + análisis de partes y query params |
| Colores | HEX ↔ RGB ↔ HSL + contraste WCAG |
| Armonías | Armonías por teoría del color (complementario, análogo, triádico, tetrádico, monocromático, etc.) con roles y delta H/S/L respecto al color base |
| UUID | Genera v4 (aleatorio) y v7 (ordenable por tiempo) |
| Paleta | Constructor de paletas con estética de galería contemporánea: añade, aleatorio, extrae colores de un texto, guarda en `localStorage` y exporta CSS/JSON |
| QR | Tres modos en una sola herramienta: **Acrata** (silueta Ⓐ dibujada con el tamaño de los módulos), **Imagen** (QR coloreado muestreando una foto) y **Sello** (medallón circular con trama, anillo y frases en arco). Los tres conservan la rejilla, usan corrección H, se verifican con jsQR y descargan PNG/SVG |
| Grabado | Sube, arrastra o pega una imagen y queda como una ilustración de periódico de 1890: papel envejecido, tinta de imprenta, cinco paletas, «Otro papel», trama de líneas, cruzada o puntos, contorno y trazo irregular; compara con el original, copia la imagen, descarga el PNG o guárdala con clic derecho |
| Mapa mental | Lienzo de ideas: nodos conceptuales, textos largos, preguntas y tareas, enlazados con etiquetas y flechas; varios mapas guardados, búsqueda, deshacer y exportación a JSON o Markdown |
| Investigación | Tablero de corcho o pizarra para casos: fichas con nombre, cargo y retrato, recortes de prensa con texto largo, fotos, notas, pruebas e hipótesis; hilo rojo entre piezas, sellos de estado, cronología, pendientes, búsqueda, aislar la red de una pieza, deshacer, dossier Markdown y varios casos guardados en el navegador |
| Futbolito | Pizarra de alineación de 6 o 7 por lado: fichas negras editables con número o sigla, banca de 6 nombres, flechas de movimiento, ataque y defensa, exportación a PNG, SVG o JSON |
| Kanban | Varios tableros de tareas con columnas, arrastrar y soltar, prioridad, etiquetas, responsable, checklist, fecha y recordatorio; vistas de agenda y calendario, avisos en la página, exportación a JSON, Markdown e `.ics`. Todo se guarda en el navegador |
| Trazo | Descifra lo que se escribe con lápiz (aire con la mano o el puntero, papel con OCR), teclado físico calibrado por 4 esquinas (permanencia o clics de sonido) o teclado QWERTY en pantalla (toque, permanencia o pinza), desde cámara o video; muestra mensaje, confianza, alternativas, idioma, layout, motivo del resultado, estadísticas, línea de tiempo y exportaciones TXT, Markdown y JSON. Todo local, con MediaPipe, Tesseract.js y una CNN propia incluidas en `assets/vendor/trazo/` |

## Estructura

```
.
├── index.html            # el panal
├── assets/
│   ├── tool.css          # estilos compartidos de las utils
│   ├── tool.js           # helpers: toast, copiar, descargar
│   ├── colors-data.js    # Tailwind v3 + nombres CSS (para Paleta)
│   ├── fonts/            # Anton + Space Mono (para QR Acrata)
│   └── vendor/
│       ├── qrcode.js     # qrcode-generator 1.4.4 (MIT)
│       ├── jsQR.js       # jsQR 1.4.0 (Apache-2.0)
│       └── trazo/        # MediaPipe Hands, Tesseract.js + spa/eng, CNN Trazo y AudioWorklet locales
└── utils/
    ├── base64.html
    ├── hash.html
    ├── json.html
    ├── passwords.html
    ├── timestamp.html
    ├── url.html
    ├── colores.html
    ├── uuid.html
    ├── armonias.html     # armonías por teoría del color (HSL)
    ├── paleta.html       # constructor de paletas (estética galería)
    ├── qr.html           # QR con tres modos: Acrata, Imagen y Sello
    ├── qr-acrata.html    # modo Acrata (subpágina de qr.html)
    ├── qr-imagen.html    # modo Imagen (subpágina de qr.html)
    ├── qr-sello.html     # modo Sello (subpágina de qr.html)
    ├── grabado.html      # imagen → grabado de 1890 (canvas)
    ├── mapa-mental.html  # lienzo de nodos y vínculos
    ├── investigacion.html # tablero de casos con lana roja, cronología e hipótesis
    ├── futbolito.html    # pizarra de alineación
    ├── kanban.html       # tableros de tareas, agenda y calendario
    └── trazo.html        # descifra lápiz, teclado físico o pantalla (local)
```

Sin build, sin dependencias externas en runtime, sin frameworks. HTML + CSS + JS puro.

**Paleta** tiene diseño propio (no usa `tool.css`): estética de galería contemporánea. **QR** (Acrata, Imagen y Sello) también tiene diseño propio (hoja oscuro/amarillo). **Grabado** procesa la imagen en `<canvas>` sin subirla a ningún sitio. **Trazo** tiene diseño propio (hoja oscuro/amarillo) y carga sus motores y modelos locales desde `assets/vendor/trazo/` (~32 MB): no llama a backend ni CDN. Las demás usan `assets/tool.css`.

## Agregar una util nueva

1. Crea `utils/mi-util.html` partiendo de cualquier página existente (misma estructura: `nav.top`, `main`, `footer`).
2. Enlaza `../assets/tool.css` y `../assets/tool.js`.
3. Agrégala al array `UTILS` al final de `index.html`:

```js
{ name:"MiUtil", icon:"🧪", href:"utils/mi-util.html", desc:"Qué hace en una línea" }
```

El panal se reacomoda solo.

## Correr local

```bash
python3 -m http.server 8080
# → http://localhost:8080
```

## Deploy

GitHub Pages sirve `main` desde la raíz. Para el dominio propio:

1. Crea un registro `CNAME` en DNS: `utils` → `ruben-developer.github.io`.
2. Agrega un archivo `CNAME` con `utils.antarquia.cl` y activa *Enforce HTTPS*.

## Seguridad y calidad

- **Sin backend, sin CDN, sin tracking.** Todo corre en el navegador; ninguna
  herramienta envía datos a un servidor.
- **Dependencias vendorizadas** en `assets/vendor/`, con su licencia al lado:
  `qrcode.js` (MIT) y `jsQR` (Apache-2.0). No se cargan desde ninguna CDN.
- **CI** (`.github/workflows/ci.yml`): valida el HTML, comprueba que el panal no
  enlace a archivos inexistentes y escanea secretos con gitleaks.
- **Cómo reportar un fallo**: ver [`SECURITY.md`](SECURITY.md).

## Licencia

Código bajo licencia MIT (ver [`LICENSE`](LICENSE)). Las herramientas y su
contenido se pueden copiar y reutilizar citando la fuente.

