#version 300 es
// Waves, after the design's waveRenderer. The design draws seven ribbons as
// triangle strips from each upper edge to below the frame; here each pixel
// finds the frontmost ribbon whose edge lies above it. Edges come from the
// contours table, exported from the design's own paths; colors stay
// attached to each ribbon's surface as it rises and falls.
precision highp float;

in vec2 uv;
out vec4 pixel;

uniform float phase;
// Row i: ribbon i's upper edge across the art, in 16 bits over red and green.
uniform sampler2D contours;
// The edge heights the table spans.
uniform float low, range;
// Each ribbon's gradient: its axis, up to four evenly spaced colors, and
// how many intervals they make.
uniform vec4 axes[7];
uniform vec3 stops[28];
uniform float intervals[7];

const vec2 size = vec2(1200.0, 820.0);

// Ribbon i's upper edge at x, as the design's polyline has it.
float edge(int i, float x) {
    int columns = textureSize(contours, 0).x;
    float column = clamp(x / size.x, 0.0, 1.0) * float(columns - 1);
    int left = int(floor(column));
    int right = min(left + 1, columns - 1);
    vec2 a = texelFetch(contours, ivec2(left, i), 0).rg;
    vec2 b = texelFetch(contours, ivec2(right, i), 0).rg;
    float ha = (a.r * 65280.0 + a.g * 255.0) / 65535.0;
    float hb = (b.r * 65280.0 + b.g * 255.0) / 65535.0;
    return low + range * mix(ha, hb, fract(column));
}

// Each ribbon moves on its own. Integer harmonics meet at the loop
// boundary, and at time zero the offset is zero.
float lift(int i, float x) {
    float a = x * 0.004 + float(i) * 0.74;
    float b = x * 0.006 - float(i) * 0.53;
    return 11.0 * (sin(a + phase) - sin(a)) + 4.0 * (sin(b - 2.0 * phase) - sin(b));
}

// Ribbon i's color at point p of its surface.
vec3 paint(int i, vec2 p) {
    vec4 axis = axes[i];
    vec2 delta = axis.zw - axis.xy;
    float t = clamp(dot(p - axis.xy, delta) / dot(delta, delta), 0.0, 1.0) * intervals[i];
    int stop = min(int(t), 2);
    return mix(stops[i * 4 + stop], stops[i * 4 + stop + 1], t - float(stop));
}

void main() {
    vec2 p = uv * size;
    // The first ribbon starts above the frame and fills it.
    vec3 color = paint(0, p - vec2(0.0, lift(0, p.x)));
    for (int i = 1; i < 7; i++) {
        float rise = lift(i, p.x);
        float below = p.y - (edge(i, p.x) + rise);
        // Antialias the edge over about one pixel.
        float coverage = clamp(below / max(fwidth(below), 1e-4) + 0.5, 0.0, 1.0);
        color = mix(color, paint(i, p - vec2(0.0, rise)), coverage);
    }
    // Stationary dither avoids flicker in the broad gradients.
    float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584))));
    pixel = vec4(color + (grain - 0.5) * 0.035, 1.0);
}
