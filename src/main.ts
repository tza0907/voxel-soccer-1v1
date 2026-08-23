import { Game, MatchConfig } from './Game';
import { UI } from './UI';
import { Sfx } from './Sfx';
import RAPIER from '@dimforge/rapier3d-compat';

async function boot() {
  await RAPIER.init();

  const container = document.getElementById('game-root')!;
  const sfx = new Sfx();
  const game = new Game(container, sfx);

  let lastCfg: MatchConfig = { mode: 'ai', difficulty:  'normal', humanTeam: 'A' };

  const ui = new UI({
    sfx,
    onStartMatch: (cfg) => {
      lastCfg = cfg;
      game.startMatch(cfg);
      ui.showGame();
    },
    onRematch: () => {
      game.startMatch(lastCfg);
      ui.showGame();
    },
    onQuitToMenu: () => {
      game.stopMatch();
      ui.showTitle();
    },
    onResume: () => {
      game.resumeMatch();
      ui.showGame();
    },
  });

  game.onMatchEnd = (s) => ui.showResult(s);
  game.onPauseChange = (paused) => {
    if (paused) ui.showPause();
    else ui.showGame();
  };

  game.run();
}

boot();
