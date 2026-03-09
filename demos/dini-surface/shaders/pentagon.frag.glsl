// (2,3,7) triangle tiling on Dini's surface.
//
// Pipeline: surface UVs → (u, v) → upper half-plane → (2,3,7) tiling
//
// The UHP map uses polar coordinates (ρ, α) from the origin, α from y-axis:
//   α(v)    — sin(α) = sin(t)sin(v)/√E,  cos(α) = cos(t)/√E
//   ρ(u,v)  = exp(cos(t)·u + g(v))
//
// E(v) = sin²(t)sin²(v) + cos²(t)
// g(v) is precomputed on the CPU and passed as a 1D lookup texture.

uniform float uTwist;
uniform sampler2D uLookup;
uniform float uUMax;
uniform float uTime;

// =====================================================================
// Coordinate mapping: UV → Upper Half Plane
// =====================================================================

vec2 uvToUHP(vec2 uv) {
    float u = uv.x * uUMax;
    float eps = 0.05;
    float v = eps + uv.y * (PI * 0.5 - eps);

    float sinT = sin(uTwist);
    float cosT = cos(uTwist);
    float sinV = sin(v);

    // E(v) = sin²(t)sin²(v) + cos²(t)
    float E = sinT * sinT * sinV * sinV + cosT * cosT;
    float sqrtE = sqrt(E);

    // Sample g(v) from lookup texture
    // Texture covers v ∈ [eps, π/2] mapped to texCoord [0, 1]
    float texCoord = uv.y;
    float gV = texture(uLookup, vec2(texCoord, 0.5)).r;

    // ρ = exp(cos(t) · u + g(v))
    float rho = exp(cosT * u + gV);

    // UHP cartesian: x = ρ sin(α), y = ρ cos(α)
    // sin(α) = sin(t)sin(v)/√E,  cos(α) = cos(t)/√E
    return vec2(rho * sinT * sinV / sqrtE, rho * cosT / sqrtE);
}

// =====================================================================
// (2,3,7) triangle tiling in the upper half-plane
// =====================================================================

const vec3 CREAM = vec3(0.85, 0.8, 0.75);
const vec3 SLATE = vec3(0.35, 0.4, 0.45);

struct HalfSpaceVert {
    float x;
    float side;
};

struct HalfSpaceCirc {
    float center;
    float radius;
    float side;
};

vec2 reflectInto(vec2 z, HalfSpaceVert h, inout int count) {
    if ((z.x - h.x) * h.side < 0.0) return z;
    z.x = 2.0 * h.x - z.x;
    count++;
    return z;
}

vec2 reflectInto(vec2 z, HalfSpaceCirc h, inout int count) {
    vec2 rel = z - vec2(h.center, 0.0);
    float dist2 = dot(rel, rel);

    if ((dist2 - h.radius * h.radius) * h.side > 0.0) return z;

    // Circle inversion
    z.x -= h.center;
    z = z / h.radius;
    z = z / dot(z, z);
    z = z * h.radius;
    z.x += h.center;
    count++;
    return z;
}

vec4 tilingColor(vec2 z) {
    // The (2,3,7) triangle: three mirror edges
    HalfSpaceVert left = HalfSpaceVert(0.0, -1.0);             // x > 0
    HalfSpaceCirc bottom = HalfSpaceCirc(0.0, 1.0, 1.0);       // outside unit circle
    HalfSpaceCirc third = HalfSpaceCirc(-0.7665, 1.533, -1.0); // inside this circle

    int foldCount = 0;
    for (int i = 0; i < 300; i++) {
        vec2 z0 = z;
        z = reflectInto(z, left, foldCount);
        z = reflectInto(z, bottom, foldCount);
        z = reflectInto(z, third, foldCount);
        if (length(z - z0) < 0.0001) break;
    }

    // Color by parity
    float parity = mod(float(foldCount), 2.0);
    vec3 color = (parity < 0.5) ? CREAM : SLATE;

    return vec4(color, 1.0);
}

// =====================================================================

void main() {
    vec2 z = uvToUHP(vMapUv);
    csm_DiffuseColor = tilingColor(z);
}
