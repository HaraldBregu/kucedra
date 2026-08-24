#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

#define FIELD_STEPS __FIELD_STEPS__

uniform vec2 u_resolution;
uniform vec2 u_pointer;
uniform float u_time;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fieldNoise(vec2 p) {
  float value = 0.0;
  float amplitude = 0.52;
  mat2 rotation = mat2(0.82, -0.57, 0.57, 0.82);
  for (int octave = 0; octave < 4; octave++) {
    value += amplitude * valueNoise(p);
    p = rotation * p * 1.94 + 1.7;
    amplitude *= 0.48;
  }
  return value;
}

float contour(float value, float width) {
  float interval = abs(fract(value) - 0.5);
  return 1.0 - smoothstep(width, width + 0.026, interval);
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  vec2 uv = (2.0 * frag - u_resolution.xy) / min(u_resolution.x, u_resolution.y);
  vec2 pointer = (u_pointer - 0.5) * vec2(0.18, 0.12);
  vec3 color = vec3(0.030, 0.038, 0.036);
  vec3 signalTint = vec3(0.46, 0.53, 0.47);
  vec3 warmTint = vec3(0.55, 0.53, 0.40);
  float accumulation = 0.0;
  float depthTotal = 0.0;

  for (int layer = 0; layer < FIELD_STEPS; layer++) {
    float z = float(layer) / float(FIELD_STEPS - 1);
    vec2 p = uv * (0.86 + z * 1.18);
    p += vec2(-0.34 + z * 0.28, 0.08 - z * 0.17);
    p += pointer * (0.38 + z * 0.42);

    float drift = u_time * (0.23 + z * 0.11);
    float turbulence = fieldNoise(p * 1.18 + vec2(drift, -drift * 0.42));
    float potential =
      sin(p.x * 2.14 + turbulence * 2.55 + drift) +
      cos(p.y * 1.72 - turbulence * 1.68 - drift * 0.7) +
      0.48 * sin(dot(p, vec2(1.15, -1.37)) + turbulence * 3.1);

    float iso = contour(potential * 0.27 + z * 0.21, 0.036 + z * 0.008);
    vec2 orbitPoint = (p - vec2(0.56, -0.05)) * vec2(1.0, 1.58);
    float orbitDistance = abs(length(orbitPoint) - (0.63 + z * 0.055));
    float orbit = 1.0 - smoothstep(0.008, 0.021 + z * 0.009, orbitDistance);
    float envelope = 1.0 - smoothstep(0.25, 1.7, length(p - vec2(0.32, -0.03)));
    float depth = (1.0 - z) * 0.76 + 0.24;
    float signal = (iso * 0.72 + orbit * 0.34) * envelope * depth;

    accumulation += signal;
    depthTotal += orbit * depth;
  }

  accumulation /= float(FIELD_STEPS) * 0.34;
  depthTotal /= float(FIELD_STEPS) * 0.26;
  float radialHaze = exp(-1.15 * length(uv - vec2(0.52, -0.02)));
  color += signalTint * accumulation * 0.40;
  color += warmTint * depthTotal * 0.10;
  color += vec3(0.085, 0.105, 0.093) * radialHaze * 0.44;

  float grain = hash21(frag + floor(u_time * 19.0)) - 0.5;
  color += grain * 0.010;
  color *= 1.0 - 0.15 * smoothstep(0.58, 1.75, length(uv));
  color = pow(color, vec3(0.94));
  gl_FragColor = vec4(color, 1.0);
}
