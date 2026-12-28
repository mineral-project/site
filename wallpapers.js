// The illustrations use the painting's own aspect ratio. CSS applies the same
// crop to the still and the canvas, even when the phone rotates.
const vertex = `#version 300 es
  out vec2 uv;
  void main() {
    vec2 corner = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
    gl_Position = vec4(corner, 0., 1.);
    uv = corner * vec2(.5, -.5) + .5;
  }`;

async function shaderSource(path) {
  const source = await fetch(path);
  if (!source.ok) throw new Error(`Couldn’t load ${path}`);
  return source.text();
}

function useShader(gl, fragment) {
  const program = gl.createProgram();
  for (const [type, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  // The current program stays alive until the next gallery selection replaces it.
  gl.deleteProgram(program);
  return key => gl.getUniformLocation(program, key);
}

function texture(gl, repeat = false) {
  const image = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, image);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  return image;
}

async function animateWallpaper(section, name, setup) {
  const canvas = section.querySelector('canvas');
  const button = section.querySelector('.playback');
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false });
  if (!gl) return;
  let running = !reducedMotion.matches && !saveData;
  let onscreen = false;
  let elapsed = 0;
  let last = 0;
  let frame;
  const draw = await setup(gl, refresh);

  function tick(now) {
    if (!last || now - last >= 1000 / 30 - 1) {
      if (last) elapsed += (now - last) / 1000;
      last = now;
      if (!draw(elapsed)) return;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      canvas.hidden = button.hidden = false;
    }
    if (running) frame = requestAnimationFrame(tick);
  }
  function refresh() {
    cancelAnimationFrame(frame);
    last = 0;
    if (onscreen && !document.hidden && !gl.isContextLost()) frame = requestAnimationFrame(tick);
    buttonIcon(button, running ? 'pause' : 'play', `${running ? 'Pause' : 'Play'} ${name}`);
  }
  button.onclick = () => {
    running = !running;
    refresh();
  };
  new IntersectionObserver(([entry]) => {
    onscreen = entry.intersectionRatio >= .25;
    refresh();
  }, { threshold: .25 }).observe(section);
  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) {
      running = false;
      refresh();
    }
  });
  document.addEventListener('visibilitychange', refresh);
  canvas.addEventListener('webglcontextlost', () => {
    cancelAnimationFrame(frame);
    canvas.hidden = button.hidden = true;
    if (section.querySelector('form')) {
      section.querySelector('form').hidden = true;
      section.querySelector('.still-note').hidden = false;
    }
  });
}

async function inlandSea(gl, refresh) {
  const uniform = useShader(gl, await shaderSource('assets/inland-sea.frag'));
  const seconds = uniform('seconds');
  const night = uniform('night');
  texture(gl);
  const sky = hero.querySelector('.sky');
  let loaded;
  function update() {
    const image = sky.querySelector(`.${hero.dataset.scene} img`);
    if (!image.complete || !image.naturalWidth || loaded === image.currentSrc) return;
    loaded = image.currentSrc;
    gl.canvas.width = image.naturalWidth;
    gl.canvas.height = image.naturalHeight;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.uniform1i(night, hero.dataset.scene === 'night');
    image.parentElement.append(gl.canvas);
    refresh();
  }
  hero.addEventListener('scenechange', update);
  sky.addEventListener('load', update, true);
  update();
  return time => {
    gl.uniform1f(seconds, time);
    return !!loaded;
  };
}

// Blake Gardner's Event Horizon, GPL-3.0-only. The fragment shader is the
// unmodified Mineral package; defaults and ranges come from wallpaper.toml.
async function eventHorizon(gl, refresh) {
  const uniform = useShader(gl, await shaderSource('assets/event-horizon/scene.frag'));
  const form = document.querySelector('#settings');
  const tilt = form.querySelector('#tilt');
  const stars = form.querySelector('#stars');
  const swatches = form.querySelectorAll('.palette button');
  const phase = uniform('phase');
  gl.canvas.width = Math.min(1024, Math.ceil(gl.canvas.parentElement.clientWidth * devicePixelRatio / 16) * 16);
  gl.canvas.height = gl.canvas.width * 9 / 16;
  gl.uniform2f(uniform('resolution'), gl.canvas.width, gl.canvas.height);
  const defaults = { uRoll: -14, uDist: 26, uDiskOut: 15.22, uBright: 1, uBloom: .8, uDoppler: .55, uDetail: .8, uStars: 1 };
  for (const [key, value] of Object.entries(defaults)) gl.uniform1f(uniform(key), value);

  function palette(button) {
    for (const swatch of swatches) swatch.ariaPressed = String(button === swatch);
    form.querySelector('.palette span').textContent = button.ariaLabel;
    for (const [property, key] of [['--cool', 'uCool'], ['--hot', 'uHot']]) {
      const channels = button.style.getPropertyValue(property).slice(1).match(/../g);
      gl.uniform3fv(uniform(key), channels.map(hex => parseInt(hex, 16) / 255));
    }
    refresh();
  }
  function update() {
    tilt.nextElementSibling.textContent = `${tilt.value}°`;
    tilt.ariaValueText = `${tilt.value} degrees`;
    gl.uniform1f(uniform('uTilt'), tilt.valueAsNumber);
    gl.uniform1f(uniform('uShowStars'), Number(stars.checked));
    refresh();
  }
  for (const swatch of swatches) swatch.onclick = () => palette(swatch);
  form.oninput = update;
  form.onreset = () => requestAnimationFrame(() => {
    palette(swatches[0]);
    update();
  });
  palette(swatches[0]);
  update();
  form.hidden = false;
  document.querySelector('.still-note').hidden = true;
  return time => {
    gl.uniform1f(phase, time * .4118 * 2 * Math.PI / 1291.8892666342886);
    return true;
  };
}

// The gallery uses the desktop shaders. scenes.json contains their loop times,
// textures and uniforms from wallpaper.toml, with the large layers scaled for web.
async function collection(gl, refresh) {
  const root = 'assets/wallpapers/';
  const scenes = await (await fetch(`${root}scenes.json`)).json();
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.canvas.width = 1664;
  gl.canvas.height = 936;
  let phase, loop, active;
  let textures = [];
  async function select() {
    phase = null;
    const file = wallpapers[wallpaper][0];
    const scene = scenes[file];
    const request = active = Promise.all([
      shaderSource(`${root}${file}.frag`),
      ...Object.entries(scene.textures).map(async ([key, src]) => {
        const image = new Image();
        image.src = root + src;
        await image.decode();
        return { key, image };
      }),
    ]);
    const [fragment, ...layers] = await request;
    if (active !== request) return;
    const uniform = useShader(gl, fragment);
    for (const texture of textures) gl.deleteTexture(texture);
    textures = layers.map(({ key, image }, index) => {
      gl.activeTexture(gl.TEXTURE0 + index);
      const layer = texture(gl, key === 'field');
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.uniform1i(uniform(key), index);
      return layer;
    });
    for (const [key, value] of Object.entries(scene.uniforms || {})) {
      const width = { axes: 4, stops: 3, waterColors: 3, birds: 2, boat: 2 }[key] || 1;
      gl[`uniform${width}fv`](uniform(key), [value].flat(2));
    }
    loop = scene.loop;
    phase = uniform('phase');
    refresh();
  }
  gallery.addEventListener('scenechange', () => select().catch(console.warn));
  select().catch(console.warn);
  return time => {
    if (!phase) return false;
    gl.uniform1f(phase, time * 2 * Math.PI / loop);
    return true;
  };
}

if (document.documentElement.classList.contains('enhanced')) {
  animateWallpaper(hero, 'Inland Sea', inlandSea).catch(console.warn);
  new IntersectionObserver(([entry], observer) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    animateWallpaper(entry.target, 'Event Horizon', eventHorizon).catch(console.warn);
  }, { rootMargin: '500px' }).observe(document.querySelector('.observatory'));
  new IntersectionObserver(([entry], observer) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    animateWallpaper(gallery, 'wallpaper', collection).catch(console.warn);
  }, { rootMargin: '150px' }).observe(gallery);
}
