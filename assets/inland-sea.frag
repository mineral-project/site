#version 300 es
// The site illustration has one painted layer per time of day. Work in the
// painting's coordinates so its fine shoreline stays still at every crop.
precision highp float;
in vec2 uv;
out vec4 pixel;
uniform sampler2D painting;
uniform float seconds;
uniform bool night;

// Adapted from the expanding rings in Mineral Design Studio's sea.js.
float rain(vec2 p) {
  vec2 grid = p / vec2(104., 49.);
  float seed = fract(52.982 * fract(dot(floor(grid), vec2(.06711, .00584))));
  float time = seconds * .29 + seed;
  float age = fract(time) * 4.;
  if (age >= 1.) return 0.;
  vec2 center = .5 + .21 * sin(seed * vec2(32., 53.) + floor(time) * .7854);
  float ring = length((fract(grid) - center) * vec2(104., 171.)) - 26. * sqrt(age);
  return (1. - smoothstep(.3, 2.2, abs(ring))) * sin(age * 3.14159);
}

vec3 sky(vec2 p, vec2 size, bool tall, vec3 color) {
  vec2 origin = tall ? vec2(176., 1119.) : vec2(271., 412.);
  vec2 extent = vec2(tall ? 82. : 104., 31.);
  vec2 d = p - origin;
  // Fill only dark flecks, keeping the paper texture between the birds.
  if (abs(d.x) < extent.x + 6. && abs(d.y) < 38.) {
    vec3 above = texture(painting, (p - vec2(0., 70.)) / size).rgb;
    vec3 below = texture(painting, (p + vec2(0., 70.)) / size).rgb;
    vec3 fill = (above + below) * .5;
    color = mix(color, fill, smoothstep(.02, .065, fill.g - color.g));
  }
  // Carry just the dark brush strokes across the sky. Leave the moon clear.
  if (night) return color;
  d.x = mod(d.x - seconds * size.x / 66. + size.x * .5, size.x) - size.x * .5;
  d.y += 13. * sin(seconds * .32) + 4. * sin(seconds * .87 + d.x * .025);
  d.y += 2.2 * sin(seconds * 4.3 + d.x * .19);
  if (abs(d.x) < extent.x && abs(d.y) < extent.y) {
    vec2 samplePoint = origin + d;
    vec3 ink = texture(painting, samplePoint / size).rgb;
    vec3 clear = texture(painting, (samplePoint - vec2(0., 65.)) / size).rgb;
    float density = smoothstep(.07, .25, clear.r - ink.r);
    float edges = smoothstep(.07, .15, min(uv.x, 1. - uv.x));
    float center = tall ? 1. : smoothstep(.16, .26, abs(uv.x - .5));
    color = mix(color, ink, density * edges * center);
  }
  return color;
}

void main() {
  vec2 size = vec2(textureSize(painting, 0));
  bool tall = size.y > size.x;
  vec2 p = uv * size;
  float horizon = tall ? 1341. : 676.;
  vec3 color = texture(painting, uv).rgb;
  if (p.y < horizon) {
    if (abs(p.y - (tall ? 1119. : 412.)) < 60.) color = sky(p, size, tall, color);
    pixel = vec4(color, 1.);
    return;
  }

  float depth = (p.y - horizon) / (size.y - horizon);
  float bank = tall ? mix(.13, .43, depth) : mix(.16, .29, depth);
  float lake = smoothstep(bank, bank + .04, min(uv.x, 1. - uv.x)) * smoothstep(0., .04, depth);
  vec2 d = p - (tall ? vec2(373., 1457.) : vec2(724., 775.));
  float t = seconds;
  float swell = sin(p.y * .071 + 1.25 * t) + .48 * sin(p.y * .14 - 1.9 * t);
  float ripple = sin(p.x * .026 + p.y * .15 - 1.6 * t);
  vec2 current = vec2((1. + 5. * depth) * swell, depth * ripple * 1.3);
  float boat = (1. - smoothstep(52., 78., abs(d.x))) * (1. - smoothstep(4., 28., d.y));
  vec2 roll = vec2(d.y, -d.x) * .019 * sin(t * 1.22);
  vec2 bob = vec2(5. * sin(t * .35), 1.8 * sin(2. * t) + .8 * sin(3.7 * t));
  current += bob * (1. - smoothstep(45., 90., abs(d.x))) * (1. - smoothstep(40., 110., d.y));
  color = texture(painting, (p + lake * mix(current, bob + roll, boat)) / size).rgb;
  float offset = (p.x - (tall ? 614. : 1220.) - 18. * swell) / (40. + depth * 95.);
  float sparkle = .5 + .5 * sin(p.x * .06 + 2.35 * p.y + t * 2.9);
  color += lake * exp(-offset * offset) * sparkle * vec3(.18, .14, .09);
  if (night) color += lake * (1. - boat) * rain(p) * vec3(.14, .16, .2);
  pixel = vec4(color, 1.);
}
