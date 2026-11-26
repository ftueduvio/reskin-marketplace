'use client';

import { useEffect, useId, useRef } from 'react';
import { cn } from '@/lib/utils';

export interface ReskinMascotAvatarProps {
  /** Chiều cao hiển thị (px). Mặc định 88px (tỷ lệ khung hình 120x144 -> rộng ~73px) */
  readonly height?: number;
  /** Chiều rộng tùy chỉnh (px). Nếu bỏ qua sẽ tự tính theo tỷ lệ 120:144 */
  readonly width?: number;
  /** Khi AI đang suy nghĩ: quả cầu vàng phát hào quang nhịp 0.8s và nhân vật gật nhẹ */
  readonly isThinking?: boolean;
  readonly className?: string;
}

const CYCLE_SECONDS = 5.0;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const u = clamp01((x - edge0) / (edge1 - edge0));
  return u * u * (3 - 2 * u);
}

function easeInOutCubic(u: number): number {
  const x = clamp01(u);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/** Envelope mượt tăng từ 0 -> 1 trong [a, b], giữ 1 trong [b, c], giảm về 0 trong [c, d] */
function envelope(t: number, a: number, b: number, c: number, d: number): number {
  if (t <= a || t >= d) return 0;
  if (t < b) return smoothstep(a, b, t);
  if (t > c) return 1 - smoothstep(c, d, t);
  return 1;
}

/**
 * Linh vật 3D ReSkin — Engine hoạt ảnh 60Hz–120Hz bằng requestAnimationFrame & phép chiếu 3D tham số.
 * - Nền hoàn toàn trong suốt, đứng tự do không khung bao.
 * - Chu kỳ 5.0s lặp mượt không khựng:
 *   • 0.0s – 1.8s: Nghiêng đầu trái, vẫy tay phải mượt theo sin, mắt phải nháy ◠, mốc 1.0s cả hai mắt chớp vui + miệng cười chữ D.
 *   • 1.8s – 3.0s: Hạ tay, nhún nhẹ và xoay tròn 360° theo trục Y (phối cảnh cos/sin + đổi Z-order động cho ốp tai, tay, chân & dải băng chéo).
 *   • 3.0s – 5.0s: Vẫy tay trái, nghiêng đầu phải, nháy mắt trái cười rồi thu tay mượt về 0.0s.
 */
export function ReskinMascotAvatar({
  height = 88,
  width,
  isThinking = false,
  className,
}: ReskinMascotAvatarProps) {
  const rawId = useId();
  const uid = rawId.replace(/:/g, '');
  const computedWidth = width ?? Math.round((height * 120) / 144);

  const thinkingRef = useRef(isThinking);
  thinkingRef.current = isThinking;

  // Refs cập nhật trực tiếp DOM SVG mỗi frame (0 React re-render/giây -> mượt 60–120Hz)
  const groundShadowRef = useRef<SVGEllipseElement>(null);
  const rigRef = useRef<SVGGElement>(null);

  const legLeftRef = useRef<SVGGElement>(null);
  const legRightRef = useRef<SVGGElement>(null);
  const legsLayerRef = useRef<SVGGElement>(null);

  const armLeftBackRef = useRef<SVGGElement>(null);
  const armRightBackRef = useRef<SVGGElement>(null);
  const armLeftFrontRef = useRef<SVGGElement>(null);
  const armRightFrontRef = useRef<SVGGElement>(null);

  const sashFrontRef = useRef<SVGPathElement>(null);
  const sashBackRef = useRef<SVGPathElement>(null);
  const sashHighlightRef = useRef<SVGPathElement>(null);
  const torsoHighlightRef = useRef<SVGEllipseElement>(null);

  const headPivotRef = useRef<SVGGElement>(null);
  const earLeftBackRef = useRef<SVGGElement>(null);
  const earRightBackRef = useRef<SVGGElement>(null);
  const earLeftFrontRef = useRef<SVGGElement>(null);
  const earRightFrontRef = useRef<SVGGElement>(null);

  const visorGroupRef = useRef<SVGGElement>(null);
  const backHeadDetailRef = useRef<SVGGElement>(null);

  const eyeLeftOpenRef = useRef<SVGEllipseElement>(null);
  const eyeLeftWinkRef = useRef<SVGPathElement>(null);
  const eyeRightOpenRef = useRef<SVGEllipseElement>(null);
  const eyeRightWinkRef = useRef<SVGPathElement>(null);
  const mouthCurveRef = useRef<SVGPathElement>(null);
  const mouthOpenRef = useRef<SVGPathElement>(null);

  const antennaGroupRef = useRef<SVGGElement>(null);
  const leafGroupRef = useRef<SVGGElement>(null);
  const orbHaloRef = useRef<SVGCircleElement>(null);
  const orbCoreRef = useRef<SVGGElement>(null);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const startTime = performance.now();
    let rafId = 0;

    const applyFrame = (nowMs: number) => {
      const elapsedSec = (nowMs - startTime) / 1000;
      const t = prefersReduced ? 0.45 : elapsedSec % CYCLE_SECONDS;
      const thinking = thinkingRef.current;

      // -------------------------------------------------------------------------------
      // 1. Tính góc xoay ngang yaw (0 -> 2π trong 1.8s–3.0s) và nhịp nhún dọc bounceY
      // -------------------------------------------------------------------------------
      let yaw = 0;
      let bounceY = 0;
      let squashY = 1;

      if (t >= 1.8 && t <= 3.0) {
        const u = (t - 1.8) / 1.2;
        yaw = easeInOutCubic(u) * Math.PI * 2;
        // Nhún lấy đà (u=0.08) -> bay nhẹ giữa vòng xoay (u=0.5) -> đệm chân hạ xuống (u=0.92)
        if (u < 0.14) {
          const p = Math.sin((u / 0.14) * Math.PI);
          bounceY = 2.4 * p;
          squashY = 1 - 0.04 * p;
        } else if (u < 0.86) {
          const p = Math.sin(((u - 0.14) / 0.72) * Math.PI);
          bounceY = -5.2 * p;
          squashY = 1 + 0.025 * p;
        } else {
          const p = Math.sin(((u - 0.86) / 0.14) * Math.PI);
          bounceY = 1.8 * p;
          squashY = 1 - 0.03 * p;
        }
      } else {
        // Thở nhẹ tự nhiên khi đứng chào
        bounceY = Math.sin(t * Math.PI * 1.2) * 1.1;
      }

      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const absSinY = Math.abs(sinY);

      // -------------------------------------------------------------------------------
      // 2. Nghiêng đầu & gật khi isThinking (chu kỳ 0.8s)
      // -------------------------------------------------------------------------------
      const tiltLeft = envelope(t, 0.0, 0.28, 1.48, 1.78);
      const tiltRight = envelope(t, 3.05, 3.35, 4.62, 4.96);
      let headTiltDeg = -6.8 * tiltLeft + 6.8 * tiltRight;
      let headNodY = 0;

      if (thinking && !prefersReduced) {
        const thinkPhase = (elapsedSec / 0.8) * Math.PI * 2;
        headNodY = Math.sin(thinkPhase) * 2.2;
        headTiltDeg += Math.sin(thinkPhase) * 3.2;
      }

      // -------------------------------------------------------------------------------
      // 3. Chuyển động 2 cánh tay (tay phải vẫy 0.0–1.8s, tay trái vẫy 3.0–5.0s)
      // -------------------------------------------------------------------------------
      const rightWaveEnv = envelope(t, 0.02, 0.24, 1.48, 1.76);
      const rightArmDeg =
        rightWaveEnv * (-108 + Math.sin((t - 0.2) * Math.PI * 4.4) * 17) +
        (t >= 1.8 && t <= 3.0 ? -10 * Math.sin(((t - 1.8) / 1.2) * Math.PI) : 0);

      const leftWaveEnv = envelope(t, 3.06, 3.34, 4.62, 4.95);
      const leftArmDeg =
        leftWaveEnv * (108 + Math.sin((t - 3.3) * Math.PI * 4.4) * 17) +
        (t >= 1.8 && t <= 3.0 ? 10 * Math.sin(((t - 1.8) / 1.2) * Math.PI) : 0);

      // -------------------------------------------------------------------------------
      // 4. Cập nhật Rig tổng & bóng đổ mặt đất
      // -------------------------------------------------------------------------------
      if (rigRef.current) {
        rigRef.current.setAttribute(
          'transform',
          `translate(60 ${126 + bounceY}) scale(1 ${squashY.toFixed(4)}) translate(-60 -126)`
        );
      }
      if (groundShadowRef.current) {
        const shadowScale = 1 - Math.max(0, -bounceY) * 0.035;
        groundShadowRef.current.setAttribute('rx', (26 * shadowScale).toFixed(2));
        groundShadowRef.current.setAttribute('opacity', (0.22 * shadowScale).toFixed(3));
      }

      // -------------------------------------------------------------------------------
      // 5. Đôi chân & giày (chiếu 3D theo cosY/sinY + Z-order)
      // -------------------------------------------------------------------------------
      const leftFootX = 60 - 12 * cosY + 2 * sinY;
      const rightFootX = 60 + 12 * cosY + 2 * sinY;
      const leftFootZ = 12 * sinY + 2 * cosY;
      const rightFootZ = -12 * sinY + 2 * cosY;
      const footScaleX = 0.78 + 0.22 * Math.abs(cosY);

      if (legLeftRef.current) {
        legLeftRef.current.setAttribute(
          'transform',
          `translate(${leftFootX.toFixed(2)} 114) scale(${footScaleX.toFixed(3)} 1)`
        );
      }
      if (legRightRef.current) {
        legRightRef.current.setAttribute(
          'transform',
          `translate(${rightFootX.toFixed(2)} 114) scale(${footScaleX.toFixed(3)} 1)`
        );
      }
      if (legsLayerRef.current && legLeftRef.current && legRightRef.current) {
        // Chân có depthZ lớn hơn (gần camera hơn) nằm ở cuối DOM (vẽ đè lên trên)
        const desiredLast = leftFootZ >= rightFootZ ? legLeftRef.current : legRightRef.current;
        if (legsLayerRef.current.lastElementChild !== desiredLast) {
          legsLayerRef.current.appendChild(desiredLast);
        }
      }

      // -------------------------------------------------------------------------------
      // 6. Dải băng chéo liên tục quanh thân (mặt trước khi cosY >= 0, mặt sau khi cosY < 0)
      // -------------------------------------------------------------------------------
      const shiftX = sinY * 18;
      if (sashFrontRef.current && sashBackRef.current && sashHighlightRef.current) {
        if (cosY >= -0.08) {
          const op = clamp01((cosY + 0.08) / 0.2);
          sashFrontRef.current.setAttribute('opacity', op.toFixed(3));
          sashHighlightRef.current.setAttribute('opacity', (op * 0.32).toFixed(3));
          // Vai phải (trên-phải) -> hông trái (dưới-trái), dịch phối cảnh theo sinY
          const x1 = 81 + shiftX * 0.7;
          const x2 = 38 + shiftX * 0.7;
          const cxMid = 62 + shiftX * 0.95;
          sashFrontRef.current.setAttribute(
            'd',
            `M ${x1.toFixed(1)} 79 C ${cxMid.toFixed(1)} 95, ${(x2 + 12).toFixed(1)} 104, ${(x2 - 4).toFixed(1)} 105 L ${(x2 + 6).toFixed(1)} 115 C ${(cxMid + 4).toFixed(1)} 111, ${(x1 - 1).toFixed(1)} 99, ${(x1 + 5).toFixed(1)} 85 Z`
          );
          sashHighlightRef.current.setAttribute(
            'd',
            `M ${(x1 - 2).toFixed(1)} 83 C ${cxMid.toFixed(1)} 97, ${(x2 + 16).toFixed(1)} 106, ${(x2 + 4).toFixed(1)} 109`
          );
        } else {
          sashFrontRef.current.setAttribute('opacity', '0');
          sashHighlightRef.current.setAttribute('opacity', '0');
        }

        if (cosY <= 0.08) {
          const opBack = clamp01((0.08 - cosY) / 0.2);
          sashBackRef.current.setAttribute('opacity', opBack.toFixed(3));
          // Liền mạch mặt sau: từ vai trái (trên-trái) -> hông phải (dưới-phải)
          const bx1 = 39 - shiftX * 0.7;
          const bx2 = 82 - shiftX * 0.7;
          const bcxMid = 58 - shiftX * 0.95;
          sashBackRef.current.setAttribute(
            'd',
            `M ${bx1.toFixed(1)} 79 C ${bcxMid.toFixed(1)} 95, ${(bx2 - 12).toFixed(1)} 104, ${(bx2 + 4).toFixed(1)} 105 L ${(bx2 - 6).toFixed(1)} 115 C ${(bcxMid - 4).toFixed(1)} 111, ${(bx1 + 1).toFixed(1)} 99, ${(bx1 - 5).toFixed(1)} 85 Z`
          );
        } else {
          sashBackRef.current.setAttribute('opacity', '0');
        }
      }

      if (torsoHighlightRef.current) {
        torsoHighlightRef.current.setAttribute('cx', (52 - sinY * 6).toFixed(1));
      }

      // -------------------------------------------------------------------------------
      // 7. Cánh tay trái & phải — tự đổi lớp trước/sau thân người theo sinY
      // -------------------------------------------------------------------------------
      const leftArmX = 60 - 22.5 * cosY;
      const leftArmZ = 22.5 * sinY;
      const rightArmX = 60 + 22.5 * cosY;
      const rightArmZ = -22.5 * sinY;
      const armScaleX = 0.72 + 0.28 * Math.abs(cosY);

      const leftArmTransform = `translate(${leftArmX.toFixed(2)} 86) scale(${armScaleX.toFixed(3)} 1) rotate(${leftArmDeg.toFixed(2)})`;
      const rightArmTransform = `translate(${rightArmX.toFixed(2)} 86) scale(${armScaleX.toFixed(3)} 1) rotate(${rightArmDeg.toFixed(2)})`;

      const leftInFront = leftArmZ >= 0;
      const rightInFront = rightArmZ >= 0;

      if (armLeftFrontRef.current && armLeftBackRef.current) {
        armLeftFrontRef.current.setAttribute('transform', leftArmTransform);
        armLeftBackRef.current.setAttribute('transform', leftArmTransform);
        armLeftFrontRef.current.style.display = leftInFront ? '' : 'none';
        armLeftBackRef.current.style.display = leftInFront ? 'none' : '';
      }
      if (armRightFrontRef.current && armRightBackRef.current) {
        armRightFrontRef.current.setAttribute('transform', rightArmTransform);
        armRightBackRef.current.setAttribute('transform', rightArmTransform);
        armRightFrontRef.current.style.display = rightInFront ? '' : 'none';
        armRightBackRef.current.style.display = rightInFront ? 'none' : '';
      }

      // -------------------------------------------------------------------------------
      // 8. Phần đầu (nghiêng + gật), 2 ốp tai 3D (Z-order theo sinY)
      // -------------------------------------------------------------------------------
      if (headPivotRef.current) {
        headPivotRef.current.setAttribute(
          'transform',
          `translate(60 ${(76 + headNodY).toFixed(2)}) rotate(${headTiltDeg.toFixed(2)}) translate(-60 -76)`
        );
      }

      const leftEarX = 60 - 38.5 * cosY;
      const leftEarZ = 38.5 * sinY;
      const rightEarX = 60 + 38.5 * cosY;
      const rightEarZ = -38.5 * sinY;
      // Khi nhìn nghiêng (|sinY| -> 1), ốp tai tròn đầy thành đĩa 3D như video mẫu
      const earScaleX = 0.56 + 0.62 * absSinY;

      const leftEarTransform = `translate(${leftEarX.toFixed(2)} 54) scale(${earScaleX.toFixed(3)} 1)`;
      const rightEarTransform = `translate(${rightEarX.toFixed(2)} 54) scale(${earScaleX.toFixed(3)} 1)`;

      const leftEarInFront = leftEarZ >= 0;
      const rightEarInFront = rightEarZ >= 0;

      if (earLeftFrontRef.current && earLeftBackRef.current) {
        earLeftFrontRef.current.setAttribute('transform', leftEarTransform);
        earLeftBackRef.current.setAttribute('transform', leftEarTransform);
        earLeftFrontRef.current.style.display = leftEarInFront ? '' : 'none';
        earLeftBackRef.current.style.display = leftEarInFront ? 'none' : '';
      }
      if (earRightFrontRef.current && earRightBackRef.current) {
        earRightFrontRef.current.setAttribute('transform', rightEarTransform);
        earRightBackRef.current.setAttribute('transform', rightEarTransform);
        earRightFrontRef.current.style.display = rightEarInFront ? '' : 'none';
        earRightBackRef.current.style.display = rightEarInFront ? 'none' : '';
      }

      // -------------------------------------------------------------------------------
      // 9. Kính mặt trước (cosY > 0) vs Lưng đầu có rãnh ghép (cosY <= 0)
      // -------------------------------------------------------------------------------
      if (visorGroupRef.current && backHeadDetailRef.current) {
        if (cosY > 0.03) {
          const visorX = 60 + 27 * sinY;
          const visorScaleX = Math.max(0.02, cosY);
          const visorOp = clamp01((cosY - 0.03) / 0.14);
          visorGroupRef.current.style.display = '';
          visorGroupRef.current.setAttribute('opacity', visorOp.toFixed(3));
          visorGroupRef.current.setAttribute(
            'transform',
            `translate(${visorX.toFixed(2)} 54) scale(${visorScaleX.toFixed(4)} 1) translate(-60 -54)`
          );
          backHeadDetailRef.current.style.display = 'none';
        } else {
          visorGroupRef.current.style.display = 'none';
          const backX = 60 - 20 * sinY;
          const backScaleX = Math.max(0.05, -cosY);
          const backOp = clamp01((-cosY - 0.03) / 0.16);
          backHeadDetailRef.current.style.display = '';
          backHeadDetailRef.current.setAttribute('opacity', backOp.toFixed(3));
          backHeadDetailRef.current.setAttribute(
            'transform',
            `translate(${backX.toFixed(2)} 54) scale(${backScaleX.toFixed(4)} 1) translate(-60 -54)`
          );
        }
      }

      // -------------------------------------------------------------------------------
      // 10. Biểu cảm mắt (bầu dục <-> vòng cung cười ◡/◠) & miệng (‿ <-> chữ D mở)
      // -------------------------------------------------------------------------------
      const rightWink = (t >= 0.18 && t <= 1.66) || (t >= 0.88 && t <= 1.24);
      const leftWink = (t >= 0.88 && t <= 1.24) || (t >= 3.25 && t <= 4.55);
      const happyOpenMouth = t >= 0.72 && t <= 1.38;

      if (eyeLeftOpenRef.current && eyeLeftWinkRef.current) {
        eyeLeftOpenRef.current.style.display = leftWink ? 'none' : '';
        eyeLeftWinkRef.current.style.display = leftWink ? '' : 'none';
      }
      if (eyeRightOpenRef.current && eyeRightWinkRef.current) {
        eyeRightOpenRef.current.style.display = rightWink ? 'none' : '';
        eyeRightWinkRef.current.style.display = rightWink ? '' : 'none';
      }
      if (mouthCurveRef.current && mouthOpenRef.current) {
        mouthOpenRef.current.style.display = happyOpenMouth ? '' : 'none';
        mouthCurveRef.current.style.display = happyOpenMouth ? 'none' : '';
      }

      // -------------------------------------------------------------------------------
      // 11. Ăng-ten, quả cầu vàng (hào quang 0.8s khi isThinking) & chiếc lá đàn hồi
      // -------------------------------------------------------------------------------
      const springSway = -headTiltDeg * 0.45 + Math.sin(t * Math.PI * 2.4) * 3.2;
      if (antennaGroupRef.current) {
        antennaGroupRef.current.setAttribute(
          'transform',
          `translate(59 26) rotate(${springSway.toFixed(2)}) translate(-59 -26)`
        );
      }
      if (leafGroupRef.current) {
        // Lá nghiêng sang phải và xoay phối cảnh nhẹ theo cosY khi nhân vật xoay 360°
        const leafScaleX = cosY >= 0 ? 0.35 + 0.65 * cosY : -(0.35 + 0.65 * -cosY);
        const leafSpring = Math.sin(t * Math.PI * 2.4 - 0.5) * 4;
        leafGroupRef.current.setAttribute(
          'transform',
          `translate(60 26) scale(${leafScaleX.toFixed(3)} 1) rotate(${leafSpring.toFixed(2)}) translate(-60 -26)`
        );
      }

      if (orbHaloRef.current && orbCoreRef.current) {
        const pulse = thinking
          ? 0.5 + 0.5 * Math.sin((elapsedSec / 0.8) * Math.PI * 2)
          : 0.5 + 0.5 * Math.sin(elapsedSec * 2.4);
        const haloRadius = thinking ? 8.5 + pulse * 5.2 : 7.0 + pulse * 1.6;
        const haloOpacity = thinking ? 0.25 + pulse * 0.55 : 0.14 + pulse * 0.16;
        const coreScale = thinking ? 1 + pulse * 0.16 : 1 + pulse * 0.04;

        orbHaloRef.current.setAttribute('r', haloRadius.toFixed(2));
        orbHaloRef.current.setAttribute('opacity', haloOpacity.toFixed(3));
        orbCoreRef.current.setAttribute(
          'transform',
          `translate(57.5 10) scale(${coreScale.toFixed(3)}) translate(-57.5 -10)`
        );
      }

      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(applyFrame);
      }
    };

    rafId = window.requestAnimationFrame(applyFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const id = {
    head: `rm3-head-${uid}`,
    headRim: `rm3-rim-${uid}`,
    body: `rm3-body-${uid}`,
    visor: `rm3-visor-${uid}`,
    visorGlass: `rm3-glass-${uid}`,
    forest: `rm3-forest-${uid}`,
    gold: `rm3-gold-${uid}`,
    goldHalo: `rm3-goldhalo-${uid}`,
    eyeGlow: `rm3-eyeglow-${uid}`,
    torsoClip: `rm3-torsoclip-${uid}`,
    headClip: `rm3-headclip-${uid}`,
    dropShadow: `rm3-shadow-${uid}`,
  };

  const renderArmShape = (side: 'left' | 'right') => {
    const dir = side === 'left' ? -1 : 1;
    return (
      <>
        <path
          d={`M 0 -4 C ${dir * 10} 1, ${dir * 14} 11, ${dir * 11} 19 C ${dir * 8} 24, ${dir * 1} 22, ${dir * -2} 14 Z`}
          fill={`url(#${id.body})`}
          stroke={`url(#${id.headRim})`}
          strokeWidth="0.9"
        />
        {/* Vòng cổ tay xanh rừng đậm */}
        <path
          d={`M ${dir * 1.5} 11 C ${dir * 5.2} 12.6, ${dir * 8.6} 12.2, ${dir * 11.4} 9.8`}
          stroke={`url(#${id.forest})`}
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        {/* Bàn tay bo tròn mềm */}
        <ellipse
          cx={dir * 9.5}
          cy={18.2}
          rx="5.4"
          ry="4.8"
          transform={`rotate(${dir * 20} ${dir * 9.5} 18.2)`}
          fill={`url(#${id.body})`}
        />
      </>
    );
  };

  const renderEarShape = () => (
    <>
      <ellipse cx="0" cy="0" rx="12" ry="13.5" fill={`url(#${id.forest})`} />
      <ellipse cx="-2.5" cy="-3.5" rx="3.4" ry="5.2" fill="#52B788" opacity="0.28" />
    </>
  );

  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center select-none',
        className
      )}
      style={{ width: computedWidth, height }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 120 144"
        className="h-full w-full overflow-visible"
        fill="none"
      >
        <defs>
          {/* Nhựa nhám 3D màu xanh bạc hà pastel cho đầu */}
          <radialGradient id={id.head} cx="35%" cy="22%" r="76%">
            <stop offset="0%" stopColor="#ECFCF2" />
            <stop offset="44%" stopColor="#B7E4C7" />
            <stop offset="82%" stopColor="#95D5B2" />
            <stop offset="100%" stopColor="#74C69D" />
          </radialGradient>

          {/* Viền sáng khối cầu 3D */}
          <linearGradient id={id.headRim} x1="15%" y1="5%" x2="85%" y2="95%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.9" />
            <stop offset="50%" stopColor="#D8F3DC" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#2D6A4F" stopOpacity="0.4" />
          </linearGradient>

          {/* Nhựa nhám 3D cho thân & tay chân */}
          <radialGradient id={id.body} cx="34%" cy="24%" r="76%">
            <stop offset="0%" stopColor="#E4FAEC" />
            <stop offset="52%" stopColor="#B7E4C7" />
            <stop offset="88%" stopColor="#95D5B2" />
            <stop offset="100%" stopColor="#74C69D" />
          </radialGradient>

          {/* Kính mặt lõm màu xanh rừng đậm #0B2B1E */}
          <linearGradient id={id.visor} x1="20%" y1="0%" x2="80%" y2="100%">
            <stop offset="0%" stopColor="#123D2B" />
            <stop offset="45%" stopColor="#0B2B1E" />
            <stop offset="100%" stopColor="#051710" />
          </linearGradient>

          {/* Phản chiếu kính nhẹ */}
          <linearGradient id={id.visorGlass} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.28" />
            <stop offset="55%" stopColor="#FFFFFF" stopOpacity="0.05" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>

          {/* Phụ kiện xanh rừng đậm #1B4332 */}
          <linearGradient id={id.forest} x1="15%" y1="0%" x2="85%" y2="100%">
            <stop offset="0%" stopColor="#2D6A4F" />
            <stop offset="50%" stopColor="#1B4332" />
            <stop offset="100%" stopColor="#0D261C" />
          </linearGradient>

          {/* Quả cầu vàng kim loại bóng */}
          <radialGradient id={id.gold} cx="32%" cy="28%" r="70%">
            <stop offset="0%" stopColor="#FFFBEB" />
            <stop offset="30%" stopColor="#FDE68A" />
            <stop offset="70%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#B45309" />
          </radialGradient>

          {/* Hào quang quả cầu vàng */}
          <radialGradient id={id.goldHalo} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.95" />
            <stop offset="55%" stopColor="#F59E0B" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
          </radialGradient>

          <filter id={id.eyeGlow} x="-45%" y="-45%" width="190%" height="190%">
            <feGaussianBlur stdDeviation="1.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          <filter id={id.dropShadow} x="-22%" y="-12%" width="144%" height="136%">
            <feDropShadow dx="0" dy="3.5" stdDeviation="3.2" floodColor="#0B2B1E" floodOpacity="0.22" />
          </filter>

          <clipPath id={id.torsoClip}>
            <path d="M37 80 C34 99, 40 116, 60 116 C80 116, 86 99, 83 80 C81 74, 39 74, 37 80 Z" />
          </clipPath>

          <clipPath id={id.headClip}>
            <rect x="20" y="25" width="80" height="58" rx="28" />
          </clipPath>
        </defs>

        {/* Bóng đổ mềm dưới chân nhân vật (tạo cảm giác đứng tự do trên nền trang web) */}
        <ellipse
          ref={groundShadowRef}
          cx="60"
          cy="135"
          rx="26"
          ry="5.2"
          fill="#0B2B1E"
          opacity="0.22"
        />

        <g ref={rigRef} filter={`url(#${id.dropShadow})`}>
          {/* ===== LỚP 1: ĐÔI CHÂN & GIÀY XANH RỪNG ĐẬM (tự đổi Z-order theo góc xoay) ===== */}
          <g ref={legsLayerRef}>
            <g ref={legLeftRef} transform="translate(48 114)">
              <rect x="-7" y="-5" width="14" height="14" rx="7" fill={`url(#${id.body})`} />
              <path
                d="M-10 8.5c0-3.4 3.4-5.5 8.5-5.5h3c3.5 0 6.5 2.1 6.5 5.5v2.2c0 3-2.6 5.3-6 5.3h-6c-3.4 0-6-2.3-6-5.3V8.5Z"
                fill={`url(#${id.forest})`}
              />
              <ellipse cx="-2" cy="6.2" rx="4.2" ry="1.3" fill="#8CC8A9" opacity="0.35" />
            </g>
            <g ref={legRightRef} transform="translate(72 114)">
              <rect x="-7" y="-5" width="14" height="14" rx="7" fill={`url(#${id.body})`} />
              <path
                d="M-8 8.5c0-3.4 3-5.5 6.5-5.5h3c5.1 0 8.5 2.1 8.5 5.5v2.2c0 3-2.6 5.3-6 5.3h-6c-3.4 0-6-2.3-6-5.3V8.5Z"
                fill={`url(#${id.forest})`}
              />
              <ellipse cx="2" cy="6.2" rx="4.2" ry="1.3" fill="#8CC8A9" opacity="0.35" />
            </g>
          </g>

          {/* ===== LỚP 2: CÁNH TAY PHÍA SAU THÂN (khi xoay lệch ra sau) ===== */}
          <g ref={armLeftBackRef} style={{ display: 'none' }}>
            {renderArmShape('left')}
          </g>
          <g ref={armRightBackRef} style={{ display: 'none' }}>
            {renderArmShape('right')}
          </g>

          {/* ===== LỚP 3: THÂN NGƯỜI & DẢI BĂNG CHÉO LIỀN MẠCH TRƯỚC/SAU ===== */}
          <g>
            <path
              d="M37 80 C34 99, 40 116, 60 116 C80 116, 86 99, 83 80 C81 74, 39 74, 37 80 Z"
              fill={`url(#${id.body})`}
              stroke={`url(#${id.headRim})`}
              strokeWidth="1.2"
            />
            <ellipse
              ref={torsoHighlightRef}
              cx="52"
              cy="89"
              rx="10"
              ry="4.5"
              fill="#FFFFFF"
              opacity="0.3"
            />
            <g clipPath={`url(#${id.torsoClip})`}>
              <path
                ref={sashFrontRef}
                d="M81 79 C62 95, 50 104, 34 105 L44 115 C66 111, 80 99, 86 85 Z"
                fill={`url(#${id.forest})`}
              />
              <path
                ref={sashHighlightRef}
                d="M79 83 C62 97, 54 106, 42 109"
                stroke="#74C69D"
                strokeWidth="1.3"
                strokeLinecap="round"
                opacity="0.3"
              />
              <path
                ref={sashBackRef}
                d="M39 79 C58 95, 70 104, 86 105 L76 115 C54 111, 40 99, 34 85 Z"
                fill={`url(#${id.forest})`}
                opacity="0"
              />
            </g>
          </g>

          {/* ===== LỚP 4: CÁNH TAY PHÍA TRƯỚC THÂN ===== */}
          <g ref={armLeftFrontRef} transform="translate(37.5 86)">
            {renderArmShape('left')}
          </g>
          <g ref={armRightFrontRef} transform="translate(82.5 86)">
            {renderArmShape('right')}
          </g>

          {/* ===== LỚP 5: PHẦN ĐẦU, ỐP TAI 3D, ĂNG-TEN, LÁ & KÍNH MẶT ===== */}
          <g ref={headPivotRef}>
            {/* Ốp tai phía sau đầu (khi xoay ngang/lưng) */}
            <g ref={earLeftBackRef} style={{ display: 'none' }}>
              {renderEarShape()}
            </g>
            <g ref={earRightBackRef} style={{ display: 'none' }}>
              {renderEarShape()}
            </g>

            {/* Chiếc lá xanh đậm vươn sang bên phải đỉnh đầu */}
            <g ref={leafGroupRef}>
              <path
                d="M59 27 C60 17.5, 69 13.5, 76.5 16 C74.5 24, 67 28.5, 59 27 Z"
                fill={`url(#${id.forest})`}
              />
              <path
                d="M61.5 25.4 C65.8 22, 70.2 19.4, 74 17.8"
                stroke="#74C69D"
                strokeOpacity="0.55"
                strokeWidth="1.2"
                strokeLinecap="round"
              />
            </g>

            {/* Cuống ăng-ten mảnh & quả cầu vàng kim loại bóng */}
            <g ref={antennaGroupRef}>
              <path
                d="M58.5 26.5 C57 19, 56.5 14, 57.6 10.5"
                stroke={`url(#${id.body})`}
                strokeWidth="3.3"
                strokeLinecap="round"
              />
              <circle
                ref={orbHaloRef}
                cx="57.5"
                cy="10"
                r="8"
                fill={`url(#${id.goldHalo})`}
                opacity="0.22"
              />
              <g ref={orbCoreRef}>
                <circle cx="57.5" cy="10" r="6" fill={`url(#${id.gold})`} />
                <ellipse
                  cx="55.3"
                  cy="7.8"
                  rx="2.1"
                  ry="1.3"
                  transform="rotate(-28 55.3 7.8)"
                  fill="#FFFFFF"
                  opacity="0.92"
                />
              </g>
            </g>

            {/* Khối đầu bo tròn mềm mại màu xanh bạc hà pastel */}
            <rect
              x="20"
              y="25"
              width="80"
              height="58"
              rx="28"
              fill={`url(#${id.head})`}
              stroke={`url(#${id.headRim})`}
              strokeWidth="1.6"
            />
            <ellipse cx="49" cy="31.5" rx="20" ry="4" fill="#FFFFFF" opacity="0.48" />

            {/* Kính mặt trước (cắt theo hình khối đầu để bo cong mượt ở mép khi xoay 90°) */}
            <g clipPath={`url(#${id.headClip})`}>
              <g ref={visorGroupRef}>
                <rect
                  x="29"
                  y="35"
                  width="62"
                  height="38"
                  rx="17"
                  fill={`url(#${id.visor})`}
                  stroke="#071D14"
                  strokeWidth="1.3"
                />
                {/* Phản chiếu kính nhẹ */}
                <path
                  d="M35 46 C35 39.5, 42 36.8, 52 36.8 L69 36.8 C58 42, 46 46.5, 35 51.5 Z"
                  fill={`url(#${id.visorGlass})`}
                />

                {/* Đôi mắt vàng kem phát sáng #FEF08A & miệng cười */}
                <g filter={`url(#${id.eyeGlow})`}>
                  {/* Mắt trái */}
                  <ellipse
                    ref={eyeLeftOpenRef}
                    cx="46"
                    cy="52.5"
                    rx="4.8"
                    ry="6.8"
                    fill="#FEF08A"
                  />
                  <path
                    ref={eyeLeftWinkRef}
                    d="M40.5 53.5 C42.6 48.2, 49.4 48.2, 51.5 53.5"
                    stroke="#FEF08A"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    style={{ display: 'none' }}
                  />

                  {/* Mắt phải */}
                  <ellipse
                    ref={eyeRightOpenRef}
                    cx="74"
                    cy="52.5"
                    rx="4.8"
                    ry="6.8"
                    fill="#FEF08A"
                  />
                  <path
                    ref={eyeRightWinkRef}
                    d="M68.5 53.5 C70.6 48.2, 77.4 48.2, 79.5 53.5"
                    stroke="#FEF08A"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    style={{ display: 'none' }}
                  />

                  {/* Miệng cười nét cong mảnh ‿ */}
                  <path
                    ref={mouthCurveRef}
                    d="M55.2 60 C57 63.4, 63 63.4, 64.8 60"
                    stroke="#FEF08A"
                    strokeWidth="2.9"
                    strokeLinecap="round"
                  />

                  {/* Miệng cười mở hình chữ D vui vẻ ở mốc 1.0s */}
                  <path
                    ref={mouthOpenRef}
                    d="M54.2 59.2 H65.8 C65.8 64.8, 63.2 67.2, 60 67.2 C56.8 67.2, 54.2 64.8, 54.2 59.2 Z"
                    fill="#FEF08A"
                    style={{ display: 'none' }}
                  />
                </g>
              </g>

              {/* Đường rãnh ghép cong nhẹ phía sau đỉnh đầu khi xoay 180° */}
              <g ref={backHeadDetailRef} style={{ display: 'none' }}>
                <path
                  d="M36 46 C48 41.5, 72 41.5, 84 46"
                  stroke="#52B788"
                  strokeOpacity="0.45"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <rect x="47" y="51" width="26" height="12" rx="6" fill="#82CBA3" opacity="0.55" />
                <circle cx="60" cy="57" r="2.6" fill={`url(#${id.forest})`} opacity="0.55" />
              </g>
            </g>

            {/* Ốp tai phía trước đầu */}
            <g ref={earLeftFrontRef} transform="translate(21.5 54) scale(0.56 1)">
              {renderEarShape()}
            </g>
            <g ref={earRightFrontRef} transform="translate(98.5 54) scale(0.56 1)">
              {renderEarShape()}
            </g>
          </g>
        </g>
      </svg>
    </span>
  );
}
