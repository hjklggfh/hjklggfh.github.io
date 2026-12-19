import { ALCHEMY_RECIPES, FORGE_TEMPLATES, ITEMS, RARITY_META } from '../data/items';
import { ALL_NPCS, NPCS } from '../data/npcs';
import { BIOME_META, getRealmStage, PATH_META, TRIBULATIONS } from '../data/realms';
import { ALL_SECTS, SECTS } from '../data/sects';
import { ALL_SKILL_LIST, SKILLS } from '../data/skills';
import { getEnhanceCost, hasIngredients } from '../engine/AlchemyForgeSystem';
import type { GameEngine } from '../engine/GameEngine';
import { hasSavedGame } from '../engine/SaveSystem';
import { getEquipmentTotalStats } from '../engine/StatsCalculator';
import type { InputManager } from '../input/InputManager';
import { MiniMapRenderer } from '../render/MiniMap';
import type { EngineSnapshot, EquipSlot, PathId, SectId } from '../types/game';
import { formatNum } from '../utils/math';
import { SVG_ICONS } from './Icons';

export type PanelKind = 'skills' | 'bag' | 'alchemy' | 'sect' | 'companions' | 'npc' | 'map' | 'ascend' | null;

const RANDOM_NAMES = ['青云散人', '太虚剑客', '扶摇真人', '墨染霜华', '沧溟道君', '九霄星河', '清露仙子', '玄武镇岳'];

const SLOT_LABELS: Record<EquipSlot, string> = {
  weapon: '本命法剑',
  armor: '护身仙袍',
  talisman: '聚灵玉佩',
  artifact: '镇魂宝印',
};

const MERCHANT_STOCK = ['pill_heal_1', 'pill_qi_1', 'pill_exp_1', 'pill_fury', 'pill_thunder_guard', 'pill_heal_2', 'stone_reforge'];

export class UIManager {
  private root: HTMLElement;
  private engine: GameEngine;
  private input: InputManager;
  private miniMap = new MiniMapRenderer();

  public activePanel: PanelKind = null;
  public panelPayload: string | undefined = undefined;
  public bagSubTab: 'gear' | 'items' | 'forge' = 'gear';
  public sectViewId: SectId = 'qingyun_sect';
  public npcLastReply = '';
  public touchMode = false;
  public titleVisible = true;

  private selectedStartPath: PathId = 'sword';
  private muted = false;
  private onToggleMute: () => boolean;

  // 缓存高频更新节点
  private hudEl!: HTMLElement;
  private titleEl!: HTMLElement;
  private modalWrapEl!: HTMLElement;
  private modalCardEl!: HTMLElement;
  private toastStackEl!: HTMLElement;
  private bannerEl!: HTMLElement;
  private miniMapCanvas!: HTMLCanvasElement;
  private touchLayerEl!: HTMLElement;
  private desktopBarEl!: HTMLElement;

  // HUD 动态元素引用
  private elPlayerName!: HTMLElement;
  private elRealmBadge!: HTMLElement;
  private elPowerText!: HTMLElement;
  private elStoneText!: HTMLElement;
  private elHpFill!: HTMLElement;
  private elHpVal!: HTMLElement;
  private elQiFill!: HTMLElement;
  private elQiVal!: HTMLElement;
  private elExpFill!: HTMLElement;
  private elExpVal!: HTMLElement;
  private elBreakBtn!: HTMLButtonElement;
  private elQuestTitle!: HTMLElement;
  private elQuestObj!: HTMLElement;
  private elQuestMeta!: HTMLElement;
  private elLocationText!: HTMLElement;
  private elBossBar!: HTMLElement;
  private elBossName!: HTMLElement;
  private elBossPhase!: HTMLElement;
  private elBossFill!: HTMLElement;
  private elBossHpText!: HTMLElement;
  private elTribBar!: HTMLElement;
  private elTribTitle!: HTMLElement;
  private elTribFill!: HTMLElement;
  private elTribSub!: HTMLElement;
  private elInteractPrompt!: HTMLButtonElement;
  private elTouchInteract!: HTMLButtonElement;
  private elDesktopSkillBtns: HTMLButtonElement[] = [];
  private elTouchSkillBtns: HTMLButtonElement[] = [];
  private elDomainBtn!: HTMLButtonElement;
  private elTouchDomainBtn!: HTMLButtonElement;
  private elFlightBtn!: HTMLButtonElement;
  private elTouchFlightBtn!: HTMLButtonElement;
  private elDashBtn!: HTMLButtonElement;
  private elTouchDashBtn!: HTMLButtonElement;
  private elPill0Btn!: HTMLButtonElement;
  private elPill1Btn!: HTMLButtonElement;
  private elTouchHealBtn!: HTMLButtonElement;
  private elMuteBtn!: HTMLButtonElement;
  private elTouchToggleBtn!: HTMLButtonElement;

  private bannerTimer: number | null = null;
  private lastMiniMapTime = 0;
  private lastToastMsg = '';
  private lastToastAt = 0;
  private backdropDown = false;

  constructor(
    root: HTMLElement,
    engine: GameEngine,
    input: InputManager,
    onToggleMute: () => boolean
  ) {
    this.root = root;
    this.engine = engine;
    this.input = input;
    this.onToggleMute = onToggleMute;

    const coarse = typeof window !== 'undefined' && (window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 900);
    this.touchMode = coarse;

    this.mountBaseDOM();
    this.bindControls();
    this.applyTouchModeClass();
  }

  private mountBaseDOM(): void {
    const hasSave = hasSavedGame();
    this.root.innerHTML = `
      <div class="xiuxian-hud hidden" id="xx-hud">
        <!-- 左上角身份与属性卡 -->
        <div class="hud-top-left">
          <div class="status-card">
            <div class="status-head">
              <div class="status-identity">
                <span class="realm-badge" id="xx-realm">炼气初期</span>
                <span class="player-name" id="xx-name">青云散人</span>
              </div>
              <div class="status-nums">
                <span class="stat-chip power" id="xx-power">战力 100</span>
                <span class="stat-chip stone" id="xx-stones">灵石 120</span>
              </div>
            </div>
            <div class="bars-stack">
              <div class="bar-row">
                <span class="bar-label">血</span>
                <div class="bar-track"><div class="bar-fill hp" id="xx-hp-fill"></div><span class="bar-val" id="xx-hp-val">200/200</span></div>
              </div>
              <div class="bar-row">
                <span class="bar-label">灵</span>
                <div class="bar-track"><div class="bar-fill qi" id="xx-qi-fill"></div><span class="bar-val" id="xx-qi-val">120/120</span></div>
              </div>
              <div class="bar-row">
                <span class="bar-label">修</span>
                <div class="bar-track"><div class="bar-fill exp" id="xx-exp-fill"></div><span class="bar-val" id="xx-exp-val">0/130</span></div>
              </div>
            </div>
            <button class="break-btn hidden" id="xx-break-btn" type="button">
              <span class="ic">${SVG_ICONS.bolt}</span><span id="xx-break-label">破境突破</span>
            </button>
          </div>

          <!-- 主线任务与寻路卡 -->
          <div class="quest-card" id="xx-quest-card">
            <div class="quest-top">
              <span class="quest-title" id="xx-q-title">第1章 · 初入青云</span>
              <button class="quest-nav-btn" id="xx-q-nav" type="button">
                <span class="ic">${SVG_ICONS.compass}</span><span>寻路</span>
              </button>
            </div>
            <div class="quest-obj" id="xx-q-obj">与太初引路长老对话</div>
            <div class="quest-meta" id="xx-q-meta">进度 0/1 · 距离 12 丈</div>
          </div>
        </div>

        <!-- 顶部中央：妖尊 Boss 血条 / 渡劫进度条（平时隐藏不遮挡） -->
        <div class="hud-top-center">
          <div class="boss-banner hidden" id="xx-boss-bar">
            <div class="boss-head">
              <span class="boss-name" id="xx-boss-name">青鳞剑蛟</span>
              <span class="boss-phase" id="xx-boss-phase">一阶段</span>
            </div>
            <div class="boss-track">
              <div class="boss-fill" id="xx-boss-fill"></div>
              <span class="boss-hp-text" id="xx-boss-hp">1000 / 1000</span>
            </div>
          </div>

          <div class="trib-banner hidden" id="xx-trib-bar">
            <div class="trib-head">
              <span class="ic">${SVG_ICONS.bolt}</span>
              <span id="xx-trib-title">筑基 · 紫霄三雷劫</span>
            </div>
            <div class="trib-track"><div class="trib-fill" id="xx-trib-fill"></div></div>
            <div class="trib-sub" id="xx-trib-sub">第 1 / 4 波天雷 · 善用闪避无敌帧</div>
          </div>
        </div>

        <!-- 右上角：小地图与系统功能栏 -->
        <div class="hud-top-right">
          <div class="minimap-wrap" id="xx-minimap-btn" title="点击打开山海五域大地图 (M)">
            <canvas id="xx-minimap" width="128" height="128"></canvas>
            <div class="minimap-loc" id="xx-loc">青云灵谷 · 辰时</div>
          </div>
          <div class="tool-grid">
            <button class="tool-btn" data-panel="skills" title="功法流派 (K)"><span class="ic">${SVG_ICONS.sword}</span><span>功法</span></button>
            <button class="tool-btn" data-panel="bag" title="储物炼器 (B)"><span class="ic">${SVG_ICONS.bag}</span><span>法宝</span></button>
            <button class="tool-btn" data-panel="alchemy" title="开炉炼丹 (L)"><span class="ic">${SVG_ICONS.alchemy}</span><span>炼丹</span></button>
            <button class="tool-btn" data-panel="sect" title="宗门大殿 (O)"><span class="ic">${SVG_ICONS.sect}</span><span>宗门</span></button>
            <button class="tool-btn" data-panel="companions" title="江湖道友 (P)"><span class="ic">${SVG_ICONS.companion}</span><span>道友</span></button>
            <button class="tool-btn" data-panel="map" title="五域传送 (M)"><span class="ic">${SVG_ICONS.map}</span><span>舆图</span></button>
            <button class="tool-btn" data-panel="ascend" title="飞升榜与战绩"><span class="ic">${SVG_ICONS.crown}</span><span>仙途</span></button>
            <button class="tool-btn icon-only" id="xx-mute-btn" title="音效开关"><span class="ic">${SVG_ICONS.soundOn}</span></button>
            <button class="tool-btn icon-only" id="xx-touch-btn" title="切换触控/键鼠界面"><span class="ic">${SVG_ICONS.touch}</span></button>
            <button class="tool-btn icon-only" id="xx-fs-btn" title="全屏显示"><span class="ic">${SVG_ICONS.fullscreen}</span></button>
          </div>
        </div>

        <!-- 桌面端底部动作快捷栏 -->
        <div class="desktop-action-bar" id="xx-desktop-bar">
          <button class="interact-pill hidden" id="xx-interact-btn" type="button">
            <span class="key-cap">G</span><span id="xx-interact-text">交谈</span>
          </button>
          <div class="skill-dock">
            <button class="dock-btn pill" id="xx-pill-0" title="回血灵丹 (Q)"><span class="key">Q</span><span class="ic">${SVG_ICONS.pill}</span><span class="sub">回血</span><span class="cnt">0</span></button>
            <button class="dock-btn pill qi" id="xx-pill-1" title="聚灵凝气丹 (E)"><span class="key">E</span><span class="ic">${SVG_ICONS.alchemy}</span><span class="sub">回灵</span><span class="cnt">0</span></button>
            <div class="dock-sep"></div>
            <button class="dock-btn skill" data-slot="0"><span class="key">1</span><span class="name">神通</span><span class="cd"></span></button>
            <button class="dock-btn skill" data-slot="1"><span class="key">2</span><span class="name">神通</span><span class="cd"></span></button>
            <button class="dock-btn skill" data-slot="2"><span class="key">3</span><span class="name">神通</span><span class="cd"></span></button>
            <button class="dock-btn skill" data-slot="3"><span class="key">4</span><span class="name">神通</span><span class="cd"></span></button>
            <div class="dock-sep"></div>
            <button class="dock-btn ult" id="xx-domain-btn" title="金丹解锁：本命剑阵 (R)"><span class="key">R</span><span class="ic">${SVG_ICONS.crown}</span><span class="sub">剑阵</span><span class="cd"></span></button>
            <button class="dock-btn util" id="xx-dash-btn" title="身法闪避 (Space / 右键)"><span class="key">空</span><span class="ic">${SVG_ICONS.dash}</span><span class="sub">瞬步</span><span class="cd"></span></button>
            <button class="dock-btn util" id="xx-flight-btn" title="筑基解锁：御剑飞行 (F)"><span class="key">F</span><span class="ic">${SVG_ICONS.flight}</span><span class="sub">御剑</span></button>
            <button class="dock-btn util" id="xx-meditate-btn" title="灵脉打坐吐纳 (C)"><span class="key">C</span><span class="ic">${SVG_ICONS.lotus}</span><span class="sub">打坐</span></button>
          </div>
          <div class="desktop-hint">WASD 移动 · 左键三段连斩 · 右键/Space 瞬步无敌帧 · 1-4 流派神通 · G 交互</div>
        </div>

        <!-- 移动端双区触控层（左浮动摇杆 + 右弧形轮盘） -->
        <div class="touch-layer" id="xx-touch-layer">
          <div class="joy-zone" id="xx-joy-zone">
            <div class="joy-base" id="xx-joy-base">
              <div class="joy-knob" id="xx-joy-knob"></div>
            </div>
          </div>

          <div class="touch-right">
            <button class="touch-interact hidden" id="xx-t-interact" type="button">
              <span class="ic">${SVG_ICONS.hand}</span><span id="xx-t-interact-text">交互</span>
            </button>
            <div class="touch-wheel">
              <button class="tw-btn tw-atk" id="xx-t-atk" type="button">
                <span class="ic">${SVG_ICONS.sword}</span><span>剑斩</span>
              </button>
              <button class="tw-btn tw-dash" id="xx-t-dash" type="button" aria-label="身法瞬步" title="身法瞬步">
                <span class="ic">${SVG_ICONS.dash}</span><span class="cd"></span>
              </button>
              <button class="tw-btn tw-sk s0" data-tslot="0" type="button"><span class="nm">技1</span><span class="cd"></span></button>
              <button class="tw-btn tw-sk s1" data-tslot="1" type="button"><span class="nm">技2</span><span class="cd"></span></button>
              <button class="tw-btn tw-sk s2" data-tslot="2" type="button"><span class="nm">技3</span><span class="cd"></span></button>
              <button class="tw-btn tw-sk s3" data-tslot="3" type="button"><span class="nm">技4</span><span class="cd"></span></button>
              <button class="tw-btn tw-ult" id="xx-t-domain" type="button" aria-label="本命剑阵" title="本命剑阵"><span class="ic">${SVG_ICONS.crown}</span><span class="cd"></span></button>
              <button class="tw-btn tw-util tw-flight" id="xx-t-flight" type="button" aria-label="御剑飞行" title="御剑飞行"><span class="ic">${SVG_ICONS.flight}</span></button>
              <button class="tw-btn tw-util tw-med" id="xx-t-meditate" type="button" aria-label="灵脉打坐" title="灵脉打坐"><span class="ic">${SVG_ICONS.lotus}</span></button>
              <button class="tw-btn tw-util tw-heal" id="xx-t-heal" type="button" aria-label="服用回血丹" title="服用回血丹"><span class="ic">${SVG_ICONS.pill}</span><span class="cnt">0</span></button>
            </div>
          </div>
        </div>
      </div>

      <!-- 区域/破境横幅 -->
      <div class="scene-banner hidden" id="xx-banner">
        <div class="banner-title" id="xx-banner-title"></div>
        <div class="banner-sub" id="xx-banner-sub"></div>
      </div>

      <!-- 轻量提示栈 -->
      <div class="toast-stack" id="xx-toasts"></div>

      <!-- 通用国风模态窗口 -->
      <div class="modal-backdrop hidden" id="xx-modal-wrap">
        <div class="modal-card" id="xx-modal-card"></div>
      </div>

      <!-- 新国风青绿水墨启程封面 -->
      <div class="title-screen" id="xx-title">
        <div class="title-card">
          <div class="title-seal">山海仙途</div>
          <h1 class="title-main">山海问道</h1>
          <p class="title-sub">青绿水墨无缝 ARPG · 五域秘境 · 实景天雷渡劫 · 御剑飞升</p>

          ${
            hasSave
              ? `<button class="btn-primary btn-continue" id="xx-continue-btn" type="button">续写仙缘（读取上次存档）</button>`
              : ''
          }

          <div class="title-setup">
            <div class="name-row">
              <label for="xx-name-input">道号</label>
              <input id="xx-name-input" type="text" maxlength="10" value="${RANDOM_NAMES[0]}" />
              <button class="btn-ghost" id="xx-rand-name" type="button">换一雅号</button>
            </div>

            <div class="path-label">择一初修流派（踏入仙途后四派功法可自由混搭）</div>
            <div class="path-grid" id="xx-path-grid">
              ${(['sword', 'thunder', 'frost', 'body'] as PathId[])
                .map((pid) => {
                  const m = PATH_META[pid];
                  return `
                    <button class="path-card ${pid === 'sword' ? 'selected' : ''}" data-path="${pid}" type="button" style="--pcol:${m.color}">
                      <div class="path-name">${m.name}</div>
                      <div class="path-desc">${m.desc}</div>
                    </button>
                  `;
                })
                .join('')}
            </div>

            <button class="btn-primary btn-start" id="xx-start-btn" type="button">
              ${hasSave ? '重开新档 · 踏入仙途' : '踏入仙途 · 问道长生'}
            </button>
          </div>
        </div>
      </div>
    `;

    // 绑定所有常用引用
    this.hudEl = this.root.querySelector('#xx-hud')!;
    this.titleEl = this.root.querySelector('#xx-title')!;
    this.modalWrapEl = this.root.querySelector('#xx-modal-wrap')!;
    this.modalCardEl = this.root.querySelector('#xx-modal-card')!;
    this.toastStackEl = this.root.querySelector('#xx-toasts')!;
    this.bannerEl = this.root.querySelector('#xx-banner')!;
    this.miniMapCanvas = this.root.querySelector('#xx-minimap')!;
    this.touchLayerEl = this.root.querySelector('#xx-touch-layer')!;
    this.desktopBarEl = this.root.querySelector('#xx-desktop-bar')!;

    this.elPlayerName = this.root.querySelector('#xx-name')!;
    this.elRealmBadge = this.root.querySelector('#xx-realm')!;
    this.elPowerText = this.root.querySelector('#xx-power')!;
    this.elStoneText = this.root.querySelector('#xx-stones')!;
    this.elHpFill = this.root.querySelector('#xx-hp-fill')!;
    this.elHpVal = this.root.querySelector('#xx-hp-val')!;
    this.elQiFill = this.root.querySelector('#xx-qi-fill')!;
    this.elQiVal = this.root.querySelector('#xx-qi-val')!;
    this.elExpFill = this.root.querySelector('#xx-exp-fill')!;
    this.elExpVal = this.root.querySelector('#xx-exp-val')!;
    this.elBreakBtn = this.root.querySelector('#xx-break-btn')!;
    this.elQuestTitle = this.root.querySelector('#xx-q-title')!;
    this.elQuestObj = this.root.querySelector('#xx-q-obj')!;
    this.elQuestMeta = this.root.querySelector('#xx-q-meta')!;
    this.elLocationText = this.root.querySelector('#xx-loc')!;

    this.elBossBar = this.root.querySelector('#xx-boss-bar')!;
    this.elBossName = this.root.querySelector('#xx-boss-name')!;
    this.elBossPhase = this.root.querySelector('#xx-boss-phase')!;
    this.elBossFill = this.root.querySelector('#xx-boss-fill')!;
    this.elBossHpText = this.root.querySelector('#xx-boss-hp')!;

    this.elTribBar = this.root.querySelector('#xx-trib-bar')!;
    this.elTribTitle = this.root.querySelector('#xx-trib-title')!;
    this.elTribFill = this.root.querySelector('#xx-trib-fill')!;
    this.elTribSub = this.root.querySelector('#xx-trib-sub')!;

    this.elInteractPrompt = this.root.querySelector('#xx-interact-btn')!;
    this.elTouchInteract = this.root.querySelector('#xx-t-interact')!;
    this.elDesktopSkillBtns = Array.from(this.root.querySelectorAll('.dock-btn.skill'));
    this.elTouchSkillBtns = Array.from(this.root.querySelectorAll('.tw-sk'));
    this.elDomainBtn = this.root.querySelector('#xx-domain-btn')!;
    this.elTouchDomainBtn = this.root.querySelector('#xx-t-domain')!;
    this.elFlightBtn = this.root.querySelector('#xx-flight-btn')!;
    this.elTouchFlightBtn = this.root.querySelector('#xx-t-flight')!;
    this.elDashBtn = this.root.querySelector('#xx-dash-btn')!;
    this.elTouchDashBtn = this.root.querySelector('#xx-t-dash')!;
    this.elPill0Btn = this.root.querySelector('#xx-pill-0')!;
    this.elPill1Btn = this.root.querySelector('#xx-pill-1')!;
    this.elTouchHealBtn = this.root.querySelector('#xx-t-heal')!;
    this.elMuteBtn = this.root.querySelector('#xx-mute-btn')!;
    this.elTouchToggleBtn = this.root.querySelector('#xx-touch-btn')!;
  }

  private bindControls(): void {
    // 启程页事件
    const nameInput = this.root.querySelector('#xx-name-input') as HTMLInputElement;
    this.root.querySelector('#xx-rand-name')?.addEventListener('click', () => {
      nameInput.value = RANDOM_NAMES[Math.floor(Math.random() * RANDOM_NAMES.length)];
    });
    this.root.querySelectorAll('.path-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedStartPath = (btn as HTMLElement).dataset.path as PathId;
        this.root.querySelectorAll('.path-card').forEach((b) => b.classList.remove('selected'));
        btn.classList.add('selected');
      });
    });
    this.root.querySelector('#xx-continue-btn')?.addEventListener('click', () => {
      if (this.engine.loadFromSave()) {
        this.enterPlayingState();
      }
    });
    this.root.querySelector('#xx-start-btn')?.addEventListener('click', () => {
      this.engine.startNewGame(nameInput.value, this.selectedStartPath);
      this.enterPlayingState();
    });

    // HUD 常用按钮
    this.elBreakBtn.addEventListener('click', () => this.engine.tryBreakthrough());
    this.root.querySelector('#xx-q-nav')?.addEventListener('click', () => this.engine.startAutoPathToQuest());
    this.root.querySelector('#xx-minimap-btn')?.addEventListener('click', () => this.openPanel('map'));

    this.root.querySelectorAll('.tool-btn[data-panel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = (btn as HTMLElement).dataset.panel as PanelKind;
        this.togglePanel(p);
      });
    });

    this.elMuteBtn.addEventListener('click', () => {
      this.muted = this.onToggleMute();
      this.elMuteBtn.innerHTML = `<span class="ic">${this.muted ? SVG_ICONS.soundOff : SVG_ICONS.soundOn}</span>`;
    });

    this.elTouchToggleBtn.addEventListener('click', () => {
      this.setTouchMode(!this.touchMode);
    });

    this.root.querySelector('#xx-fs-btn')?.addEventListener('click', () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    });

    // 桌面底部栏按钮点击
    this.elInteractPrompt.addEventListener('click', () => this.engine.interactNearest());
    this.elPill0Btn.addEventListener('click', () => this.engine.useQuickPill(0));
    this.elPill1Btn.addEventListener('click', () => this.engine.useQuickPill(1));
    this.elDesktopSkillBtns.forEach((btn, idx) => {
      btn.addEventListener('click', () => this.engine.castSkill(idx));
    });
    this.elDomainBtn.addEventListener('click', () => this.engine.castDomain());
    this.elDashBtn.addEventListener('click', () => {
      const mv = this.input.getMoveVector();
      this.engine.dash(mv.x, mv.y);
    });
    this.elFlightBtn.addEventListener('click', () => this.engine.toggleSwordFlight());
    this.root.querySelector('#xx-meditate-btn')?.addEventListener('click', () => this.engine.toggleMeditate());

    // 移动端触控轮盘
    this.bindTouchJoystick();
    const atkBtn = this.root.querySelector('#xx-t-atk')!;
    atkBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.input.touchAttackHeld = true;
      this.engine.basicAttack();
    });
    const endAtk = () => {
      this.input.touchAttackHeld = false;
    };
    atkBtn.addEventListener('pointerup', endAtk);
    atkBtn.addEventListener('pointercancel', endAtk);
    atkBtn.addEventListener('pointerleave', endAtk);

    this.elTouchDashBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const mv = this.input.getMoveVector();
      this.engine.dash(mv.x, mv.y);
    });
    this.elTouchSkillBtns.forEach((btn, idx) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.engine.castSkill(idx);
      });
    });
    this.elTouchDomainBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.engine.castDomain();
    });
    this.elTouchFlightBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.engine.toggleSwordFlight();
    });
    this.root.querySelector('#xx-t-meditate')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.engine.toggleMeditate();
    });
    this.elTouchHealBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.engine.useQuickPill(0);
    });
    this.elTouchInteract.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.engine.interactNearest();
    });

    // 弹窗背景关闭（仅当按下与抬起均落在遮罩背景上时才关闭，彻底杜绝滚动边缘点击误关）
    this.modalWrapEl.addEventListener('pointerdown', (e) => {
      this.backdropDown = e.target === this.modalWrapEl;
    });
    this.modalWrapEl.addEventListener('click', (e) => {
      if (this.backdropDown && e.target === this.modalWrapEl) this.closePanel();
      this.backdropDown = false;
    });
    this.modalCardEl.addEventListener('click', (e) => this.handleModalAction(e));
  }

  private bindTouchJoystick(): void {
    const zone = this.root.querySelector('#xx-joy-zone') as HTMLElement;
    const base = this.root.querySelector('#xx-joy-base') as HTMLElement;
    const knob = this.root.querySelector('#xx-joy-knob') as HTMLElement;

    let pointerId: number | null = null;
    let originX = 0;
    let originY = 0;
    const maxR = 46;

    const reset = () => {
      pointerId = null;
      this.input.touchMove = { x: 0, y: 0 };
      knob.style.transform = 'translate(-50%, -50%)';
      base.classList.remove('active');
    };

    zone.addEventListener('pointerdown', (e) => {
      if (pointerId !== null) return;
      e.preventDefault();
      pointerId = e.pointerId;
      zone.setPointerCapture(pointerId);
      const rect = zone.getBoundingClientRect();
      originX = Math.max(54, Math.min(rect.width - 54, e.clientX - rect.left));
      originY = Math.max(54, Math.min(rect.height - 54, e.clientY - rect.top));
      base.style.left = `${originX}px`;
      base.style.top = `${originY}px`;
      base.classList.add('active');
    });

    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== pointerId) return;
      e.preventDefault();
      const rect = zone.getBoundingClientRect();
      const dx = e.clientX - rect.left - originX;
      const dy = e.clientY - rect.top - originY;
      const d = Math.hypot(dx, dy);
      const clamped = Math.min(maxR, d);
      const nx = d > 1 ? dx / d : 0;
      const ny = d > 1 ? dy / d : 0;
      knob.style.transform = `translate(calc(-50% + ${nx * clamped}px), calc(-50% + ${ny * clamped}px))`;
      this.input.touchMove = { x: (nx * clamped) / maxR, y: (ny * clamped) / maxR };
    });

    zone.addEventListener('pointerup', (e) => {
      if (e.pointerId === pointerId) reset();
    });
    zone.addEventListener('pointercancel', (e) => {
      if (e.pointerId === pointerId) reset();
    });
    window.addEventListener('blur', reset);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) reset();
    });
  }

  enterPlayingState(): void {
    this.titleVisible = false;
    this.input.isTitleOpen = false;
    this.titleEl.classList.add('hidden');
    this.hudEl.classList.remove('hidden');
  }

  setTouchMode(enabled: boolean): void {
    this.touchMode = enabled;
    this.applyTouchModeClass();
  }

  private applyTouchModeClass(): void {
    this.root.classList.toggle('mode-touch', this.touchMode);
    this.touchLayerEl.classList.toggle('hidden', !this.touchMode);
    this.desktopBarEl.classList.toggle('hidden', this.touchMode);
    this.elTouchToggleBtn.classList.toggle('active', this.touchMode);
  }

  showToast(msg: string, tone: 'info' | 'good' | 'warn' | 'epic' = 'info'): void {
    const now = performance.now();
    if (msg === this.lastToastMsg && now - this.lastToastAt < 1800) return;
    this.lastToastMsg = msg;
    this.lastToastAt = now;
    const el = document.createElement('div');
    el.className = `toast-item tone-${tone}`;
    el.textContent = msg;
    this.toastStackEl.appendChild(el);
    while (this.toastStackEl.children.length > 3) {
      this.toastStackEl.firstElementChild?.remove();
    }
    window.setTimeout(() => {
      el.classList.add('fade');
      window.setTimeout(() => el.remove(), 350);
    }, 3000);
  }

  showBanner(title: string, subtitle: string): void {
    if (this.bannerTimer) window.clearTimeout(this.bannerTimer);
    this.root.querySelector('#xx-banner-title')!.textContent = title;
    this.root.querySelector('#xx-banner-sub')!.textContent = subtitle;
    this.bannerEl.classList.remove('hidden');
    this.bannerTimer = window.setTimeout(() => {
      this.bannerEl.classList.add('hidden');
    }, 3400);
  }

  clearBanner(): void {
    if (this.bannerTimer) window.clearTimeout(this.bannerTimer);
    this.bannerEl.classList.add('hidden');
  }

  togglePanel(panel: PanelKind, payload?: string): void {
    if (this.activePanel === panel && this.panelPayload === payload) {
      this.closePanel();
    } else {
      this.openPanel(panel, payload);
    }
  }

  openPanel(panel: PanelKind, payload?: string): void {
    if (!panel) {
      this.closePanel();
      return;
    }
    this.clearBanner();
    this.activePanel = panel;
    this.panelPayload = payload;
    if (panel === 'sect') {
      this.sectViewId = (payload as SectId) || this.engine.player.sectId || 'qingyun_sect';
    }
    if (panel === 'npc') {
      const def = payload ? NPCS[payload] : undefined;
      this.npcLastReply = def?.greeting ?? '';
    }
    this.input.hasModalOpen = true;
    this.modalWrapEl.classList.remove('hidden');
    this.renderActiveModal();
  }

  closePanel(): void {
    this.activePanel = null;
    this.panelPayload = undefined;
    this.input.hasModalOpen = false;
    this.modalWrapEl.classList.add('hidden');
  }

  // === 每帧轻量增量刷新 HUD ===
  syncHud(snap: EngineSnapshot, nowMs: number): void {
    if (this.titleVisible) return;
    const p = snap.player;
    const c = snap.computed;
    const stg = getRealmStage(p.realmIndex);

    this.elPlayerName.textContent = p.ascended ? `${p.name} · 仙${p.ascensionLevel}` : p.name;
    this.elRealmBadge.textContent = stg.fullName;
    this.elPowerText.textContent = `战力 ${formatNum(c.combatPower)}`;
    this.elStoneText.textContent = `灵石 ${formatNum(p.spiritStones)}`;

    const hpPct = Math.max(0, Math.min(100, (p.hp / c.maxHp) * 100));
    const qiPct = Math.max(0, Math.min(100, (p.qi / c.maxQi) * 100));
    const expPct = Math.max(0, Math.min(100, (p.exp / stg.expRequired) * 100));
    this.elHpFill.style.width = `${hpPct}%`;
    this.elHpVal.textContent = `${Math.ceil(p.hp)}/${c.maxHp}${p.shield > 0 ? ` (+${Math.ceil(p.shield)})` : ''}`;
    this.elQiFill.style.width = `${qiPct}%`;
    this.elQiVal.textContent = `${Math.floor(p.qi)}/${c.maxQi}`;
    this.elExpFill.style.width = `${expPct}%`;
    this.elExpVal.textContent = p.realmIndex >= 19 ? '化神圆满' : `${Math.floor(p.exp)}/${stg.expRequired}`;

    const canBreak = p.exp >= stg.expRequired && p.realmIndex < 19 && !snap.tribulation?.active;
    this.elBreakBtn.classList.toggle('hidden', !canBreak);
    if (canBreak) {
      this.elBreakBtn.classList.toggle('is-trib', stg.isMajorPeak);
      this.root.querySelector('#xx-break-label')!.textContent = stg.isMajorPeak ? '引动天劫渡劫' : '破境突破';
    }

    // 任务指引卡
    if (snap.questGuide) {
      this.elQuestTitle.textContent = snap.questGuide.title;
      this.elQuestObj.textContent = snap.questGuide.objectiveText;
      this.elQuestMeta.textContent = `进度 ${snap.questGuide.progressText} · 距约 ${snap.questGuide.distance} 丈${snap.autoPathActive ? '（寻路中）' : ''}`;
    } else {
      this.elQuestTitle.textContent = p.ascended ? `白日飞升 · 仙阶 ${p.ascensionLevel}` : '山海已定 · 自由问道';
      this.elQuestObj.textContent = p.bossesDefeated.includes('boss_fentian')
        ? '点击右上【仙途】可开启更高阶仙界试炼'
        : '畅游五域秘境、斩妖尊、渡天劫直至飞升';
      this.elQuestMeta.textContent = `斩妖 ${p.stats.kills} · 秘境首通 ${p.bossesDefeated.length}/5`;
    }

    this.elLocationText.textContent = `${snap.biomeName} · ${snap.timeLabel}`;

    // Boss 血条
    if (snap.activeBoss) {
      const b = snap.activeBoss;
      this.elBossBar.classList.remove('hidden');
      this.elBossName.textContent = b.title ? `${b.name} · ${b.title}` : b.name;
      this.elBossPhase.textContent = b.phase === 3 ? '终极狂暴' : b.phase === 2 ? '二阶真身' : '妖尊初临';
      this.elBossFill.style.width = `${Math.max(0, (b.hp / b.maxHp) * 100)}%`;
      this.elBossHpText.textContent = `${Math.ceil(b.hp)} / ${b.maxHp}`;
    } else {
      this.elBossBar.classList.add('hidden');
    }

    // 渡劫进度条
    if (snap.tribulation?.active) {
      const tr = snap.tribulation;
      this.elTribBar.classList.remove('hidden');
      this.elTribTitle.textContent = tr.spec.name;
      this.elTribFill.style.width = `${Math.min(100, (tr.currentWave / tr.spec.waves) * 100)}%`;
      this.elTribSub.textContent = `天雷第 ${tr.currentWave} / ${tr.spec.waves} 波 · 远离紫雷落点或瞬步闪避`;
    } else {
      this.elTribBar.classList.add('hidden');
    }

    // 交互胶囊按钮（桌面 + 移动）
    if (snap.nearestInteract) {
      this.elInteractPrompt.classList.remove('hidden');
      this.root.querySelector('#xx-interact-text')!.textContent = snap.nearestInteract.label;
      this.elTouchInteract.classList.remove('hidden');
      this.root.querySelector('#xx-t-interact-text')!.textContent = snap.nearestInteract.label.split(' · ')[0];
    } else {
      this.elInteractPrompt.classList.add('hidden');
      this.elTouchInteract.classList.add('hidden');
    }

    // 4 技能槽状态同步
    p.equippedSkills.forEach((skId, i) => {
      const sk = SKILLS[skId];
      const cd = p.skillCooldowns[skId] ?? 0;
      const cdTxt = cd > 0.05 ? cd.toFixed(1) : '';
      const dBtn = this.elDesktopSkillBtns[i];
      if (dBtn && sk) {
        dBtn.querySelector('.name')!.textContent = sk.name.slice(0, 4);
        dBtn.querySelector('.cd')!.textContent = cdTxt;
        dBtn.style.setProperty('--skcol', sk.color);
        dBtn.classList.toggle('cooling', cd > 0.05);
        dBtn.classList.toggle('no-qi', p.qi < sk.qiCost);
      }
      const tBtn = this.elTouchSkillBtns[i];
      if (tBtn && sk) {
        tBtn.querySelector('.nm')!.textContent = sk.name.slice(0, 2);
        tBtn.querySelector('.cd')!.textContent = cdTxt;
        tBtn.style.setProperty('--skcol', sk.color);
        tBtn.classList.toggle('cooling', cd > 0.05);
      }
    });

    // 大招 / 御剑 / 闪避 / 丹药同步
    const major = stg.majorIndex;
    const domCd = p.domainCooldown > 0.05 ? p.domainCooldown.toFixed(0) : '';
    this.elDomainBtn.classList.toggle('locked', major < 2);
    this.elDomainBtn.classList.toggle('active-glow', p.domainActiveTimer > 0);
    this.elDomainBtn.querySelector('.cd')!.textContent = major < 2 ? '金丹' : domCd;

    this.elTouchDomainBtn.classList.toggle('locked', major < 2);
    this.elTouchDomainBtn.querySelector('.cd')!.textContent = major < 2 ? '金丹' : domCd;

    this.elFlightBtn.classList.toggle('locked', major < 1);
    this.elFlightBtn.classList.toggle('active-glow', p.swordFlying);
    this.elTouchFlightBtn.classList.toggle('locked', major < 1);
    this.elTouchFlightBtn.classList.toggle('active-glow', p.swordFlying);

    const dashCd = p.dashCooldown > 0.05 ? p.dashCooldown.toFixed(1) : '';
    this.elDashBtn.querySelector('.cd')!.textContent = dashCd;
    this.elTouchDashBtn.querySelector('.cd')!.textContent = dashCd;

    const healCnt = (p.items.pill_heal_1 ?? 0) + (p.items.pill_heal_2 ?? 0);
    const qiCnt = p.items.pill_qi_1 ?? 0;
    this.elPill0Btn.querySelector('.cnt')!.textContent = String(healCnt);
    this.elPill1Btn.querySelector('.cnt')!.textContent = String(qiCnt);
    this.elTouchHealBtn.querySelector('.cnt')!.textContent = String(healCnt);

    // 小地图每 120ms 刷新一次以省电
    if (nowMs - this.lastMiniMapTime > 120) {
      this.lastMiniMapTime = nowMs;
      this.miniMap.render(this.miniMapCanvas, this.engine.getCurrentMap(), snap, this.engine.enemies);
    }
  }

  // === 模态弹窗渲染 ===

  private renderActiveModal(): void {
    const panel = this.activePanel;
    if (!panel) return;
    if (panel === 'skills') this.modalCardEl.innerHTML = this.buildSkillsModal();
    else if (panel === 'bag') this.modalCardEl.innerHTML = this.buildBagModal();
    else if (panel === 'alchemy') this.modalCardEl.innerHTML = this.buildAlchemyModal();
    else if (panel === 'sect') this.modalCardEl.innerHTML = this.buildSectModal();
    else if (panel === 'companions') this.modalCardEl.innerHTML = this.buildCompanionsListModal();
    else if (panel === 'npc') this.modalCardEl.innerHTML = this.buildNpcDialogModal(this.panelPayload ?? 'elder_taichu');
    else if (panel === 'map') this.modalCardEl.innerHTML = this.buildWorldMapModal();
    else if (panel === 'ascend') this.modalCardEl.innerHTML = this.buildAscendModal();
  }

  private modalHeader(title: string, sub: string): string {
    return `
      <div class="m-head">
        <div>
          <h2 class="m-title">${title}</h2>
          <div class="m-sub">${sub}</div>
        </div>
        <button class="m-close" data-act="close" type="button" aria-label="关闭窗口" title="关闭窗口">${SVG_ICONS.close}</button>
      </div>
    `;
  }

  private buildSkillsModal(): string {
    const p = this.engine.player;
    const major = getRealmStage(p.realmIndex).majorIndex;
    const milestoneHtml = [
      { req: 1, name: '筑基 · 御剑飞行 (F)', desc: '移速 +62%，飞越江河湖海与岩浆缝隙' },
      { req: 2, name: '金丹 · 本命剑阵 (R)', desc: '十二柄飞剑领域大招，6.5 秒万剑斩敌' },
      { req: 3, name: '元婴 · 元婴护法', desc: '金身元婴常驻自动索敌轰杀并大幅回灵' },
      { req: 4, name: '化神 · 破界天威', desc: '普攻全段剑气穿透，攻击 +12%、暴击 +5%' },
    ]
      .map(
        (m) => `
        <div class="milestone-chip ${major >= m.req ? 'unlocked' : ''}">
          <div class="ms-t">${major >= m.req ? '已觉醒 · ' : '未解锁 · '}${m.name}</div>
          <div class="ms-d">${m.desc}</div>
        </div>
      `
      )
      .join('');

    const equippedBar = p.equippedSkills
      .map((id, i) => {
        const s = SKILLS[id];
        return `<div class="eq-skill-pill" style="--sk:${s?.color ?? '#6ef0c8'}"><b>${i + 1}号槽</b><span>${s?.name ?? '-'}</span></div>`;
      })
      .join('');

    const cards = ALL_SKILL_LIST.map((sk) => {
      const unlocked = p.unlockedSkills.includes(sk.id);
      const eqIdx = p.equippedSkills.indexOf(sk.id);
      const pathName = PATH_META[sk.path].name;
      return `
        <div class="item-row ${unlocked ? '' : 'locked'}" style="--ac:${sk.color}">
          <div class="ir-main">
            <div class="ir-title">
              <span class="dot" style="background:${sk.color}"></span>
              <strong>${sk.name}</strong>
              <span class="tag">${pathName}</span>
              ${eqIdx >= 0 ? `<span class="tag good">已装配 ${eqIdx + 1}号槽</span>` : ''}
            </div>
            <div class="ir-desc">${sk.description}（耗灵 ${sk.qiCost} · 冷却 ${sk.cooldown}s）</div>
          </div>
          <div class="ir-actions">
            ${
              unlocked
                ? [0, 1, 2, 3]
                    .map(
                      (slot) =>
                        `<button class="btn-mini ${eqIdx === slot ? 'active' : ''}" data-act="equip-skill" data-id="${sk.id}" data-slot="${slot}" type="button">槽${slot + 1}</button>`
                    )
                    .join('')
                : `<span class="lock-hint">${sk.sectExclusive ? `需在${SECTS[sk.sectExclusive].name}宝库兑换` : `突破至第${sk.unlockMajorRealm + 1}大境自动领悟`}</span>`
            }
          </div>
        </div>
      `;
    }).join('');

    return `
      ${this.modalHeader('功法神通与五境质变', '四大流派自由混搭入 1~4 号出战神通槽')}
      <div class="m-body">
        <div class="milestone-grid">${milestoneHtml}</div>
        <div class="eq-skill-bar">${equippedBar}</div>
        <div class="list-stack">${cards}</div>
      </div>
    `;
  }

  private buildBagModal(): string {
    const p = this.engine.player;
    const c = this.engine.computed;

    const tabs = `
      <div class="sub-tabs">
        <button class="sub-tab ${this.bagSubTab === 'gear' ? 'active' : ''}" data-act="bag-tab" data-tab="gear" type="button">法宝佩带与淬炼 (${p.bagGear.length})</button>
        <button class="sub-tab ${this.bagSubTab === 'items' ? 'active' : ''}" data-act="bag-tab" data-tab="items" type="button">丹药与灵材</button>
        <button class="sub-tab ${this.bagSubTab === 'forge' ? 'active' : ''}" data-act="bag-tab" data-tab="forge" type="button">玄火炼器锻造炉</button>
      </div>
    `;

    let content = '';
    if (this.bagSubTab === 'gear') {
      const equippedHtml = (['weapon', 'armor', 'talisman', 'artifact'] as EquipSlot[])
        .map((slot) => {
          const eq = p.equipment[slot];
          if (!eq) {
            return `<div class="gear-card empty"><div class="gc-slot">${SLOT_LABELS[slot]}</div><div class="gc-empty">尚未佩带</div></div>`;
          }
          const rar = RARITY_META[eq.rarity];
          const tot = getEquipmentTotalStats(eq);
          const enhCost = getEnhanceCost(eq);
          const isMaxEnh = eq.enhanceLevel >= 10;
          const canEnh = !isMaxEnh && p.spiritStones >= enhCost.stones && (p.items[enhCost.oreId] ?? 0) >= enhCost.oreCount;
          const reforgeStones = 45 + eq.tier * 25;
          const canReforge = p.spiritStones >= reforgeStones && (p.items.stone_reforge ?? 0) >= 1;
          return `
            <div class="gear-card" style="--rc:${rar.color}">
              <div class="gc-top">
                <span class="gc-slot">${SLOT_LABELS[slot]} · ${rar.label}</span>
                <strong style="color:${rar.color}">${eq.name}${eq.enhanceLevel > 0 ? ` +${eq.enhanceLevel}` : ''}</strong>
              </div>
              <div class="gc-stats">攻+${tot.atk} 防+${tot.def} 血+${tot.maxHp} 灵+${tot.maxQi}</div>
              <div class="gc-affixes">
                ${eq.affixes.map((a) => `<span>${a.label} +${a.isPercent ? `${Math.round(a.value * 100)}%` : a.value}</span>`).join('')}
              </div>
              <div class="gc-btns">
                <button class="btn-mini ${canEnh ? 'active' : 'disabled-look'}" data-act="enhance-gear" data-id="${eq.uid}" type="button">${isMaxEnh ? '已至极境 +10' : `淬炼至 +${eq.enhanceLevel + 1} (${enhCost.stones}石/${ITEMS[enhCost.oreId]?.name}×${enhCost.oreCount})`}</button>
                <button class="btn-mini ${canReforge ? '' : 'disabled-look'}" data-act="reforge-gear" data-id="${eq.uid}" type="button">洗词条 (洗炼石×1)</button>
              </div>
            </div>
          `;
        })
        .join('');

      const bagHtml =
        p.bagGear.length === 0
          ? `<div class="empty-tip">行囊中暂无未佩带法宝。击杀妖兽/秘境妖尊或前往「炼器锻造炉」皆可获得极品词条法宝。</div>`
          : p.bagGear
              .map((eq) => {
                const rar = RARITY_META[eq.rarity];
                const tot = getEquipmentTotalStats(eq);
                return `
                  <div class="item-row">
                    <div class="ir-main">
                      <div class="ir-title">
                        <strong style="color:${rar.color}">${eq.name}${eq.enhanceLevel > 0 ? ` +${eq.enhanceLevel}` : ''}</strong>
                        <span class="tag">${SLOT_LABELS[eq.slot]} · ${rar.label}</span>
                      </div>
                      <div class="ir-desc">攻+${tot.atk} 防+${tot.def} 血+${tot.maxHp} · ${eq.affixes.map((a) => `${a.label}+${a.isPercent ? `${Math.round(a.value * 100)}%` : a.value}`).join(' / ')}</div>
                    </div>
                    <div class="ir-actions">
                      <button class="btn-mini active" data-act="equip-gear" data-id="${eq.uid}" type="button">佩带</button>
                      <button class="btn-mini danger" data-act="salvage-gear" data-id="${eq.uid}" type="button">分解</button>
                    </div>
                  </div>
                `;
              })
              .join('');

      content = `
        <div class="stat-summary">
          <span>攻击 <b>${c.atk}</b></span>
          <span>防御 <b>${c.def}</b></span>
          <span>暴击 <b>${Math.round(c.critRate * 100)}%</b></span>
          <span>冷却缩减 <b>${Math.round(c.cdr * 100)}%</b></span>
          <span>洗炼石 <b>${p.items.stone_reforge ?? 0}</b></span>
        </div>
        <div class="gear-grid">${equippedHtml}</div>
        <h3 class="sec-h">法宝行囊</h3>
        <div class="list-stack">${bagHtml}</div>
      `;
    } else if (this.bagSubTab === 'items') {
      const entries = Object.entries(p.items).filter(([, cnt]) => cnt > 0);
      content =
        entries.length === 0
          ? `<div class="empty-tip">储物袋空空如也，去野外采摘灵草或历练吧！</div>`
          : `<div class="list-stack">${entries
              .map(([id, cnt]) => {
                const def = ITEMS[id];
                if (!def) return '';
                const rar = RARITY_META[def.rarity];
                const canUse = def.category === 'pill';
                return `
                  <div class="item-row">
                    <div class="ir-main">
                      <div class="ir-title">
                        <span class="dot" style="background:${def.color}"></span>
                        <strong style="color:${rar.color}">${def.name}</strong>
                        <span class="tag">×${cnt}</span>
                      </div>
                      <div class="ir-desc">${def.description}</div>
                    </div>
                    <div class="ir-actions">
                      ${canUse ? `<button class="btn-mini active" data-act="use-item" data-id="${id}" type="button">服用</button>` : `<span class="lock-hint">${def.category === 'breakthrough_pill' ? '渡劫自动护体' : '丹器灵材'}</span>`}
                    </div>
                  </div>
                `;
              })
              .join('')}</div>`;
    } else {
      content = `<div class="list-stack">${FORGE_TEMPLATES.map((tpl) => {
        const ok = hasIngredients(p, tpl.ingredients, tpl.spiritStones);
        const rar = RARITY_META[tpl.rarity];
        const ingText = tpl.ingredients
          .map((i) => `${ITEMS[i.itemId]?.name} ${p.items[i.itemId] ?? 0}/${i.count}`)
          .join(' · ');
        return `
          <div class="item-row">
            <div class="ir-main">
              <div class="ir-title">
                <strong style="color:${rar.color}">${tpl.name}</strong>
                <span class="tag">${SLOT_LABELS[tpl.slot]} · ${rar.label}</span>
              </div>
              <div class="ir-desc">基础 攻+${tpl.baseAtk} 防+${tpl.baseDef} 血+${tpl.baseHp} · 耗材：${ingText} · 灵石 ${tpl.spiritStones}</div>
            </div>
            <div class="ir-actions">
              <button class="btn-mini ${ok ? 'active' : 'disabled-look'}" data-act="forge-gear" data-id="${tpl.id}" type="button">${ok ? '开炉锻造' : '材料不足'}</button>
            </div>
          </div>
        `;
      }).join('')}</div>`;
    }

    return `
      ${this.modalHeader('储物法宝与玄火炼器', `灵石：${formatNum(p.spiritStones)} · 综合战力：${formatNum(c.combatPower)}`)}
      <div class="m-body">${tabs}${content}</div>
    `;
  }

  private buildAlchemyModal(): string {
    const p = this.engine.player;
    const rows = ALCHEMY_RECIPES.map((rec) => {
      const ok = hasIngredients(p, rec.ingredients, rec.spiritStones);
      const resDef = ITEMS[rec.resultItemId];
      const rar = RARITY_META[resDef?.rarity ?? 'common'];
      const ingHtml = rec.ingredients
        .map((i) => {
          const owned = p.items[i.itemId] ?? 0;
          return `<span class="${owned >= i.count ? 'ok-ing' : 'lack-ing'}">${ITEMS[i.itemId]?.name} ${owned}/${i.count}</span>`;
        })
        .join(' ');
      return `
        <div class="item-row">
          <div class="ir-main">
            <div class="ir-title">
              <span class="dot" style="background:${resDef?.color ?? '#6ef0c8'}"></span>
              <strong style="color:${rar.color}">${rec.name}</strong>
              <span class="tag">已拥有 ${p.items[rec.resultItemId] ?? 0}</span>
            </div>
            <div class="ir-desc">${rec.description}</div>
            <div class="ing-line">${ingHtml} <span class="${p.spiritStones >= rec.spiritStones ? 'ok-ing' : 'lack-ing'}">灵石 ${rec.spiritStones}</span></div>
          </div>
          <div class="ir-actions">
            <button class="btn-mini ${ok ? 'active' : 'disabled-look'}" data-act="craft-pill" data-id="${rec.id}" type="button">${ok ? '开炉炼丹' : '材料不足'}</button>
          </div>
        </div>
      `;
    }).join('');

    return `
      ${this.modalHeader('八卦丹炉 · 炼丹之道', `灵石：${formatNum(p.spiritStones)} · 渡大境天劫前务必炼制护劫灵丹`)}
      <div class="m-body"><div class="list-stack">${rows}</div></div>
    `;
  }

  private buildSectModal(): string {
    const p = this.engine.player;
    const sect = SECTS[this.sectViewId];
    const isMine = p.sectId === sect.id;
    const curRank = isMine ? sect.ranks[p.sectRank] : null;
    const nextRank = isMine ? sect.ranks[p.sectRank + 1] : null;

    const sectTabs = ALL_SECTS.map(
      (s) => `
      <button class="sub-tab ${s.id === this.sectViewId ? 'active' : ''}" data-act="sect-view" data-id="${s.id}" type="button">
        ${s.name}${p.sectId === s.id ? ' (本宗)' : ''}
      </button>
    `
    ).join('');

    const bountyHtml = sect.bounties
      .map((b) => {
        const isCurrent = isMine && p.activeBounty?.bountyId === b.id;
        const canClaim =
          isCurrent &&
          (b.kind === 'gather_item'
            ? (p.items[b.targetKey] ?? 0) >= b.targetCount
            : Boolean(p.activeBounty?.completed));
        return `
          <div class="item-row">
            <div class="ir-main">
              <div class="ir-title"><strong>${b.title}</strong><span class="tag">贡献+${b.contributionReward} 灵石+${b.stoneReward}</span></div>
              <div class="ir-desc">${b.description}${isCurrent ? `（当前进度 ${p.activeBounty!.progress}/${b.targetCount}）` : ''}</div>
            </div>
            <div class="ir-actions">
              ${
                isMine
                  ? isCurrent
                    ? `<button class="btn-mini ${canClaim ? 'active' : 'disabled-look'}" data-act="claim-bounty" type="button">${canClaim ? '交割领赏' : `进行中 ${p.activeBounty!.progress}/${b.targetCount}`}</button>`
                    : `<button class="btn-mini" data-act="accept-bounty" data-id="${b.id}" type="button">${p.activeBounty ? '改接此赏' : '承接悬赏'}</button>`
                  : `<span class="lock-hint">需拜入本宗</span>`
              }
            </div>
          </div>
        `;
      })
      .join('');

    const shopHtml = sect.shop
      .map((sh) => {
        const ownedSkill = sh.kind === 'skill' && p.unlockedSkills.includes(sh.refId);
        const canBuy = isMine && p.sectRank >= sh.minRank && p.sectContribution >= sh.costContribution;
        return `
          <div class="item-row">
            <div class="ir-main">
              <div class="ir-title"><strong>${sh.name}</strong><span class="tag">${sh.costContribution} 贡献 · 需${sect.ranks[sh.minRank]?.title}</span></div>
              <div class="ir-desc">${sh.description}</div>
            </div>
            <div class="ir-actions">
              ${
                ownedSkill
                  ? `<span class="tag good">已领悟</span>`
                  : isMine
                  ? `<button class="btn-mini ${canBuy ? 'active' : 'disabled-look'}" data-act="buy-sect" data-id="${sh.id}" type="button">${canBuy ? '兑换' : '条件未满'}</button>`
                  : `<span class="lock-hint">本宗专属</span>`
              }
            </div>
          </div>
        `;
      })
      .join('');

    return `
      ${this.modalHeader('四大仙门 · 宗门大殿', `当前宗门：${p.sectId ? `${SECTS[p.sectId].name} · ${SECTS[p.sectId].ranks[p.sectRank].title}（贡献 ${p.sectContribution}）` : '暂为散修，择一仙门拜入'}`)}
      <div class="m-body">
        <div class="sub-tabs">${sectTabs}</div>
        <div class="sect-hero" style="--sc:${sect.color}">
          <div>
            <div class="sh-name">${sect.name} · <span>${sect.motto}</span></div>
            <div class="sh-desc">${sect.description}</div>
          </div>
          <div class="sh-btns">
            ${
              !isMine
                ? `<button class="btn-primary sm" data-act="join-sect" data-id="${sect.id}" type="button">${p.sectId ? '改投此宗' : '拜入宗门'}</button>`
                : `
                  <button class="btn-mini active" data-act="sect-spring" type="button">灵泉洗髓${p.springCooldown > 0 ? ` (${Math.ceil(p.springCooldown)}s)` : ''}</button>
                  ${nextRank ? `<button class="btn-mini active" data-act="sect-promote" type="button">晋升${nextRank.title} (${nextRank.contributionRequired}贡献)</button>` : `<span class="tag good">${curRank?.title}</span>`}
                `
            }
          </div>
        </div>
        <h3 class="sec-h">宗门悬赏榜</h3>
        <div class="list-stack">${bountyHtml}</div>
        <h3 class="sec-h">宗门宝库与镇宗绝学</h3>
        <div class="list-stack">${shopHtml}</div>
      </div>
    `;
  }

  private buildCompanionsListModal(): string {
    const p = this.engine.player;
    const rows = ALL_NPCS.map((npc) => {
      const aff = p.npcAffection[npc.id] ?? 0;
      const recruited = p.activeCompanionId === npc.id;
      const biomeName = BIOME_META[npc.biome].name;
      return `
        <div class="item-row">
          <div class="ir-main">
            <div class="ir-title">
              <span class="dot" style="background:${npc.color}"></span>
              <strong>${npc.name}</strong>
              <span class="tag">${npc.title}</span>
              <span class="tag">${biomeName}</span>
              ${recruited ? `<span class="tag good">当前同行助战中</span>` : ''}
            </div>
            <div class="ir-desc">${npc.bio}</div>
            ${npc.companionBonusDesc ? `<div class="ir-bonus">${npc.companionBonusDesc}（好感 ${aff}/${npc.recruitAffection ?? 40}）</div>` : ''}
          </div>
          <div class="ir-actions">
            <button class="btn-mini" data-act="open-npc" data-id="${npc.id}" type="button">拜访奇遇</button>
            ${
              npc.role === 'companion'
                ? `<button class="btn-mini ${recruited ? 'danger' : 'active'}" data-act="recruit-npc" data-id="${npc.id}" type="button">${recruited ? '暂别' : '邀同行'}</button>`
                : ''
            }
          </div>
        </div>
      `;
    }).join('');

    return `
      ${this.modalHeader('山海道友 · 奇遇与结伴助战', '好感度达标即可邀道侣/道友实时随行，提供光环并自动出招协战')}
      <div class="m-body"><div class="list-stack">${rows}</div></div>
    `;
  }

  private buildNpcDialogModal(npcId: string): string {
    const npc = NPCS[npcId] ?? NPCS.elder_taichu;
    const p = this.engine.player;
    const aff = p.npcAffection[npc.id] ?? 0;
    const recruited = p.activeCompanionId === npc.id;
    const favItem = ITEMS[npc.favoriteGiftId];
    const favCnt = p.items[npc.favoriteGiftId] ?? 0;

    const choices = npc.encounters
      .map((ch, idx) => {
        const done = Boolean(ch.onceFlag && p.npcFlags[ch.onceFlag]);
        return `
          <button class="npc-choice-btn ${done ? 'done' : ''}" data-act="npc-choice" data-id="${npc.id}" data-idx="${idx}" type="button">
            <span>${ch.label}</span>
            ${done ? '<span class="tag">已论道</span>' : ''}
          </button>
        `;
      })
      .join('');

    const shopBlock =
      npc.role === 'merchant'
        ? `
        <h3 class="sec-h">四海仙坊 · 现货直购（当前灵石 ${formatNum(p.spiritStones)}）</h3>
        <div class="list-stack">
          ${MERCHANT_STOCK.map((iid) => {
            const it = ITEMS[iid];
            return `
              <div class="item-row">
                <div class="ir-main">
                  <div class="ir-title"><strong style="color:${RARITY_META[it.rarity].color}">${it.name}</strong><span class="tag">已有 ${p.items[iid] ?? 0}</span></div>
                  <div class="ir-desc">${it.description}</div>
                </div>
                <div class="ir-actions">
                  <button class="btn-mini ${p.spiritStones >= it.price ? 'active' : 'disabled-look'}" data-act="buy-merchant" data-id="${iid}" type="button">${it.price} 灵石购入</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `
        : '';

    return `
      ${this.modalHeader(`${npc.name} · ${npc.title}`, `好感度：${aff}${npc.recruitAffection ? `（满 ${npc.recruitAffection} 可邀同行）` : ''}`)}
      <div class="m-body">
        <div class="npc-quote" style="--nc:${npc.color}">“${this.npcLastReply || npc.greeting}”</div>
        ${npc.companionBonusDesc ? `<div class="ir-bonus">${npc.companionBonusDesc}</div>` : ''}
        <div class="npc-actions-row">
          <button class="btn-mini ${favCnt > 0 ? 'active' : 'disabled-look'}" data-act="gift-npc" data-id="${npc.id}" type="button">赠礼 · ${favItem?.name ?? '灵物'} (拥有 ${favCnt}，好感+15)</button>
          ${
            npc.role === 'companion'
              ? `<button class="btn-mini ${recruited ? 'danger' : aff >= (npc.recruitAffection ?? 40) ? 'active' : 'disabled-look'}" data-act="recruit-npc" data-id="${npc.id}" type="button">${recruited ? '暂别休整' : '邀请同行助战'}</button>`
              : ''
          }
        </div>
        <div class="npc-choices">${choices}</div>
        ${shopBlock}
      </div>
    `;
  }

  private buildWorldMapModal(): string {
    const p = this.engine.player;
    const overworld = this.engine.maps.overworld;
    const teleports = overworld.landmarks.filter((l) => l.kind === 'teleport');
    const portals = overworld.landmarks.filter((l) => l.kind === 'cave_portal');

    const tpHtml = teleports
      .map((lm) => {
        const unlocked = p.unlockedTeleports.includes(lm.id);
        const bm = BIOME_META[lm.biome];
        return `
          <div class="item-row">
            <div class="ir-main">
              <div class="ir-title">
                <span class="dot" style="background:${bm.color}"></span>
                <strong>${lm.name}</strong>
                <span class="tag">${bm.name}</span>
              </div>
              <div class="ir-desc">${bm.subtitle}</div>
            </div>
            <div class="ir-actions">
              ${
                unlocked
                  ? `<button class="btn-mini active" data-act="teleport" data-id="${lm.id}" type="button">阵光瞬移</button>`
                  : `<button class="btn-mini" data-act="autopath-lm" data-id="${lm.id}" type="button">罗盘引路</button>`
              }
            </div>
          </div>
        `;
      })
      .join('');

    const portalHtml = portals
      .map((lm) => {
        const bm = BIOME_META[lm.biome];
        const caveMap = lm.targetMapId ? this.engine.maps[lm.targetMapId] : null;
        const cleared = caveMap?.bossId ? p.bossesDefeated.includes(caveMap.bossId) : false;
        return `
          <div class="item-row">
            <div class="ir-main">
              <div class="ir-title">
                <span class="dot" style="background:#c58aff"></span>
                <strong>${lm.name}</strong>
                ${cleared ? `<span class="tag good">妖尊已斩</span>` : `<span class="tag">${bm.name}</span>`}
              </div>
              <div class="ir-desc">${lm.subtitle}</div>
            </div>
            <div class="ir-actions">
              <button class="btn-mini" data-act="autopath-lm" data-id="${lm.id}" type="button">引路前往</button>
            </div>
          </div>
        `;
      })
      .join('');

    return `
      ${this.modalHeader('山海五域舆图 · 古传送阵与洞天秘境', p.mapId === 'overworld' ? '当前位于山海大世界，已点亮的古阵可免费瞬移' : '当前身处洞天秘境中，可点击下方直接脱离返回')}
      <div class="m-body">
        ${p.mapId !== 'overworld' ? `<button class="btn-primary sm" data-act="leave-cave" type="button" style="margin-bottom:12px;">催动归途符 · 立刻返回山海大世界</button>` : ''}
        <h3 class="sec-h">五域古传送阵</h3>
        <div class="list-stack">${tpHtml}</div>
        <h3 class="sec-h">五大洞天秘境与妖尊</h3>
        <div class="list-stack">${portalHtml}</div>
      </div>
    `;
  }

  private buildAscendModal(): string {
    const p = this.engine.player;
    const stg = getRealmStage(p.realmIndex);
    const canAscend = p.bossesDefeated.includes('boss_fentian');
    const nextTrib = stg.isMajorPeak ? TRIBULATIONS[stg.majorIndex + 1] : null;

    return `
      ${this.modalHeader('问道仙途 · 境界战绩与白日飞升', `${p.name} · ${stg.fullName}${p.ascended ? ` · 仙阶第 ${p.ascensionLevel} 重` : ''}`)}
      <div class="m-body">
        <div class="stat-summary">
          <span>斩妖总数 <b>${p.stats.kills}</b></span>
          <span>采集灵物 <b>${p.stats.gathers}</b></span>
          <span>开炉炼丹 <b>${p.stats.pillsCrafted}</b></span>
          <span>渡劫成功 <b>${p.stats.tribulationsPassed}</b></span>
          <span>秘境妖尊 <b>${p.bossesDefeated.length}/5</b></span>
        </div>

        ${
          nextTrib
            ? `<div class="ascend-box">
                <h3>下一场天劫：${nextTrib.name}</h3>
                <p>需修为圆满（${Math.floor(p.exp)}/${stg.expRequired}），建议战力 ${nextTrib.recommendedPower}，推荐备好【${ITEMS[nextTrib.breakthroughPillId]?.name}】。</p>
                <p class="good-note">突破质变：${nextTrib.rewardText}</p>
              </div>`
            : ''
        }

        <div class="ascend-box ${canAscend ? 'ready' : ''}">
          <h3>白日飞升 · 诸天仙界试炼</h3>
          <p>${
            canAscend
              ? '你已斩灭焚天灭世魔尊，仙门为你洞开！点击飞升可永久强化全属性，并开启更高难度的五大仙界试炼秘境。'
              : '斩杀西方焚天魔域终极魔尊「焚天灭世魔尊」后，即可踏碎虚空、开启白日飞升！'
          }</p>
          <div class="ascend-actions">
            ${canAscend ? `<button class="btn-primary sm" data-act="do-ascend" type="button">白日飞升（冲击仙阶第 ${p.ascensionLevel + 1} 重）</button>` : ''}
            <button class="btn-mini" data-act="manual-save" type="button">立刻手动存档</button>
          </div>
        </div>
      </div>
    `;
  }

  private handleModalAction(e: Event): void {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    const id = btn.dataset.id ?? '';

    switch (act) {
      case 'close':
        this.closePanel();
        return;
      case 'equip-skill':
        this.engine.equipSkillToSlot(id, Number(btn.dataset.slot ?? 0));
        break;
      case 'bag-tab':
        this.bagSubTab = (btn.dataset.tab as 'gear' | 'items' | 'forge') || 'gear';
        break;
      case 'equip-gear':
        this.engine.equipGearByUid(id);
        break;
      case 'enhance-gear':
        this.engine.enhanceGearByUid(id);
        break;
      case 'reforge-gear':
        this.engine.reforgeGearByUid(id);
        break;
      case 'salvage-gear':
        this.engine.salvageGearByUid(id);
        break;
      case 'forge-gear':
        this.engine.forgeEquipmentById(id);
        break;
      case 'use-item':
        this.engine.useInventoryItem(id);
        break;
      case 'craft-pill':
        this.engine.craftPillById(id);
        break;
      case 'sect-view':
        this.sectViewId = id as SectId;
        break;
      case 'join-sect':
        this.engine.joinSectById(id as SectId);
        break;
      case 'accept-bounty':
        this.engine.acceptBounty(id);
        break;
      case 'claim-bounty':
        this.engine.claimBounty();
        break;
      case 'sect-promote':
        this.engine.promoteSect();
        break;
      case 'sect-spring':
        this.engine.useSectSpring();
        break;
      case 'buy-sect':
        this.engine.buySectEntry(id);
        break;
      case 'open-npc':
        this.openPanel('npc', id);
        return;
      case 'npc-choice': {
        const reply = this.engine.chooseNpcEncounter(id, Number(btn.dataset.idx ?? 0));
        if (reply) this.npcLastReply = reply;
        if (NPCS[id]?.encounters[Number(btn.dataset.idx ?? 0)]?.triggerSpar) {
          this.closePanel();
          return;
        }
        break;
      }
      case 'gift-npc':
        this.engine.giftNpc(id);
        break;
      case 'recruit-npc':
        this.engine.recruitOrDismissCompanion(id);
        break;
      case 'buy-merchant':
        this.engine.buyMerchantItem(id);
        break;
      case 'teleport':
        if (this.engine.teleportToLandmark(id)) {
          this.closePanel();
          return;
        }
        break;
      case 'autopath-lm': {
        const lm = this.engine.maps.overworld.landmarks.find((l) => l.id === id);
        if (lm) {
          if (this.engine.player.mapId !== 'overworld') {
            this.engine.enterMap('overworld');
          }
          this.engine.startAutoPathToPoint(lm.x, lm.y);
          this.showToast(`罗盘已锁定【${lm.name}】，自动引路中`, 'info');
          this.closePanel();
          return;
        }
        break;
      }
      case 'leave-cave':
        this.engine.enterMap('overworld');
        this.closePanel();
        return;
      case 'do-ascend':
        if (this.engine.performAscension()) {
          this.closePanel();
          return;
        }
        break;
      case 'manual-save':
        this.engine.saveNow();
        this.showToast('仙缘存档已刻录于玉简之中', 'good');
        break;
    }

    this.renderActiveModal();
  }
}
