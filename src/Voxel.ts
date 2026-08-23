import * as THREE from 'three';

// 程序化体素小人（方块堆叠，零美术依赖，方便快速迭代）
// 本地坐标系：脚底在 y=0，正面朝 +Z。
export function makeVoxelChar(color: number): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color });
  const skin = new THREE.MeshLambertMaterial({ color: 0xffcc99 });
  const dark = new THREE.MeshLambertMaterial({ color: 0x222831 });

  const box = (
    w: number,
    h: number,
    d: number,
    m: THREE.Material,
    x: number,
    y: number,
    z: number,
  ) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    g.add(mesh);
  };

  // 腿
  box(0.35, 0.5, 0.35, dark, -0.22, 0.25, 0);
  box(0.35, 0.5, 0.35, dark, 0.22, 0.25, 0);
  // 身体
  box(0.8, 0.6, 0.45, mat, 0, 0.8, 0);
  // 手臂
  box(0.22, 0.5, 0.22, mat, -0.52, 0.85, 0);
  box(0.22, 0.5, 0.22, mat, 0.52, 0.85, 0);
  // 头
  box(0.5, 0.5, 0.5, skin, 0, 1.35, 0);
  // 朝向标记（眼睛，放在 +Z 面）
  box(0.12, 0.12, 0.06, dark, -0.12, 1.42, 0.26);
  box(0.12, 0.12, 0.06, dark, 0.12, 1.42, 0.26);

  return g;
}
