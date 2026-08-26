#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

#define WAVE_LAYERS __WAVE_LAYERS__

uniform vec2 u_resolution;
uniform vec2 u_pointer;
uniform float u_time;

const float PI = 3.14159265359;
const float TAU = 6.28318530718;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise2D(vec2 p) {
  vec2 cell = floor(p);
  vec2 local = fract(p);
  local = local * local * (3.0 - 2.0 * local);
  float a = hash21(cell);
  float b = hash21(cell + vec2(1.0, 0.0));
  float c = hash21(cell + vec2(0.0, 1.0));
  float d = hash21(cell + vec2(1.0, 1.0));
  return mix(mix(a, b, local.x), mix(c, d, local.x), local.y);
}

float fbm(vec2 p) {
  float value = 0.0;
  float amplitude = 0.52;
  mat2 turn = mat2(0.84, -0.54, 0.54, 0.84);
  for (int octave = 0; octave < 4; octave++) {
    value += amplitude * noise2D(p);
    p = turn * p * 2.03 + vec2(6.7, 3.1);
    amplitude *= 0.48;
  }
  return value;
}

vec2 sphericalUv(vec3 direction) {
  return vec2(
    atan(direction.x, direction.z) / TAU + 0.5,
    asin(clamp(direction.y, -1.0, 1.0)) / PI + 0.5
  );
}

float starLayer(vec3 direction, float scale, float threshold, float seedOffset) {
  vec2 grid = sphericalUv(normalize(direction)) * vec2(scale, scale * 0.52);
  vec2 cell = floor(grid);
  vec2 local = fract(grid);
  float seed = hash21(cell + seedOffset);
  vec2 point = vec2(
    hash21(cell + seedOffset + 3.17),
    hash21(cell + seedOffset + 11.83)
  ) * 0.72 + 0.14;
  float distanceToStar = length(local - point);
  float size = mix(0.009, 0.036, pow(seed, 11.0));
  float core = 1.0 - smoothstep(size, size * 2.2, distanceToStar);
  float pinHalo = (1.0 - smoothstep(size * 2.0, size * 6.5, distanceToStar)) * step(0.995, seed) * 0.2;
  float twinkle = 0.72 + 0.28 * sin(u_time * (0.7 + seed * 1.8) + seed * TAU);
  return (core + pinHalo) * step(threshold, seed) * twinkle;
}

float stars(vec3 direction) {
  float field = starLayer(direction, 118.0, 0.936, 2.4) * 0.56;
  field += starLayer(direction, 204.0, 0.972, 17.9) * 0.38;
  return field * smoothstep(-0.01, 0.12, direction.y);
}

float skyLuminance(vec3 ray, vec3 moonDirection) {
  float elevation = clamp(ray.y * 1.3 + 0.04, 0.0, 1.0);
  float sky = mix(0.13, 0.018, pow(elevation, 0.48));

  vec2 cloudUv = vec2(atan(ray.x, ray.z) * 1.25, ray.y * 3.4);
  cloudUv += vec2(u_time * 0.0035, -u_time * 0.0004);
  float cloudBase = fbm(cloudUv * 1.16 + vec2(2.4, 8.1));
  float cloud = smoothstep(0.56, 0.82, cloudBase);
  cloud *= smoothstep(0.0, 0.32, ray.y);
  sky = mix(sky, 0.045 + elevation * 0.015, cloud * 0.58);

  sky += stars(ray) * (1.0 - cloud * 0.88);

  float towardMoon = max(dot(ray, moonDirection), 0.0);
  float moonDisk = smoothstep(0.99935, 0.99972, towardMoon);
  float halo = pow(towardMoon, 40.0) * (1.0 - cloud * 0.52);
  sky += halo * 0.14;
  sky = mix(sky, 0.94, moonDisk * (0.9 - cloud * 0.3));
  return sky;
}

float waveHeight(vec2 position) {
  vec2 p = position * 0.36;
  float wave = 0.0;
  float amplitude = 0.34;
  float speed = 0.68;
  mat2 turn = mat2(0.81, -0.59, 0.59, 0.81);

  for (int layer = 0; layer < WAVE_LAYERS; layer++) {
    float phase = p.x + sin(p.y * 0.72) * 0.48 + u_time * speed;
    float primary = sin(phase);
    float choppy = primary + sin(phase * 2.0 + 0.42) * 0.19;
    wave += choppy * amplitude;
    p = turn * p * 1.68 + vec2(1.7, -0.9);
    amplitude *= 0.52;
    speed *= 1.19;
  }
  return wave;
}

vec3 waterNormal(vec2 position, float distanceFromCamera) {
  float epsilon = 0.045 + min(distanceFromCamera, 90.0) * 0.0012;
  float center = waveHeight(position);
  float xHeight = waveHeight(position + vec2(epsilon, 0.0));
  float zHeight = waveHeight(position + vec2(0.0, epsilon));
  vec3 normal = normalize(vec3(center - xHeight, epsilon * 1.24, center - zHeight));

  float detailFade = 1.0 - smoothstep(14.0, 105.0, distanceFromCamera);
  vec2 microPosition = position * 2.65;
  vec2 microSlope = vec2(
    sin(microPosition.x * 1.13 + microPosition.y * 0.37 + u_time * 1.42),
    sin(microPosition.y * 0.91 - microPosition.x * 0.43 - u_time * 1.17)
  );
  microSlope += vec2(
    sin(microPosition.x * 2.31 - microPosition.y * 0.19 - u_time * 1.86),
    sin(microPosition.y * 2.07 + microPosition.x * 0.24 + u_time * 1.64)
  ) * 0.42;
  normal = normalize(normal + vec3(microSlope.x, 0.0, microSlope.y) * detailFade * 0.075);
  return normal;
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  vec2 screen = (2.0 * frag - u_resolution.xy) / u_resolution.y;
  vec2 pointer = (u_pointer - 0.5) * vec2(1.0, 0.65);

  vec3 cameraOrigin = vec3(pointer.x * 0.26, 1.62 + pointer.y * 0.06, -3.5);
  vec3 cameraTarget = vec3(pointer.x * 0.82, 2.75 + pointer.y * 0.1, 8.0);
  vec3 forward = normalize(cameraTarget - cameraOrigin);
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), forward));
  vec3 up = cross(forward, right);
  vec3 ray = normalize(forward * 1.68 + right * screen.x + up * screen.y);

  vec3 moonDirection = normalize(vec3(0.24, 0.34, 0.91));
  float luminance = skyLuminance(ray, moonDirection);

  if (ray.y < -0.002) {
    float travel = clamp(-cameraOrigin.y / ray.y, 0.0, 320.0);
    vec3 surfacePosition = cameraOrigin + ray * travel;
    for (int intersection = 0; intersection < 3; intersection++) {
      float surfaceHeight = waveHeight(surfacePosition.xz) * 0.18;
      travel = clamp((surfaceHeight - cameraOrigin.y) / ray.y, 0.0, 320.0);
      surfacePosition = cameraOrigin + ray * travel;
    }
    vec3 normal = waterNormal(surfacePosition.xz, travel);
    vec3 reflectedRay = normalize(reflect(ray, normal));
    reflectedRay.y = abs(reflectedRay.y);

    float facing = clamp(dot(-ray, normal), 0.0, 1.0);
    float fresnel = 0.08 + 0.92 * pow(1.0 - facing, 4.0);
    float reflection = skyLuminance(reflectedRay, moonDirection);
    float deepWater = mix(0.012, 0.038, fresnel);
    luminance = deepWater + reflection * (0.42 + fresnel * 0.58);

    float moonAlignment = max(dot(reflectedRay, moonDirection), 0.0);
    float moonGlint = pow(moonAlignment, 460.0);
    float facetNoise = noise2D(surfacePosition.xz * 2.7 + vec2(u_time * 0.16, -u_time * 0.07));
    float brokenLight = 0.2 + pow(facetNoise, 2.8) * 0.8;
    luminance += moonGlint * brokenLight * (0.3 + fresnel * 0.66);

    float pixelSeed = hash21(floor(frag * 0.5) + floor(u_time * 7.0));
    float pixelPath = pow(moonAlignment, 52.0) * (1.0 - smoothstep(38.0, 180.0, travel));
    float pixelGlint = step(0.988, pixelSeed) * pixelPath;
    luminance += pixelGlint * (0.1 + fresnel * 0.16);

    float crest = pow(clamp(1.0 - normal.y, 0.0, 1.0), 3.2);
    luminance += crest * (0.035 + fresnel * 0.045);

    float displacedHeight = waveHeight(surfacePosition.xz);
    float crestEdge = smoothstep(0.34, 0.58, displacedHeight) * (1.0 - smoothstep(0.58, 0.94, normal.y));
    crestEdge *= 1.0 - smoothstep(16.0, 92.0, travel);
    luminance += crestEdge * 0.032;

    float distanceHaze = smoothstep(18.0, 175.0, travel);
    luminance = mix(luminance, 0.105, distanceHaze * 0.54);
  }

  float horizonBand = exp(-abs(ray.y) * 26.0);
  float hazeVariation = noise2D(vec2(screen.x * 1.6 + u_time * 0.006, 4.3));
  luminance = mix(luminance, 0.13 + hazeVariation * 0.018, horizonBand * 0.24);

  float grain = hash21(frag + fract(u_time) * 173.0) - 0.5;
  luminance += grain * 0.009;
  float vignette = smoothstep(1.5, 0.18, length(screen * vec2(0.64, 0.88)));
  luminance *= 0.71 + vignette * 0.29;
  luminance = 1.0 - exp(-max(luminance, 0.0) * 1.3);
  luminance = pow(luminance, 0.92);

  gl_FragColor = vec4(vec3(luminance), 1.0);
}
