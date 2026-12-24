// The few three.js objects every scene is made of, from facets in lib/stage/solid.js.
// Everything a kit makes is freed by its dispose().
import { FOV, LIGHT } from './still.js';
import { linear, unit } from './solid.js';

export function createKit(T) {
  const bin = new Set();
  const keep = (thing) => { bin.add(thing); return thing; };
  const facets = keep(new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.62, metalness: 0 }));

  /** Facets of three or four points as a plain buffer. */
  const geometry = (faces) => {
    const position = [];
    const color = [];
    for (const [c, ...points] of faces) {
      const rgb = linear(c);
      for (let i = 1; i < points.length - 1; i++) {
        for (const p of [points[0], points[i], points[i + 1]]) {
          position.push(...p);
          color.push(...rgb);
        }
      }
    }
    const g = keep(new T.BufferGeometry());
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(position), 3));
    g.setAttribute('color', new T.BufferAttribute(new Float32Array(color), 3));
    return g;
  };
  const hex = (c) => new T.MeshBasicMaterial({ color: c });

  return {
    T,
    geometry,
    solid: (faces, material = facets) => new T.Mesh(geometry(faces), material),
    /** Facets that keep their own colour whatever the light does. */
    plain: (faces) => new T.Mesh(geometry(faces), keep(new T.MeshBasicMaterial({ vertexColors: true }))),
    /** A dark plane on the snow: the shadow under something. */
    shade: (faces, opacity) => {
      const m = keep(hex(faces[0][0]));
      Object.assign(m, { transparent: true, opacity, depthWrite: false });
      return new T.Mesh(geometry(faces), m);
    },
    lines: (pairs, colour) => {
      const g = keep(new T.BufferGeometry());
      g.setAttribute('position', new T.BufferAttribute(new Float32Array(pairs.flat(2)), 3));
      return new T.LineSegments(g, keep(new T.LineBasicMaterial({ color: colour })));
    },
    /** New facets for a mesh; the old ones are freed at once. */
    reshape: (mesh, faces) => {
      bin.delete(mesh.geometry);
      mesh.geometry.dispose();
      mesh.geometry = geometry(faces);
    },
    stand: (light = LIGHT) => {
      const scene = new T.Scene();
      const { key, fill, copper } = light;
      scene.add(new T.HemisphereLight(fill.sky, fill.ground, fill.power));
      const sun = new T.DirectionalLight(key.colour, key.power);
      sun.position.set(...unit(key.from));
      scene.add(sun);
      const ember = new T.PointLight(copper.colour, copper.power, copper.reach);
      ember.position.set(...copper.at);
      scene.add(ember);
      return { scene, camera: new T.PerspectiveCamera(FOV, 1, 0.1, 60) };
    },
    keep,
    dispose: () => { for (const thing of bin) thing.dispose(); bin.clear(); },
  };
}
