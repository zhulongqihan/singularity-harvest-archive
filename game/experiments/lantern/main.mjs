import { $, btn, ico, loadArt, toast } from '../last-ferry/src/ui.mjs';
import { App } from '../last-ferry/src/app.mjs';
import { Night } from '../last-ferry/src/night.mjs';
import { W, H, clamp } from '../last-ferry/src/field.mjs';
import { Morning } from '../last-ferry/src/morning.mjs';
import { Ending } from '../last-ferry/src/ending.mjs';
import { KEY, empty, normalize } from '../last-ferry/src/ledger.mjs';
import { fleet, p } from './sailing.mjs';
import { Trip } from './trip.mjs';
import { Passage } from './passage.mjs';
import { withRequests, withDispatch } from './requests.mjs';
import { mountClassic, leaveClassic } from './classic.mjs';
import { adaptive } from './adaptive.mjs';

const nights = ['', '第一夜', '第二夜', '第三夜'];
const titles = ['', '点亮灯塔', '昨夜的船', '谁来掌舵'];
const words = ['', '“守灯的人还在岸上等。”', '“看，那是昨夜的船。”', '“灯塔换班，戏台也要开锣了。”'];

class FreeNight extends Night {
  readyHud() {
    super.readyHud();
    this.a.saveNote();
  }

  playHud() {
    $('save-note').hidden = true;
    $('toast').hidden = true;
    super.playHud();
  }

  resize() {
    super.resize();
    if (!this.g || !this.vertical || this.stopped || this.a.mode !== 'crossing') return;
    // In portrait the pier labels run down the screen. Keep the whole play area
    // clear of both toolbars, allowing only the painted banks underneath. Do
    // this on layout changes, never in playHud() at the instant of a press.
    const top = Math.max($('hud').querySelector('.night-top').offsetHeight - 10,
      $('save-note').getBoundingClientRect().bottom + 2);
    const bottom = innerHeight - $('hud').querySelector('.night-bottom').offsetHeight;
    const piers = this.p.docks.map(d => d.x);
    const first = Math.min(...piers) - 72, last = Math.max(...piers) + 76;
    const s = Math.min(this.scale, Math.max(90, bottom - top) / (last - first), Math.max(90, bottom - 3) / last);
    const y = clamp((innerHeight - W * s) / 2, Math.max(0, top - first * s), bottom - last * s);
    this.scale = s;
    Object.assign($('water').style, { width: H * s + 'px', height: W * s + 'px', top: y + W * s / 2 + 'px' });
  }

}

const RequestNight = withRequests(FreeNight);
const Dispatch = withDispatch(Morning);

// Once App has handled the boarding click, a second tap can hit either the
// newly exposed canvas or a dock selector in the same spot.
function guardBoarding(app) {
  const crossing = $('crossing');
  let entry = null, repeated = false;
  document.addEventListener('click', e => {
    const id = e.target.closest('button[data-a]')?.dataset.a;
    entry = e.detail && app.mode === 'crossing' && ['start', 'advance', 'keepSchedule', 'replaceSchedule'].includes(id)
      ? { x: e.clientX, y: e.clientY, time: performance.now(), game: app.view.g } : null;
  });
  crossing.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    const prior = entry;
    entry = null;
    repeated = prior && prior.game === app.view?.g && !app.view.playing &&
      performance.now() - prior.time < 400 && Math.hypot(e.clientX - prior.x, e.clientY - prior.y) <= 18;
    if (repeated) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  crossing.addEventListener('click', e => {
    if (repeated && e.detail) { repeated = false; e.preventDefault(); e.stopPropagation(); }
  }, true);
}

// The free-sailing ledger is a separate save. Check for a competing writer even
// when adopting an identical timetable, which needs no write to that ledger.
function current(book) {
  if (book.active) {
    try {
      if (book.storage.getItem(KEY) !== book.base) book.disable('临江存档已变动，已保留原件。');
    } catch {
      book.disable('无法读取临江存档。');
    }
  }
  return book.active;
}

class Lantern extends App {
  trip = new Trip();
  free = !this.trip.history.length && !!(this.now.lines.length || this.now.role || this.p.snowy);

  get opening() { return !this.trip.finished && !this.free; }

  apply() {
    super.apply();
    this.saveNote();
  }

  saveNote() {
    const note = $('save-note');
    note.hidden = this.book.active || (this.mode !== 'ending' &&
      (this.mode !== 'crossing' || !!this.view?.playing || !!this.view?.study));
    note.title = this.book.issue;
  }

  setSoundScene() {
    if (this.mode === 'classic') this.audio.scene('paused');
    else super.setSoundScene();
  }

  enter(mode) {
    if (this.mode === 'classic') {
      leaveClassic(this);
      if (location.hash === '#classic') location.replace('#home');
    }
    super.enter(mode);
    $('passage').hidden = mode !== 'passage';
    $('classic').hidden = mode !== 'classic';
  }

  dawn(params = {}) {
    // Looking at a ticket or practising its stroke doesn't switch the home port.
    if (!params.incoming && !params.trial) this.free = true;
    super.dawn(params);
  }

  cover() {
    const { trip, opening, now, book } = this;
    const port = opening ? p : this.p;
    const role = opening ? trip.role : now.role;
    const n = trip.history.length + (trip.dawn ? 0 : 1);
    const next = port.people[1 - role].name;
    const who = port.people[role].name;
    const swap = (opening && (n < 3 || trip.dawn) ? '自由夜航换' : '换') + next;
    $('home').dataset.role = role;
    $('home').classList.toggle('river', !port.snowy);
    $('location').innerHTML = ico('pin') + port.name + ico('down');
    $('location').title = '选择自由夜航的河道';
    $('ferryman').innerHTML = '<span><strong>' + who + '</strong><small>' +
      (role ? '篷船 · 随手画弯' : '快船 · 松手直航') + '</small></span>' + ico('swap');
    $('ferryman').title = swap + '　Q';
    $('ferryman').setAttribute('aria-label', who + '当班，' + swap);
    const warning = (!this.trip.finished && trip.issue) || (!book.active && '本窗临时航行，可在设置中另存航图。');
    $('story').textContent = warning || (opening ? (trip.dawn ? '“天亮了，看看昨夜那班船。”' : words[n])
      : now.lines.length ? '“咱们的船，天亮了也开。”' : role ? '“绕个弯吧。顺道捎上他。”' : '“再等一会儿。那边还有人。”');

    const label = trip.dawn ? '回看清晨' : titles[n];
    const morning = opening && this.p.snowy ? '雪港早班' : '看早班';
    const dawnLink = now.lines.length ? btn('morning', ico('sun') + morning, 'dawn-link')
      : book.slot.prev ? btn('undo', ico('undo') + '撤回换班', 'dawn-link') : '';
    const night = this.p === p && now.night === 3 ? '第四夜 · 开船' : now.lines.length ? '再开一夜' : '自由夜航';
    $('actions').innerHTML = opening
      ? btn('prologue', nights[n] + ' · ' + label + ico('next'), 'board') +
        btn('start', ico('moon') + (this.p === p ? '自由夜航' : '雪港夜航'), 'dawn-link')
      : btn('start', night + ico('next'), 'board') +
        (trip.finished ? dawnLink : btn('prologue', ico('light') + '临江' + nights[n], 'dawn-link'));
    $('deck').innerHTML = btn('archive', ico('ticket') + '旧船票') + btn('help', ico('log') + '怎么开船') +
      btn('classic', ico('play') + '经典版') +
      (trip.finished ? btn('reopen', ico('again') + '重玩三夜') : dawnLink);
    $('deck').classList.toggle('full', $('deck').childElementCount > 3);
    this.apply();
  }

  freeHelp() {
    super.help();
    this.dialog.querySelector('.sheet p').insertAdjacentHTML('afterend',
      '<p>开船前点乘客头像换人，点右下角选起点。看准哪一趟能接上他，天亮后选这趟排班。</p>');
  }

  help() {
    if (this.mode !== 'home' || !this.opening) return this.freeHelp();
    this.panel('help', '临江三夜',
      '<h3>从厂门的小船起笔</h3><p>按住船，划过两颗蓝星，拖到灯塔松手。想看走法就点「看路线」。</p>' +
      '<h3>认认昨夜的船</h3><p>第一夜陆师傅直航，第二夜云姨会转弯。到了第三夜，按住时按 Q 换人，看看同一笔能停在哪儿。</p>' +
      '<p><small>键盘按住空格，用方向键或 WASD 画线。H 看路线，回车开下一夜。</small></p>' +
      '<div class="endrow">' + btn('freeHelp', '自由夜航玩法', 'secondary') + btn('close', '知道了', 'cta') + '</div>');
  }

  action(id, target) {
    if (id === 'start') this.free = true;
    if (id === 'classic') {
      this.enter('classic');
      return mountClassic(this);
    }
    if (id === 'leaveClassic') return this.home();
    if (id === 'settings' && this.mode === 'passage') this.view.suspend();
    if (id === 'freeHelp') return this.freeHelp();
    if (id === 'prologue' && !this.trip.finished) {
      this.free = false;
      this.audio.unlock();
      this.enter('passage');
      this.view.begin();
      return this.audio.ring(1);
    }
    if (id === 'reopen' && this.trip.finished) {
      return this.panel('reopen', '从第一夜重来？',
        '<p>会清除临江三夜的航迹。自由夜航的班次和经典版的进度都保留。</p><div class="endrow">' +
        btn('close', '先不重开', 'secondary') + btn('restartTrip', '重新开船', 'cta') + '</div>');
    }
    if (id === 'restartTrip' && this.sheet === 'reopen') {
      this.trip.restart();
      return this.action('prologue');
    }
    if (this.sheet === 'handoff' && (id === 'keepSchedule' || id === 'replaceSchedule')) return this.handoff(id);
    if (this.mode === 'home') {
      if (id.startsWith('port.')) this.free = true;
      if (id === 'swap' && this.opening) {
        if (!this.trip.dawn && this.trip.history.length === 2) this.trip.setRole(1 - this.trip.role);
        else {
          this.free = true;
          this.book.update({ role: 1 - this.trip.role });
          toast('已切到自由夜航。', 1600);
        }
        this.audio.ring(1);
        return this.cover();
      }
    }
    super.action(id, target);
  }

  key(e) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
    if (this.mode === 'classic') {
      if (e.code === 'Escape' && !e.repeat && !this.sheet) {
        e.preventDefault();
        $('classic').querySelector('[data-a="leaveClassic"]')?.click();
      }
      return;
    }
    if (this.mode === 'home' && !this.sheet && ['Enter', 'Space'].includes(e.code) && !e.target.closest('button')) {
      e.preventDefault();
      if (!e.repeat) this.action(this.opening ? 'prologue' : 'start');
      return;
    }
    super.key(e);
  }

  handoff(choice) {
    const { trip, book } = this;
    if (!trip.dawn || trip.history.length !== 3) return;
    const now = normalize(p, { ...empty(), night: 3, role: trip.history.at(-1).role, lines: fleet(trip.history) });
    const { now: old, prev } = book.data.river;
    const same = JSON.stringify(old.lines) === JSON.stringify(now.lines);
    const existing = old.lines.length || old.night || prev?.lines.length || prev?.night;
    if (existing && !same && !choice) {
      return this.panel('handoff', '临江已有排班',
        '<p>保留原班次，就沿原来的航图继续。换成第二、三夜的两班船，会从第四夜开起，可在早班撤回一次。</p>' +
        '<div class="endrow">' + btn('replaceSchedule', '换成新两班', 'secondary') +
        btn('keepSchedule', '保留原班次', 'cta') + '</div>');
    }
    // Commit the timetable first. A failed second write is safe to retry because
    // identical lines skip setRoute and leave the previous timetable intact.
    const wasSaving = !trip.issue && book.active;
    const tripCurrent = trip.canSave();
    if (!tripCurrent && book.active) book.disable('临江三夜仅在本窗口有效。');
    if (same || choice === 'keepSchedule') {
      if (this.p !== p) book.choose(p.id);
    } else book.setRoute(p, now);
    trip.finish(current(book));
    this.action('start');
    if (wasSaving && !book.active) toast(tripCurrent ? book.issue : trip.issue);
    if (book.active && trip.issue) toast('临江班次已保存，前三夜进度未更新。', 4200);
  }
}

loadArt().then(() => {
  const app = new Lantern();
  app.attach({ crossing: new RequestNight(app), morning: new Dispatch(app), ending: new Ending(app),
    passage: new Passage(app) });
  guardBoarding(app);
  adaptive(app);
  if (location.hash === '#classic') app.action('classic');
}).catch(error => {
  console.error(error);
  $('stage').textContent = '画面没有载入。请重新打开完整的《奇点收割 · 末班渡》离线文件。';
});
