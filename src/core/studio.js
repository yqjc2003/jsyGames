import * as T from '../vendor/three.js';
export function studio(width, height) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { antialias: true, alpha: true });
  if (!context) return null;
  const renderer = new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.setSize(width, height, false);
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(0, width, height, 0, 1, 3000);
  camera.position.z = 1500;
  scene.add(new T.HemisphereLight(0xfffaff, 0xffdecf, 1.65));
  const sun = new T.DirectionalLight(0xfff6df, 2.1);
  sun.position.set(-4, 7, 5);
  scene.add(sun);
  const sphere = new T.SphereGeometry(1, 20, 14),
    cube = new T.BoxGeometry(),
    materials = new Map();
  // 用渐尖、弯曲的花瓣曲面表现花脉与卷边。
  const petal = new T.PlaneGeometry(2, 2, 12, 16);
  const vertices = petal.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i),
      y = vertices.getY(i);
    vertices.setXYZ(
      i,
      x * Math.sqrt(1 - y * y) * (1 + 0.24 * y),
      y,
      0.62 * x * x * (1 - y * y) + 0.27 * y * y + 0.07 * Math.cos(13 * x)
    );
  }
  petal.computeVertexNormals();
  const tints = [];
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i),
      y = vertices.getY(i);
    const light = 0.81 + 0.17 * y + 0.034 * Math.cos(x * 38);
    tints.push(light + 0.13, light, light + 0.07);
  }
  petal.setAttribute('color', new T.Float32BufferAttribute(tints, 3));
  function shape(parent, x, y, z, w, h, d, color, geo = sphere) {
    const key = geo === petal ? 'petal' + color : color;
    if (!materials.has(key))
      materials.set(key, new T.MeshStandardMaterial({ color, roughness: 0.71, vertexColors: geo === petal }));
    const obj = new T.Mesh(geo, materials.get(key));
    parent.add(obj);
    obj.position.set(x, y, z);
    obj.scale.set(w, h, d);
    return obj;
  }
  function group(parent, x, y, z) {
    const obj = new T.Group();
    parent.add(obj);
    obj.position.set(x, y, z);
    return obj;
  }
  function paint(ctx) {
    renderer.render(scene, camera);
    ctx.drawImage(canvas, 0, 0, width, height);
  }
  function destroy() {
    petal.dispose();
    sphere.dispose();
    cube.dispose();
    materials.forEach((m) => m.dispose());
    renderer.dispose();
    renderer.forceContextLoss();
  }
  return { petal, scene, shape, group, paint, destroy, box: (...args) => shape(...args, cube) };
}
