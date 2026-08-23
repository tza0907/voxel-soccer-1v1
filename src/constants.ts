// 全局可调参数（手感调校集中在这里）

// 比赛规则
export const TARGET_SCORE = 5;      // 先进 N 球者获胜（单场结束条件）
export const LEADERBOARD_KEY = 'voxsoccer_lb_v1'; // 本地记录榜存储键
export const LB_MAX = 8;            // 记录榜最多显示条数

export const FIELD = {
  halfX: 16, // 球场半长（X 轴，两端是球门）
  halfZ: 10, // 球场半宽（Z 轴）
  wallHeight: 4.0, // 围栏高度（球撞墙反弹，不飞出；出界判罚球已取消）
  goalHalfWidth: 3.5, // 球门半宽（Z 方向开口）
  crossbarY: 2.2, // 横梁高度
  wallThick: 0.4,
};

export const PLAYER = {
  moveSpeed: 7, // 基础移动速度 (m/s)
  turboMult: 1.7, // 加速倍率
  radius: 0.45, // 胶囊半径
  halfHeight: 0.4, // 胶囊圆柱半高
  touchRange: 1.15, // 与球发生接触/可踢的有效距离（半径+球半径+余量），避免隔空踢
  tackleRange: 1.7, // 可踢人距离
  minKick: 8, // 最小踢球速度
  maxKick: 18, // 最大踢球速度（满蓄力）
  maxChargeTime: 0.9, // 蓄满所需秒数
  kickCooldown: 0.4, // 每次踢球后的冷却秒数（防止连续劫持球速）
  carryLead: 1.0,     // 带球时球保持在身前的距离 (m)
  carrySpring: 5.0,   // 把球拉回“身前带球点”的弹簧强度
  carryMaxSpeed: 5.0, // 带球时球的跟随速度上限 (m/s)
  carryAccel: 10,     // 带球辅助最大加速度 (m/s^2)，限制每帧修正力度，避免乱飞
  aiWallAvoid: 3.0,   // AI 带球时距离边线多少(m)开始“往场内拐”，避免把球怼进死角卡住
  aiShootAlign: 0.55, // AI 射门所需的“朝向球门”对齐度阈值（>此值才起脚，否则先带球领出死角）
  aiShootMarginZ: 1.0, // AI 在 Z 边线多近(m)内禁止射门（贴边先带球出来）
  tackleImpulse: 11, // 踢人击退速度
  tackleSelfLunge: 9, // 自身扑抢前冲速度
  energyMax: 100,
  energyDrain: 45, // 加速时每秒耗能
  energyRegen: 20, // 恢复每秒
  energyRegenThreshold: 30, // 过热后需回充到此值才能再次 Turbo
  turboRampUp: 9,    // 进入 Turbo 时速度平滑上升速率 (1/s)
  turboRampDown: 14, // 退出 Turbo 时速度平滑回落速率 (1/s)
  dashImpulse: 6,    // 起步冲刺额外速度 (m/s)，按下 Turbo 瞬间给一脚
  dashDecay: 7,      // 冲刺额外速度衰减速率 (1/s)
};

export const BALL = {
  radius: 0.45,
  restitution: 0.6,
  friction: 0.4,
  density: 0.8,
};

// 地面踢/带球可触球的最大高度：高于此值视为空中球，不判定（避免踢/带空中的球）
export const BALL_REACH_Y = 1.35;

// 卡球判定与罚球：球贴墙/角落且水平速度长期极低 → 判定卡死，自动中圈罚球
export const STUCK_SPEED = 0.7;        // 水平速度低于此值视为“几乎不动” (m/s)
export const STUCK_TIME = 3.0;         // 持续多久判定为卡死 (秒)
export const STUCK_WALL_MARGIN = 1.6;  // 离边界多近算“贴墙/角落” (m)

// AI 难度档：oppSpeed 对手移动速度倍率；oppKickCd/GkKickCd 踢球冷却(秒)；
// oppKickPow/gkKickPow 踢球力度倍率(相对 maxKick)；oppAim/gkAim 瞄准误差(弧度，越大越容易踢偏)
export const DIFFICULTY = {
  easy:   { label: '简单', oppSpeed: 0.55, oppKickCd: 0.95, oppKickPow: 0.45, oppAim: 0.6,  gkSpeed: 0.6,  gkKickCd: 0.95, gkKickPow: 0.6,  gkAim: 0.5 },
  normal: { label: '普通', oppSpeed: 0.8,  oppKickCd: 0.55, oppKickPow: 0.6,  oppAim: 0.28, gkSpeed: 0.85, gkKickCd: 0.6,  gkKickPow: 0.8,  gkAim: 0.3 },
  hard:   { label: '困难', oppSpeed: 1.0,  oppKickCd: 0.38, oppKickPow: 0.72, oppAim: 0.1,  gkSpeed: 1.0,  gkKickCd: 0.45, gkKickPow: 0.92, gkAim: 0.15 },
};
export type DifficultyKey = keyof typeof DIFFICULTY;

export const CAMERA = {
  height: 16, // 相机高度（越大越俯视）
  back: 11, // 相机后撤（Z+），height/back ≈ 55° 俯角
  lerp: 0.08,
  fovBase: 50, // 常规视场角
  fovBoost: 62, // Turbo 时拉到此视场角制造速度感
};

// 碰撞分组（membership<<16 | filter）
const BALL_G = 0x0001;
const PLAYER_G = 0x0002;
const WALL_G = 0x0004;  // 围栏：撞球+玩家（球撞墙反弹，不飞出）
const POST_G = 0x0008;  // 门柱/横梁：撞球+玩家（保留弹门手感）
const GROUND_G = 0x0010; // 地面：撞球+玩家（球必须落在地上，否则会穿地消失）
const PKEEP_G = 0x0020; // 球门口隐形墙：只挡玩家，不挡球（让球能进门）
export const GROUPS = {
  BALL: (BALL_G << 16) | (PLAYER_G | WALL_G | POST_G | GROUND_G), // 球撞玩家+墙+门柱+地面
  PLAYER: (PLAYER_G << 16) | (BALL_G | WALL_G | POST_G | GROUND_G | PKEEP_G), // 玩家撞球+墙+门柱+地面+门口隐形墙
  WALL: (WALL_G << 16) | (BALL_G | PLAYER_G), // 围栏与球+玩家碰撞（球反弹）
  POST: (POST_G << 16) | (BALL_G | PLAYER_G), // 门柱与球+玩家碰撞
  GROUND: (GROUND_G << 16) | (BALL_G | PLAYER_G), // 地面与球+玩家碰撞
  PKEEP: (PKEEP_G << 16) | (PLAYER_G), // 球门口隐形墙只挡玩家
};

export const COLORS = {
  teamA: 0x3da5ff, // 玩家（蓝）
  teamB: 0xff5252, // 对手（红）
  teamAGK: 0x1769aa,
  teamBGK: 0xb71c1c,
  grass: 0x2e8b3d,
  line: 0xffffff,
  post: 0xf5f5f5,
};
