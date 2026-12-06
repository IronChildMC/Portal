# UMBRAL · Cámaras de prueba

Juego de puzles en primera persona con portales, hecho con [Three.js](https://threejs.org) y pensado para
publicarse tal cual en **GitHub Pages**. No necesita compilación ni dependencias: son módulos ES, texturas
generadas por código y sonido sintetizado con Web Audio (cero ficheros de imagen o audio).

Es un juego original inspirado en el género de puzles con portales; no está afiliado a ninguna franquicia.

## Cómo se juega

| Control | Acción |
| --- | --- |
| `W` `A` `S` `D` | Moverse |
| `Espacio` | Saltar |
| Clic izquierdo | Portal azul |
| Clic derecho | Portal naranja |
| `E` | Coger / soltar cubo |
| `R` | Reiniciar la cámara |
| `Esc` | Pausa / menú |

Los portales solo se abren sobre superficies **blancas** (nunca sobre rampas). Los portales conservan la velocidad:
lo que entra corriendo sale corriendo.

Cinco cámaras: **Primer paso** (cruzar un foso), **Carga útil** (cubo, botón y puerta),
**Trampilla** (portal de suelo + portal de techo), **El pozo** (bucle de caída y momento) y
**Sala de pruebas**, una sala final de juego libre con todo lo anterior: suelos, paredes y techo blancos y oscuros,
dos rampas, una plataforma alta (5 m), una repisa, un foso de ácido, dos cubos, dos botones y una puerta de salida.
Ahí no hay nada que resolver: es para experimentar.

## Publicar en GitHub Pages

1. Crea un repositorio nuevo en GitHub (por ejemplo `umbral`) y sube el contenido de esta carpeta:
   ```bash
   git init
   git add .
   git commit -m "UMBRAL"
   git branch -M main
   git remote add origin https://github.com/TU_USUARIO/umbral.git
   git push -u origin main
   ```
2. En GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch**,
   rama `main`, carpeta `/ (root)`.
3. En uno o dos minutos estará en `https://TU_USUARIO.github.io/umbral/`.

El fichero `.nojekyll` evita que GitHub procese el sitio con Jekyll. Todas las rutas son relativas,
así que funciona igual en un subdirectorio.

> **Requiere conexión:** Three.js se carga desde el CDN de jsDelivr (versión fija `0.160.0`, mediante
> *import map* en `index.html`). Si prefieres que funcione sin CDN, descarga `three.module.js` de esa versión,
> guárdalo en `js/vendor/` y cambia la URL del *import map*.

## Probarlo en local

Los módulos ES no funcionan abriendo el HTML con `file://`; sirve la carpeta con cualquier servidor:

```bash
python3 -m http.server 8080      # o: npm start
# abre http://localhost:8080
```

Necesitas un navegador con WebGL 2 (Chrome, Edge, Firefox o Safari recientes) y ratón con captura de puntero.

## Estructura

```
index.html          Página, menús y HUD
css/style.css       Estilos
js/main.js          Interfaz, entrada, ajustes, progreso (localStorage) y bucle principal
js/game.js          Jugador, cubos, disparo y teletransporte, niveles
js/world.js         Construcción de un nivel: geometría, luces, puertas, botones, cubos
js/portals.js       Render de portales: cámaras virtuales, plano oblicuo y recursión
js/physics.js       Colisiones AABB, rayos, colocación de portales (JS puro)
js/math.js          Matemática de portales: rotación entrada→salida, orientación de la vista (JS puro)
js/levels.js        Definición de las cámaras
js/textures.js      Texturas procedurales
js/audio.js         Sonido procedural
tests/              Pruebas en Node
```

## Cómo funcionan los portales

- Cada portal se dibuja con el resultado de una **cámara virtual** situada donde estaría el jugador si
  atravesase el portal (`M = T_salida · giro180° · T_entrada⁻¹`).
- La cámara virtual recorta la geometría que queda detrás del portal de salida con un **plano de corte oblicuo**.
- La recursión (portales dentro de portales) llega a 1, 2 o 3 niveles según la calidad elegida.
- Al cruzar, se transforman posición, **velocidad** y orientación; el alabeo residual se amortigua suavemente.
- Mientras un cuerpo está dentro de la abertura, la pared que aloja el portal deja de ser sólida para él.
- Las rampas se dibujan como una cuña lisa, pero para la física son escaleras de peldaños de 12,5 cm: el jugador
  sube escalones de hasta 40 cm y se pega al suelo al bajar, así que se recorren sin saltitos.

## Crear tus propias cámaras

Edita `js/levels.js`. Un nivel es una lista de cajas alineadas con los ejes
(`B(x0, y0, z0, x1, y1, z1, caras)`) donde `caras` son 6 letras en el orden `+x -x +y -y +z -z`:
`w` = blanca (admite portal), `d` = oscura. Además admite cubos, botones, puertas, ácido, luces,
**rampas** (`ramps: [{ x0, z0, x1, z1, y0, h, rise: '+z' }]`, con `rise` = `+x`, `-x`, `+z` o `-z`),
textos del asistente (`intro`, `hints`) y el túnel de salida (`tunnel(...)`). Añade tu función al array
`LEVELS` del final del fichero.

## Pruebas

```bash
npm test
```

- `tests/unit.mjs`: matemática de portales, colisiones, colocación y consistencia de los niveles.
- `tests/playthrough/`: partidas simuladas sin gráficos (Three.js sustituido por un *stub*) que completan
  las cinco cámaras disparando portales, moviendo el cubo, abriendo puertas y recorriendo las rampas.

Estas pruebas validan la **lógica**; el dibujado (shaders, render a textura, iluminación) solo se puede comprobar
abriendo el juego en un navegador.
