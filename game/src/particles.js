// particles.js — hit sparks, landing dust, shockwave rings and floating
// damage numbers. Pure canvas drawing, no assets.

export class Particles {
  constructor() {
    this.sparks = [];
    this.dust = [];
    this.rings = [];
    this.floats = [];
  }

  /** A burst of fast lines at a hit point. */
  spawnHit(x, y, color, count = 12) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 2 + Math.random() * 6;
      this.sparks.push({
        x, y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed - 1,
        life: 10 + Math.floor(Math.random() * 8),
        maxLife: 18,
        color,
      });
    }
  }

  /** Soft dust puff where feet land or a fighter slides. */
  spawnDust(x, y, count = 6) {
    for (let i = 0; i < count; i++) {
      this.dust.push({
        x: x + (Math.random() - 0.5) * 24,
        y: y - Math.random() * 6,
        vx: (Math.random() - 0.5) * 1.6,
        vy: -0.4 - Math.random() * 0.8,
        r: 3 + Math.random() * 5,
        life: 18 + Math.floor(Math.random() * 10),
        maxLife: 28,
      });
    }
  }

  /** An expanding ring, used for specials and KOs. */
  spawnRing(x, y, color) {
    this.rings.push({ x, y, r: 6, vr: 5.5, life: 16, maxLife: 16, color });
  }

  /** A damage number that floats up and fades. */
  spawnFloat(x, y, text, color) {
    this.floats.push({ x, y, text, color, life: 34, maxLife: 34 });
  }

  /** Drop every live particle (round reset, staged shots). */
  clear() {
    this.sparks = [];
    this.dust = [];
    this.rings = [];
    this.floats = [];
  }

  update() {
    for (const s of this.sparks) {
      s.x += s.vx;
      s.y += s.vy;
      s.vy += 0.25;
      s.life--;
    }
    this.sparks = this.sparks.filter((s) => s.life > 0);
    for (const d of this.dust) {
      d.x += d.vx;
      d.y += d.vy;
      d.r += 0.35;
      d.life--;
    }
    this.dust = this.dust.filter((d) => d.life > 0);
    for (const r of this.rings) {
      r.r += r.vr;
      r.vr *= 0.92;
      r.life--;
    }
    this.rings = this.rings.filter((r) => r.life > 0);
    for (const f of this.floats) {
      f.y -= 1.4;
      f.life--;
    }
    this.floats = this.floats.filter((f) => f.life > 0);
  }

  draw(ctx) {
    for (const d of this.dust) {
      const a = (d.life / d.maxLife) * 0.35;
      ctx.fillStyle = `rgba(210, 200, 190, ${a})`;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const r of this.rings) {
      const a = r.life / r.maxLife;
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = a * 0.9;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    for (const s of this.sparks) {
      const a = Math.max(0, s.life / s.maxLife);
      ctx.strokeStyle = s.color;
      ctx.globalAlpha = a;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x - s.vx * 1.6, s.y - s.vy * 1.6);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.textAlign = 'center';
    for (const f of this.floats) {
      const a = Math.min(1, f.life / (f.maxLife * 0.6));
      ctx.globalAlpha = a;
      ctx.font = '900 26px system-ui, sans-serif';
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.globalAlpha = 1;
    }
  }
}
