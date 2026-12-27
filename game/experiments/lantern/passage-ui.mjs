import { $, btn, ico, person, safe, tool } from '../last-ferry/src/ui.mjs';
import { W, H } from '../last-ferry/src/field.mjs';
import { p } from './sailing.mjs';

const nights = ['', '第一夜', '第二夜', '第三夜'];
const titles = ['', '点亮灯塔', '昨夜的船', '同一笔，两条船'];
const steps = ['', '按住船，划过两颗蓝星，拖到灯塔松手', '沿旧浪接两星去灯塔，绕夜校能多接一颗', '经菜场绕到戏台，再拖向灯塔'];
const arrivalAt = plan => p.docks[plan.dest].name;
const name = role => p.people[role].name;
const count = n => '<span class="water-count">' + n + ' 颗</span>';
const pilot = role => person(role) + '<span><b>' + name(role) + '</b><small>' +
  (role ? '篷船随手画弯' : '快船只走直线') + '</small></span>';

function set(id, value) {
  const target = $(id);
  if (target.textContent !== value) target.textContent = value;
}

function outcome(plan) {
  if (plan.ok) return arrivalAt(plan);
  if (plan.why === 'shoal') return '遇上浅滩';
  if (plan.why === 'stars') return '蓝星不足';
  return '未靠岸';
}

function comparison(plan, selected) {
  const mode = selected ? 'taken' : 'alternative';
  return '<span class="water-result ' + mode + ' pilot-' + plan.role + '">' +
    '<b>' + name(plan.role) + '</b>' + plan.hits.length + ' 颗' + ico('next') +
    '<strong>' + outcome(plan) + '</strong></span>';
}

function cue(frame) {
  const { phase, plan, scene, role, other, guideName } = frame;
  const n = scene.night;
  if (phase === 'miss') {
    return [safe(frame.reason || plan?.reason || '按住厂门的船，再画一趟。'), ''];
  }
  if (phase === 'sail') {
    return [(frame.reviewing ? '回看' : name(role)) + '　' + count(plan.hits.length) +
      '　驶向' + arrivalAt(plan), ''];
  }
  if (phase === 'draw' && plan) {
    const stars = count(plan.hits.length);
    if (n === 3 && other && (plan.ok || other.ok)) {
      const hint = plan.ok ? '松手乘' + name(role) + '的船，去' + arrivalAt(plan) : plan.reason;
      return [comparison(plan, true) + comparison(other, false), hint];
    }
    if (plan.ok) return [stars + '　' + (plan.route === 'adventure' ? '经夜校，' : '') + '松手去' + arrivalAt(plan), ''];
    if (plan.why === 'aim' && plan.hits.length < scene.need) {
      return [stars + '　再接' + (scene.need - plan.hits.length) + '颗蓝星', ''];
    }
    return [stars + '　' + safe(plan.reason || steps[n]), ''];
  }
  if (guideName) {
    const trace = guideName === 'adventure' ?
      (n === 2 ? '绕过夜校，接第三颗星' : '过菜场，拐去戏台，再指向灯塔') : '跟着虚线，拖到灯塔松手';
    return [trace, ''];
  }
  return [steps[n], n === 3 ? '陆师傅直航，云姨会在戏台停船' : ''];
}

// The panel uses the same cells as the full harbour's illustrated passenger log.
function story(frame) {
  const { scene, plan, other, guest } = frame;
  if (scene.night === 1) {
    return ['灯塔亮了', '“还好，没让下一班船摸黑。”', '下一夜，这班船还会沿原路回来。', 'hang'];
  }
  if (scene.night === 2) {
    const school = plan.line.ids.includes(4);
    return [school ? '夜校也亮了' : '顺着旧浪，到了灯塔',
      school ? '“最后一本作业，在船上批完了。”' : '“老远就认得这道浪。”',
      '下一夜，多出的一颗蓝星会落在你画的这条航线上。', school ? 'school' : guest === 1 ? 'bath' : 'boat'];
  }
  const side = other ? comparison(plan, true) + comparison(other, false) : comparison(plan, true);
  return [plan.dest === 5 ? '赶上了第一声锣' : '守灯人赶上了换班', side,
    '第四夜有 20 秒。直接按住星群，拖动聚星，松手发船，不用从船头开始。', plan.dest === 5 ? 'stage' : 'boat'];
}

const markup =
  '<header class="river-mast">' +
    btn('home', ico('back') + '<span>渡口</span>', 'river-home', 'aria-label="回渡口"') +
    '<h2><span id="river-date"></span><i></i><span id="river-title"></span></h2>' +
    '<div class="river-tools"><small id="temporary-trip" hidden>仅本页有效</small>' +
      btn('mute', '', 'tool', 'id="river-sound"') + tool('settings', '设置') + '</div>' +
  '</header>' +
  '<div id="river-view"><canvas id="channel" aria-describedby="prediction"></canvas></div>' +
  '<div class="river-caption">' +
    '<div id="river-pilot"></div>' + btn('switch-pilot', '', 'river-switch', 'id="switch-pilot" hidden') +
    '<div id="night-words"><div id="prediction" role="status" aria-live="polite"></div><div id="river-whisper"></div></div>' +
    btn('guide', ico('map') + '<span id="river-guide-word">看路线</span>', 'river-guide', 'id="river-guide" title="路线提示 H"') +
  '</div>' +
  '<div id="river-landing">' +
    '<div id="river-print" aria-hidden="true"></div>' +
    '<div id="river-story"><div id="river-quote"></div><p id="river-next"></p></div>' +
    '<div class="river-actions">' +
      btn('review', ico('play') + '回看', '', 'id="review"') +
      btn('redo', ico('again') + '重画', '', 'id="redo"') +
      btn('advance', '<span id="river-go"></span>' + ico('next'), 'cta', 'id="advance"') +
    '</div>' +
  '</div>';

export class PassageUI {
  constructor(app) {
    this.app = app;
    this.root = $('passage');
    this.root.innerHTML = markup;
    this.canvas = $('channel');
    this.audioIcon();
  }

  audioIcon() {
    const el = $('river-sound'), on = this.app.options.sound;
    el.innerHTML = ico(on ? 'sound' : 'mute');
    el.title = on ? '关闭声音' : '打开声音';
    el.setAttribute('aria-label', el.title);
  }

  show(frame) {
    const { scene, phase, plan, role, guideName } = frame;
    const night = scene.night, day = phase === 'dawn';
    const issue = this.app.trip?.issue ?? '';
    const attrs = { night, phase, role, route: plan?.route ?? '', dest: plan?.dest ?? '', hits: plan?.hits.length ?? 0 };
    const data = this.root.dataset;
    for (const [key, value] of Object.entries(attrs)) {
      if (data[key] !== String(value)) data[key] = value;
    }
    const key = [night, phase, role, guideName, issue].join('/');
    if (key !== this.mode) {
      this.mode = key;
      const swap = night === 3 && !day && phase !== 'sail';
      const route = $('river-guide');
      $('temporary-trip').hidden = !issue;
      $('temporary-trip').title = issue;
      $('river-pilot').hidden = swap;
      $('river-pilot').innerHTML = pilot(role);
      const change = $('switch-pilot');
      change.hidden = !swap;
      if (swap) {
        const whom = '换' + name(1 - role);
        change.innerHTML = person(role) + '<span><b>' + name(role) + '</b><small>' + ico('swap') + whom + '<kbd>Q</kbd></small></span>';
        change.title = whom + '，按住时也可按 Q';
        change.setAttribute('aria-label', name(role) + '当班，' + whom);
      }
      route.disabled = phase === 'draw' || phase === 'sail';
      route.setAttribute('aria-pressed', String(!!guideName));
      set('river-guide-word', guideName === 'adventure' ? '另一路' : guideName ? '收起' : '看路线');
      set('river-date', nights[night]);
      set('river-title', day ? '清晨' : titles[night]);
      this.canvas.setAttribute('aria-label', day ? '今早的航线' : steps[night]);
      const target = $(day ? 'river-story' : 'night-words');
      if ($('prediction').parentElement !== target) target.prepend($('prediction'));
      if (day) {
        const [title, quote, description, art] = story(frame);
        set('prediction', title);
        $('river-quote').innerHTML = quote;
        set('river-next', description);
        set('river-go', night === 3 ? '带两班船开第四夜' : '开' + nights[night + 1]);
        $('river-print').dataset.still = art;
      }
      this.lastCue = null;
    }
    if (!day) {
      const [text, detail] = cue(frame);
      if (text !== this.lastCue) $('prediction').innerHTML = text;
      this.lastCue = text;
      set('river-whisper', detail);
    }
  }

  resize() {
    const day = this.root.dataset.phase === 'dawn';
    const viewport = $('river-view');
    const w = viewport.clientWidth, h = viewport.clientHeight;
    const vertical = !day && innerWidth < innerHeight;
    const cw = vertical ? H : W, ch = vertical ? W : H;
    // Keep the painted margins under the translucent HUD but every playable
    // dock inside the free strip. Direct manipulation never changes this box.
    const bleed = day ? 0 : (vertical ? 94 : 111);
    const s = Math.min(w / cw, h / (ch - bleed), this.root.clientHeight / ch);
    const offset = viewport.getBoundingClientRect().top;
    const y = Math.min(Math.max((h - ch * s) / 2, -offset), this.root.clientHeight - ch * s - offset);
    Object.assign(this.canvas.style, {
      width: cw * s + 'px', height: ch * s + 'px', left: (w - cw * s) / 2 + 'px', top: y + 'px',
    });
    return vertical;
  }
}
