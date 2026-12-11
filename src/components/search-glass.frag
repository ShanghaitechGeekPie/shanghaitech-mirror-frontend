#version 300 es
// Material adapted from aaaa-zhen/glsl-playground, metaball-search.html, 40b3dab.
// The browser supplies the live refracted backdrop. This pass draws the shape and its lighting.
precision highp float;
uniform vec2  uRes;
uniform vec4  uBlob;   // center and half size in device pixels, y down
uniform float uCornerRatio;
uniform vec2 uCorner[55]; // 3 Béziers × 18 segments + endpoint
uniform float uEdge;   // 顶部黑边高度
uniform float uK;      // 融合半径
uniform float uHlAmt, uDpr;
uniform float uShadow;
uniform float uDark;   // 液滴材质 1=贴边黑玻璃 0=落地浅磨砂
uniform float uValid;
uniform float uSurface;
out vec4 outColor;

// Signed distance and normal from the Kyant corner, mirrored to all four sides.
vec4 capsuleDistance(vec2 p){
  vec2 local = p - uBlob.xy;
  if (uCornerRatio <= 1.0) {
    float len = length(local);
    return vec4(len - uBlob.z, local / max(len, 1e-4), 1.0);
  }

  bool vertical = uBlob.z < uBlob.w;
  vec2 halfSize = vertical ? uBlob.wz : uBlob.zw;
  vec2 delta = vertical ? local.yx : local;
  vec2 q = abs(delta) / halfSize.y;
  q.x -= halfSize.x / halfSize.y - uCornerRatio;
  float d;
  vec2 normal;
  if (q.x <= uCorner[0].x) {
    d = q.y - 1.0;
    normal = vec2(0.0, 1.0);
  } else if (q.y <= uCorner[54].y) {
    d = q.x - uCorner[54].x;
    normal = vec2(1.0, 0.0);
  } else {
    float best = 1e10;
    vec2 outward = vec2(0.0, 1.0);
    vec2 residual = vec2(0.0);
    for (int i = 0; i < 54; ++i) {
      vec2 a = uCorner[i], edge = uCorner[i + 1] - a;
      float fraction = clamp(dot(q - a, edge) / max(dot(edge, edge), 1e-10), 0.0, 1.0);
      vec2 v = q - (a + edge * fraction);
      float squared = dot(v, v);
      if (squared < best) {
        best = squared;
        outward = normalize(vec2(-edge.y, edge.x));
        residual = v;
      }
    }
    float len = sqrt(best);
    float side = dot(residual, outward) >= 0.0 ? 1.0 : -1.0;
    d = len * side;
    normal = len > 1e-5 ? residual * (side / len) : outward;
  }
  normal *= sign(delta);
  return vec4(d * halfSize.y, vertical ? normal.yx : normal, 1.0);
}

// ---------- 苹果 sdf_union:梯度感知 smooth min ----------
// QuartzCore ShaderUtils_::sdf_union 逐行翻译
vec4 sdfUnion(vec4 a, vec4 b, float k){
  if (b.w == 0.0) b = vec4(10000.0, 0.0, 0.0, 0.0);     // half 0x70E2
  float kEff = k * clamp(0.5 - 0.5 * dot(a.yz, b.yz), 0.0, 1.0) + 1e-4;
  float h = clamp(0.5 + 0.5 * (b.x - a.x) / kEff, 0.0, 1.0);
  float d = mix(b.x, a.x, h) - kEff * h * (1.0 - h);    // IQ 多项式 smin
  vec2  g = mix(b.yz, a.yz, h);                         // 梯度同步混合
  return vec4(d, normalize(g + vec2(1e-5)), 1.0);
}

void main(){
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);  // y 向下,对齐 UI 坐标

  vec4 bar  = vec4(p.y - uEdge, 0.0, 1.0, 1.0);            // 顶部黑边 = 半平面
  vec4 blob = capsuleDistance(p);
  blob.w = uValid;
  // Preserve a round leading edge where the virtual top bar is clipped.
  // A full-width blend only becomes visible once the drop has emerged.
  float emerged = smoothstep(0.0, uBlob.w, uBlob.y + uBlob.w - uEdge);
  float neck = min(uK * emerged, min(uBlob.z, uBlob.w));
  vec4 s = sdfUnion(bar, blob, neck);
  float d = s.x;
  float aa = max(length(vec2(dFdx(d), dFdy(d))), 1e-3);
  float coverage = 1.0 - smoothstep(-aa * 0.5, aa * 0.5, d);
  float edge = d / uDpr;
  // The package supplies the settled capsule. Fade only the departing drop.
  float dropAlpha = 1.0 - uSurface;
  float shadow = uShadow * exp(-max(edge - 2.0 * s.z, 0.0) / 3.5) * (1.0 - coverage);
  if (coverage <= 0.0) {
    outColor = vec4(0.0, 0.0, 0.0, shadow * dropAlpha);
    return;
  }

  float wb = uValid * clamp(0.5 + 0.5 * (bar.x - blob.x) / (24.0 * uDpr), 0.0, 1.0);
  float darkAmt = mix(1.0, uDark, wb);
  // 高光:浅色版细带 1.1px,key 45° + fill 225° 对角双光,锐掩码 cut 0.52,压缩 norm 8
  float qd  = -d;
  float hw  = 1.1 * uDpr;
  float aaq = aa;
  float band = (1.0 - clamp(qd / hw, 0.0, 1.0))
             * clamp(qd / aaq + 0.5, 0.0, 1.0)
             * clamp((hw - qd) / aaq + 0.5, 0.0, 1.0);
  vec2 kdir = vec2(0.7071, 0.7071);
  float key  = band * clamp((dot(kdir, s.yz) - 0.52) / 0.48, 0.0, 1.0);
  float fill = band * clamp((dot(-kdir, s.yz) - 0.52) / 0.48, 0.0, 1.0);
  key  = key  / (1.0 + (1.0 - key)  * 8.0);
  fill = fill / (1.0 + (1.0 - fill) * 8.0);
  float light = clamp((key + fill) * uHlAmt * mix(1.0, 0.4, darkAmt), 0.0, 1.0);
  vec3 body = mix(vec3(1.0), vec3(0.116), darkAmt);
  vec3 color = mix(body, vec3(1.0), light);
  outColor = dropAlpha * vec4(color * coverage, coverage + shadow * (1.0 - coverage));
}
