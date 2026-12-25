import React, { useRef } from 'react';

export default function GlassCard({
  children,
  className = 'liquid-glass',
  style = {},
  tilt = true,
  maxTilt = 4.5,
  onClick
}) {
  const ref = useRef(null);

  const handleMove = (e) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    el.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
    el.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
    if (tilt) {
      const rx = ((0.5 - py) * 2 * maxTilt).toFixed(2);
      const ry = ((px - 0.5) * 2 * maxTilt).toFixed(2);
      el.style.transform = `perspective(950px) rotateX(${rx}deg) rotateY(${ry}deg) translateY(-3px)`;
    }
  };

  const handleLeave = () => {
    const el = ref.current;
    if (!el) return;
    if (tilt) {
      el.style.transform = 'perspective(950px) rotateX(0deg) rotateY(0deg) translateY(0px)';
    }
  };

  return (
    <div
      ref={ref}
      onClick={onClick}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className={`${className} glass-spotlight`}
      style={{
        willChange: tilt ? 'transform' : undefined,
        ...style
      }}
    >
      {children}
    </div>
  );
}
