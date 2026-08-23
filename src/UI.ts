import { DIFFICULTY, DifficultyKey, LEADERBOARD_KEY, LB_MAX } from './constants';
import { MatchConfig, MatchSummary } from './Game';
import { Sfx } from './Sfx';

interface LeaderEntry {
  ts: number;
  you: number;
  opp: number;
  diff: DifficultyKey;
  result: 'win' | 'lose' | 'draw';
  team: 'A' | 'B';
}

export interface UIOptions {
  onStartMatch: (cfg: MatchConfig) => void;
  onRematch: () => void;
  onQuitToMenu: () => void;
  onResume: () => void;
  sfx: Sfx;
}

const $ = (id: string) => document.getElementById(id)!;

export class UI {
  private difficulty: DifficultyKey = 'normal';
  private humanTeam: 'A' | 'B' = 'A';
  private mode: 'ai' | 'pvp' = 'ai';

  constructor(private opts: UIOptions) {
    this.wireTitle();
    this.wireSelect();
    this.wireResult();
    this.wirePause();
    this.showTitle();
  }

  private click() { this.opts.sfx.ui(); }

  // ===== 各界面显隐 =====
  showTitle() {
    this.hideAll();
    $('screen-title').classList.remove('hidden');
  }
  showSelect() {
    this.hideAll();
    $('screen-select').classList.remove('hidden');
    this.renderSelect();
  }
  showGame() {
    this.hideAll();
    $('hud').classList.remove('hidden');
  }
  showResult(s: MatchSummary) {
    this.hideAll();
    this.saveLeaderboard(s);
    this.renderResult(s);
    $('screen-result').classList.remove('hidden');
  }
  showPause() {
    $('screen-pause').classList.remove('hidden');
  }
  private hideAll() {
    ['screen-title', 'screen-select', 'screen-result', 'screen-pause', 'hud'].forEach((id) =>
      $(id).classList.add('hidden'),
    );
  }

  // ===== 标题界面 =====
  private wireTitle() {
    $('btn-start').addEventListener('click', () => {
      this.click();
      this.showSelect();
    });
  }

  // ===== 选择界面 =====
  private wireSelect() {
    const diffWrap = $('sel-diff');
    diffWrap.querySelectorAll<HTMLButtonElement>('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.click();
        this.difficulty = btn.dataset.k as DifficultyKey;
        this.renderSelect();
      });
    });
    const teamWrap = $('sel-team');
    teamWrap.querySelectorAll<HTMLButtonElement>('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.click();
        this.humanTeam = btn.dataset.team as 'A' | 'B';
        this.renderSelect();
      });
    });
    const modeWrap = $('sel-mode');
    modeWrap.querySelectorAll<HTMLButtonElement>('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.click();
        this.mode = btn.dataset.mode as 'ai' | 'pvp';
        this.renderSelect();
      });
    });
    $('btn-play').addEventListener('click', () => {
      this.click();
      this.opts.onStartMatch({ mode: this.mode, difficulty: this.difficulty, humanTeam: this.humanTeam });
    });
    $('btn-select-back').addEventListener('click', () => {
      this.click();
      this.showTitle();
    });
  }

  private renderSelect() {
    const diffWrap = $('sel-diff');
    diffWrap.querySelectorAll<HTMLButtonElement>('button').forEach((btn) =>
      btn.classList.toggle('active', btn.dataset.k === this.difficulty),
    );
    const teamWrap = $('sel-team');
    teamWrap.querySelectorAll<HTMLButtonElement>('button').forEach((btn) =>
      btn.classList.toggle('active', btn.dataset.team === this.humanTeam),
    );
    const modeWrap = $('sel-mode');
    modeWrap.querySelectorAll<HTMLButtonElement>('button').forEach((btn) =>
      btn.classList.toggle('active', btn.dataset.mode === this.mode),
    );
    // 双人模式固定 蓝/红 阵营，隐藏“阵营”选择
    const teamRow = document.getElementById('row-team')!;
    teamRow.classList.toggle('hidden', this.mode === 'pvp');
  }

  // ===== 结算界面 =====
  private wireResult() {
    $('btn-rematch').addEventListener('click', () => {
      this.click();
      this.opts.onRematch();
    });
    $('btn-result-menu').addEventListener('click', () => {
      this.click();
      this.opts.onQuitToMenu();
    });
  }

  private renderResult(s: MatchSummary) {
    const youScore = s.humanTeam === 'A' ? s.scoreA : s.scoreB;
    const oppScore = s.humanTeam === 'A' ? s.scoreB : s.scoreA;
    const title = $('result-title');
    title.textContent = s.result === 'win' ? '🏆 你赢了！' : s.result === 'lose' ? '💥 你输了' : '🤝 平局';
    title.className = s.result === 'win' ? 'win' : s.result === 'lose' ? 'lose' : 'draw';
    $('result-score').textContent = `你 ${youScore} : ${oppScore} 电脑`;
    $('result-sub').textContent = `难度：${DIFFICULTY[s.difficulty].label} · 阵营：${s.humanTeam === 'A' ? '蓝队' : '红队'}`;
    this.renderLeaderboard();
  }

  // ===== 暂停界面 =====
  private wirePause() {
    $('btn-resume').addEventListener('click', () => {
      this.click();
      this.opts.onResume();
    });
    $('btn-pause-menu').addEventListener('click', () => {
      this.click();
      this.opts.onQuitToMenu();
    });
  }

  // ===== 记录榜（localStorage） =====
  private loadLB(): LeaderEntry[] {
    try {
      const raw = localStorage.getItem(LEADERBOARD_KEY);
      return raw ? (JSON.parse(raw) as LeaderEntry[]) : [];
    } catch {
      return [];
    }
  }
  private saveLB(list: LeaderEntry[]) {
    try {
      localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(list.slice(0, 50)));
    } catch {
      /* 忽略隐私模式等存储失败 */
    }
  }
  private saveLeaderboard(s: MatchSummary) {
    const you = s.humanTeam === 'A' ? s.scoreA : s.scoreB;
    const opp = s.humanTeam === 'A' ? s.scoreB : s.scoreA;
    const entry: LeaderEntry = { ts: Date.now(), you, opp, diff: s.difficulty, result: s.result, team: s.humanTeam };
    const list = this.loadLB();
    list.push(entry);
    list.sort((a, b) => {
      const rank = (r: string) => (r === 'win' ? 0 : r === 'draw' ? 1 : 2);
      if (rank(a.result) !== rank(b.result)) return rank(a.result) - rank(b.result);
      const da = a.you - a.opp;
      const db = b.you - b.opp;
      if (db !== da) return db - da;
      return b.you - a.you;
    });
    this.saveLB(list);
  }
  private renderLeaderboard() {
    const list = this.loadLB().slice(0, LB_MAX);
    const body = $('result-list');
    if (list.length === 0) {
      body.innerHTML = '<div class="lb-empty">暂无记录</div>';
      return;
    }
    const rows = list
      .map((e, i) => {
        const tag = e.result === 'win' ? '胜' : e.result === 'lose' ? '负' : '平';
        const cls = e.result === 'win' ? 'w' : e.result === 'lose' ? 'l' : 'd';
        const date = new Date(e.ts);
        const mm = `${date.getMonth() + 1}`.padStart(2, '0');
        const dd = `${date.getDate()}`.padStart(2, '0');
        return `<div class="lb-row">
          <span class="lb-rank">${i + 1}</span>
          <span class="lb-res ${cls}">${tag}</span>
          <span class="lb-score">${e.you}:${e.opp}</span>
          <span class="lb-diff">${DIFFICULTY[e.diff].label}</span>
          <span class="lb-date">${mm}/${dd}</span>
        </div>`;
      })
      .join('');
    body.innerHTML = `<div class="lb-head"><span>#</span><span>结果</span><span>比分</span><span>难度</span><span>日期</span></div>${rows}`;
  }
}
