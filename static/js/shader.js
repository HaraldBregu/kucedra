const qualityProfiles = [
  { name: "LOW", steps: 6, dpr: 1 },
  { name: "MEDIUM", steps: 9, dpr: 1.35 },
  { name: "HIGH", steps: 13, dpr: 1.75 },
];

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let activeField = null;

function initialQuality() {
  const narrow = window.matchMedia("(max-width: 46rem)").matches;
  const constrained = (navigator.deviceMemory && navigator.deviceMemory <= 4) || navigator.hardwareConcurrency <= 4;
  if (narrow || constrained) return 0;
  if (window.devicePixelRatio > 1.5) return 1;
  return 2;
}

class SignalField {
  constructor(canvas, vertexSource, fragmentSource) {
    this.canvas = canvas;
    this.vertexSource = vertexSource;
    this.fragmentSource = fragmentSource;
    this.gl = canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      depth: false,
      desynchronized: true,
      powerPreference: "high-performance",
      preserveDrawingBuffer: false,
    });
    this.quality = initialQuality();
    this.program = null;
    this.frame = 0;
    this.frameCount = 0;
    this.sampleStarted = performance.now();
    this.lastUpgrade = performance.now();
    this.started = performance.now();
    this.pointer = { x: 0.5, y: 0.5, targetX: 0.5, targetY: 0.5 };
    this.destroyed = false;
    this.visible = true;
    this.handlePointer = this.handlePointer.bind(this);
    this.handleVisibility = this.handleVisibility.bind(this);
    this.render = this.render.bind(this);
    this.resize = this.resize.bind(this);
  }

  compileShader(type, source) {
    const shader = this.gl.createShader(type);
    this.gl.shaderSource(shader, source);
    this.gl.compileShader(shader);
    if (!this.gl.getShaderParameter(shader, this.gl.COMPILE_STATUS)) {
      const message = this.gl.getShaderInfoLog(shader);
      this.gl.deleteShader(shader);
      throw new Error(`Signal shader failed to compile: ${message}`);
    }
    return shader;
  }

  createProgram() {
    const profile = qualityProfiles[this.quality];
    const fragment = this.fragmentSource.replace("__FIELD_STEPS__", String(profile.steps));
    const vertexShader = this.compileShader(this.gl.VERTEX_SHADER, this.vertexSource);
    const fragmentShader = this.compileShader(this.gl.FRAGMENT_SHADER, fragment);
    const program = this.gl.createProgram();
    this.gl.attachShader(program, vertexShader);
    this.gl.attachShader(program, fragmentShader);
    this.gl.linkProgram(program);
    this.gl.deleteShader(vertexShader);
    this.gl.deleteShader(fragmentShader);
    if (!this.gl.getProgramParameter(program, this.gl.LINK_STATUS)) {
      const message = this.gl.getProgramInfoLog(program);
      this.gl.deleteProgram(program);
      throw new Error(`Signal program failed to link: ${message}`);
    }
    return program;
  }

  setQuality(nextQuality) {
    if (!this.gl || nextQuality === this.quality || nextQuality < 0 || nextQuality >= qualityProfiles.length) return;
    this.quality = nextQuality;
    const previous = this.program;
    this.program = this.createProgram();
    if (previous) this.gl.deleteProgram(previous);
    this.cacheLocations();
    this.bindGeometry();
    this.resize();
    this.updateReadout();
    this.sampleStarted = performance.now();
    this.frameCount = 0;
  }

  cacheLocations() {
    this.position = this.gl.getAttribLocation(this.program, "a_position");
    this.uniforms = {
      resolution: this.gl.getUniformLocation(this.program, "u_resolution"),
      pointer: this.gl.getUniformLocation(this.program, "u_pointer"),
      time: this.gl.getUniformLocation(this.program, "u_time"),
    };
  }

  bindGeometry() {
    if (!this.buffer) {
      this.buffer = this.gl.createBuffer();
      this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.buffer);
      this.gl.bufferData(
        this.gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 3, -1, -1, 3]),
        this.gl.STATIC_DRAW,
      );
    } else {
      this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.buffer);
    }
    this.gl.enableVertexAttribArray(this.position);
    this.gl.vertexAttribPointer(this.position, 2, this.gl.FLOAT, false, 0, 0);
  }

  updateReadout() {
    document.querySelectorAll("[data-quality-readout]").forEach((element) => {
      element.textContent = qualityProfiles[this.quality].name;
    });
  }

  start() {
    if (!this.gl) return;
    this.program = this.createProgram();
    this.gl.useProgram(this.program);
    this.cacheLocations();
    this.bindGeometry();
    this.resizeObserver = new ResizeObserver(this.resize);
    this.resizeObserver.observe(this.canvas);
    window.addEventListener("pointermove", this.handlePointer, { passive: true });
    document.addEventListener("visibilitychange", this.handleVisibility);
    this.resize();
    this.updateReadout();
    this.canvas.classList.add("is-ready");
    this.frame = requestAnimationFrame(this.render);
  }

  handlePointer(event) {
    this.pointer.targetX = event.clientX / window.innerWidth;
    this.pointer.targetY = 1 - event.clientY / window.innerHeight;
  }

  handleVisibility() {
    this.visible = document.visibilityState === "visible";
    if (this.visible && !this.frame && !this.destroyed) {
      this.sampleStarted = performance.now();
      this.frame = requestAnimationFrame(this.render);
    }
  }

  resize() {
    if (!this.gl || this.destroyed) return;
    const profile = qualityProfiles[this.quality];
    const dpr = Math.min(window.devicePixelRatio || 1, profile.dpr);
    const width = Math.max(1, Math.floor(this.canvas.clientWidth * dpr));
    const height = Math.max(1, Math.floor(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
      this.gl.viewport(0, 0, width, height);
    }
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
    this.pointer.x += (this.pointer.targetX - this.pointer.x) * 0.018;
    this.pointer.y += (this.pointer.targetY - this.pointer.y) * 0.018;
    this.resize();

    this.gl.useProgram(this.program);
    this.gl.uniform2f(this.uniforms.resolution, this.canvas.width, this.canvas.height);
    this.gl.uniform2f(this.uniforms.pointer, this.pointer.x, this.pointer.y);
    this.gl.uniform1f(this.uniforms.time, (now - this.started) * 0.00016);
    this.gl.drawArrays(this.gl.TRIANGLES, 0, 3);
    this.assessPerformance(now);
    this.frame = requestAnimationFrame(this.render);
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.frame);
    this.resizeObserver?.disconnect();
    window.removeEventListener("pointermove", this.handlePointer);
    document.removeEventListener("visibilitychange", this.handleVisibility);
    if (this.gl) {
      if (this.buffer) this.gl.deleteBuffer(this.buffer);
      if (this.program) this.gl.deleteProgram(this.program);
      const loseContext = this.gl.getExtension("WEBGL_lose_context");
      loseContext?.loseContext();
    }
  }
}

async function loadShaderSources() {
  const shaderRoot = new URL("../shaders/", import.meta.url);
  const responses = await Promise.all([
    fetch(new URL("signal.vert.glsl", shaderRoot)),
    fetch(new URL("signal.frag.glsl", shaderRoot)),
  ]);
  if (responses.some((response) => !response.ok)) throw new Error("Signal shader source is unavailable");
  return Promise.all(responses.map((response) => response.text()));
}

export async function mountSignalField() {
  activeField?.destroy();
  activeField = null;
  const canvas = document.querySelector("[data-signal-canvas]");
  if (!canvas || reduceMotion.matches || !("WebGLRenderingContext" in window)) return;

  try {
    const [vertexSource, fragmentSource] = await loadShaderSources();
    if (!canvas.isConnected) return;
    activeField = new SignalField(canvas, vertexSource, fragmentSource);
    activeField.start();
  } catch (error) {
    console.info("Asteron signal field fallback active", error);
  }
}
