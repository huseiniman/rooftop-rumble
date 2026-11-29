// Rooftop Rumble — hit sparks, dust, shockwave rings and floating
// damage numbers. All particles are plain objects in one system;
// each kind updates and fades by its remaining life.

export class Particles {
  constructor() {
    this.list = [];
  }

  spawnHit(x, y, dir, color = '#ffd94f') {
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 2 + Math.random() * 5;
      this.list.push({
        kind: 'spark', x, y,
        vx: Math.cos(a) * sp + dir * 2, vy: Math.sin(a) * sp - 1.5,
        life: 14 + Math.random() * 8, max: 22, color, size: 2 + Math.random() * 3,
      });
    }
    this.list.push({ kind: 'ring', x, y, r: 6, life: 12, max: 12, color });
  }

  spawnDust(x, y) {
    for (let i = 0; i < 5; i++) {
      this.list.push({
        kind: 'dust', x: x + (Math.random() - 0.5) * 30, y: y - Math.random() * 4,
        vx: (Math.random() - 0.5) * 1.6, vy: -0.4 - Math.random() * 0.8,
        life: 18 + Math.random() * 10, max: 28, color: '#b8a894', size: 3 + Math.random() * 4,
      });
    }
  }

  spawnRing(x, y, color = '#4fd2ff') {
    this.list.push({ kind: 'ring', x, y, r: 8, life: 16, max: 16, color });
  }

  spawnNumber(x, y, text, color = '#ffffff') {
    this.list.push({ kind: 'text', x, y, vy: -1.4, life: 34, max: 34, text, color });
  }

  update() {
    for (const p of this.list) {
      p.life--;
      if (p.kind === 'spark') { p.x += p.vx; p.y += p.vy; p.vy += 0.25; }
      else if (p.kind === 'dust') { p.x += p.vx; p.y += p.vy; }
      else if (p.kind === 'ring') { p.r += 3.2; }
      else if (p.kind === 'text') { p.y += p.vy; }
    }
    this.list = this.list.filter((p) => p.life > 0);
  }

  draw(ctx) {
    for (const p of this.list) {
      const a = Math.max(0, p.life / p.max);
      if (p.kind === 'spark') {
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      } else if (p.kind === 'dust') {
        ctx.globalAlpha = a * 0.5;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'ring') {
        ctx.globalAlpha = a;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'text') {
        ctx.globalAlpha = Math.min(1, a * 1.5);
        ctx.fillStyle = p.color;
        ctx.font = 'bold 22px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(p.text, p.x, p.y);
      }
    }
    ctx.globalAlpha = 1;
  }
}
