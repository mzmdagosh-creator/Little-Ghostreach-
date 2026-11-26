import React, { useRef, useState } from 'react';
import { HUDState, WeaponId } from '../types/game';

interface MedievalHUDProps {
  hud: HUDState;
  floatingDamages: Array<{
    id: number;
    text: string;
    screenX: number;
    screenY: number;
    color: string;
    isCrit?: boolean;
  }>;
  onStartQuest: () => void;
  onToggleMute: () => void;
  onAdvanceCutscene: () => void;
  onSkipCutscene: () => void;
  onSelectWeapon: (id: WeaponId) => void;
  onTriggerAttack: () => void;
  onTriggerDash: () => void;
  onTriggerDoor: () => void;
  onTouchJoystickMove: (dx: number, dz: number) => void;
  onDismissLootModal: () => void;
  onRespawnOrRetry: () => void;
  onReturnToSanctuary: () => void;
}

export const MedievalHUD: React.FC<MedievalHUDProps> = ({
  hud,
  floatingDamages,
  onStartQuest,
  onToggleMute,
  onAdvanceCutscene,
  onSkipCutscene,
  onSelectWeapon,
  onTriggerAttack,
  onTriggerDash,
  onTriggerDoor,
  onTouchJoystickMove,
  onDismissLootModal,
  onRespawnOrRetry,
  onReturnToSanctuary,
}) => {
  const [showHowToPlay, setShowHowToPlay] = useState(false);

  // Virtual thumbstick state
  const stickRef = useRef<HTMLDivElement | null>(null);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const activeTouchId = useRef<number | null>(null);

  const handleStickTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const touch = e.changedTouches[0];
    if (!touch || !stickRef.current) return;
    activeTouchId.current = touch.identifier;
    updateStickFromPoint(touch.clientX, touch.clientY);
  };

  const handleStickTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === activeTouchId.current) {
        updateStickFromPoint(t.clientX, t.clientY);
        break;
      }
    }
  };

  const handleStickTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === activeTouchId.current) {
        activeTouchId.current = null;
        setKnobOffset({ x: 0, y: 0 });
        onTouchJoystickMove(0, 0);
        break;
      }
    }
  };

  const updateStickFromPoint = (clientX: number, clientY: number) => {
    if (!stickRef.current) return;
    const rect = stickRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR && dist > 0) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnobOffset({ x: dx, y: dy });
    onTouchJoystickMove(dx / maxR, dy / maxR);
  };

  // ==========================================================================
  // 1. CINEMATIC MAIN MENU (NO boxy grids or cards — frameless ribbon buttons)
  // ==========================================================================
  if (hud.mode === 'MENU') {
    return (
      <div className="fixed inset-0 z-20 pointer-events-none flex items-center">
        {/* Soft dark gradient fade on the left over live 3D Castle Hall */}
        <div
          className="h-full w-full max-w-2xl flex flex-col justify-center pl-10 md:pl-16 pr-8 pointer-events-auto"
          style={{
            background:
              'linear-gradient(90deg, rgba(10, 8, 14, 0.94) 0%, rgba(14, 11, 20, 0.78) 58%, rgba(14, 11, 20, 0) 100%)',
          }}
        >
          {/* Inline SVG Medieval Crest + Heraldic Ghost Emblem */}
          <div className="mb-3 flex items-center gap-3">
            <svg width="58" height="64" viewBox="0 0 58 64" fill="none" aria-hidden="true">
              <path
                d="M29 3L53 12V31C53 47 42.5 57.5 29 61C15.5 57.5 5 47 5 31V12L29 3Z"
                fill="#1C1624"
                stroke="#E5B84B"
                strokeWidth="2.5"
              />
              <path
                d="M29 8L48 15V30.5C48 43.5 39.5 52.5 29 55.5C18.5 52.5 10 43.5 10 30.5V15L29 8Z"
                stroke="#8A6621"
                strokeWidth="1.2"
              />
              {/* Little Chibi Ghost Crest Silhouette */}
              <path
                d="M29 17C22.5 17 18 22 18 28.5V43L21.5 40L25 43.5L29 40L33 43.5L36.5 40L40 43V28.5C40 22 35.5 17 29 17Z"
                fill="#6BEEFF"
                fillOpacity="0.88"
              />
              <circle cx="25" cy="28" r="2.2" fill="#0F172A" />
              <circle cx="33" cy="28" r="2.2" fill="#0F172A" />
            </svg>
            <span className="font-medieval text-xs tracking-widest text-[#e5b84b]">
              ROYAL SANCTUARY CHRONICLES
            </span>
          </div>

          {/* Metallic Gold Serif Title */}
          <h1 className="font-medieval gold-title-text text-4xl sm:text-5xl md:text-6xl font-bold tracking-wider leading-tight mb-3">
            LITTLE GHOSTREACH
          </h1>

          <p className="font-parchment text-base sm:text-lg text-[#dfd2b8] max-w-md mb-8 leading-relaxed">
            Cursed into a wandering spirit by the Wicked Witch Morgath, brave the Castle Wing trials, ignite the three Crystal Seals, and reclaim your mortal form.
          </p>

          {/* Frameless Medieval Ribbon Buttons with Golden Hover Gleam */}
          <div className="flex flex-col items-start gap-4">
            <button
              onClick={onStartQuest}
              className="ribbon-btn group relative flex items-center gap-4 py-2.5 pr-10 pl-4 text-left cursor-pointer focus:outline-none"
            >
              <svg
                className="absolute inset-0 w-full h-full -z-10"
                viewBox="0 0 280 52"
                preserveAspectRatio="none"
              >
                <path
                  d="M0 4H255L238 26L255 48H0V4Z"
                  fill="url(#crimsonRibbon)"
                  stroke="#E5B84B"
                  strokeWidth="2"
                />
                <defs>
                  <linearGradient id="crimsonRibbon" x1="0" y1="0" x2="260" y2="0" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#7C1926" />
                    <stop offset="60%" stopColor="#56101A" />
                    <stop offset="100%" stopColor="#350910" />
                  </linearGradient>
                </defs>
              </svg>
              <span className="text-[#ffd97d] text-lg">✦</span>
              <span className="font-medieval text-xl font-bold tracking-wider text-[#fff3d1] group-hover:text-[#ffd97d] transition-colors whitespace-nowrap">
                PLAY QUEST
              </span>
            </button>

            <button
              onClick={() => setShowHowToPlay(true)}
              className="ribbon-btn group relative flex items-center gap-4 py-2 pr-10 pl-4 text-left cursor-pointer focus:outline-none"
            >
              <svg
                className="absolute inset-0 w-full h-full -z-10"
                viewBox="0 0 260 46"
                preserveAspectRatio="none"
              >
                <path
                  d="M0 3H236L222 23L236 43H0V3Z"
                  fill="#231D2B"
                  stroke="#9C7A3C"
                  strokeWidth="1.5"
                />
              </svg>
              <span className="text-[#d6b265] text-base">❖</span>
              <span className="font-medieval text-base font-semibold tracking-wider text-[#e8dcc4] group-hover:text-[#ffd97d] transition-colors whitespace-nowrap">
                HOW TO PLAY
              </span>
            </button>

            <button
              onClick={onToggleMute}
              className="ribbon-btn group relative flex items-center gap-4 py-2 pr-10 pl-4 text-left cursor-pointer focus:outline-none"
            >
              <svg
                className="absolute inset-0 w-full h-full -z-10"
                viewBox="0 0 260 46"
                preserveAspectRatio="none"
              >
                <path
                  d="M0 3H236L222 23L236 43H0V3Z"
                  fill="#231D2B"
                  stroke="#9C7A3C"
                  strokeWidth="1.5"
                />
              </svg>
              <span className="text-[#d6b265] text-base">{hud.isMuted ? '✕' : '♪'}</span>
              <span className="font-medieval text-base font-semibold tracking-wider text-[#e8dcc4] group-hover:text-[#ffd97d] transition-colors whitespace-nowrap">
                {hud.isMuted ? 'SOUND: OFF' : 'SOUND: ON'}
              </span>
            </button>
          </div>

          <div className="mt-8 text-xs text-[#a3947a] font-parchment">
            WASD / Arrows Move · Space / Click Attack · Shift Ghost Dash · E Enter Door
          </div>
        </div>

        {/* Parchment Modal opened ONLY by HOW TO PLAY */}
        {showHowToPlay && (
          <div className="fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-4 pointer-events-auto">
            <div className="parchment-panel max-w-lg w-full rounded-md p-6 md:p-8 relative">
              <div className="flex items-center justify-between border-b border-[#8c6b3f] pb-3 mb-4">
                <h2 className="font-medieval text-2xl font-bold text-[#38220f]">
                  ROYAL SQUIRE FIELD MANUAL
                </h2>
                <button
                  onClick={() => setShowHowToPlay(false)}
                  className="px-3 py-1 bg-[#4a2f18] text-[#f7e7c4] font-medieval text-sm rounded cursor-pointer hover:bg-[#613e20]"
                >
                  Close
                </button>
              </div>

              <div className="space-y-3 text-sm md:text-base text-[#2f1e0e] font-parchment">
                <p>
                  <strong>Movement:</strong> Use <strong>WASD</strong> or <strong>Arrow Keys</strong> on PC, or the engraved <strong>Runic Thumbstick</strong> on mobile touch screens.
                </p>
                <p>
                  <strong>Combat & Weapons:</strong> Press <strong>Space</strong> or <strong>Left-Click</strong> (or tap the Sword Medallion) to unleash your spectral weapon. Switch unlocked weapons anytime with keys <strong>1–5</strong> or by tapping the bottom Dark-Oak Hotbar.
                </p>
                <p>
                  <strong>Ghost Dash:</strong> Press <strong>Shift</strong> (or the Winged Boot Medallion) for a burst of ethereal speed to dodge charging Wild Boars.
                </p>
                <p>
                  <strong>Doors & Sanctuary Seals:</strong> Stand before any glowing portal door and press <strong>E</strong> (or the Archway Medallion) to enter. Clear Doors 1-1, 1-2, and 1-3 in Wing 1 to ignite the <strong>Amber Crystal Seal</strong>!
                </p>
              </div>

              <div className="mt-6 flex justify-end">
                <button
                  onClick={() => setShowHowToPlay(false)}
                  className="px-6 py-2 bg-[#7c1926] text-[#fff1cc] font-medieval font-bold tracking-wider rounded border border-[#e5b84b] cursor-pointer hover:bg-[#942030]"
                >
                  UNDERSTOOD
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==========================================================================
  // 2. 5-SHOT ANIMATED INTRO CUTSCENE DIALOGUE BAR (Click/Space/Tap to advance)
  // ==========================================================================
  if (hud.mode === 'CUTSCENE') {
    const roleColor =
      hud.cutsceneRole === 'WITCH'
        ? '#c084fc'
        : hud.cutsceneRole === 'SANCTUARY'
        ? '#fbbf24'
        : '#6beeff';

    return (
      <div
        onClick={onAdvanceCutscene}
        className="fixed inset-0 z-20 flex flex-col justify-between p-4 md:p-8 cursor-pointer select-none"
      >
        {/* Top bar with Shot Title & Crimson Wax-Seal Skip Button */}
        <div className="flex items-center justify-between">
          <div className="iron-plate px-4 py-1.5 rounded text-xs md:text-sm font-medieval text-[#e5b84b]">
            PROLOGUE · SHOT {hud.cutsceneShot + 1} OF 5
          </div>

          <button
            onClick={(e) => {
              e.stopPropagation();
              onSkipCutscene();
            }}
            className="flex items-center gap-2 px-4 py-2 rounded-full bg-[#7c1926] hover:bg-[#991f2f] border-2 border-[#e5b84b] text-[#fff2d6] font-medieval text-xs md:text-sm font-bold shadow-lg cursor-pointer transition-transform active:scale-95"
          >
            <span>✦</span>
            <span>SKIP PROLOGUE</span>
          </button>
        </div>

        {/* Bottom Aged-Parchment Dialogue Bar with Speaker Portrait Badge */}
        <div className="max-w-4xl w-full mx-auto parchment-panel rounded-md p-4 md:p-6 relative">
          <div className="flex items-start gap-4">
            {/* Speaker Portrait SVG Badge */}
            <div
              className="w-14 h-14 md:w-16 md:h-16 rounded-md shrink-0 flex items-center justify-center border-2 border-[#4a3219]"
              style={{ background: '#1e1624' }}
            >
              {hud.cutsceneRole === 'WITCH' ? (
                <svg width="42" height="42" viewBox="0 0 42 42" fill="none">
                  <path d="M21 4L31 20H11L21 4Z" fill="#471D6B" stroke="#E0AA3E" strokeWidth="1.5" />
                  <circle cx="21" cy="26" r="8" fill="#D8C6E6" />
                  <circle cx="18" cy="25" r="2" fill="#D946EF" />
                  <circle cx="24" cy="25" r="2" fill="#D946EF" />
                </svg>
              ) : hud.cutsceneRole === 'SANCTUARY' ? (
                <svg width="42" height="42" viewBox="0 0 42 42" fill="none">
                  <polygon points="21,5 33,21 21,37 9,21" fill="#F59E0B" stroke="#FEF3C7" strokeWidth="1.5" />
                </svg>
              ) : (
                <svg width="42" height="42" viewBox="0 0 42 42" fill="none">
                  <path
                    d="M21 8C14.5 8 10 13 10 19.5V34L14 31L17.5 34L21 31L24.5 34L28 31L32 34V19.5C32 13 27.5 8 21 8Z"
                    fill="#6BEEFF"
                  />
                  <circle cx="17.5" cy="19" r="2" fill="#0F172A" />
                  <circle cx="24.5" cy="19" r="2" fill="#0F172A" />
                </svg>
              )}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between mb-1">
                <span
                  className="font-medieval text-sm md:text-base font-bold px-2.5 py-0.5 rounded"
                  style={{ backgroundColor: '#251a12', color: roleColor }}
                >
                  {hud.cutsceneSpeaker}
                </span>
                <span className="text-xs font-medieval text-[#5c3e1e]">
                  Click / Space / Tap to Advance ▸
                </span>
              </div>
              <p className="font-parchment text-base md:text-lg text-[#241609] leading-snug min-h-[3.2rem]">
                {hud.cutsceneTypedText}
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==========================================================================
  // 3. ACTIVE GAMEPLAY MEDIEVAL RPG HUD
  // ==========================================================================
  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none overflow-hidden">
      {/* Floating Damage Numbers */}
      {floatingDamages.map((fd) => (
        <div
          key={fd.id}
          className="fixed pointer-events-none font-medieval font-bold text-lg md:text-xl transition-transform"
          style={{
            left: `${fd.screenX}px`,
            top: `${fd.screenY}px`,
            color: fd.color,
            textShadow: '0 2px 6px rgba(0,0,0,0.95)',
            transform: 'translate(-50%, -50%)',
          }}
        >
          {fd.text}
        </div>
      ))}

      {/* Panicked Farmer / NPC Parchment Speech Bubble in 3D screen space */}
      {hud.activeSpeechBubble && (
        <div
          className="fixed pointer-events-none parchment-panel px-3.5 py-2 rounded max-w-xs text-xs md:text-sm shadow-xl"
          style={{
            left: `${Math.max(150, Math.min(window.innerWidth - 150, hud.activeSpeechBubble.screenX))}px`,
            top: `${Math.max(70, Math.min(window.innerHeight - 140, hud.activeSpeechBubble.screenY))}px`,
            transform: 'translate(-50%, -100%)',
          }}
        >
          <div className="font-medieval font-bold text-[#6e1824] text-xs mb-0.5">
            {hud.activeSpeechBubble.speaker}
          </div>
          <div className="font-parchment text-[#26170a] leading-snug">
            “{hud.activeSpeechBubble.text}”
          </div>
        </div>
      )}

      {/* TOP-LEFT: Wrought-Iron Plate with Glowing Ruby Health Hearts & Carved Stone Relic Sockets */}
      <div className="fixed top-3 left-3 md:top-5 md:left-5 iron-plate rounded-md p-3 pointer-events-auto flex flex-col gap-2">
        <div className="flex items-center gap-3">
          {/* Chibi Ghost Crest Icon */}
          <div className="w-9 h-9 rounded bg-[#151c28] border border-[#6beeff]/50 flex items-center justify-center">
            <svg width="24" height="24" viewBox="0 0 32 32" fill="none">
              <path
                d="M16 4C10.5 4 7 8 7 13.5V26L10 23.5L13 26L16 23.5L19 26L22 23.5L25 26V13.5C25 8 21.5 4 16 4Z"
                fill="#6BEEFF"
              />
              <circle cx="13" cy="13.5" r="1.6" fill="#0F172A" />
              <circle cx="19" cy="13.5" r="1.6" fill="#0F172A" />
            </svg>
          </div>

          {/* Glowing Ruby Health Hearts */}
          <div className="flex flex-col">
            <div className="flex items-center gap-1">
              {Array.from({ length: hud.maxHp }).map((_, idx) => {
                const filled = idx < hud.hp;
                return (
                  <svg
                    key={idx}
                    width="22"
                    height="22"
                    viewBox="0 0 24 24"
                    className="transition-transform duration-150"
                  >
                    <path
                      d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
                      fill={filled ? '#e11d48' : '#2a1f2d'}
                      stroke={filled ? '#fda4af' : '#6b583d'}
                      strokeWidth="1.5"
                    />
                  </svg>
                );
              })}
            </div>
            <span className="text-[11px] font-medieval text-[#d6c5a3] tabular-nums">
              SPIRIT VITALITY {hud.hp} / {hud.maxHp}
            </span>
          </div>

          {/* Mute Sound Button */}
          <button
            onClick={onToggleMute}
            title="Toggle Audio"
            className="ml-2 px-2.5 py-1 rounded bg-[#262030] hover:bg-[#352d42] border border-[#8c7048] text-xs font-medieval text-[#f5ebd6] cursor-pointer"
          >
            {hud.isMuted ? 'MUTE' : 'SFX'}
          </button>
        </div>

        {/* Carved Stone Relic Sockets */}
        <div className="flex items-center gap-2 pt-1 border-t border-[#4a3d2c]">
          <span className="text-[11px] font-medieval text-[#b8a37e]">RELICS:</span>
          {hud.relics.map((r) => (
            <div
              key={r.id}
              title={`${r.name}: ${r.description}`}
              className={`px-2 py-0.5 rounded text-[11px] font-medieval border ${
                r.unlocked
                  ? 'bg-[#2a2216] border-[#e5b84b] text-[#ffd97d]'
                  : 'bg-[#17141d] border-[#3d3545] text-[#685e73]'
              }`}
            >
              {r.unlocked ? `✦ ${r.name}` : '◇ Sealed Socket'}
            </div>
          ))}
        </div>
      </div>

      {/* TOP-RIGHT: Hanging Parchment Quest Banner + 3-Crystal Medallion (Amber, Emerald, Sapphire) */}
      <div className="fixed top-3 right-3 md:top-5 md:right-5 flex flex-col items-end gap-2 pointer-events-auto max-w-xs sm:max-w-sm">
        {/* 3-Crystal Medallion */}
        <div className="iron-plate px-3.5 py-2 rounded-md flex items-center gap-3">
          <span className="font-medieval text-xs text-[#e5b84b]">GRAND GATE SEALS:</span>
          {/* Amber */}
          <div className="flex items-center gap-1" title="Amber Crystal (Wing 1 - Farmland)">
            <span
              className="inline-block w-3.5 h-3.5 rotate-45 border"
              style={{
                backgroundColor: hud.crystals.amber ? '#f59e0b' : '#292014',
                borderColor: hud.crystals.amber ? '#fef3c7' : '#6b583d',
                boxShadow: hud.crystals.amber ? '0 0 8px #f59e0b' : 'none',
              }}
            />
            <span className="text-[11px] font-medieval text-[#f3e5c8]">Amber</span>
          </div>
          {/* Emerald */}
          <div className="flex items-center gap-1" title="Emerald Crystal (Wing 2 - Whispering Woods)">
            <span
              className="inline-block w-3.5 h-3.5 rotate-45 border"
              style={{
                backgroundColor: hud.crystals.emerald ? '#10b981' : '#12261e',
                borderColor: '#6b583d',
              }}
            />
            <span className="text-[11px] font-medieval text-[#8d8270]">Emerald</span>
          </div>
          {/* Sapphire */}
          <div className="flex items-center gap-1" title="Sapphire Crystal (Wing 3 - Stone Bastion)">
            <span
              className="inline-block w-3.5 h-3.5 rotate-45 border"
              style={{
                backgroundColor: hud.crystals.sapphire ? '#3b82f6' : '#141e30',
                borderColor: '#6b583d',
              }}
            />
            <span className="text-[11px] font-medieval text-[#8d8270]">Sapphire</span>
          </div>
        </div>

        {/* Hanging Parchment Quest Banner */}
        <div className="parchment-panel rounded-md px-4 py-2.5 w-full">
          <div className="font-medieval text-xs font-bold text-[#6e1824] tracking-wider">
            {hud.sceneTitle.toUpperCase()}
          </div>
          <div className="font-parchment text-xs sm:text-sm text-[#29190b] mt-0.5 leading-snug">
            {hud.questText}
          </div>
        </div>
      </div>

      {/* TOP-CENTER: Mini-Boss Health Bar (When fighting Giant Armored Boar in Door 1-3) */}
      {hud.bossHp && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-20 w-72 sm:w-96 iron-plate p-3 rounded-md">
          <div className="flex items-center justify-between text-xs font-medieval text-[#ffd97d] mb-1">
            <span>☠ {hud.bossHp.name.toUpperCase()}</span>
            <span className="tabular-nums">
              {Math.max(0, hud.bossHp.hp)} / {hud.bossHp.maxHp}
            </span>
          </div>
          <div className="w-full h-3 bg-[#1a131e] rounded overflow-hidden border border-[#8c6b3f]">
            <div
              className="h-full bg-gradient-to-r from-[#991b1b] via-[#dc2626] to-[#f97316] transition-all duration-150"
              style={{ width: `${Math.max(0, (hud.bossHp.hp / hud.bossHp.maxHp) * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* CENTER-TOP NOTIFICATION BANNER */}
      {hud.statusBanner && (
        <div className="fixed top-36 left-1/2 -translate-x-1/2 z-30 iron-plate px-5 py-2.5 rounded-md border-[#e5b84b] text-center shadow-2xl">
          <span className="font-medieval text-sm md:text-base text-[#ffd97d]">
            {hud.statusBanner}
          </span>
        </div>
      )}

      {/* INTERACTIVE PORTAL DOOR PROMPT BANNER */}
      {hud.nearbyDoor && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-20 iron-plate px-5 py-2.5 rounded-md flex items-center gap-4 pointer-events-auto">
          <div>
            <div className="font-medieval text-sm font-bold text-[#ffd97d]">
              {hud.nearbyDoor.label}
            </div>
            <div className="font-parchment text-xs text-[#dfd2b8]">
              {hud.nearbyDoor.subtitle}
            </div>
          </div>
          <button
            onClick={onTriggerDoor}
            className="px-3.5 py-1.5 rounded bg-[#7c1926] hover:bg-[#991f2f] border border-[#e5b84b] font-medieval text-xs font-bold text-[#fff3d1] cursor-pointer whitespace-nowrap"
          >
            {hud.nearbyDoor.locked ? 'INSPECT [E]' : 'ENTER DOOR [E]'}
          </button>
        </div>
      )}

      {/* BOTTOM-CENTER: Dark-Oak & Brass Weapon Hotbar (1-5) */}
      <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-20 pointer-events-auto">
        <div
          className="flex items-center gap-1.5 sm:gap-2 px-3 py-2 rounded-md border-2 border-[#b88938]"
          style={{
            background: 'linear-gradient(180deg, #3b2414 0%, #24150b 100%)',
            boxShadow: '0 10px 25px rgba(0,0,0,0.85), inset 0 1px 0 rgba(255,215,130,0.3)',
          }}
        >
          {hud.weapons.map((w) => {
            const isEquipped = hud.equippedWeapon === w.id;
            return (
              <button
                key={w.id}
                onClick={() => w.unlocked && onSelectWeapon(w.id)}
                title={w.unlocked ? `${w.name}: ${w.description}` : `${w.name} (Locked)`}
                className={`relative w-12 h-12 sm:w-14 sm:h-14 rounded flex flex-col items-center justify-center border transition-transform cursor-pointer ${
                  isEquipped
                    ? 'bg-[#4f321c] border-[#ffd97d] -translate-y-1 shadow-lg'
                    : w.unlocked
                    ? 'bg-[#2a1a0e] border-[#7a5828] hover:border-[#d6a85a]'
                    : 'bg-[#17110c] border-[#3d2e1e] opacity-55 cursor-not-allowed'
                }`}
              >
                <span className="absolute top-0.5 left-1.5 text-[10px] font-medieval text-[#d6b265] tabular-nums">
                  {w.id}
                </span>

                {/* Weapon SVG Icon */}
                {w.id === 1 ? (
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                    <circle cx="12" cy="8" r="5" fill="#6BEEFF" />
                    <path d="M12 13V21" stroke="#D9A441" strokeWidth="2.5" />
                  </svg>
                ) : w.id === 2 ? (
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                    <path
                      d="M8 4V10M12 3V21M16 4V10M8 10H16"
                      stroke={w.unlocked ? '#6BEEFF' : '#6B583D'}
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                  </svg>
                ) : (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                    <rect x="7" y="11" width="10" height="9" rx="1.5" stroke="#6B583D" strokeWidth="2" />
                    <path d="M9 11V8C9 6.3 10.3 5 12 5C13.7 5 15 6.3 15 8V11" stroke="#6B583D" strokeWidth="2" />
                  </svg>
                )}

                <span className="text-[9px] font-medieval text-[#e8dcc4] truncate max-w-[3.1rem] mt-0.5">
                  {w.unlocked ? w.title : 'Locked'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* MOBILE TOUCH CONTROLS (Auto-hidden when keyboard key is pressed, shown on touch input) */}
      {hud.showTouchControls && (
        <>
          {/* Bottom-Left: Translucent Engraved Bronze/Runic Stone Virtual Thumbstick */}
          <div
            ref={stickRef}
            onTouchStart={handleStickTouchStart}
            onTouchMove={handleStickTouchMove}
            onTouchEnd={handleStickTouchEnd}
            onTouchCancel={handleStickTouchEnd}
            className="fixed bottom-6 left-6 w-28 h-28 rounded-full pointer-events-auto flex items-center justify-center"
            style={{
              background: 'radial-gradient(circle, rgba(48,38,28,0.72) 0%, rgba(22,18,24,0.85) 100%)',
              border: '2px solid rgba(217, 164, 65, 0.7)',
              boxShadow: 'inset 0 0 15px rgba(217,164,65,0.25)',
            }}
          >
            <div
              className="w-11 h-11 rounded-full border-2 border-[#ffd97d] bg-[#5c3e1e]/90 shadow-md pointer-events-none"
              style={{
                transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
              }}
            />
          </div>

          {/* Bottom-Right: Attack / Dash / Enter Door Medallions */}
          <div className="fixed bottom-6 right-6 flex items-end gap-3 pointer-events-auto">
            {hud.nearbyDoor && (
              <button
                onTouchStart={(e) => {
                  e.stopPropagation();
                  onTriggerDoor();
                }}
                onClick={onTriggerDoor}
                className="w-14 h-14 rounded-full bg-[#2b2138]/90 border-2 border-[#ffd97d] text-[#ffd97d] font-medieval text-xs font-bold flex flex-col items-center justify-center shadow-lg active:scale-95"
              >
                <span>DOOR</span>
              </button>
            )}

            <button
              onTouchStart={(e) => {
                e.stopPropagation();
                onTriggerDash();
              }}
              onClick={onTriggerDash}
              className="w-14 h-14 rounded-full bg-[#1b2e3c]/90 border-2 border-[#6beeff] text-[#dffaff] font-medieval text-xs font-bold flex flex-col items-center justify-center shadow-lg active:scale-95"
            >
              <span>DASH</span>
            </button>

            <button
              onTouchStart={(e) => {
                e.stopPropagation();
                onTriggerAttack();
              }}
              onClick={onTriggerAttack}
              className="w-18 h-18 rounded-full bg-[#7c1926]/95 border-2 border-[#ffd97d] text-[#fff3d1] font-medieval text-xs font-bold flex flex-col items-center justify-center shadow-xl active:scale-95"
            >
              <span>ATTACK</span>
            </button>
          </div>
        </>
      )}

      {/* AGED-PARCHMENT & IRON MODAL FOR LOOT / RELIC / CRYSTAL UNLOCKS */}
      {hud.lootModal && (
        <div className="fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-4 pointer-events-auto">
          <div className="parchment-panel max-w-md w-full rounded-md p-6 md:p-8 text-center relative">
            <div className="inline-block px-3 py-1 rounded bg-[#2b1d0e] text-[#ffd97d] font-medieval text-xs tracking-widest mb-3">
              {hud.lootModal.subtitle.toUpperCase()}
            </div>

            <h2 className="font-medieval text-2xl md:text-3xl font-bold text-[#56101a] mb-3">
              {hud.lootModal.title}
            </h2>

            <p className="font-parchment text-base text-[#29190b] mb-6 leading-relaxed">
              {hud.lootModal.description}
            </p>

            <button
              onClick={onDismissLootModal}
              className="px-7 py-2.5 bg-[#7c1926] hover:bg-[#961e2e] text-[#fff3d1] font-medieval font-bold tracking-wider rounded border-2 border-[#e5b84b] shadow-lg cursor-pointer"
            >
              CLAIM & CONTINUE
            </button>
          </div>
        </div>
      )}

      {/* DEFEAT MODAL */}
      {hud.mode === 'DEFEAT' && (
        <div className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4 pointer-events-auto">
          <div className="iron-plate max-w-md w-full rounded-md p-6 md:p-8 text-center border-2 border-[#e11d48]">
            <h2 className="font-medieval text-3xl font-bold text-[#fda4af] mb-2">
              SPIRIT DISPERSED
            </h2>
            <p className="font-parchment text-sm md:text-base text-[#dfd2b8] mb-6">
              Your spectral form was overwhelmed, yet the Castle Sanctuary’s torches draw your spirit back together.
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                onClick={onRespawnOrRetry}
                className="px-5 py-2.5 bg-[#7c1926] hover:bg-[#961e2e] text-[#fff3d1] font-medieval font-bold text-sm rounded border border-[#e5b84b] cursor-pointer"
              >
                RETRY TRIAL
              </button>
              <button
                onClick={onReturnToSanctuary}
                className="px-5 py-2.5 bg-[#262030] hover:bg-[#382f47] text-[#e8dcc4] font-medieval font-bold text-sm rounded border border-[#8c7048] cursor-pointer"
              >
                CASTLE HUB
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
