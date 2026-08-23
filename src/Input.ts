import * as THREE from 'three';

// 键鼠输入。后续联机时，这里产出的“输入指令”会作为预测/回放单元。
export class InputManager {
  private down = new Set<string>();
  ndc = new THREE.Vector2(0, 0); // 鼠标归一化设备坐标
  private dom: HTMLElement;

  constructor(dom: HTMLElement) {
    this.dom = dom;
    window.addEventListener('keydown', (e) => {
      this.down.add(e.code);
      if (e.code === 'Space') e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    dom.addEventListener('mousemove', (e) => {
      const r = dom.getBoundingClientRect();
      this.ndc.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      this.ndc.y = -(((e.clientY - r.top) / r.height) * 2 - 1);
    });
    window.addEventListener('blur', () => this.down.clear());
  }

  has(code: string): boolean {
    return this.down.has(code);
  }

  // 玩家1 移动向量（WASD，世界坐标 W=-Z 远离相机）
  moveVector(): { x: number; z: number } {
    let x = 0;
    let z = 0;
    if (this.has('KeyW')) z -= 1;
    if (this.has('KeyS')) z += 1;
    if (this.has('KeyA')) x -= 1;
    if (this.has('KeyD')) x += 1;
    return this._norm(x, z);
  }

  // 玩家2 移动向量（方向键）
  moveVector2(): { x: number; z: number } {
    let x = 0;
    let z = 0;
    if (this.has('ArrowUp')) z -= 1;
    if (this.has('ArrowDown')) z += 1;
    if (this.has('ArrowLeft')) x -= 1;
    if (this.has('ArrowRight')) x += 1;
    return this._norm(x, z);
  }

  private _norm(x: number, z: number) {
    const len = Math.hypot(x, z);
    if (len > 0) {
      x /= len;
      z /= len;
    }
    return { x, z };
  }

  // 玩家1 蓄力键（空格）/ 加速键（Shift）
  kickDown(): boolean {
    return this.has('Space');
  }
  turboDown(): boolean {
    return this.has('ShiftLeft') || this.has('ShiftRight');
  }

  // 玩家2 蓄力键（主键盘 1）/ 无加速（设为 0）
  kickDown2(): boolean {
    return this.has('Digit1');
  }
  turboDown2(): boolean {
    return false; // 玩家2 没有加速键
  }
}
