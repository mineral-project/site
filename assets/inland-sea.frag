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

// How far a point sits inside the line from a to b, in pixels.
float inside(vec2 p, vec2 a, vec2 b) {
  vec2 along = normalize(b - a);
  return dot(p - a, vec2(-along.y, along.x));
}

// The painted boat's outline, measured from its waterline. Positive inside.
float outline(vec2 d) {
  float sails = max(inside(d, vec2(8.5, -69.), vec2(38., -12.)), 6. - d.x);
  sails = min(min(sails, inside(d, vec2(-46., -13.), vec2(4.5, -88.))), -8. - d.y);
  float mast = min(min(d.x - 3.5, 6. - d.x), min(d.y + 96., -8. - d.y));
  float pennant = min(min(d.x - 5., 15. - d.x), min(d.y + 80., -76. - d.y));
  float hull = min(inside(d, vec2(-35., 0.), vec2(-49., -10.)), inside(d, vec2(46., -9.5), vec2(33., 0.)));
  hull = min(hull, min(d.y + 11., 1. - d.y));
  return max(max(sails, mast), max(pennant, hull));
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
  vec2 boat = tall ? vec2(373., 1457.) : vec2(724., 775.);
  float scale = tall ? 1.08 : 1.;
  vec2 d = p - boat;
  float t = seconds;
  float swell = sin(p.y * .071 + 1.25 * t) + .48 * sin(p.y * .14 - 1.9 * t);
  float ripple = sin(p.x * .026 + p.y * .15 - 1.6 * t);
  vec2 current = vec2((1. + 5. * depth) * swell, depth * ripple * 1.3);
  vec2 bob = vec2(5. * sin(t * .35), 1.8 * sin(2. * t) + .8 * sin(3.7 * t));
  // Only the reflection drifts with the boat.
  current.x += bob.x * (1. - smoothstep(45., 90., abs(d.x))) * smoothstep(-6., 10., d.y) * (1. - smoothstep(40., 110., d.y));

  // Paint out the original boat with the water on either side of it. Its
  // shadow at the waterline stays with the reflection.
  vec2 source = p + lake * current;
  vec2 hole = (source - boat) / scale;
  vec3 beside = texture(painting, (source + vec2(hole.x < 4.5 ? -64. : 64., 0.) * scale) / size).rgb;
  float cover = smoothstep(-8., -3., outline(hole)) * (1. - smoothstep(-2., 1., hole.y));
  color = mix(texture(painting, source / size).rgb, beside, cover);
  float offset = (p.x - (tall ? 614. : 1220.) - 18. * swell) / (40. + depth * 95.);
  float sparkle = .5 + .5 * sin(p.x * .06 + 2.35 * p.y + t * 2.9);
  color += lake * exp(-offset * offset) * sparkle * vec3(.18, .14, .09);
  if (night) color += lake * rain(p) * vec3(.14, .16, .2);

  // The boat rocks as one piece on its own layer.
  d += bob + vec2(d.y, -d.x) * .019 * sin(t * 1.22);
  color = mix(color, texture(painting, (boat + d) / size).rgb, smoothstep(-1., .4, outline(d / scale)));
  pixel = vec4(color, 1.);
}
