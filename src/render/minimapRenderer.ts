import { GameSimulation } from '../sim/simulation';

/**
 * Crisp Soul-Knight style Top-Right Pixel Dungeon Minimap!
 */
export class MinimapRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
  }

  render(sim: GameSimulation): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Dark translucent dungeon frame
    ctx.fillStyle = 'rgba(14, 11, 24, 0.85)';
    ctx.fillRect(0, 0, w, h);

    const rooms = sim.floor.rooms;
    const cellW = 24;
    const cellH = 19;
    const padX = (w - 5 * cellW) / 2;
    const padY = (h - 5 * cellH) / 2;

    // 1. Draw corridors between discovered rooms
    ctx.strokeStyle = '#6c5f94';
    ctx.lineWidth = 3;
    for (const r of rooms) {
      if (!r.discovered) continue;
      const rx = padX + r.gx * cellW + cellW / 2;
      const ry = padY + r.gy * cellH + cellH / 2;
      for (const nbId of r.neighbors) {
        const nb = rooms[nbId];
        if (!nb.discovered || nb.id < r.id) continue;
        const nx = padX + nb.gx * cellW + cellW / 2;
        const ny = padY + nb.gy * cellH + cellH / 2;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(nx, ny);
        ctx.stroke();
      }
    }

    // 2. Draw discovered room tiles with iconic color coding
    for (const r of rooms) {
      if (!r.discovered) continue;
      const x = padX + r.gx * cellW + 3;
      const y = padY + r.gy * cellH + 3;
      const rw = cellW - 6;
      const rh = cellH - 6;

      let fill = '#2e2742';
      if (r.type === 'start') fill = '#3e5478';
      else if (r.type === 'boss') fill = r.state === 'cleared' ? '#5c2638' : '#b82538';
      else if (r.type === 'treasure') fill = '#b88b26';
      else if (r.type === 'shrine') fill = '#6338a8';
      else if (r.state === 'cleared') fill = '#3f4969';
      else if (r.state === 'locked') fill = '#8f2d42';

      ctx.fillStyle = fill;
      ctx.fillRect(x, y, rw, rh);

      // Highlight current active room!
      const isCurrent = r.id === sim.activeRoomId;
      ctx.strokeStyle = isCurrent ? '#ffd452' : '#7b6da3';
      ctx.lineWidth = isCurrent ? 2 : 1;
      ctx.strokeRect(x, y, rw, rh);

      // Crisp room icon dot
      ctx.fillStyle = '#ffffff';
      if (r.type === 'boss') {
        ctx.fillStyle = '#ff99a8';
        ctx.fillRect(x + rw / 2 - 2, y + rh / 2 - 2, 4, 4);
      } else if (r.type === 'treasure') {
        ctx.fillStyle = '#fff199';
        ctx.fillRect(x + rw / 2 - 2, y + rh / 2 - 2, 4, 4);
      } else if (r.type === 'shrine') {
        ctx.fillStyle = '#7af7ff';
        ctx.fillRect(x + rw / 2 - 2, y + rh / 2 - 2, 4, 4);
      } else if (isCurrent) {
        ctx.fillStyle = '#4dff9b';
        ctx.fillRect(x + rw / 2 - 2, y + rh / 2 - 2, 4, 4);
      }
    }
  }
}
