#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec2 iResolution;
uniform float iTime;
uniform float u_waveTime;
uniform float u_grainTime;
uniform float u_noiseScale;
uniform vec4 u_ripples[10];
uniform int u_rippleCount;
uniform float u_night;
uniform sampler2D u_creature;

// Ocean Weaves by afl_ext (2017-2024), adapted under the MIT License.
#define PI 3.14159265359
#define DRAG_MULT 0.38
#define WATER_DEPTH 1.0
#define CAMERA_HEIGHT 1.5
#define CAMERA_PROJECTION_DEPTH 1.5
#define BASE_CAMERA_TILT 0.14
#define ITERATIONS_RAYMARCH __ITERATIONS_RAYMARCH__
#define ITERATIONS_NORMAL __ITERATIONS_NORMAL__
#define RAYMARCH_STEPS __RAYMARCH_STEPS__
#define FBM_OCTAVES __FBM_OCTAVES__
#define NIGHT_EPS 0.001

// Palette sampled from the Kucedra sea-hydra artwork and shared with the site UI.
const vec3 KUCEDRA_INK = vec3(0.0314, 0.0510, 0.0471);
const vec3 KUCEDRA_DEEP_WATER = vec3(0.0392, 0.1294, 0.1216);
const vec3 KUCEDRA_MUTED_TEAL = vec3(0.1882, 0.2824, 0.2627);
const vec3 KUCEDRA_TEAL = vec3(0.1569, 0.4275, 0.4078);
const vec3 KUCEDRA_SEA_GLASS = vec3(0.3765, 0.6157, 0.5804);
const vec3 KUCEDRA_PARCHMENT = vec3(0.8196, 0.7529, 0.6235);
const vec3 KUCEDRA_BONE = vec3(0.9412, 0.8824, 0.7725);
const vec2 STAR_LAYOUT_SEED = vec2(37.17, 83.41);

float hash21(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise21(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float value = 0.0;
  float amplitude = 0.5;
  float frequency = 1.0;
  for (int i = 0; i < FBM_OCTAVES; i++) {
    value += amplitude * noise21(p * frequency);
    frequency *= 2.0;
    amplitude *= 0.5;
  }
  return value;
}

mat3 createRotationMatrixAxisAngle(vec3 axis, float angle);

vec2 dirToScreenUV(vec3 dir) {
  vec3 unrotated = createRotationMatrixAxisAngle(
    vec3(1.0, 0.0, 0.0),
    -BASE_CAMERA_TILT
  ) * dir;
  if (unrotated.z <= 0.0) return vec2(-1.0);
  vec2 uv = (unrotated.xy / unrotated.z) * CAMERA_PROJECTION_DEPTH;
  vec2 ndc = uv / vec2(iResolution.x / iResolution.y, 1.0);
  return ndc * 0.5 + 0.5;
}

float star(vec2 screenUv, vec2 cellId, vec2 grid) {
  vec2 seededCell = cellId + STAR_LAYOUT_SEED;
  float rnd = hash21(seededCell);
  if (rnd > 0.8) return 0.0;
  vec2 starPos = vec2(
    hash21(seededCell + vec2(0.37, 0.91)),
    hash21(seededCell + vec2(1.13, 0.29))
  );
  vec2 starUv = (cellId + starPos) / grid;
  vec2 deltaPx = (screenUv - starUv) * iResolution.xy;
  float sizePx = 0.25 + hash21(seededCell + vec2(0.71, 1.47)) * 0.45;
  float d = length(deltaPx);
  float core = smoothstep(sizePx, sizePx * 0.2, d);
  float flickerPhase = hash21(seededCell + vec2(1.91, 0.43)) * 6.28318;
  float flickerSpeed = 0.2 + hash21(seededCell + vec2(0.19, 2.17)) * 0.3;
  float flickerAmount = mix(0.1, 0.35, hash21(seededCell + vec2(2.31, 1.07)));
  float flicker = mix(
    1.0 - flickerAmount,
    1.0 + flickerAmount,
    0.5 + 0.5 * sin(iTime * flickerSpeed + flickerPhase)
  );
  float lumens = mix(1.0, 12.0, hash21(seededCell + vec2(1.61, 2.53)));
  float brightness = mix(0.6, 1.4, lumens / 12.0);
  return core * flicker * brightness;
}

vec2 wavedx(vec2 position, vec2 direction, float frequency, float timeshift) {
  float x = dot(direction, position) * frequency + timeshift;
  float wave = exp(sin(x) - 1.0);
  float dx = wave * cos(x);
  return vec2(wave, -dx);
}

float getripples(vec2 position) {
  float rippleSum = 0.0;
  for (int i = 0; i < 10; i++) {
    if (i >= u_rippleCount) break;
    vec4 ripple = u_ripples[i];
    float age = u_waveTime - ripple.z;
    if (age < 0.0 || age > 12.0) continue;

    float distanceFromRipple = length(position - ripple.xy);
    float phase = distanceFromRipple * 4.0 - age * 3.2;
    float envelope = exp(-0.45 * age) * exp(-distanceFromRipple * 0.16);
    float fadeIn = smoothstep(0.0, 0.3, age);
    rippleSum += ripple.w * envelope * fadeIn * sin(phase);
  }
  return rippleSum;
}

float getwaves_base(vec2 position, int iterations) {
  float wavePhaseShift = length(position) * 0.1;
  vec2 swellDir = normalize(vec2(-0.25, 1.0));
  float swellBias = 0.35;
  float iter = 0.0;
  float frequency = 1.0;
  float timeMultiplier = 2.0;
  float weight = 1.0;
  float sumOfValues = 0.0;
  float sumOfWeights = 0.0;

  for (int i = 0; i < 16; i++) {
    if (i >= iterations) break;
    vec2 direction = normalize(mix(vec2(sin(iter), cos(iter)), swellDir, swellBias));
    vec2 result = wavedx(
      position,
      direction,
      frequency,
      u_waveTime * timeMultiplier + wavePhaseShift
    );
    position += direction * result.y * weight * DRAG_MULT;
    sumOfValues += result.x * weight;
    sumOfWeights += weight;
    weight = mix(weight, 0.0, 0.2);
    frequency *= 1.18;
    timeMultiplier *= 1.07;
    iter += 1232.399963;
  }

  float baseWaves = sumOfValues / sumOfWeights;
  float swellPhase = dot(position, swellDir) * 0.18 - u_waveTime * 0.08;
  float swell = sin(swellPhase);
  vec2 cameraPos = vec2(u_waveTime * 0.2, 1.0);
  float swellFade = smoothstep(28.0, 4.0, length(position - cameraPos));
  return baseWaves + swell * swellFade * 0.35;
}

float getwaves(vec2 position, int iterations) {
  return getwaves_base(position, iterations) + getripples(position);
}

float raymarchwater(vec3 camera, vec3 start, vec3 end, float depth) {
  vec3 position = start;
  vec3 direction = normalize(end - start);
  for (int i = 0; i < RAYMARCH_STEPS; i++) {
    float height = getwaves(position.xz, ITERATIONS_RAYMARCH) * depth - depth;
    if (height + 0.01 > position.y) return distance(position, camera);
    position += direction * (position.y - height);
  }
  return distance(start, camera);
}

vec3 waterNormal(vec2 position, float epsilon, float depth) {
  vec2 offset = vec2(epsilon, 0.0);
  float height = getwaves(position, ITERATIONS_NORMAL) * depth;
  vec3 center = vec3(position.x, height, position.y);
  return normalize(
    cross(
      center - vec3(
        position.x - epsilon,
        getwaves(position - offset, ITERATIONS_NORMAL) * depth,
        position.y
      ),
      center - vec3(
        position.x,
        getwaves(position + offset.yx, ITERATIONS_NORMAL) * depth,
        position.y + epsilon
      )
    )
  );
}

mat3 createRotationMatrixAxisAngle(vec3 axis, float angle) {
  float s = sin(angle);
  float c = cos(angle);
  float oc = 1.0 - c;
  return mat3(
    oc * axis.x * axis.x + c,
    oc * axis.x * axis.y - axis.z * s,
    oc * axis.z * axis.x + axis.y * s,
    oc * axis.x * axis.y + axis.z * s,
    oc * axis.y * axis.y + c,
    oc * axis.y * axis.z - axis.x * s,
    oc * axis.z * axis.x - axis.y * s,
    oc * axis.y * axis.z + axis.x * s,
    oc * axis.z * axis.z + c
  );
}

vec3 getRay(vec2 fragCoord) {
  vec2 uv = ((fragCoord / iResolution) * 2.0 - 1.0)
    * vec2(iResolution.x / iResolution.y, 1.0);
  vec3 projection = normalize(vec3(uv.x, uv.y, CAMERA_PROJECTION_DEPTH));
  return createRotationMatrixAxisAngle(
    vec3(1.0, 0.0, 0.0),
    BASE_CAMERA_TILT
  ) * projection;
}

float intersectPlane(vec3 origin, vec3 direction, vec3 point, vec3 normal) {
  return clamp(
    dot(point - origin, normal) / dot(direction, normal),
    -1.0,
    9991999.0
  );
}

vec3 extraCheapAtmosphere(vec3 rayDirection, vec3 sunDirection) {
  float horizon = 1.0 / (rayDirection.y + 0.1);
  float sunElevation = 1.0 / (sunDirection.y * 11.0 + 1.0);
  float raySun = pow(abs(dot(sunDirection, rayDirection)), 2.0);
  vec3 sunColor = mix(
    vec3(1.0),
    max(vec3(0.0), vec3(1.0) - vec3(5.5, 13.0, 22.4) / 22.4),
    sunElevation
  );
  vec3 blueSky = vec3(12.0, 12.0, 13.0) / 22.4 * sunColor;
  vec3 atmosphere = max(
    vec3(0.0),
    blueSky - vec3(12.0, 12.0, 13.0)
      * 0.002
      * (horizon - 6.0 * sunDirection.y * sunDirection.y)
  );
  atmosphere *= horizon * (0.24 + raySun * 0.24);
  return atmosphere * (1.0 + pow(1.0 - rayDirection.y, 3.0));
}

vec3 getSunDirection() {
  return normalize(vec3(-0.0773502691896258, 0.6, 0.5773502691896258));
}

vec3 getDaySky(vec3 direction) {
  return extraCheapAtmosphere(direction, getSunDirection()) * 0.5;
}

vec2 skyUV(vec3 direction) {
  float u = atan(direction.z, direction.x) / (2.0 * PI) + 0.5;
  float v = clamp(direction.y * 0.5 + 0.5, 0.0, 1.0);
  return vec2(u, v);
}

vec3 getNightSky(vec3 direction) {
  vec2 uv = skyUV(direction);
  vec3 color = mix(
    KUCEDRA_DEEP_WATER,
    KUCEDRA_INK,
    uv.y
  );

  vec2 screenUv = dirToScreenUV(direction);
  if (
    screenUv.x >= 0.0
    && screenUv.x <= 1.0
    && screenUv.y >= 0.35
    && screenUv.y <= 1.0
  ) {
    vec2 grid = vec2(37.0, 27.0);
    vec2 baseCell = floor(screenUv * grid);
    float stars = 0.0;
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2 cell = baseCell + vec2(float(x), float(y));
        if (cell.y < 0.0 || cell.y >= grid.y) continue;
        cell.x = mod(cell.x + grid.x, grid.x);
        stars += star(screenUv, cell, grid);
      }
    }
    color += KUCEDRA_BONE
      * stars
      * smoothstep(0.35, 0.55, screenUv.y);
  }
  return color;
}

vec3 acesTonemap(vec3 color) {
  mat3 m1 = mat3(
    0.59719, 0.07600, 0.02840,
    0.35458, 0.90834, 0.13383,
    0.04823, 0.01566, 0.83777
  );
  mat3 m2 = mat3(
    1.60475, -0.10208, -0.00327,
    -0.53108, 1.10813, -0.07276,
    -0.07367, -0.00605, 1.07602
  );
  vec3 value = m1 * color;
  vec3 numerator = value * (value + 0.0245786) - 0.000090537;
  vec3 denominator = value * (0.983729 * value + 0.4329510) + 0.238081;
  return pow(
    clamp(m2 * (numerator / denominator), 0.0, 1.0),
    vec3(1.0 / 2.2)
  );
}

vec3 kucedraRamp(
  float luminance,
  vec3 shadow,
  vec3 low,
  vec3 middle,
  vec3 highlight
) {
  vec3 color = mix(shadow, low, smoothstep(0.0, 0.28, luminance));
  color = mix(color, middle, smoothstep(0.24, 0.68, luminance));
  return mix(color, highlight, smoothstep(0.62, 1.0, luminance));
}

// Animated Gaussian film grain based on Martin Upitis's film-grain shader.
float gaussian(float value, float mean, float deviation) {
  return (1.0 / (deviation * sqrt(2.0 * 3.1415)))
    * exp(-(((value - mean) * (value - mean)) / (2.0 * (deviation * deviation))));
}

vec4 applyFilmGrain(vec3 color, vec2 fragCoord) {
  float luminance = dot(color, vec3(0.299, 0.587, 0.114));
  vec2 uv = fragCoord * u_noiseScale / iResolution;
  float seed = dot(uv, vec2(12.9898, 78.233));
  float grain = fract(sin(seed) * 43758.5453 + u_grainTime * 1.5);
  float variance = mix(0.75, 0.6, u_night);
  grain = gaussian(grain, 0.0, variance * variance);
  float grainIntensity = mix(0.4, 0.065, u_night);
  luminance += grain * (1.0 - luminance) * grainIntensity;
  luminance = clamp(luminance, 0.0, 1.0);

  vec3 dayColor = kucedraRamp(
    luminance,
    KUCEDRA_MUTED_TEAL,
    KUCEDRA_SEA_GLASS,
    KUCEDRA_PARCHMENT,
    KUCEDRA_BONE
  );
  vec3 nightColor = kucedraRamp(
    luminance,
    KUCEDRA_INK,
    KUCEDRA_DEEP_WATER,
    KUCEDRA_TEAL,
    KUCEDRA_BONE
  );
  return vec4(mix(dayColor, nightColor, u_night), 1.0);
}

vec3 skyColor(vec3 direction) {
  float horizonFactor = smoothstep(0.02, 0.25, direction.y);
  float nightBlend = pow(u_night, mix(0.35, 1.0, horizonFactor));
  if (u_night <= NIGHT_EPS) return getDaySky(direction);
  if (u_night >= 1.0 - NIGHT_EPS) return getNightSky(direction);
  return mix(getDaySky(direction), getNightSky(direction), nightBlend);
}

vec3 renderScene(vec2 fragCoord) {
  vec3 ray = getRay(fragCoord);
  if (ray.y >= 0.0) return acesTonemap(skyColor(ray) * 2.0);

  vec3 origin = vec3(u_waveTime * 0.2, CAMERA_HEIGHT, 1.0);
  float highPlaneHit = intersectPlane(
    origin,
    ray,
    vec3(0.0),
    vec3(0.0, 1.0, 0.0)
  );
  float lowPlaneHit = intersectPlane(
    origin,
    ray,
    vec3(0.0, -WATER_DEPTH, 0.0),
    vec3(0.0, 1.0, 0.0)
  );
  vec3 highHitPosition = origin + ray * highPlaneHit;
  vec3 lowHitPosition = origin + ray * lowPlaneHit;
  float distanceToWater = raymarchwater(
    origin,
    highHitPosition,
    lowHitPosition,
    WATER_DEPTH
  );
  vec3 waterHitPosition = origin + ray * distanceToWater;

  float epsilon = max(0.01, distanceToWater * 0.004);
  vec3 normal = waterNormal(waterHitPosition.xz, epsilon, WATER_DEPTH);
  float distanceBlend = min(1.0, sqrt(distanceToWater * 0.01) * 1.1);
  normal = mix(normal, vec3(0.0, 1.0, 0.0), 0.8 * distanceBlend);

  float fresnelSharp = 0.04 + 0.96 * pow(
    1.0 - max(0.0, dot(-normal, ray)),
    5.0
  );
  float fresnelFlat = 0.04 + 0.96 * pow(
    1.0 - max(0.0, dot(vec3(0.0, 1.0, 0.0), -ray)),
    5.0
  );
  float fresnel = mix(fresnelSharp, fresnelFlat, distanceBlend);

  vec3 reflectionDirection = normalize(reflect(ray, normal));
  reflectionDirection.y = abs(reflectionDirection.y);
  vec3 reflection = skyColor(reflectionDirection);
  vec3 scatteringBase = mix(
    KUCEDRA_TEAL,
    KUCEDRA_DEEP_WATER,
    u_night
  );
  vec3 scattering = scatteringBase * (
    0.2 + (waterHitPosition.y + WATER_DEPTH) / WATER_DEPTH
  );
  vec3 color = fresnel * reflection + scattering;

  vec3 fogColor = mix(
    KUCEDRA_PARCHMENT,
    KUCEDRA_INK,
    u_night
  );
  float fogAmount = 1.0 - exp(-distanceToWater * 0.02);
  color = mix(color, fogColor, fogAmount);
  return acesTonemap(color * mix(1.4, 1.9, u_night));
}

void main() {
  vec2 fragCoord = gl_FragCoord.xy;
  vec4 scene = applyFilmGrain(renderScene(fragCoord), fragCoord);

  vec2 viewportUv = fragCoord / iResolution;
  float viewportAspect = iResolution.x / iResolution.y;
  float creatureHeight = mix(
    0.34,
    0.48,
    smoothstep(0.72, 1.25, viewportAspect)
  );
  float creatureWidth = creatureHeight * 1.5 / viewportAspect;
  float creatureBase = 0.31 + sin(u_waveTime * 0.62) * 0.003;
  vec2 creatureOrigin = vec2(
    0.5 - creatureWidth * 0.5,
    creatureBase
  );
  vec2 creatureUv = (viewportUv - creatureOrigin)
    / vec2(creatureWidth, creatureHeight);
  float creatureBounds = step(0.0, creatureUv.x)
    * step(creatureUv.x, 1.0)
    * step(0.0, creatureUv.y)
    * step(creatureUv.y, 1.0);
  vec4 creature = texture2D(u_creature, creatureUv);
  float creatureWaterline = smoothstep(0.015, 0.1, creatureUv.y);
  float creatureAlpha = creature.a
    * creatureBounds
    * creatureWaterline
    * 0.96;
  scene.rgb = mix(scene.rgb, creature.rgb, creatureAlpha);

  gl_FragColor = vec4(scene.rgb, 1.0);
}
