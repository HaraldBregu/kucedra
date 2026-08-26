const qualityProfiles = [
  { name: "REALTIME", layers: 4, dpr: 1 },
  { name: "REFINED", layers: 5, dpr: 1.2 },
  { name: "CINEMATIC", layers: 6, dpr: 1.45 },
];

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let activeScene = null;

function initialQuality() {
  const narrow = window.matchMedia("(max-width: 46rem)").matches;
  const constrained = (navigator.deviceMemory && navigator.deviceMemory <= 4) || navigator.hardwareConcurrency <= 4;
  if (narrow || constrained) return 0;
  if (window.devicePixelRatio > 1.5) return 1;
  return 2;
}

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  const message = gl.getShaderInfoLog(shader) || "Unknown shader compilation error";
  gl.deleteShader(shader);
  throw new Error(message);
}

function createProgram(gl, vertexSource, fragmentSource, layers) {
  const vertexShader = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
  const fragmentShader = compileShader(
    gl,
    gl.FRAGMENT_SHADER,
    fragmentSource.replace("__WAVE_LAYERS__", String(layers)),
  );
  const program = gl.createProgram();
  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.bindAttribLocation(program, 0, "position");
  gl.linkProgram(program);
  gl.deleteShader(vertexShader);
  gl.deleteShader(fragmentShader);
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
  const message = gl.getProgramInfoLog(program) || "Unknown shader linking error";
  gl.deleteProgram(program);
  throw new Error(message);
}

class NightWaterScene {
  constructor(canvas, vertexSource, fragmentSource, creatureImage) {
    this.canvas = canvas;
    this.vertexSource = vertexSource;
    this.fragmentSource = fragmentSource;
    this.quality = initialQuality();
    this.frame = 0;
    this.frameCount = 0;
    this.sampleStarted = performance.now();
    this.lastUpgrade = performance.now();
    this.started = performance.now();
    this.pointer = [0.5, 0.5];
    this.pointerTarget = [0.5, 0.5];
    this.destroyed = false;
    this.visible = true;

    this.gl = canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: "high-performance",
    });
    if (!this.gl) throw new Error("WebGL is unavailable");

    this.buffer = this.gl.createBuffer();
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.buffer);
    this.gl.bufferData(this.gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), this.gl.STATIC_DRAW);
    this.creatureTexture = this.createCreatureTexture(creatureImage);
    this.program = this.createProgram();
    this.cacheLocations();
    this.gl.clearColor(0.018, 0.031, 0.029, 1);

    this.handleContextLost = this.handleContextLost.bind(this);
    this.handlePointer = this.handlePointer.bind(this);
    this.handleVisibility = this.handleVisibility.bind(this);
    this.render = this.render.bind(this);
    this.resize = this.resize.bind(this);
  }

  createProgram() {
    const profile = qualityProfiles[this.quality];
    return createProgram(this.gl, this.vertexSource, this.fragmentSource, profile.layers);
  }

  createCreatureTexture(image) {
    const texture = this.gl.createTexture();
    if (!texture) throw new Error("Unable to create the sea hydra texture");
    this.gl.bindTexture(this.gl.TEXTURE_2D, texture);
    this.gl.pixelStorei(this.gl.UNPACK_FLIP_Y_WEBGL, true);
    this.gl.pixelStorei(this.gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_MIN_FILTER, this.gl.LINEAR);
    this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_MAG_FILTER, this.gl.LINEAR);
    this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_WRAP_S, this.gl.CLAMP_TO_EDGE);
    this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_WRAP_T, this.gl.CLAMP_TO_EDGE);
    this.gl.texImage2D(this.gl.TEXTURE_2D, 0, this.gl.RGBA, this.gl.RGBA, this.gl.UNSIGNED_BYTE, image);
    this.gl.pixelStorei(this.gl.UNPACK_FLIP_Y_WEBGL, false);
    this.gl.bindTexture(this.gl.TEXTURE_2D, null);
    return texture;
  }

  cacheLocations() {
    this.locations = {
      resolution: this.gl.getUniformLocation(this.program, "u_resolution"),
      pointer: this.gl.getUniformLocation(this.program, "u_pointer"),
      time: this.gl.getUniformLocation(this.program, "u_time"),
      creature: this.gl.getUniformLocation(this.program, "u_creature"),
    };
  }

  setQuality(nextQuality) {
    if (nextQuality === this.quality || nextQuality < 0 || nextQuality >= qualityProfiles.length) return;
    const previousQuality = this.quality;
    const previousProgram = this.program;
    this.quality = nextQuality;
    try {
      this.program = this.createProgram();
      this.cacheLocations();
      this.gl.deleteProgram(previousProgram);
    } catch (error) {
      this.quality = previousQuality;
      this.program = previousProgram;
      this.cacheLocations();
      console.info("Kucedra night water retained its current quality", error);
      return;
    }
    this.resize();
    this.updateReadout();
    this.sampleStarted = performance.now();
    this.frameCount = 0;
  }

  updateReadout() {
    document.querySelectorAll("[data-quality-readout]").forEach((element) => {
      element.textContent = qualityProfiles[this.quality].name;
    });
  }

  start() {
    this.resizeObserver = new ResizeObserver(this.resize);
    this.resizeObserver.observe(this.canvas);
    this.canvas.addEventListener("webglcontextlost", this.handleContextLost);
    window.addEventListener("pointermove", this.handlePointer, { passive: true });
    document.addEventListener("visibilitychange", this.handleVisibility);
    this.resize();
    this.updateReadout();
    this.frame = requestAnimationFrame(this.render);
  }

  handleContextLost(event) {
    event.preventDefault();
    this.destroy();
  }

  handlePointer(event) {
    this.pointerTarget[0] = event.clientX / window.innerWidth;
    this.pointerTarget[1] = 1 - event.clientY / window.innerHeight;
  }

  handleVisibility() {
    this.visible = document.visibilityState === "visible";
    if (this.visible && !this.frame && !this.destroyed) {
      this.sampleStarted = performance.now();
      this.frame = requestAnimationFrame(this.render);
    }
  }

  resize() {
    if (this.destroyed) return;
    const profile = qualityProfiles[this.quality];
    const dpr = Math.min(window.devicePixelRatio || 1, profile.dpr);
    const width = Math.max(1, Math.round(this.canvas.clientWidth * dpr));
    const height = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width === width && this.canvas.height === height) return;
    this.canvas.width = width;
    this.canvas.height = height;
    this.gl.viewport(0, 0, width, height);
  }

  assessPerformance(now) {
    this.frameCount += 1;
    const elapsed = now - this.sampleStarted;
    if (elapsed < 2800) return;
    const fps = (this.frameCount * 1000) / elapsed;
    if (fps < 43 && this.quality > 0) {
      this.setQuality(this.quality - 1);
    } else if (fps > 58 && this.quality < 2 && now - this.lastUpgrade > 12000) {
      this.lastUpgrade = now;
      this.setQuality(this.quality + 1);
    } else {
      this.sampleStarted = now;
      this.frameCount = 0;
    }
  }

  render(now) {
    this.frame = 0;
    if (this.destroyed || !this.visible || !this.canvas.isConnected) return;
    this.pointer[0] += (this.pointerTarget[0] - this.pointer[0]) * 0.018;
    this.pointer[1] += (this.pointerTarget[1] - this.pointer[1]) * 0.018;

    this.gl.useProgram(this.program);
    this.gl.activeTexture(this.gl.TEXTURE0);
    this.gl.bindTexture(this.gl.TEXTURE_2D, this.creatureTexture);
    this.gl.uniform1i(this.locations.creature, 0);
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.buffer);
    this.gl.enableVertexAttribArray(0);
    this.gl.vertexAttribPointer(0, 2, this.gl.FLOAT, false, 0, 0);
    this.gl.uniform2f(this.locations.resolution, this.canvas.width, this.canvas.height);
    this.gl.uniform2f(this.locations.pointer, this.pointer[0], this.pointer[1]);
    this.gl.uniform1f(this.locations.time, (now - this.started) * 0.001);
    this.gl.drawArrays(this.gl.TRIANGLES, 0, 3);

    this.canvas.classList.add("is-ready");
    this.assessPerformance(now);
    this.frame = requestAnimationFrame(this.render);
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.resizeObserver?.disconnect();
    this.canvas.removeEventListener("webglcontextlost", this.handleContextLost);
    window.removeEventListener("pointermove", this.handlePointer);
    document.removeEventListener("visibilitychange", this.handleVisibility);
    this.canvas.classList.remove("is-ready");
    this.gl.deleteBuffer(this.buffer);
    this.gl.deleteTexture(this.creatureTexture);
    this.gl.deleteProgram(this.program);
  }
}

async function loadShaderSources() {
  const shaderRoot = new URL("../shaders/", import.meta.url);
  const responses = await Promise.all([
    fetch(new URL("night-water.vert.glsl", shaderRoot)),
    fetch(new URL("night-water.frag.glsl", shaderRoot)),
  ]);
  if (responses.some((response) => !response.ok)) throw new Error("Night water shader source is unavailable");
  return Promise.all(responses.map((response) => response.text()));
}

function loadCreatureImage(source) {
  if (!source) return Promise.reject(new Error("The sea hydra texture source is unavailable"));
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("The sea hydra texture is unavailable"));
    image.src = source;
  });
}

export async function mountNightWater() {
  activeScene?.destroy();
  activeScene = null;
  const canvas = document.querySelector("[data-night-water-canvas]");
  if (!canvas || reduceMotion.matches || !window.WebGLRenderingContext) return;

  try {
    const [shaderSources, creatureImage] = await Promise.all([
      loadShaderSources(),
      loadCreatureImage(canvas.dataset.creatureTexture),
    ]);
    const [vertexSource, fragmentSource] = shaderSources;
    if (!canvas.isConnected) return;
    activeScene = new NightWaterScene(canvas, vertexSource, fragmentSource, creatureImage);
    activeScene.start();
  } catch (error) {
    console.info("Kucedra night water fallback active", error);
  }
}

reduceMotion.addEventListener?.("change", () => {
  if (reduceMotion.matches) {
    activeScene?.destroy();
    activeScene = null;
  } else {
    mountNightWater();
  }
});
