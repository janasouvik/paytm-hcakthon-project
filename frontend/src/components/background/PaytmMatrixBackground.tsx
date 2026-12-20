import React, { useEffect, useRef } from 'react';

/**
 * Paytm-inspired character pool weighted so P, A, Y, T, M interleave organically
 * with digits and subtle geometric/digital symbols.
 */
const PAYTM_GLYPHS = [
  'P',
  'A',
  'Y',
  'T',
  'M',
  'P',
  'A',
  'Y',
  'T',
  'M',
  '0',
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '0',
  '1',
  '◇',
  '◈',
  '·',
  ':',
  '+',
  '/',
  '▫',
  '₹',
  '×',
] as const;

const HEART_EMOJI = '❤️';
const HEART_STREAM_CHANCE = 0.24; // Only ~1 in 4 streams carries a single sparse ❤️
const CURSOR_RADIUS_PX = 132;

interface CharNode {
  char: string;
  isHeart: boolean;
  fontSize: number;
  baseAlpha: number;
  pulsePhase: number;
  pulseSpeed: number;
  upperTone: readonly [number, number, number];
  lowerTone: readonly [number, number, number];
  energy: number;
  dx: number;
  dy: number;
  scale: number;
  mutateAt: number;
}

interface Stream {
  baseX: number;
  headY: number;
  speed: number;
  spacingY: number;
  hasConnector: boolean;
  nodes: CharNode[];
}

// Exact Paytm blue-to-cyan palette
const DEEP_BLUE = [0, 41, 112] as const; // #002970
const SECONDARY_BLUE = [0, 75, 155] as const; // #004B9B
const TRANSITION_BLUE = [0, 127, 196] as const; // #007FC4
const BRIGHT_CYAN = [0, 169, 232] as const; // #00A9E8
const PAYTM_CYAN = [0, 186, 242] as const; // #00BAF2

const UPPER_PALETTE = [PAYTM_CYAN, PAYTM_CYAN, BRIGHT_CYAN, TRANSITION_BLUE] as const;
const LOWER_PALETTE = [DEEP_BLUE, SECONDARY_BLUE, SECONDARY_BLUE, TRANSITION_BLUE] as const;

function randomGlyph(): string {
  return PAYTM_GLYPHS[Math.floor(Math.random() * PAYTM_GLYPHS.length)];
}

function pickHeartIndex(length: number): number {
  if (Math.random() >= HEART_STREAM_CHANCE || length < 3) return -1;
  return 1 + Math.floor(Math.random() * (length - 2));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function createStreams(width: number, height: number, isLowPower: boolean): Stream[] {
  const targetCount =
    width >= 1280
      ? isLowPower
        ? 20
        : 28
      : width >= 768
        ? isLowPower
          ? 14
          : 19
        : 10;

  // Uneven horizontal placement with minimum clearance so columns never look rigid
  const minGap = Math.max(28, width / (targetCount * 1.45));
  const xPositions: number[] = [];
  let attempts = 0;

  while (xPositions.length < targetCount && attempts < targetCount * 12) {
    attempts += 1;
    const candidate = 24 + Math.random() * Math.max(40, width - 48);
    if (xPositions.every((existing) => Math.abs(existing - candidate) >= minGap)) {
      xPositions.push(candidate);
    }
  }

  return xPositions.map((baseX, idx) => {
    const length = width < 768 ? 6 + (idx % 4) : 8 + Math.floor(Math.random() * 7);
    const spacingY = 21 + Math.random() * 7;
    const baseSize = 11 + Math.random() * 2.5;
    const speed = 36 + Math.random() * 48;
    const headY = -length * spacingY * 0.4 + Math.random() * (height + length * spacingY);
    const heartIdx = pickHeartIndex(length);

    const nodes: CharNode[] = Array.from({ length }, (_, nodeIdx) => {
      const tailFactor = 1 - nodeIdx / Math.max(1, length);
      const isHeart = nodeIdx === heartIdx;
      return {
        char: isHeart ? HEART_EMOJI : randomGlyph(),
        isHeart,
        fontSize: isHeart
          ? Math.round((10.5 + Math.random() * 1.5) * 10) / 10
          : Math.round((baseSize + (Math.random() - 0.5) * 1.8) * 10) / 10,
        baseAlpha: isHeart ? 0.28 + tailFactor * 0.16 : 0.1 + tailFactor * 0.23,
        pulsePhase: Math.random() * Math.PI * 2,
        pulseSpeed: 0.9 + Math.random() * 1.4,
        upperTone: UPPER_PALETTE[Math.floor(Math.random() * UPPER_PALETTE.length)],
        lowerTone: LOWER_PALETTE[Math.floor(Math.random() * LOWER_PALETTE.length)],
        energy: 0,
        dx: 0,
        dy: 0,
        scale: 1,
        mutateAt: performance.now() + 900 + Math.random() * 3400,
      };
    });

    return {
      baseX,
      headY,
      speed,
      spacingY,
      hasConnector: Math.random() < 0.46,
      nodes,
    };
  });
}

export const PaytmMatrixBackground: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = mediaQuery.matches;
    const isLowPower =
      typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 4;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let streams: Stream[] = [];

    const pointer = {
      x: -9999,
      y: -9999,
      active: false,
    };

    let rafId: number | null = null;
    let lastFrameTime = performance.now();
    let hidden = document.hidden;

    const setupSize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, width < 768 ? 1.5 : 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      streams = createStreams(width, height, isLowPower);
    };

    const getToneMixFactor = (viewportY: number, gradientSpan: number) => {
      const docY = viewportY + window.scrollY;
      return Math.max(0, Math.min(1, (docY - gradientSpan * 0.45) / (gradientSpan * 0.45)));
    };

    const drawStaticReducedMotion = () => {
      ctx.clearRect(0, 0, width, height);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const gradientSpan = Math.min(460, Math.max(380, height * 0.48));

      for (const stream of streams) {
        if (stream.hasConnector && stream.nodes.length > 1) {
          const topY = stream.headY - (stream.nodes.length - 1) * stream.spacingY;
          const bottomY = stream.headY;
          if (bottomY >= 0 && topY <= height) {
            ctx.strokeStyle = 'rgba(0, 186, 242, 0.08)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(stream.baseX, Math.max(0, topY));
            ctx.lineTo(stream.baseX, Math.min(height, bottomY));
            ctx.stroke();
          }
        }

        for (let i = 0; i < stream.nodes.length; i++) {
          const node = stream.nodes[i];
          const y = stream.headY - i * stream.spacingY;
          if (y < -20 || y > height + 20) continue;

          if (node.isHeart) {
            ctx.save();
            ctx.globalAlpha = node.baseAlpha * 0.8;
            ctx.font = `${node.fontSize}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
            ctx.fillText(node.char, stream.baseX, y);
            ctx.restore();
            continue;
          }

          const toneMix = getToneMixFactor(y, gradientSpan);
          const r = Math.round(lerp(node.upperTone[0], node.lowerTone[0], toneMix));
          const g = Math.round(lerp(node.upperTone[1], node.lowerTone[1], toneMix));
          const b = Math.round(lerp(node.upperTone[2], node.lowerTone[2], toneMix));
          ctx.font = `500 ${node.fontSize}px "JetBrains Mono", "Manrope", monospace`;
          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${(node.baseAlpha * 0.72).toFixed(3)})`;
          ctx.fillText(node.char, stream.baseX, y);
        }
      }
    };

    const drawFrame = (now: number) => {
      const dt = Math.min((now - lastFrameTime) / 1000, 0.05);
      lastFrameTime = now;

      ctx.clearRect(0, 0, width, height);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const gradientSpan = Math.min(460, Math.max(380, height * 0.48));
      const decayFactor = Math.exp(-dt / 0.32);
      const springLerp = Math.min(1, dt * 8.5);
      const isDesktopGlow = width >= 768 && !isLowPower;

      for (let sIdx = 0; sIdx < streams.length; sIdx++) {
        const stream = streams[sIdx];
        stream.headY += stream.speed * dt;
        const streamHeight = stream.nodes.length * stream.spacingY;

        if (stream.headY - streamHeight > height + 30) {
          stream.headY = -20 - Math.random() * 80;
          stream.speed = 36 + Math.random() * 48;
          const nextHeartIdx = pickHeartIndex(stream.nodes.length);
          for (let i = 0; i < stream.nodes.length; i++) {
            const isHeart = i === nextHeartIdx;
            const tailFactor = 1 - i / Math.max(1, stream.nodes.length);
            stream.nodes[i].isHeart = isHeart;
            stream.nodes[i].char = isHeart ? HEART_EMOJI : randomGlyph();
            stream.nodes[i].baseAlpha = isHeart ? 0.28 + tailFactor * 0.16 : 0.1 + tailFactor * 0.23;
            stream.nodes[i].energy = 0;
            stream.nodes[i].dx = 0;
            stream.nodes[i].dy = 0;
            stream.nodes[i].scale = 1;
          }
        }

        // Update cursor proximity illumination & gentle spring offset (zero pointer trail)
        for (let nIdx = 0; nIdx < stream.nodes.length; nIdx++) {
          const node = stream.nodes[nIdx];
          const baseY = stream.headY - nIdx * stream.spacingY;

          if (!node.isHeart && now >= node.mutateAt) {
            node.char = randomGlyph();
            node.mutateAt = now + 1400 + Math.random() * 3600;
          }

          if (baseY < -30 || baseY > height + 30) {
            node.energy *= decayFactor;
            node.dx = lerp(node.dx, 0, springLerp);
            node.dy = lerp(node.dy, 0, springLerp);
            node.scale = lerp(node.scale, 1, springLerp);
            continue;
          }

          let targetEnergy = 0;
          let targetDx = 0;
          let targetDy = 0;

          if (pointer.active) {
            const diffX = stream.baseX - pointer.x;
            const diffY = baseY - pointer.y;
            const distSq = diffX * diffX + diffY * diffY;
            if (distSq < CURSOR_RADIUS_PX * CURSOR_RADIUS_PX) {
              const dist = Math.sqrt(distSq) || 0.001;
              const influence = Math.pow(1 - dist / CURSOR_RADIUS_PX, 1.65);
              targetEnergy = influence;
              const push = influence * 6.5;
              targetDx = (diffX / dist) * push;
              targetDy = (diffY / dist) * push;
            }
          }

          node.energy = Math.max(node.energy * decayFactor, targetEnergy);
          node.dx = lerp(node.dx, targetDx, springLerp);
          node.dy = lerp(node.dy, targetDy, springLerp);
          node.scale = lerp(node.scale, 1 + node.energy * 0.18, springLerp);
        }

        // Translucent connecting lines between consecutive nodes on selected streams
        if (stream.hasConnector && stream.nodes.length > 1) {
          for (let nIdx = 0; nIdx < stream.nodes.length - 1; nIdx++) {
            const curr = stream.nodes[nIdx];
            const next = stream.nodes[nIdx + 1];
            const y0 = stream.headY - nIdx * stream.spacingY + curr.dy;
            const y1 = stream.headY - (nIdx + 1) * stream.spacingY + next.dy;
            if (y0 < -20 || y1 > height + 20) continue;

            const segEnergy = Math.max(curr.energy, next.energy);
            const lineAlpha = 0.06 + segEnergy * 0.36;
            const x0 = stream.baseX + curr.dx;
            const x1 = stream.baseX + next.dx;

            ctx.strokeStyle =
              segEnergy > 0.65
                ? `rgba(255, 255, 255, ${(lineAlpha * 0.85).toFixed(3)})`
                : `rgba(0, 186, 242, ${lineAlpha.toFixed(3)})`;
            ctx.lineWidth = segEnergy > 0.35 ? 1.15 : 0.85;
            ctx.beginPath();
            ctx.moveTo(x0, y0 - curr.fontSize * 0.55);
            ctx.lineTo(x1, y1 + next.fontSize * 0.55);
            ctx.stroke();
          }
        }

        // Render characters and rare red ❤️ emojis
        for (let nIdx = 0; nIdx < stream.nodes.length; nIdx++) {
          const node = stream.nodes[nIdx];
          const baseY = stream.headY - nIdx * stream.spacingY;
          if (baseY < -25 || baseY > height + 25) continue;

          const x = stream.baseX + node.dx;
          const y = baseY + node.dy;
          const pulse = 0.82 + 0.18 * Math.sin(now * 0.001 * node.pulseSpeed + node.pulsePhase);
          const e = node.energy;
          const drawnSize = node.fontSize * node.scale;

          if (node.isHeart) {
            const heartAlpha = lerp(node.baseAlpha * pulse, 0.94, e);
            ctx.save();
            ctx.globalAlpha = heartAlpha;
            ctx.font = `${drawnSize.toFixed(1)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
            if (isDesktopGlow && e > 0.35) {
              ctx.shadowColor = 'rgba(0, 186, 242, 0.7)';
              ctx.shadowBlur = 4 + e * 7;
            }
            ctx.fillText(node.char, x, y);
            ctx.restore();
            continue;
          }

          const toneMix = getToneMixFactor(y, gradientSpan);
          const baseR = lerp(node.upperTone[0], node.lowerTone[0], toneMix);
          const baseG = lerp(node.upperTone[1], node.lowerTone[1], toneMix);
          const baseB = lerp(node.upperTone[2], node.lowerTone[2], toneMix);

          let r: number;
          let g: number;
          let b: number;
          let alpha: number;

          if (e < 0.06) {
            r = Math.round(baseR);
            g = Math.round(baseG);
            b = Math.round(baseB);
            alpha = node.baseAlpha * pulse;
          } else if (e < 0.58) {
            const mix = (e - 0.06) / 0.52;
            r = Math.round(lerp(baseR, PAYTM_CYAN[0], mix));
            g = Math.round(lerp(baseG, PAYTM_CYAN[1], mix));
            b = Math.round(lerp(baseB, PAYTM_CYAN[2], mix));
            alpha = lerp(node.baseAlpha * pulse, 0.72, mix);
          } else {
            const whiteMix = Math.min(1, (e - 0.58) / 0.35);
            r = Math.round(lerp(PAYTM_CYAN[0], 255, whiteMix));
            g = Math.round(lerp(PAYTM_CYAN[1], 255, whiteMix));
            b = Math.round(lerp(PAYTM_CYAN[2], 255, whiteMix));
            alpha = lerp(0.72, 0.9, whiteMix);
          }

          ctx.font = `${e > 0.45 ? 600 : 500} ${drawnSize.toFixed(1)}px "JetBrains Mono", "Manrope", monospace`;

          if (isDesktopGlow && e > 0.38) {
            ctx.save();
            ctx.shadowColor = 'rgba(0, 186, 242, 0.75)';
            ctx.shadowBlur = 4 + e * 8;
            ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
            ctx.fillText(node.char, x, y);
            ctx.restore();
          } else {
            ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
            ctx.fillText(node.char, x, y);
          }
        }
      }

      if (!reducedMotion && !hidden) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    const startLoop = () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (reducedMotion) {
        drawStaticReducedMotion();
        return;
      }
      if (!hidden) {
        lastFrameTime = performance.now();
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    const handleResize = () => {
      setupSize();
      if (reducedMotion) {
        drawStaticReducedMotion();
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (reducedMotion) return;
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    };

    const handlePointerLeave = () => {
      pointer.active = false;
    };

    const handleVisibilityChange = () => {
      hidden = document.hidden;
      if (hidden && rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      } else if (!hidden && !reducedMotion) {
        startLoop();
      }
    };

    const handleReducedMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      startLoop();
    };

    setupSize();
    startLoop();

    window.addEventListener('resize', handleResize, { passive: true });
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('pointerleave', handlePointerLeave);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    mediaQuery.addEventListener('change', handleReducedMotionChange);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('pointerleave', handlePointerLeave);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      mediaQuery.removeEventListener('change', handleReducedMotionChange);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 select-none"
    />
  );
};
