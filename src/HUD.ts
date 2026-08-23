import { DIFFICULTY, DifficultyKey } from './constants';

// 游戏内 HUD（比分/计时/蓄力/能量/Turbo/难度/轨迹/开球倒计时/进球闪光）
export class HUD {
  private scoreAEl: HTMLElement;
  private scoreBEl: HTMLElement;
  private labelAEl: HTMLElement;
  private labelBEl: HTMLElement;
  private clockEl: HTMLElement;
  private msgEl: HTMLElement;
  private chargeEl: HTMLElement;
  private energyEl: HTMLElement;
  private turboEl: HTMLElement;
  private countdownEl: HTMLElement;
  private goalFlashEl: HTMLElement;
  private trajBtn: HTMLButtonElement;
  private helpEl: HTMLElement;
  private diffBtns: HTMLButtonElement[] = [];
  private goalTimer = 0;

  constructor(private onSelect: (key: DifficultyKey) => void, private onTraj: () => void) {
    const hud = document.getElementById('hud')!;
    const diffBtns = (Object.keys(DIFFICULTY) as DifficultyKey[])
      .map((k) => `<button data-k="${k}">${DIFFICULTY[k].label}</button>`)
      .join('');
    hud.innerHTML = `
      <div id="hud-top">
        <div id="score"><span id="scoreA">0</span><span class="sep">:</span><span id="scoreB">0</span></div>
        <div id="scoreLabels"><span id="labelA">蓝队</span><span id="labelB">红队</span></div>
        <div id="clock">00:00</div>
      </div>
      <div id="title-mini">VOXEL SOCCER · 1v1</div>
      <div id="msg"></div>
      <div id="countdown" class="hidden"></div>
      <div id="goalflash" class="hidden"></div>
      <div id="chargeWrap"><div id="charge"></div></div>
      <div id="energyWrap"><div id="energy"></div></div>
      <div id="turbo"></div>
      <div id="diff"><span class="diffLabel">难度</span>${diffBtns}</div>
      <button id="trajbtn">轨迹: 开</button>
      <div id="help">WASD 移动 · 鼠标瞄准 · 空格蓄力(有球踢球/无球踢人) · Shift 加速 · T 轨迹 · R 重开 · Esc 暂停</div>
    `;
    this.scoreAEl = document.getElementById('scoreA')!;
    this.scoreBEl = document.getElementById('scoreB')!;
    this.labelAEl = document.getElementById('labelA')!;
    this.labelBEl = document.getElementById('labelB')!;
    this.clockEl = document.getElementById('clock')!;
    this.msgEl = document.getElementById('msg')!;
    this.chargeEl = document.getElementById('charge')!;
    this.energyEl = document.getElementById('energy')!;
    this.turboEl = document.getElementById('turbo')!;
    this.countdownEl = document.getElementById('countdown')!;
    this.goalFlashEl = document.getElementById('goalflash')!;
    this.trajBtn = document.getElementById('trajbtn') as HTMLButtonElement;
    this.helpEl = document.getElementById('help')!;

    this.diffBtns = Array.from(hud.querySelectorAll<HTMLButtonElement>('#diff button'));
    for (const btn of this.diffBtns) {
      btn.addEventListener('click', () => this.onSelect(btn.dataset.k as DifficultyKey));
    }
    this.trajBtn.addEventListener('click', () => this.onTraj());
  }

  setScore(a: number, b: number, labelA: string, labelB: string) {
    this.scoreAEl.textContent = String(a);
    this.scoreBEl.textContent = String(b);
    this.labelAEl.textContent = labelA;
    this.labelBEl.textContent = labelB;
  }

  setClock(sec: number) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    this.clockEl.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  setMessage(text: string) {
    this.msgEl.textContent = text;
  }

  setCharge(ratio: number) {
    this.chargeEl.style.width = `${Math.max(0, Math.min(1, ratio)) * 100}%`;
  }

  setEnergy(ratio: number, overheat: boolean) {
    this.energyEl.style.width = `${Math.max(0, Math.min(1, ratio)) * 100}%`;
    this.energyEl.style.background = overheat
      ? 'linear-gradient(90deg,#ff5252,#ff1744)'
      : 'linear-gradient(90deg,#4fc3f7,#2196f3)';
  }

  setTurbo(active: boolean, overheat: boolean) {
    if (overheat) {
      this.turboEl.textContent = 'TURBO 冷却中';
      this.turboEl.className = 'overheat';
    } else if (active) {
      this.turboEl.textContent = 'TURBO ⚡';
      this.turboEl.className = 'on';
    } else {
      this.turboEl.textContent = '';
      this.turboEl.className = '';
    }
  }

  setDifficulty(key: DifficultyKey, _label: string) {
    for (const btn of this.diffBtns) {
      btn.classList.toggle('active', btn.dataset.k === key);
    }
  }

  setTraj(on: boolean) {
    this.trajBtn.textContent = on ? '轨迹: 开' : '轨迹: 关';
    this.trajBtn.classList.toggle('off', !on);
  }

  setHelp(pvp: boolean) {
    if (pvp) {
      this.helpEl.innerHTML =
        '玩家1：WASD 移动 · 鼠标瞄准 · 空格蓄力 · Shift 加速　|　玩家2：方向键移动 · 1 键蓄力（无加速）　|　T 轨迹 · Esc 暂停';
    } else {
      this.helpEl.innerHTML =
        'WASD 移动 · 鼠标瞄准 · 空格蓄力(有球踢球/无球踢人) · Shift 加速 · T 轨迹 · R 重开 · Esc 暂停';
    }
  }

  setCountdown(text: string | null) {
    if (!text) {
      this.countdownEl.classList.add('hidden');
    } else {
      this.countdownEl.textContent = text;
      this.countdownEl.classList.remove('hidden');
    }
  }

  flashGoal(team: 'A' | 'B') {
    window.clearTimeout(this.goalTimer);
    this.goalFlashEl.textContent = 'GOAL!';
    this.goalFlashEl.style.background = team === 'A' ? 'rgba(61,165,255,0.35)' : 'rgba(255,82,82,0.35)';
    this.goalFlashEl.classList.remove('hidden');
    // 触发一次淡出动画
    this.goalFlashEl.classList.remove('show');
    void this.goalFlashEl.offsetWidth; // 重排以重启动画
    this.goalFlashEl.classList.add('show');
    this.goalTimer = window.setTimeout(() => {
      this.goalFlashEl.classList.add('hidden');
    }, 1100);
  }
}
