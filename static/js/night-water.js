const qualityProfiles = [
  {
    name: "REALTIME",
    scale: 0.25,
    lowDpiScale: 0.425,
    raymarchSteps: 20,
    waveIterRaymarch: 4,
    waveIterNormal: 16,
    fbmOctaves: 2,
  },
  {
    name: "REFINED",
    scale: 0.35,
    lowDpiScale: 0.595,
    raymarchSteps: 24,
    waveIterRaymarch: 6,
    waveIterNormal: 16,
    fbmOctaves: 3,
  },
  {
    name: "CINEMATIC",
    scale: 0.4,
    lowDpiScale: 0.68,
    raymarchSteps: 32,
    waveIterRaymarch: 8,
    waveIterNormal: 16,
    fbmOctaves: 4,
  },
];

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const lightScheme = window.matchMedia("(prefers-color-scheme: light)");
const LOW_DPI_THRESHOLD = 1.5;
const LOW_DPI_NOISE_SCALE = 1.7;
const REDUCED_MOTION_WAVE_SPEED = 0.15;
const REDUCED_MOTION_GRAIN_SPEED = 0.75;
const MOTION_SPEED_TRANSITION_SECONDS = 3;
const THEME_FADE_DURATION = 900;
const CAMERA_PROJECTION_DEPTH = 1.5;
const BASE_CAMERA_TILT = 0.14;
const MAX_RIPPLES = 10;
const RIPPLE_LIFETIME = 12;
const AUTO_QUALITY_FPS_LOW = 28;
const AUTO_QUALITY_FPS_HIGH = 55;
const AUTO_QUALITY_SAMPLE_TIME = 2000;
const AUTO_QUALITY_COOLDOWN = 4000;

let activeScene = null;

function easeInOut(value) {
  return value * value * (3 - 2 * value);
}

function shouldRenderNight() {
  const theme = document.documentElement.dataset.theme || "auto";
  if (theme === "dark") return true;
  if (theme === "light") return false;
  return !lightScheme.matches;
}

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("Unable to create a WebGL shader");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  const message = gl.getShaderInfoLog(shader) || "Unknown shader compilation error";
  gl.deleteShader(shader);
  throw new Error(message);
}

function fragmentSourceForProfile(source, profile) {
  return source
    .replace("__ITERATIONS_RAYMARCH__", String(profile.waveIterRaymarch))
    .replace("__ITERATIONS_NORMAL__", String(profile.waveIterNormal))
    .replace("__RAYMARCH_STEPS__", String(profile.raymarchSteps))
    .replace("__FBM_OCTAVES__", String(profile.fbmOctaves));
}

function createProgram(gl, vertexSource, fragmentSource, profile) {
  let vertexShader;
  let fragmentShader;
  let program;

  try {
    vertexShader = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
    fragmentShader = compileShader(
      gl,
      gl.FRAGMENT_SHADER,
      fragmentSourceForProfile(fragmentSource, profile),
    );
    program = gl.createProgram();
    if (!program) throw new Error("Unable to create a WebGL program");
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.bindAttribLocation(program, 0, "position");
    gl.linkProgram(program);
    if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
    throw new Error(gl.getProgramInfoLog(program) || "Unknown shader linking error");
  } catch (error) {
    if (program) gl.deleteProgram(program);
    throw error;
  } finally {
    if (vertexShader) gl.deleteShader(vertexShader);
    if (fragmentShader) gl.deleteShader(fragmentShader);
  }
}

class NightWaterScene {
  constructor(canvas, vertexSource, fragmentSource) {
    this.canvas = canvas;
    this.vertexSource = vertexSource;
    this.fragmentSource = fragmentSource;
    this.quality = qualityProfiles.length - 1;
    this.frame = 0;
    this.destroyed = false;
    this.visible = true;

    this.frameCount = 0;
    this.lastFpsUpdate = performance.now();
    this.fpsHistory = [];
    this.lastQualityChange = performance.now();

    this.waveTime = 0;
    this.grainTime = 0;
    this.lastMotionTime = null;
    this.motionReduced = null;
    this.speedTransitionElapsed = MOTION_SPEED_TRANSITION_SECONDS;
    this.waveSpeed = 1;
    this.grainSpeed = 1;
    this.waveSpeedFrom = 1;
    this.waveSpeedTo = 1;
    this.grainSpeedFrom = 1;
    this.grainSpeedTo = 1;

    this.nightBlend = shouldRenderNight() ? 1 : 0;
    this.nightFadeStart = null;
    this.nightFadeFrom = this.nightBlend;
    this.nightFadeTo = this.nightBlend;

    this.ripples = [];
    this.rippleUniformData = new Float32Array(MAX_RIPPLES * 4);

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
    if (!this.buffer) throw new Error("Unable to create the ocean geometry buffer");
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.buffer);
    this.gl.bufferData(
      this.gl.ARRAY_BUFFER,
      new Float32Array([
        -1, -1,
        1, -1,
        -1, 1,
        -1, 1,
        1, -1,
        1, 1,
      ]),
      this.gl.STATIC_DRAW,
    );

    this.creatureTexture = this.createCreatureTexture();
    this.program = this.createProgram();
    this.cacheLocations();
    this.gl.clearColor(0.03, 0.035, 0.05, 1);

    this.handleContextLost = this.handleContextLost.bind(this);
    this.handlePointerDown = this.handlePointerDown.bind(this);
    this.handleVisibility = this.handleVisibility.bind(this);
    this.render = this.render.bind(this);
    this.resize = this.resize.bind(this);
  }

  createProgram() {
    return createProgram(
      this.gl,
      this.vertexSource,
      this.fragmentSource,
      qualityProfiles[this.quality],
    );
  }

  createCreatureTexture() {
    const texture = this.gl.createTexture();
    if (!texture) throw new Error("Unable to create the sea hydra texture");
    this.gl.bindTexture(this.gl.TEXTURE_2D, texture);
    this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_MIN_FILTER, this.gl.LINEAR);
    this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_MAG_FILTER, this.gl.LINEAR);
    this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_WRAP_S, this.gl.CLAMP_TO_EDGE);
    this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_WRAP_T, this.gl.CLAMP_TO_EDGE);
    this.gl.texImage2D(
      this.gl.TEXTURE_2D,
      0,
      this.gl.RGBA,
      1,
      1,
      0,
      this.gl.RGBA,
      this.gl.UNSIGNED_BYTE,
      new Uint8Array([0, 0, 0, 0]),
    );
    this.gl.bindTexture(this.gl.TEXTURE_2D, null);
    return texture;
  }

  setCreatureImage(image) {
    if (this.destroyed) return;
    this.gl.bindTexture(this.gl.TEXTURE_2D, this.creatureTexture);
    this.gl.pixelStorei(this.gl.UNPACK_FLIP_Y_WEBGL, true);
    this.gl.pixelStorei(this.gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    this.gl.texImage2D(
      this.gl.TEXTURE_2D,
      0,
      this.gl.RGBA,
      this.gl.RGBA,
      this.gl.UNSIGNED_BYTE,
      image,
    );
    this.gl.pixelStorei(this.gl.UNPACK_FLIP_Y_WEBGL, false);
    this.gl.bindTexture(this.gl.TEXTURE_2D, null);
  }

  cacheLocations() {
    this.locations = {
      resolution: this.gl.getUniformLocation(this.program, "iResolution"),
      time: this.gl.getUniformLocation(this.program, "iTime"),
      waveTime: this.gl.getUniformLocation(this.program, "u_waveTime"),
      grainTime: this.gl.getUniformLocation(this.program, "u_grainTime"),
      noiseScale: this.gl.getUniformLocation(this.program, "u_noiseScale"),
      ripples: this.gl.getUniformLocation(this.program, "u_ripples"),
      rippleCount: this.gl.getUniformLocation(this.program, "u_rippleCount"),
      night: this.gl.getUniformLocation(this.program, "u_night"),
      creature: this.gl.getUniformLocation(this.program, "u_creature"),
    };
  }

  start() {
    if (typeof ResizeObserver === "function") {
      this.resizeObserver = new ResizeObserver(this.resize);
      this.resizeObserver.observe(this.canvas);
    }
    this.canvas.addEventListener("webglcontextlost", this.handleContextLost);
    window.addEventListener("pointerdown", this.handlePointerDown, { passive: true });
    window.addEventListener("resize", this.resize, { passive: true });
    document.addEventListener("visibilitychange", this.handleVisibility);
    this.resize();
    this.updateReadout();
    this.frame = requestAnimationFrame(this.render);
  }

  handleContextLost(event) {
    event.preventDefault();
    document.documentElement.classList.remove("webgl-capable");
    this.destroy();
  }

  handlePointerDown(event) {
    if (
      event.button !== 0
      || event.defaultPrevented
      || event.target.closest("a, button, input, textarea, select")
      || !event.target.closest(".environment-stage")
    ) {
      return;
    }
    const hit = this.screenToWaterHit(event.clientX, event.clientY);
    if (!hit) return;
    this.ripples.push({
      x: hit.x,
      z: hit.z,
      time: this.waveTime,
      amplitude: 0.18,
    });
    if (this.ripples.length > MAX_RIPPLES) this.ripples.shift();
  }

  handleVisibility() {
    this.visible = document.visibilityState === "visible";
    this.lastMotionTime = null;
    if (this.visible && !this.frame && !this.destroyed) {
      this.lastFpsUpdate = performance.now();
      this.frame = requestAnimationFrame(this.render);
    }
  }

  resize() {
    if (this.destroyed) return;
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (!width || !height) return;
    const dpr = window.devicePixelRatio || 1;
    const profile = qualityProfiles[this.quality];
    const scale = dpr < LOW_DPI_THRESHOLD ? profile.lowDpiScale : profile.scale;
    const renderWidth = Math.max(1, Math.round(width * dpr * scale));
    const renderHeight = Math.max(1, Math.round(height * dpr * scale));
    if (this.canvas.width === renderWidth && this.canvas.height === renderHeight) return;
    this.canvas.width = renderWidth;
    this.canvas.height = renderHeight;
    this.gl.viewport(0, 0, renderWidth, renderHeight);
  }

  setQuality(nextQuality) {
    if (
      nextQuality === this.quality
      || nextQuality < 0
      || nextQuality >= qualityProfiles.length
    ) {
      return;
    }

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
      console.info("Kucedra ocean retained its current quality", error);
      return;
    }

    this.fpsHistory = [];
    this.lastQualityChange = performance.now();
    this.resize();
    this.updateReadout();
  }

  updateReadout() {
    document.querySelectorAll("[data-quality-readout]").forEach((element) => {
      element.textContent = qualityProfiles[this.quality].name;
    });
  }

  assessPerformance(now) {
    this.frameCount += 1;
    const elapsed = now - this.lastFpsUpdate;
    if (elapsed < 1000) return;

    const fps = (this.frameCount * 1000) / elapsed;
    this.fpsHistory.push({ time: now, fps });
    this.frameCount = 0;
    this.lastFpsUpdate = now;

    const cutoff = now - AUTO_QUALITY_SAMPLE_TIME;
    while (this.fpsHistory.length && this.fpsHistory[0].time < cutoff) {
      this.fpsHistory.shift();
    }
    if (
      this.fpsHistory.length < 3
      || now - this.lastQualityChange < AUTO_QUALITY_COOLDOWN
    ) {
      return;
    }

    const averageFps = this.fpsHistory.reduce(
      (sum, sample) => sum + sample.fps,
      0,
    ) / this.fpsHistory.length;
    if (averageFps < AUTO_QUALITY_FPS_LOW && this.quality > 0) {
      this.setQuality(this.quality - 1);
    } else if (
      averageFps > AUTO_QUALITY_FPS_HIGH
      && this.quality < qualityProfiles.length - 1
    ) {
      this.setQuality(this.quality + 1);
    }
  }

  updateMotionClocks(now) {
    const reduced = reduceMotion.matches;
    if (this.lastMotionTime === null) {
      this.waveTime = now * 0.001;
      this.grainTime = now * 0.001;
      this.waveSpeed = reduced ? REDUCED_MOTION_WAVE_SPEED : 1;
      this.grainSpeed = reduced ? REDUCED_MOTION_GRAIN_SPEED : 1;
      this.waveSpeedFrom = this.waveSpeedTo = this.waveSpeed;
      this.grainSpeedFrom = this.grainSpeedTo = this.grainSpeed;
      this.motionReduced = reduced;
      this.lastMotionTime = now;
      return;
    }

    const delta = Math.max(0, Math.min((now - this.lastMotionTime) * 0.001, 0.1));
    if (reduced !== this.motionReduced) {
      this.motionReduced = reduced;
      this.speedTransitionElapsed = 0;
      this.waveSpeedFrom = this.waveSpeed;
      this.grainSpeedFrom = this.grainSpeed;
      this.waveSpeedTo = reduced ? REDUCED_MOTION_WAVE_SPEED : 1;
      this.grainSpeedTo = reduced ? REDUCED_MOTION_GRAIN_SPEED : 1;
    }

    if (this.speedTransitionElapsed < MOTION_SPEED_TRANSITION_SECONDS) {
      this.speedTransitionElapsed = Math.min(
        this.speedTransitionElapsed + delta,
        MOTION_SPEED_TRANSITION_SECONDS,
      );
      const progress = easeInOut(
        this.speedTransitionElapsed / MOTION_SPEED_TRANSITION_SECONDS,
      );
      this.waveSpeed = this.waveSpeedFrom
        + (this.waveSpeedTo - this.waveSpeedFrom) * progress;
      this.grainSpeed = this.grainSpeedFrom
        + (this.grainSpeedTo - this.grainSpeedFrom) * progress;
    } else {
      this.waveSpeed = this.waveSpeedTo;
      this.grainSpeed = this.grainSpeedTo;
    }

    this.waveTime += delta * this.waveSpeed;
    this.grainTime += delta * this.grainSpeed;
    this.lastMotionTime = now;
  }

  updateNightBlend(now) {
    const desired = shouldRenderNight() ? 1 : 0;
    if (desired !== this.nightFadeTo) {
      this.nightFadeFrom = this.nightBlend;
      this.nightFadeTo = desired;
      this.nightFadeStart = now;
    }
    if (this.nightFadeStart === null) {
      this.nightBlend = this.nightFadeTo;
      return;
    }

    const progress = Math.min((now - this.nightFadeStart) / THEME_FADE_DURATION, 1);
    this.nightBlend = this.nightFadeFrom
      + (this.nightFadeTo - this.nightFadeFrom) * easeInOut(progress);
    if (progress >= 1) {
      this.nightFadeStart = null;
      this.nightBlend = this.nightFadeTo;
    }
  }

  screenToWaterHit(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    if (
      clientX < rect.left
      || clientX > rect.right
      || clientY < rect.top
      || clientY > rect.bottom
    ) {
      return null;
    }

    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -(((clientY - rect.top) / rect.height) * 2 - 1);
    const aspect = this.canvas.width / this.canvas.height;
    let rayX = ndcX * aspect;
    let rayY = ndcY;
    let rayZ = CAMERA_PROJECTION_DEPTH;
    const length = Math.hypot(rayX, rayY, rayZ);
    rayX /= length;
    rayY /= length;
    rayZ /= length;

    const cosine = Math.cos(BASE_CAMERA_TILT);
    const sine = Math.sin(BASE_CAMERA_TILT);
    const rotatedY = rayY * cosine + rayZ * sine;
    const rotatedZ = -rayY * sine + rayZ * cosine;
    rayY = rotatedY;
    rayZ = rotatedZ;
    if (rayY >= 0) return null;

    const distance = -1.5 / rayY;
    return {
      x: this.waveTime * 0.2 + rayX * distance,
      z: 1 + rayZ * distance,
    };
  }

  getRippleUniforms() {
    while (
      this.ripples.length
      && this.waveTime - this.ripples[0].time > RIPPLE_LIFETIME
    ) {
      this.ripples.shift();
    }
    this.ripples.forEach((ripple, index) => {
      const offset = index * 4;
      this.rippleUniformData[offset] = ripple.x;
      this.rippleUniformData[offset + 1] = ripple.z;
      this.rippleUniformData[offset + 2] = ripple.time;
      this.rippleUniformData[offset + 3] = ripple.amplitude;
    });
    return this.rippleUniformData;
  }

  render(now) {
    this.frame = 0;
    if (this.destroyed || !this.visible || !this.canvas.isConnected) return;

    this.updateMotionClocks(now);
    this.updateNightBlend(now);

    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, null);
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    this.gl.useProgram(this.program);
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.buffer);
    this.gl.enableVertexAttribArray(0);
    this.gl.vertexAttribPointer(0, 2, this.gl.FLOAT, false, 0, 0);
    this.gl.uniform2f(
      this.locations.resolution,
      this.canvas.width,
      this.canvas.height,
    );
    this.gl.uniform1f(this.locations.time, now * 0.001);
    this.gl.uniform1f(this.locations.waveTime, this.waveTime);
    this.gl.uniform1f(this.locations.grainTime, this.grainTime);
    this.gl.uniform1f(
      this.locations.noiseScale,
      window.devicePixelRatio < LOW_DPI_THRESHOLD
        ? LOW_DPI_NOISE_SCALE
        : 1,
    );
    this.gl.uniform4fv(this.locations.ripples, this.getRippleUniforms());
    this.gl.uniform1i(this.locations.rippleCount, this.ripples.length);
    this.gl.uniform1f(this.locations.night, this.nightBlend);
    this.gl.activeTexture(this.gl.TEXTURE0);
    this.gl.bindTexture(this.gl.TEXTURE_2D, this.creatureTexture);
    this.gl.uniform1i(this.locations.creature, 0);
    this.gl.drawArrays(this.gl.TRIANGLES, 0, 6);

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
    window.removeEventListener("pointerdown", this.handlePointerDown);
    window.removeEventListener("resize", this.resize);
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
  if (responses.some((response) => !response.ok)) {
    throw new Error("Night water shader source is unavailable");
  }
  return Promise.all(responses.map((response) => response.text()));
}

function loadCreatureImage(source) {
  if (!source) {
    return Promise.reject(new Error("The sea hydra texture source is unavailable"));
  }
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
  if (!canvas || !window.WebGLRenderingContext) return;
  document.documentElement.classList.add("webgl-capable");

  try {
    const creatureImagePromise = loadCreatureImage(canvas.dataset.creatureTexture)
      .catch((error) => {
        console.info("Kucedra hydra texture unavailable", error);
        return null;
      });
    const shaderSources = await loadShaderSources();
    if (!canvas.isConnected) return;
    const [vertexSource, fragmentSource] = shaderSources;
    const scene = new NightWaterScene(canvas, vertexSource, fragmentSource);
    activeScene = scene;
    scene.start();
    creatureImagePromise.then((creatureImage) => {
      if (creatureImage && activeScene === scene && !scene.destroyed) {
        scene.setCreatureImage(creatureImage);
      }
    });
  } catch (error) {
    document.documentElement.classList.remove("webgl-capable");
    console.info("Kucedra ocean fallback active", error);
  }
}
