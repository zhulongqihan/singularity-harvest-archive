import { $, btn, ico } from '../last-ferry/src/ui.mjs';

// The complete offline classic build lives in its own document. Create it on
// demand so its game loop, keyboard bindings and audio stop when we leave.
export function mountClassic(app) {
  const bar = document.createElement('header');
  bar.className = 'classic-bar';
  bar.innerHTML = btn('leaveClassic', ico('back') + '<span>回渡口</span>', 'classic-back') +
    '<span class="classic-caption">奇点收割<i></i>经典版</span>';
  const back = bar.querySelector('button');
  const frame = document.createElement('iframe');
  frame.id = 'space-frame';
  frame.title = '奇点收割 · 经典版';
  frame.addEventListener('load', () => {
    if (frame.isConnected && !app.sheet) frame.contentWindow.focus();
  });
  back.addEventListener('click', event => {
    const game = frame.contentDocument;
    if (!game?.querySelector('#interface[data-phase="playing"]')) return;
    // The parent App handles ordinary clicks, including the confirmation in
    // its own dialog. Only intercept an unfinished run inside this section.
    event.preventDefault();
    event.stopPropagation();
    back.focus({ preventScroll: true });
    // Touch browsers can keep focus inside the frame. Use the game's pause
    // control if its own blur listener has not already opened the panel.
    if (!game.querySelector('dialog[open]')) game.querySelector('[data-act="settings"]')?.click();
    app.panel('leave-classic', '离开这次收割？',
      '<p>这一局还没结算。现在离开会丢掉本局收获，之前的进度会保留。</p>' +
      '<div class="endrow">' + btn('leaveClassic', '离开本局', 'secondary') +
      btn('close', '留在经典版', 'cta') + '</div>');
  });
  frame.srcdoc = JSON.parse($('classic-source').textContent);
  $('classic').replaceChildren(bar, frame);
}

export function leaveClassic() {
  $('classic').replaceChildren();
}
