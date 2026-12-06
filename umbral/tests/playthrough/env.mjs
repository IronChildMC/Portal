const make = () => new Proxy(function () {}, {
  get(t, k) { if (k === Symbol.toPrimitive) return () => 0; if (k === 'then') return undefined; if (!(k in t)) t[k] = make(); return t[k]; },
  set(t, k, v) { t[k] = v; return true; }, apply() { return make(); }, construct() { return make(); },
});
globalThis.document = { createElement: () => make() };
globalThis.window = { innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1, addEventListener() {} };
globalThis.__make = make;
