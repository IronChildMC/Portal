const make = () => new Proxy(function () {}, {
  get(t, k) {
    if (k === Symbol.toPrimitive) return () => 0;
    if (k === 'then') return undefined;
    if (!(k in t)) t[k] = make();
    return t[k];
  },
  set(t, k, v) { t[k] = v; return true; },
  apply() { return make(); },
  construct() { return make(); },
});
export const AmbientLight = make(), BoxGeometry = make(), BufferGeometry = make(), CanvasTexture = make(),
  Color = make(), CylinderGeometry = make(), Float32BufferAttribute = make(), Frustum = make(), Group = make(),
  Matrix4 = make(), Mesh = make(), MeshBasicMaterial = make(), MeshLambertMaterial = make(),
  PerspectiveCamera = make(), Plane = make(), PlaneGeometry = make(), PointLight = make(),
  Scene = make(), ShaderMaterial = make(), Vector2 = make(), Vector3 = make(), Vector4 = make(),
  WebGLRenderTarget = make(), WebGLRenderer = make();
export const RepeatWrapping = 1000, SRGBColorSpace = 'srgb';
