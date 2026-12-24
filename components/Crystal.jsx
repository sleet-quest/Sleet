'use client';
import { useEffect, useRef } from 'react';
import s from './Crystal.module.css';

// where each part touches the ground, in crystal units
const FEET = { main: [0, -0.37], base: [0, -0.99], left: [-0.382, -0.354], right: [0.382, -0.354] };
const POSE_DISTANCE = 8;

/**
 * The logo as a turning crystal. `progress` is a ref holding 0 to 1:
 * 0 is the closed mark, 1 has the three ice shards lifted out of the copper base.
 * `pose`, when given, is a ref that places the mark and each part inside a larger box instead:
 * { x, y, unit, open, still, parts: { [name]: { x, y, scale, mix } } }. x and y are px from the box's
 * top left, unit is px per crystal unit, still 1 stops the turning, and mix 1 stands a part on its foot
 * at its own x, y.
 * The still picture stays underneath until the first frame is drawn, and stays for good without WebGL.
 */
export default function Crystal({ progress, pose, className = '' }) {
  const box = useRef(null);

  useEffect(() => {
    const host = box.current;
    let stop = () => {};
    let gone = false;

    (async () => {
      const [T, { crystal }] = await Promise.all([import('three'), import('../lib/crystal/geometry')]);
      if (gone) return;
      let gl;
      try {
        gl = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
      } catch {
        return; // the still picture is already there
      }
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
      gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      gl.toneMapping = T.NoToneMapping;
      gl.debug.checkShaderErrors = process.env.NODE_ENV !== 'production'; // asking blocks the page until the GPU answers
      host.appendChild(gl.domElement);

      const scene = new T.Scene();
      const camera = new T.PerspectiveCamera(26, 1, 0.1, 20);
      const mark = new T.Group();
      scene.add(mark);
      scene.add(new T.HemisphereLight(0xffffff, 0xd5dde0, 2.2));
      const key = new T.DirectionalLight(0xffffff, 1.7);
      key.position.set(2.5, 3, 5);
      scene.add(key);
      const ember = new T.PointLight(0xe08a3c, 2.4, 6);
      ember.position.set(0.6, -1.6, 1.8);
      scene.add(ember);

      const material = new T.MeshStandardMaterial({
        vertexColors: true, flatShading: true, roughness: 0.42, metalness: 0.08, side: T.DoubleSide,
      });
      const parts = {};
      for (const name of ['main', 'left', 'right', 'base']) {
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.BufferAttribute(crystal[name].position, 3));
        g.setAttribute('color', new T.BufferAttribute(crystal[name].color, 3));
        g.computeVertexNormals();
        parts[name] = new T.Mesh(g, material);
        mark.add(parts[name]);
      }
      const lineGeometry = new T.BufferGeometry();
      lineGeometry.setAttribute('position', new T.BufferAttribute(crystal.edges, 3));
      const lineMaterial = new T.LineBasicMaterial({ color: 0xecc48f });
      parts.base.add(new T.LineSegments(lineGeometry, lineMaterial));

      // the still picture is showing, so the shaders can be built without holding up the page
      await gl.compileAsync(scene, camera).catch(() => {});
      if (gone) {
        gl.dispose();
        gl.domElement.remove();
        return;
      }

      let reach = 5.2;
      let w = 1;
      let h = 1;
      const size = () => {
        w = host.clientWidth || 1;
        h = host.clientHeight || 1;
        gl.setSize(w, h, false);
        camera.aspect = w / h;
        // keep the whole mark in frame in tall and wide boxes
        reach = pose ? POSE_DISTANCE : Math.max(5.2, 3.9 / camera.aspect);
        camera.updateProjectionMatrix();
      };
      const ro = new ResizeObserver(size);
      ro.observe(host);
      size();

      const aim = { x: 0, y: 0 };
      const onMove = (e) => {
        aim.x = (e.clientX / window.innerWidth - 0.5) * 0.7;
        aim.y = (e.clientY / window.innerHeight - 0.5) * 0.3;
      };
      window.addEventListener('pointermove', onMove, { passive: true });

      const foot = new T.Vector3();
      const turn = new T.Quaternion();
      const angles = new T.Euler();
      const spin = { x: 0, y: 0 };
      const arrange = (q, t, drift) => {
        const px = h / (2 * POSE_DISTANCE * Math.tan((camera.fov * Math.PI) / 360));
        const free = 1 - q.still;
        const sway = Math.sin(t * 0.45) * 0.22 * drift;
        spin.y += (aim.x + sway + open * 0.9 - spin.y) * 0.06;
        spin.x += (aim.y - spin.x) * 0.06;
        // the parts turn, not the group, so one that has left the group does not swing round it
        mark.rotation.set(0, 0, 0);
        parts.base.position.set(0, 0, 0); // the others are placed by `open` in every frame
        turn.setFromEuler(angles.set(spin.x * free, spin.y * free, 0));
        mark.scale.setScalar(q.unit / px);
        const bob = Math.sin(t * 0.8) * 0.025 * drift * free;
        mark.position.set((q.x - w / 2) / px, (h / 2 - q.y) / px + (bob * q.unit) / px, 0);
        for (const [name, part] of Object.entries(parts)) {
          const to = q.parts[name];
          const tilt = { left: 0.22, right: -0.22 }[name] ?? 0;
          const own = sway * q.still * (1 - to.mix) + (spin.y - open * 0.9) * 0.6 * to.mix;
          part.rotation.set(0, own, open * tilt * (1 - to.mix));
          part.quaternion.premultiply(turn);
          part.position.applyQuaternion(turn);
          part.scale.setScalar(1 + (to.scale - 1) * to.mix);
          foot.set(FEET[name][0], FEET[name][1], 0).multiplyScalar(to.scale).applyQuaternion(part.quaternion);
          part.position.x += ((to.x - q.x) / q.unit - foot.x - part.position.x) * to.mix;
          part.position.y += ((q.y - to.y) / q.unit - foot.y - part.position.y) * to.mix;
          part.position.z *= 1 - to.mix;
        }
        camera.position.z = POSE_DISTANCE;
      };

      let raf = 0;
      let visible = true;
      let open = 0;
      const t0 = performance.now();
      const draw = () => {
        raf = 0;
        const t = (performance.now() - t0) / 1000;
        const want = pose ? pose.current.open : (progress?.current ?? 0);
        open += (want - open) * 0.12;
        const drift = calm.matches ? 0 : 1;
        mark.rotation.y += (aim.x + Math.sin(t * 0.45) * 0.22 * drift + open * 0.9 - mark.rotation.y) * 0.06;
        mark.rotation.x += (aim.y - mark.rotation.x) * 0.06;
        mark.position.y = Math.sin(t * 0.8) * 0.025 * drift - open * 0.16;
        parts.main.position.set(0, open * 0.4, open * 0.1);
        parts.left.position.set(-open * 0.42, open * 0.26, 0);
        parts.left.rotation.z = open * 0.22;
        parts.right.position.set(open * 0.42, open * 0.26, 0);
        parts.right.rotation.z = -open * 0.22;
        camera.position.z = reach * (1 + open * 0.24); // step back so lifted shards stay in frame
        if (pose) arrange(pose.current, t, drift);
        gl.render(scene, camera);
        if (!host.dataset.ready) host.dataset.ready = 'true';
        if (visible && !document.hidden) raf = requestAnimationFrame(draw);
      };
      const wake = () => {
        if (!raf && visible && !document.hidden) raf = requestAnimationFrame(draw);
      };
      const io = new IntersectionObserver(([e]) => {
        visible = e.isIntersecting;
        wake();
      });
      io.observe(host);
      document.addEventListener('visibilitychange', wake);
      wake();

      stop = () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        io.disconnect();
        window.removeEventListener('pointermove', onMove);
        document.removeEventListener('visibilitychange', wake);
        for (const p of Object.values(parts)) p.geometry.dispose();
        lineGeometry.dispose();
        lineMaterial.dispose();
        material.dispose();
        gl.dispose();
        gl.domElement.remove();
        delete host.dataset.ready;
      };
    })();

    return () => {
      gone = true;
      stop();
    };
  }, [progress, pose]);

  return (
    <div ref={box} className={`${s.box} ${className}`} role="img" aria-label="The Sleet crystal">
      <img src="/sleet-logo.webp" alt="" className={s.still} width="528" height="817" fetchPriority="high" />
    </div>
  );
}
