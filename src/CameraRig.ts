import * as THREE from 'three';
import { CAMERA } from './constants';

// 倾斜俯视相机（约 55°），平滑跟随目标点。
export class CameraRig {
  camera: THREE.PerspectiveCamera;
  private target = new THREE.Vector3();
  private desired = new THREE.Vector3();

  constructor() {
    this.camera = new THREE.PerspectiveCamera(
      50,
      window.innerWidth / window.innerHeight,
      0.1,
      300,
    );
    this.camera.position.set(0, CAMERA.height, CAMERA.back);
    this.camera.lookAt(0, 0, 0);
  }

  follow(pos: THREE.Vector3) {
    this.desired.set(pos.x, CAMERA.height, pos.z + CAMERA.back);
    this.camera.position.lerp(this.desired, CAMERA.lerp);
    this.target.lerp(pos, CAMERA.lerp);
    this.camera.lookAt(this.target);
  }

  // Turbo 速度感：拉大视场角（FOV 由 Game 端平滑后传入）
  setBoost(ratio: number) {
    const fov = THREE.MathUtils.lerp(CAMERA.fovBase, CAMERA.fovBoost, Math.max(0, Math.min(1, ratio)));
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  resize(w: number, h: number) {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
}
