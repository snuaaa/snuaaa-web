import { useEffect, useRef } from 'react';
import {
  useChristmas,
  usePrefersReducedMotion,
  useSnowSetting,
} from '~/hooks/useChristmas';
import { useObservationMode } from '~/hooks/useObservationMode';

type Flake = {
  x: number;
  y: number;
  radius: number;
  speed: number;
  sway: number;
  phase: number;
  /** A few flakes are 별빛: four-pointed glints that twinkle as they fall. */
  glint: boolean;
};

/** One flake per this many square CSS pixels, capped below. */
const AREA_PER_FLAKE = 9000;
const MAX_FLAKES = 150;

function makeFlake(width: number, height: number, anywhere: boolean): Flake {
  const glint = Math.random() < 0.18;
  return {
    x: Math.random() * width,
    y: anywhere ? Math.random() * height : -10,
    radius: glint ? 3 + Math.random() * 2.5 : 1.5 + Math.random() * 2.2,
    speed: 18 + Math.random() * 30,
    sway: 8 + Math.random() * 18,
    phase: Math.random() * Math.PI * 2,
    glint,
  };
}

function drawGlint(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
) {
  const inner = radius * 0.28;
  context.beginPath();
  context.moveTo(x, y - radius * 1.6);
  context.quadraticCurveTo(x + inner, y - inner, x + radius * 1.6, y);
  context.quadraticCurveTo(x + inner, y + inner, x, y + radius * 1.6);
  context.quadraticCurveTo(x - inner, y + inner, x - radius * 1.6, y);
  context.quadraticCurveTo(x - inner, y - inner, x, y - radius * 1.6);
  context.fill();
}

function Snowfall() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;

    let width = 0;
    let height = 0;
    let flakes: Flake[] = [];

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      const count = Math.min(
        MAX_FLAKES,
        Math.round((width * height) / AREA_PER_FLAKE),
      );
      flakes = flakes.slice(0, count);
      while (flakes.length < count) flakes.push(makeFlake(width, height, true));
    };
    resize();
    window.addEventListener('resize', resize);

    let frame = 0;
    let last = performance.now();
    const draw = (time: number) => {
      // A hidden tab pauses frames; don't let the flakes jump when it returns.
      const elapsed = Math.min((time - last) / 1000, 0.1);
      last = time;
      context.clearRect(0, 0, width, height);
      for (const flake of flakes) {
        flake.y += flake.speed * elapsed;
        flake.phase += elapsed * 0.8;
        if (flake.y > height + 10)
          Object.assign(flake, makeFlake(width, height, false));
        const x = flake.x + Math.sin(flake.phase) * flake.sway;
        if (flake.glint) {
          const twinkle = 0.55 + 0.45 * Math.sin(time / 260 + flake.phase * 4);
          context.fillStyle = `rgb(168 124 16 / ${(twinkle * 0.35).toFixed(2)})`;
          drawGlint(context, x, flake.y, flake.radius + 1);
          context.fillStyle = `rgb(255 230 164 / ${twinkle.toFixed(2)})`;
          drawGlint(context, x, flake.y, flake.radius);
        } else {
          // Faintly blue, so the flakes still show over white cards.
          context.fillStyle = 'rgb(214 226 244 / 0.95)';
          context.beginPath();
          context.arc(x, flake.y, flake.radius, 0, Math.PI * 2);
          context.fill();
        }
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      data-testid="starry-snow"
      // Over the page and the header, under dialogs and sheets (z-40/50).
      className="pointer-events-none fixed inset-0 z-35 size-full animate-fade-in motion-reduce:animate-none"
    />
  );
}

/**
 * 별빛 눈 for the 크리스마스 테마. Off outside the window, when turned off
 * (`SnowToggle`), under 관측 모드, and for anyone who asks for less motion.
 */
export default function StarrySnow() {
  const { active } = useChristmas();
  const { on } = useSnowSetting();
  const { on: observing } = useObservationMode();
  const reducedMotion = usePrefersReducedMotion();
  if (!active || !on || observing || reducedMotion) return null;
  return <Snowfall />;
}
