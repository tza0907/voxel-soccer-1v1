import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { FIELD, GROUPS, COLORS } from './constants';

// 构建体素风格的球场：草地、边线、围栏（球门口留缺口）、球门（门柱+横梁+网）、顶棚（防止球飞出）。
export function buildField(scene: THREE.Scene, world: RAPIER.World) {
  const { halfX, halfZ, wallHeight, goalHalfWidth, crossbarY, wallThick } = FIELD;

  // 草地
  const ground = new THREE.Mesh(
    new THREE.BoxGeometry(halfX * 2, 1, halfZ * 2),
    new THREE.MeshLambertMaterial({ color: COLORS.grass }),
  );
  ground.position.y = -0.5;
  ground.receiveShadow = true;
  scene.add(ground);

  // 物理地面
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(halfX, 0.5, halfZ)
      .setTranslation(0, -0.5, 0)
      .setFriction(0.9)
      .setCollisionGroups(GROUPS.GROUND),
  );

  // 中线 + 中圈（视觉）
  const lineMat = new THREE.MeshBasicMaterial({ color: COLORS.line });
  const cl = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.02, halfZ * 2), lineMat);
  cl.position.y = 0.01;
  scene.add(cl);
  const circle = new THREE.Mesh(
    new THREE.RingGeometry(2.6, 2.75, 40),
    new THREE.MeshBasicMaterial({ color: COLORS.line, side: THREE.DoubleSide }),
  );
  circle.rotation.x = -Math.PI / 2;
  circle.position.y = 0.01;
  scene.add(circle);

  // 围栏材质
  const wallMat = new THREE.MeshLambertMaterial({
    color: 0x14501f,
    transparent: true,
    opacity: 0.45,
  });

  const addWall = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    m.position.set(x, y, z);
    scene.add(m);
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2)
        .setTranslation(x, y, z)
        .setRestitution(0.8)
        .setCollisionGroups(GROUPS.WALL),
    );
  };

  // 上下两条边界（z = ±halfZ），整条
  addWall(halfX * 2 + wallThick * 2, wallHeight, wallThick, 0, wallHeight / 2, halfZ + wallThick / 2);
  addWall(halfX * 2 + wallThick * 2, wallHeight, wallThick, 0, wallHeight / 2, -halfZ - wallThick / 2);

  // 左右两条边界（x = ±halfX），球门口留缺口（视觉墙，球可穿过）
  const sideLen = halfZ - goalHalfWidth;
  const sideCz = (goalHalfWidth + halfZ) / 2;
  [-1, 1].forEach((sx) => {
    const x = sx * (halfX + wallThick / 2);
    addWall(wallThick, wallHeight, sideLen, x, wallHeight / 2, sideCz);
    addWall(wallThick, wallHeight, sideLen, x, wallHeight / 2, -sideCz);
    // 球门后方挡网（球撞墙反弹，不会飞出）
    addWall(wallThick, wallHeight, halfZ * 2, sx * (halfX + 1.2), wallHeight / 2, 0);
    // 球门口缺口腔加一道“只挡玩家”的隐形墙：防止玩家从球门口跑出场地，
    // 但球可穿过（PKEEP 组不与球碰撞），球门开口视觉保留、球仍能进门
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(wallThick / 2, wallHeight / 2, goalHalfWidth)
        .setTranslation(x, wallHeight / 2, 0)
        .setCollisionGroups(GROUPS.PKEEP),
    );
  });

  // 顶棚（不可见，纯碰撞，限制球高；抬高到 10 让高空球也不易飞出）
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(halfX, 0.1, halfZ)
      .setTranslation(0, 10, 0)
      .setCollisionGroups(GROUPS.WALL),
  );

  // 球门：门柱 + 横梁 + 网（视觉）
  const postMat = new THREE.MeshLambertMaterial({ color: COLORS.post });
  [-1, 1].forEach((sx) => {
    const x = sx * halfX;
    [-goalHalfWidth, goalHalfWidth].forEach((z) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, crossbarY, 0.2), postMat);
      post.position.set(x, crossbarY / 2, z);
      scene.add(post);
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(0.1, crossbarY / 2, 0.1)
          .setTranslation(x, crossbarY / 2, z)
          .setRestitution(0.6)
          .setCollisionGroups(GROUPS.POST),
      );
    });
    const cb = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, goalHalfWidth * 2), postMat);
    cb.position.set(x, crossbarY, 0);
    scene.add(cb);
    const net = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, crossbarY, goalHalfWidth * 2),
      new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true }),
    );
    net.position.set(x + sx * 0.7, crossbarY / 2, 0);
    scene.add(net);
  });
}
