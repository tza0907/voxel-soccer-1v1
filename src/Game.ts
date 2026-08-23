import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {
  FIELD, PLAYER, BALL, GROUPS, COLORS, BALL_REACH_Y, DIFFICULTY, DifficultyKey,
  STUCK_SPEED, STUCK_TIME, STUCK_WALL_MARGIN, TARGET_SCORE,
} from './constants';
import { InputManager } from './Input';
import { buildField } from './Field';
import { makeVoxelChar } from './Voxel';
import { HUD } from './HUD';
import { CameraRig } from './CameraRig';
import { Sfx } from './Sfx';

export interface MatchConfig {
  mode: 'ai' | 'pvp';
  difficulty: DifficultyKey;
  humanTeam: 'A' | 'B';
}
export interface MatchSummary {
  scoreA: number;
  scoreB: number;
  humanTeam: 'A' | 'B';
  difficulty: DifficultyKey;
  result: 'win' | 'lose' | 'draw';
}

interface Actor {
  body: RAPIER.RigidBody;
  mesh: THREE.Object3D;
  team: 'A' | 'B';
  yOff: number;
  cooldown: number; // 踢球冷却计时（秒）
  // 各自独立的加速（Turbo）状态，避免双人互相干扰
  energy: number;
  curSpeed: number;
  dashBoost: number;
  turboOverheat: boolean;
  prevTurbo: boolean;
  prevKick: boolean;
  turboOn:  boolean; // 当前是否处于加速（用于 mesh 发光）
}

interface BallEnt {
  body: RAPIER.RigidBody;
  mesh: THREE.Mesh;
}

export class Game {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private rig: CameraRig;
  private world: RAPIER.World;
  private input: InputManager;
  private hud: HUD;
  private sfx: Sfx;

  private human!: Actor;   // 玩家1 操控的外场球员（蓝队 A）
  private opp!: Actor;      // 对手外场球员（AI 模式由 AI 控制 / 双人模式由玩家2 控制）
  private gkA!: Actor;      // 蓝队门将（自动）
  private gkB!: Actor;      // 红队门将（自动）
  private ball!: BallEnt;
  private actors: Actor[] = [];

  private mode: 'ai' | 'pvp' = 'ai';
  private humanTeam: 'A' | 'B' = 'A'; // 人机模式：玩家所选阵营；双人模式恒为 A
  private aiTeam: 'A' | 'B' = 'B';
  private aiAttackX = -FIELD.halfX; // AI 进攻的球门 X（由 humanTeam 决定，仅 AI 模式使用）

  // 比赛状态
  private running = false;   // 是否在比赛进行中（控制物理是否步进）
  private paused = false;    // 是否暂停
  private kickoff = 0;       // 开球倒计时（>0 时冻结物理）
  private kickoffLastN = 0;
  private clock = 0;         // 比赛计时（秒）

  private charge = 0;
  private facing = 0;
  private boostVis = 0;
  private playerBoostOn = false;
  private scoreA = 0;
  private scoreB = 0;
  private resetTimer = 0;
  private difficulty: DifficultyKey = 'normal';
  private stuckTimer = 0;
  private prevEsc = false;
  private restartKeyPrev = false;
  private trajOn = true;
  private trajKeyPrev = false;
  private trajGroup!: THREE.Group;
  private trajDots: THREE.Mesh[] = [];

  // 外部回调
  onMatchEnd?: (s: MatchSummary) => void;
  onPauseChange?: (paused: boolean) => void;

  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  constructor(container: HTMLElement, sfx?: Sfx) {
    this.sfx = sfx ?? new Sfx();
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b1020);
    this.scene.fog = new THREE.Fog(0x0b1020, 50, 130);

    this.rig = new CameraRig();
    this.input = new InputManager(this.renderer.domElement);
    this.hud = new HUD((k) => this.setDifficulty(k), () => this.toggleTraj());

    const amb = new THREE.AmbientLight(0xffffff, 0.7);
    this.scene.add(amb);
    const dir = new THREE.DirectionalLight(0xffffff, 1.0);
    dir.position.set(10, 24, 12);
    dir.castShadow = true;
    dir.shadow.mapSize.set(1024, 1024);
    dir.shadow.camera.left = -26;
    dir.shadow.camera.right = 26;
    dir.shadow.camera.top = 22;
    dir.shadow.camera.bottom = -22;
    this.scene.add(dir);

    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });

    buildField(this.scene, this.world);
    this.ball = this.createBall(); // 球只创建一次，避免重复
    this.createActors();
    this.createTrajectory();

    window.addEventListener('resize', () => {
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.rig.resize(window.innerWidth, window.innerHeight);
    });

    this.hud.setScore(0, 0, '蓝队', '红队');
    this.setDifficulty('normal');
  }

  // ===== 比赛生命周期 =====
  startMatch(cfg: MatchConfig) {
    this.mode = cfg.mode;
    this.humanTeam = cfg.humanTeam;
    this.aiTeam = cfg.humanTeam === 'A' ? 'B' : 'A';
    this.aiAttackX = cfg.humanTeam === 'A' ? -FIELD.halfX : FIELD.halfX;
    // 双人模式：玩家1 恒为蓝队 A，玩家2 恒为红队 B
    if (this.mode === 'pvp') { this.humanTeam = 'A'; this.aiTeam = 'B'; this.aiAttackX = -FIELD.halfX; }
    this.createActors(); // 每次开赛重置四名球员（球不重建）
    this.setDifficulty(cfg.difficulty);
    this.scoreA = 0;
    this.scoreB = 0;
    this.clock = 0;
    this.paused = false;
    this.running = true;
    this.resetPositions();
    this.hud.setScore(0, 0, '蓝队', '红队');
    this.hud.setHelp(this.mode === 'pvp');
    // 开球倒计时
    this.kickoff = 3.0;
    this.kickoffLastN = 4;
    this.sfx.resume();
    this.sfx.whistle();
  }

  stopMatch() {
    this.running = false;
    this.paused = false;
    this.kickoff = 0;
    this.hud.setCountdown(null);
  }

  resumeMatch() {
    if (this.running) this.paused = false;
  }

  private endMatch() {
    this.running = false;
    this.kickoff = 0;
    this.hud.setCountdown(null);
    const a = this.scoreA;
    const b = this.scoreB;
    let result: MatchSummary['result'] = 'draw';
    if (a > b) result = this.humanTeam === 'A' ? 'win' : 'lose';
    else if (b > a) result = this.humanTeam === 'B' ? 'win' : 'lose';
    this.onMatchEnd?.({
      scoreA: a, scoreB: b, humanTeam: this.humanTeam, difficulty: this.difficulty, result,
    });
  }

  private setDifficulty(d: DifficultyKey) {
    if (!DIFFICULTY[d]) return;
    this.difficulty = d;
    this.hud.setDifficulty(d, DIFFICULTY[d].label);
  }

  private toggleTraj() {
    this.trajOn = !this.trajOn;
    this.hud.setTraj(this.trajOn);
  }

  // 预生成一串渐隐小球，用于绘制球的预估运行轨迹
  private createTrajectory() {
    this.trajGroup = new THREE.Group();
    const geo = new THREE.SphereGeometry(BALL.radius * 0.32, 8, 6);
    const N = 26;
    for (let i = 0; i < N; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffe082, transparent: true });
      mat.opacity = 0.85 * (1 - i / (N - 1)) + 0.12;
      const d = new THREE.Mesh(geo, mat);
      d.visible = false;
      this.trajGroup.add(d);
      this.trajDots.push(d);
    }
    this.scene.add(this.trajGroup);
  }

  // 创建四名球员（球单独创建，不在本函数内，避免重复）
  private createActors() {
    // 先清理可能残留的球员
    for (const a of this.actors) {
      this.scene.remove(a.mesh);
      this.world.removeRigidBody(a.body);
    }
    this.actors = [];

    const ht = this.humanTeam, at = this.aiTeam;
    this.human = this.createActor(ht, 0, 0, ht === 'A' ? COLORS.teamA : COLORS.teamB);
    this.opp = this.createActor(at, 0, 0, at === 'A' ? COLORS.teamA : COLORS.teamB);
    this.gkA = this.createActor('A', this.gkX('A'), 0, COLORS.teamAGK);
    this.gkB = this.createActor('B', this.gkX('B'), 0, COLORS.teamBGK);
    this.actors = [this.human, this.opp, this.gkA, this.gkB];
  }

  private gkX(team: 'A' | 'B') {
    return team === 'A' ? -FIELD.halfX + 0.9 : FIELD.halfX - 0.9;
  }

  private createBall(): BallEnt {
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(0, BALL.radius + 0.2, 0)
        .setLinearDamping(0.2)
        .setAngularDamping(0.4),
    );
    const col = RAPIER.ColliderDesc.ball(BALL.radius)
      .setRestitution(BALL.restitution)
      .setFriction(BALL.friction)
      .setDensity(BALL.density)
      .setCollisionGroups(GROUPS.BALL);
    this.world.createCollider(col, body);
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(BALL.radius, 20, 16),
      new THREE.MeshLambertMaterial({ color: 0xffffff }),
    );
    const patch = new THREE.Mesh(
      new THREE.SphereGeometry(BALL.radius * 1.01, 8, 6),
      new THREE.MeshLambertMaterial({ color: 0x222222, wireframe: true }),
    );
    mesh.add(patch);
    mesh.castShadow = true;
    this.scene.add(mesh);
    return { body, mesh };
  }

  private createActor(team: 'A' | 'B', x: number, z: number, color: number): Actor {
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(x, 1.0, z)
        .lockRotations()
        .setLinearDamping(0.6),
    );
    const col = RAPIER.ColliderDesc.capsule(PLAYER.halfHeight, PLAYER.radius)
      .setDensity(1)
      .setFriction(0.3)
      .setCollisionGroups(GROUPS.PLAYER);
    this.world.createCollider(col, body);
    const mesh = makeVoxelChar(color);
    this.scene.add(mesh);
    return {
      body, mesh, team, yOff: PLAYER.halfHeight + PLAYER.radius, cooldown: 0,
      energy: PLAYER.energyMax, curSpeed: PLAYER.moveSpeed, dashBoost: 0,
      turboOverheat: false, prevTurbo: false, prevKick: false, turboOn: false,
    };
  }

  private ndcToGround(ndc: THREE.Vector2): THREE.Vector3 {
    this.raycaster.setFromCamera(ndc, this.rig.camera);
    const pt = new THREE.Vector3();
    const hit = this.raycaster.ray.intersectPlane(this.groundPlane, pt);
    return hit ? pt : new THREE.Vector3(0, 0, 0);
  }

  private ballPos(): THREE.Vector3 {
    const t = this.ball.body.translation();
    return new THREE.Vector3(t.x, t.y, t.z);
  }

  run() {
    const loop = () => {
      this.update();
      this.renderer.render(this.scene, this.rig.camera);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  private update() {
    const dt = 1 / 60;

    // 暂停切换（Esc）
    const esc = this.input.has('Escape');
    if (this.running && esc && !this.prevEsc) {
      this.paused = !this.paused;
      this.onPauseChange?.(this.paused);
    }
    this.prevEsc = esc;
    if (!this.running || this.paused) return;

    // 轨迹开关（比赛中随时可用，难度仅通过 HUD 按钮切换，避免与玩家2 的蓄力键「1」冲突）
    const tk = this.input.has('KeyT');
    if (tk && !this.trajKeyPrev) this.toggleTraj();
    this.trajKeyPrev = tk;

    // 开球倒计时：冻结物理，仅读秒
    if (this.kickoff > 0) {
      this.kickoff -= dt;
      const n = Math.ceil(this.kickoff);
      if (n > 0 && n !== this.kickoffLastN) { this.sfx.count(n); this.kickoffLastN = n; }
      this.hud.setCountdown(n > 0 ? String(n) : '开球!');
      if (this.kickoff <= 0) this.hud.setCountdown(null);
      return;
    }

    // 冷却计时递减
    for (const a of this.actors) if (a.cooldown > 0) a.cooldown -= dt;

    // 进球后的庆祝延迟
    if (this.resetTimer > 0) {
      this.resetTimer -= dt;
      if (this.resetTimer <= 0) {
        if (this.scoreA >= TARGET_SCORE || this.scoreB >= TARGET_SCORE) {
          this.endMatch();
          return;
        }
        this.resetPositions();
      }
    }

    this.updateHuman(dt);
    if (this.mode === 'pvp') this.updateHuman2(dt);
    else this.updateAI(dt);
    this.updateGK(this.gkA, 'A');
    this.updateGK(this.gkB, 'B');

    this.world.step();

    this.antiHeadStuck();
    this.syncMeshes();
    this.rig.follow(this.ballPos());
    this.checkGoal();
    this.checkStuck(dt);
    this.updateTrajectory();

    // 比赛计时
    this.clock += dt;
    this.hud.setClock(this.clock);

    // 手动重开（R 键，仅当前回合重新开球，不计分）
    const rk = this.input.has('KeyR');
    if (rk && !this.restartKeyPrev) {
      this.resetPositions();
      this.hud.setMessage('已重新开球');
    }
    this.restartKeyPrev = rk;
  }

  // 卡球检测：球贴墙/角落且水平速度长期极低 → 自动中圈罚球
  private checkStuck(dt: number) {
    if (this.resetTimer > 0) {
      this.stuckTimer = 0;
      return;
    }
    const b = this.ball.body.translation();
    const v = this.ball.body.linvel();
    const speed = Math.hypot(v.x, v.z);
    const nearWallX = Math.abs(b.x) > FIELD.halfX - BALL.radius - STUCK_WALL_MARGIN;
    const nearWallZ = Math.abs(b.z) > FIELD.halfZ - BALL.radius - STUCK_WALL_MARGIN;
    const trapped = (nearWallX || nearWallZ) && b.y < BALL_REACH_Y;
    if (trapped && speed < STUCK_SPEED) {
      this.stuckTimer += dt;
    } else {
      this.stuckTimer = 0;
    }
    if (this.stuckTimer >= STUCK_TIME) {
      this.freeKick();
      this.stuckTimer = 0;
    }
  }

  private freeKick() {
    const bb = this.ball.body;
    bb.setLinvel({ x: 0, y: 0, z: 0 }, true);
    bb.setAngvel({ x: 0, y: 0, z: 0 }, true);
    bb.setTranslation({ x: 0, y: BALL.radius + 0.2, z: 0 }, true);
    this.hud.setMessage('⚠ 球卡住！已判罚球·中圈开球（按 R 重开）');
  }

  // 防“球顶在头上/肩上”
  private antiHeadStuck() {
    const bb = this.ball.body;
    const b = bb.translation();
    const contact = PLAYER.radius + BALL.radius + 0.1;
    for (const a of this.actors) {
      const p = a.body.translation();
      const dx = b.x - p.x;
      const dz = b.z - p.z;
      const horiz = Math.hypot(dx, dz);
      if (horiz < contact && b.y > p.y + PLAYER.halfHeight) {
        const len = horiz > 1e-3 ? horiz : 1e-3;
        const nx = dx / len;
        const nz = dz / len;
        const m = bb.mass();
        bb.applyImpulse({ x: nx * m * 4, y: -m * 1.2, z: nz * m * 4 }, true);
      }
    }
  }

  // 球的预估运行轨迹
  private updateTrajectory() {
    if (!this.trajOn) {
      for (const d of this.trajDots) d.visible = false;
      return;
    }
    const t = this.ball.body.translation();
    const v = this.ball.body.linvel();
    const dt = 1 / 60;
    const r = BALL.radius;
    const damp = 0.2;
    const rest = BALL.restitution;
    const ceil = 10.0;
    const N = this.trajDots.length;
    const stepEvery = 5;
    const steps = N * stepEvery;

    let px = t.x, py = t.y, pz = t.z;
    let vx = v.x, vy = v.y, vz = v.z;
    let idx = 0;
    for (let i = 0; i < steps && idx < N; i++) {
      vy += -9.81 * dt;
      const f = 1 / (1 + damp * dt);
      vx *= f; vy *= f; vz *= f;
      px += vx * dt; py += vy * dt; pz += vz * dt;
      if (py < r) { py = r; if (vy < 0) vy = -vy * rest; }
      if (py > ceil - r) { py = ceil - r; if (vy > 0) vy = -vy * rest; }
      if (px > FIELD.halfX - r) { px = FIELD.halfX - r; if (vx > 0) vx = -vx * rest; }
      if (px < -FIELD.halfX + r) { px = -FIELD.halfX + r; if (vx < 0) vx = -vx * rest; }
      if (pz > FIELD.halfZ - r) { pz = FIELD.halfZ - r; if (vz > 0) vz = -vz * rest; }
      if (pz < -FIELD.halfZ + r) { pz = -FIELD.halfZ + r; if (vz < 0) vz = -vz * rest; }
      if (i % stepEvery === 0) {
        const dot = this.trajDots[idx++];
        dot.position.set(px, py, pz);
        dot.visible = true;
      }
    }
    for (; idx < N; idx++) this.trajDots[idx].visible = false;
  }

  private updateHuman(dt: number) {
    const mv = this.input.moveVector();
    const shift = this.input.turboDown();
    this.applyPlayer(this.human, mv, shift, this.input.kickDown(), this.input.ndc, dt, true);
  }

  private updateHuman2(dt: number) {
    const mv = this.input.moveVector2();
    this.applyPlayer(this.opp, mv, false, this.input.kickDown2(), null, dt, false);
  }

  // 通用玩家控制。p=被控球员；aimNdc=null 时用移动方向决定朝向（双人玩家2）。isP1 决定是否更新能量/Turbo HUD。
  private applyPlayer(
    p: Actor,
    mv: { x: number; z: number },
    shift: boolean,
    kickBtn: boolean,
    aimNdc: THREE.Vector2 | null,
    dt: number,
    isP1: boolean,
  ) {
    const pos = p.body.translation();

    if (aimNdc) {
      const aim = this.ndcToGround(aimNdc);
      const dx = aim.x - pos.x;
      const dz = aim.z - pos.z;
      if (Math.hypot(dx, dz) > 0.01) p.mesh.rotation.y = Math.atan2(dx, dz);
    } else if (mv.x !== 0 || mv.z !== 0) {
      p.mesh.rotation.y = Math.atan2(mv.x, mv.z);
    }

    let speed = PLAYER.moveSpeed;
    // 加速（Turbo）：各自独立的状态，避免双人互相干扰。
    // 玩家2 传入 shift=false（无加速键），turbo 永远为 false，符合「方向键方无加速」。
    if (p.turboOverheat && p.energy >= PLAYER.energyRegenThreshold) p.turboOverheat = false;
    const turbo = shift && !p.turboOverheat && p.energy > 0;
    if (turbo && !p.prevTurbo) p.dashBoost = PLAYER.dashImpulse;
    if (turbo) p.energy = Math.max(0, p.energy - PLAYER.energyDrain * dt);
    else p.energy = Math.min(PLAYER.energyMax, p.energy + PLAYER.energyRegen * dt);
    if (p.energy <= 0) p.turboOverheat = true;
    const targetSpeed = PLAYER.moveSpeed * (turbo ? PLAYER.turboMult : 1);
    const k = turbo ? PLAYER.turboRampUp : PLAYER.turboRampDown;
    p.curSpeed += (targetSpeed - p.curSpeed) * (1 - Math.exp(-k * dt));
    p.dashBoost *= Math.exp(-PLAYER.dashDecay * dt);
    speed = p.curSpeed + p.dashBoost;
    p.turboOn = turbo;
    p.prevTurbo = turbo;

    // 玩家1（人类）专属：HUD 能量条 / 加速提示 / 橙色发光反馈
    if (isP1) {
      this.setPlayerBoost(turbo);
      this.rig.setBoost(this.boostVis);
      this.hud.setTurbo(turbo, p.turboOverheat);
      this.hud.setEnergy(p.energy / PLAYER.energyMax, p.turboOverheat);
    }

    let dirX = mv.x, dirZ = mv.z;
    if (dirX === 0 && dirZ === 0 && aimNdc) {
      dirX = Math.sin(p.mesh.rotation.y);
      dirZ = Math.cos(p.mesh.rotation.y);
    }
    const vy = p.body.linvel().y;
    p.body.setLinvel({ x: dirX * speed, y: vy, z: dirZ * speed }, true);

    // 带球（沿移动方向，弹簧式把球控制在身前）
    const bpos = this.ball.body.translation();
    const bdist = Math.hypot(bpos.x - pos.x, bpos.z - pos.z);
    if (bdist < PLAYER.touchRange && bpos.y < BALL_REACH_Y && (mv.x !== 0 || mv.z !== 0)) {
      const mlen = Math.hypot(mv.x, mv.z) || 1;
      const cdx = mv.x / mlen;
      const cdz = mv.z / mlen;
      const leadX = pos.x + cdx * PLAYER.carryLead;
      const leadZ = pos.z + cdz * PLAYER.carryLead;
      const desiredVx = cdx * PLAYER.carryMaxSpeed + (leadX - bpos.x) * PLAYER.carrySpring;
      const desiredVz = cdz * PLAYER.carryMaxSpeed + (leadZ - bpos.z) * PLAYER.carrySpring;
      const dvx = desiredVx - this.ball.body.linvel().x;
      const dvz = desiredVz - this.ball.body.linvel().z;
      const fmag = Math.hypot(dvx, dvz);
      if (fmag > 1e-3) {
        const acc = Math.min(PLAYER.carryAccel, fmag) / fmag;
        const m = this.ball.body.mass();
        this.ball.body.applyImpulse({ x: m * dvx * acc * dt, y: 0, z: m * dvz * acc * dt }, true);
      }
    }

    // 蓄力踢球 / 踢人（踢人目标：双人模式踢对手，单人模式踢 AI）
    const kick = kickBtn;
    if (kick && !p.prevKick) this.charge = 0;
    if (kick) this.charge = Math.min(PLAYER.maxChargeTime, this.charge + dt);
    if (!kick && p.prevKick) {
      this.executeKick(this.charge, p, this.opp);
      this.charge = 0;
    }
    p.prevKick = kick;
    if (isP1) this.hud.setCharge(kick ? this.charge / PLAYER.maxChargeTime : 0);
  }

  private setPlayerBoost(active: boolean) {
    if (active === this.playerBoostOn) return;
    this.playerBoostOn = active;
    const hex = active ? 0xff7700 : 0x000000;
    this.human.mesh.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        const mat = mesh.material as THREE.MeshLambertMaterial;
        if (mat && (mat as any).emissive) mat.emissive.setHex(hex);
      }
    });
  }

  private executeKick(charge: number, kicker: Actor, target: Actor) {
    const p = kicker;
    const ppos = p.body.translation();
    const bpos = this.ball.body.translation();
    const opos = target.body.translation();

    const dBall = Math.hypot(bpos.x - ppos.x, bpos.z - ppos.z);
    const dOpp = Math.hypot(opos.x - ppos.x, opos.z - ppos.z);

    if (dBall < PLAYER.touchRange && bpos.y < BALL_REACH_Y && p.cooldown <= 0) {
      const ratio = charge / PLAYER.maxChargeTime;
      const speed = PLAYER.minKick + (PLAYER.maxKick - PLAYER.minKick) * ratio;
      const dir = new THREE.Vector3(Math.sin(p.mesh.rotation.y), 0, Math.cos(p.mesh.rotation.y));
      dir.y = 0.1 + 0.18 * ratio;
      dir.normalize();
      const m = this.ball.body.mass();
      this.ball.body.applyImpulse({ x: dir.x * m * speed, y: dir.y * m * speed, z: dir.z * m * speed }, true);
      p.cooldown = PLAYER.kickCooldown;
      this.sfx.kick();
    } else if (dOpp < PLAYER.tackleRange) {
      const kx = opos.x - ppos.x;
      const kz = opos.z - ppos.z;
      const kl = Math.hypot(kx, kz) || 1;
      const tx = kx / kl;
      const tz = kz / kl;
      target.body.setLinvel({ x: tx * PLAYER.tackleImpulse, y: 3, z: tz * PLAYER.tackleImpulse }, true);
      p.body.setLinvel({ x: tx * PLAYER.tackleSelfLunge, y: p.body.linvel().y, z: tz * PLAYER.tackleSelfLunge }, true);
    }
  }

  // AI 外场球员：攻防兼备的身位判断
  // - 持球：从正确一侧（本方半场侧）把球领向对方球门，贴边时往内拐，避免怼死角；对准且不在死角才射门
  // - 不持球且更靠近球：从本方一侧包抄抢球
  // - 不持球且不占优：退防到「球—本方球门」之间拦截
  private updateAI(dt: number) {
    const o = this.opp;
    const opos = o.body.translation();
    const bpos = this.ball.body.translation();
    const D = DIFFICULTY[this.difficulty];
    const attackX = this.aiAttackX;       // AI 进攻的球门 X
    const ownGoalX = -attackX;            // AI 本方球门 X

    // 带球方向基准：朝对方球门，叠加远离边线偏置
    let dirX = attackX - bpos.x;
    let dirZ = 0 - bpos.z;
    const WA = PLAYER.aiWallAvoid;
    const marginX = FIELD.halfX - Math.abs(bpos.x);
    const marginZ = FIELD.halfZ - Math.abs(bpos.z);
    if (marginX < WA) dirX += (bpos.x > 0 ? -1 : 1) * (WA - marginX) * 2.5;
    if (marginZ < WA) dirZ += (bpos.z > 0 ? -1 : 1) * (WA - marginZ) * 2.5;
    const dl = Math.hypot(dirX, dirZ) || 1;
    dirX /= dl; dirZ /= dl;

    const dist = Math.hypot(bpos.x - opos.x, bpos.z - opos.z) || 1;
    const touching = dist < PLAYER.touchRange && bpos.y < BALL_REACH_Y;
    const speed = PLAYER.moveSpeed * D.oppSpeed;

    if (touching) {
      // 带球（弹簧式，与玩家同款）
      const leadX = opos.x + dirX * PLAYER.carryLead;
      const leadZ = opos.z + dirZ * PLAYER.carryLead;
      const desiredVx = dirX * PLAYER.carryMaxSpeed + (leadX - bpos.x) * PLAYER.carrySpring;
      const desiredVz = dirZ * PLAYER.carryMaxSpeed + (leadZ - bpos.z) * PLAYER.carrySpring;
      const dvx = desiredVx - this.ball.body.linvel().x;
      const dvz = desiredVz - this.ball.body.linvel().z;
      const fmag = Math.hypot(dvx, dvz);
      if (fmag > 1e-3) {
        const acc = Math.min(PLAYER.carryAccel, fmag) / fmag;
        const m = this.ball.body.mass();
        this.ball.body.applyImpulse({ x: m * dvx * acc * dt, y: 0, z: m * dvz * acc * dt }, true);
      }
      const vy = o.body.linvel().y;
      o.body.setLinvel({ x: dirX * speed, y: vy, z: dirZ * speed }, true);
      o.mesh.rotation.y = Math.atan2(dirX, dirZ);

      // 射门：朝对方球门对齐、且不在贴边死角时起脚
      const aligned = dirX * Math.sign(attackX); // 朝向进攻方向为正
      const canShoot = o.cooldown <= 0 && aligned > PLAYER.aiShootAlign && marginZ > PLAYER.aiShootMarginZ;
      if (canShoot) {
        const gdir = new THREE.Vector3(attackX - bpos.x, 0, 0 - bpos.z);
        if (gdir.lengthSq() < 1e-4) gdir.set(attackX < 0 ? -1 : 1, 0, 0);
        gdir.y = 0.18;
        gdir.normalize();
        gdir.applyAxisAngle(new THREE.Vector3(0, 1, 0), (Math.random() - 0.5) * D.oppAim);
        const s = PLAYER.maxKick * D.oppKickPow;
        const m = this.ball.body.mass();
        this.ball.body.applyImpulse({ x: gdir.x * m * s, y: gdir.y * m * s, z: gdir.z * m * s }, true);
        o.cooldown = D.oppKickCd;
        this.sfx.kick();
      }
    } else {
      const hp = this.human.body.translation();
      const dHu = Math.hypot(bpos.x - hp.x, bpos.z - hp.z);
      let tx: number, tz: number;
      if (dist <= dHu + 0.6) {
        // 更靠近球 → 站到「球门侧反面」去抢（从身后把球往进攻方向推）
        tx = THREE.MathUtils.clamp(bpos.x + (bpos.x - ownGoalX) * 0.12, -FIELD.halfX + 1, FIELD.halfX - 1);
        tz = THREE.MathUtils.clamp(bpos.z, -FIELD.halfZ + 1, FIELD.halfZ - 1);
      } else {
        // 不占优 → 退防到「球 — 本方球门」连线之间，卡住角度
        tx = bpos.x + (ownGoalX - bpos.x) * 0.55;
        tz = THREE.MathUtils.clamp(bpos.z, -FIELD.goalHalfWidth * 1.6, FIELD.goalHalfWidth * 1.6);
      }
      let mx = tx - opos.x;
      let mz = tz - opos.z;
      const ml = Math.hypot(mx, mz) || 1;
      mx /= ml; mz /= ml;
      const vy = o.body.linvel().y;
      o.body.setLinvel({ x: mx * speed, y: vy, z: mz * speed }, true);
      o.mesh.rotation.y = Math.atan2(mx, mz);
    }
  }

  // AI 门将：守门线，横移跟球，球逼近时解围（朝对方半场）
  private updateGK(gk: Actor, team: 'A' | 'B') {
    const gx = this.gkX(team);
    const gpos = gk.body.translation();
    const bpos = this.ball.body.translation();

    const targetZ = THREE.MathUtils.clamp(bpos.z, -FIELD.goalHalfWidth, FIELD.goalHalfWidth);
    let tz = targetZ - gpos.z;
    let tx = gx - gpos.x;
    const vy = gk.body.linvel().y;
    const D = DIFFICULTY[this.difficulty];
    const sp = PLAYER.moveSpeed * D.gkSpeed;
    gk.body.setLinvel({ x: tx * 2.5, y: vy, z: tz * 3.5 }, true);
    gk.mesh.rotation.y = Math.atan2(bpos.x - gpos.x, bpos.z - gpos.z);

    const d = Math.hypot(bpos.x - gpos.x, bpos.z - gpos.z);
    if (d < PLAYER.touchRange && gk.cooldown <= 0 && bpos.y < BALL_REACH_Y) {
      const targetX = gx > 0 ? -FIELD.halfX * 0.6 : FIELD.halfX * 0.6;
      const dir = new THREE.Vector3(targetX - bpos.x, 0, 0 - bpos.z);
      if (dir.lengthSq() < 1e-4) dir.set(gx > 0 ? -1 : 1, 0, 0);
      dir.y = 0.25;
      dir.normalize();
      dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), (Math.random() - 0.5) * D.gkAim);
      const s = PLAYER.maxKick * D.gkKickPow;
      const m = this.ball.body.mass();
      this.ball.body.applyImpulse({ x: dir.x * m * s, y: dir.y * m * s, z: dir.z * m * s }, true);
      gk.cooldown = D.gkKickCd;
      this.sfx.kick();
    }
  }

  private syncMeshes() {
    for (const a of this.actors) {
      const t = a.body.translation();
      a.mesh.position.set(t.x, t.y - a.yOff, t.z);
    }
    const bt = this.ball.body.translation();
    this.ball.mesh.position.set(bt.x, bt.y, bt.z);
    const br = this.ball.body.rotation();
    this.ball.mesh.quaternion.set(br.x, br.y, br.z, br.w);
  }

  private checkGoal() {
    if (this.resetTimer > 0) return;
    const b = this.ball.body.translation();
    const inMouth = Math.abs(b.z) < FIELD.goalHalfWidth && b.y < FIELD.crossbarY;
    if (!inMouth) return;

    // 进哪个球门就由哪一队得分：蓝队(A)守 -X 门 / 红队(B)守 +X 门。
    // 进 +X 门 → 蓝队(A) 进球；进 -X 门 → 红队(B) 进球。与玩家选哪边无关，绝不串色。
    let scorer: 'A' | 'B' | null = null;
    if (b.x > FIELD.halfX) scorer = 'A';       // 攻破红队球门 → 蓝队得分
    else if (b.x < -FIELD.halfX) scorer = 'B'; // 攻破蓝队球门 → 红队得分
    if (scorer === null) return;

    if (scorer === 'A') {
      this.scoreA++;
      this.hud.setScore(this.scoreA, this.scoreB, '蓝队', '红队');
      this.hud.setMessage(this.humanTeam === 'A' || this.mode === 'pvp' ? '⚽ 蓝队进球！' : '⚽ 电脑(蓝)进球');
      this.hud.flashGoal('A');
    } else {
      this.scoreB++;
      this.hud.setScore(this.scoreA, this.scoreB, '蓝队', '红队');
      this.hud.setMessage(this.humanTeam === 'B' || this.mode === 'pvp' ? '⚽ 红队进球！' : '⚽ 电脑(红)进球');
      this.hud.flashGoal('B');
    }
    this.sfx.goal();
    this.resetTimer = 1.2;
  }

  private resetPositions() {
    this.hud.setMessage('');
    this.resetActors();
    const bb = this.ball.body;
    bb.setLinvel({ x: 0, y: 0, z: 0 }, true);
    bb.setAngvel({ x: 0, y: 0, z: 0 }, true);
    bb.setTranslation({ x: 0, y: BALL.radius + 0.2, z: 0 }, true);
  }

  private resetActors() {
    const ht = this.humanTeam, at = this.aiTeam;
    const humanX = ht === 'A' ? -FIELD.halfX * 0.45 : FIELD.halfX * 0.45;
    const aiX = at === 'A' ? -FIELD.halfX * 0.45 : FIELD.halfX * 0.45;
    const set = (b: RAPIER.RigidBody, x: number, z: number) => {
      b.setLinvel({ x: 0, y: 0, z: 0 }, true);
      b.setAngvel({ x: 0, y: 0, z: 0 }, true);
      b.setTranslation({ x, y: 1.0, z }, true);
    };
    set(this.human.body, humanX, 0);
    set(this.opp.body, aiX, 0);
    set(this.gkA.body, this.gkX('A'), 0);
    set(this.gkB.body, this.gkX('B'), 0);
  }
}
