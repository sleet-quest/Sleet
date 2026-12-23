'use client';
import { useEffect, useRef } from 'react';
import s from './Crystal.module.css';

/**
 * The logo as a turning crystal. `progress` is a ref holding 0 to 1:
 * 0 is the closed mark, 1 has the three ice shards lifted out of the copper base.
 * The PNG stays underneath until the first frame is drawn, and stays for good without WebGL.
 */
export default function Crystal({ progress, className = '' }) {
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
        return; // the PNG is already there
      }
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
      gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      gl.toneMapping = T.NoToneMapping;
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

      let reach = 5.2;
      const size = () => {
        const w = host.clientWidth || 1;
        const h = host.clientHeight || 1;
        gl.setSize(w, h, false);
        camera.aspect = w / h;
        // keep the whole mark in frame in tall and wide boxes
        reach = Math.max(5.2, 3.9 / camera.aspect);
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

      let raf = 0;
      let visible = true;
      let open = 0;
      const t0 = performance.now();
      const draw = () => {
        raf = 0;
        const t = (performance.now() - t0) / 1000;
        const want = progress?.current ?? 0;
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
        gl.render(scene, camera);
        host.dataset.ready = 'true';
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
  }, [progress]);

  return (
    <div ref={box} className={`${s.box} ${className}`} role="img" aria-label="The Sleet crystal">
      <img src="/sleet-logo.png" alt="" className={s.still} width="528" height="817" />
    </div>
  );
}
