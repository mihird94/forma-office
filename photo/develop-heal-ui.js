import { pickHealSource } from './develop-heal.js';
import { button, field, section, stagePoint, toolbar } from './develop-widgets.js';

export function installHealControls(container, access) {
  const group = section(container, 'Spot heal / Retouch');
  let radius = 0.02;
  let feather = 55;
  let manualSource;

  const tools = toolbar(group);
  const toggleBtn = button(tools, 'Heal spots', () => {
    const next = access.mode() === 'heal' ? '' : 'heal';
    access.setMode(next);
    access.status(next ? 'Click a blemish or spot to heal automatically. Option-click to set a manual source.' : '');
  });
  toggleBtn.setAttribute('aria-pressed', 'false');
  const undoBtn = button(tools, 'Undo last', () => {
    access.edit(recipe => {
      if (recipe.spots?.length) recipe.spots = recipe.spots.slice(0, -1);
    });
  });
  const clearBtn = button(tools, 'Clear spots', () => {
    access.edit(recipe => { delete recipe.spots; });
  });

  const radiusField = field(group, 'Brush radius (%)', { min: 0.5, max: 10, step: 0.25, defaultValue: 2 }, value => {
    radius = value / 100;
    access.repaint();
  });
  const featherField = field(group, 'Heal feather', { min: 0, max: 100, step: 1, defaultValue: 55 }, value => {
    feather = value;
  });

  const info = document.createElement('output');
  info.className = 'develop-diagnostics';
  group.append(info);

  access.stage.addEventListener('pointerdown', event => {
    if (access.mode() !== 'heal' || !access.available()) return;
    event.preventDefault();
    const [x, y] = stagePoint(event, access.stage);
    if (event.altKey) {
      manualSource = [x, y];
      access.status('Manual heal source set. Click a spot to heal from that point.');
      access.repaint();
      return;
    }
    const orig = access.original();
    let sx, sy;
    if (manualSource) {
      [sx, sy] = manualSource;
      manualSource = undefined;
    } else if (orig?.width && orig?.height) {
      const pixels = orig.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, orig.width, orig.height).data;
      [sx, sy] = pickHealSource(pixels, orig.width, orig.height, x, y, radius);
    } else {
      sx = Math.min(0.96, x + 0.05);
      sy = y;
    }
    access.edit(recipe => {
      const spots = recipe.spots ?? [];
      if (spots.length >= 120) {
        access.status('Spot limit reached (120 spots). Clear unused spots first.');
        return;
      }
      recipe.spots = [...spots, { x, y, sx, sy, radius, feather }];
    });
  });

  return {
    sync(recipe, available) {
      const active = access.mode() === 'heal';
      const spots = recipe.spots ?? [];
      toggleBtn.setAttribute('aria-pressed', String(active));
      toggleBtn.disabled = !available;
      undoBtn.disabled = !available || !spots.length;
      clearBtn.disabled = !available || !spots.length;
      radiusField.sync(radius * 100, !available);
      featherField.sync(feather, !available);
      info.textContent = spots.length
        ? `${spots.length} ${spots.length === 1 ? 'spot' : 'spots'} healed · Hold ⌥ and click for manual source.`
        : 'Click spots to heal blemishes cleanly; hold ⌥ + click for manual sample.';
    },
    overlay(ctx, width, height, recipe) {
      if (access.mode() !== 'heal') return;
      const minSide = Math.min(width, height);
      ctx.save();
      ctx.strokeStyle = 'rgba(213, 225, 255, 0.9)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      for (const spot of recipe?.spots ?? []) {
        ctx.beginPath();
        ctx.arc(spot.x * width, spot.y * height, Math.max(3, spot.radius * minSide), 0, Math.PI * 2);
        ctx.stroke();
      }
      if (manualSource) {
        ctx.setLineDash([]);
        ctx.strokeStyle = '#6ee7b7';
        ctx.beginPath();
        ctx.arc(manualSource[0] * width, manualSource[1] * height, Math.max(4, radius * minSide), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    },
  };
}
