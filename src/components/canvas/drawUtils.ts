import { ActiveShape } from './constants';

export const applyLineDash = (
  context: CanvasRenderingContext2D,
  style: 'solid' | 'dashed' | 'dotted',
  width: number
) => {
  if (style === 'dashed') {
    context.setLineDash([width * 3, width * 2]);
  } else if (style === 'dotted') {
    context.setLineDash([width, width * 1.5]);
  } else {
    context.setLineDash([]);
  }
};

export const drawArrowShape = (
  context: CanvasRenderingContext2D,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  type: 'single' | 'double' | 'dimension',
  width: number
) => {
  const headlen = 14 + width;
  const dx = toX - fromX;
  const dy = toY - fromY;
  const angle = Math.atan2(dy, dx);

  context.beginPath();
  context.moveTo(fromX, fromY);
  context.lineTo(toX, toY);
  context.stroke();

  context.beginPath();
  context.moveTo(toX, toY);
  context.lineTo(toX - headlen * Math.cos(angle - Math.PI / 6), toY - headlen * Math.sin(angle - Math.PI / 6));
  context.lineTo(toX - headlen * Math.cos(angle + Math.PI / 6), toY - headlen * Math.sin(angle + Math.PI / 6));
  context.closePath();
  context.fill();

  if (type === 'double' || type === 'dimension') {
    context.beginPath();
    context.moveTo(fromX, fromY);
    context.lineTo(fromX + headlen * Math.cos(angle - Math.PI / 6), fromY + headlen * Math.sin(angle - Math.PI / 6));
    context.lineTo(fromX + headlen * Math.cos(angle + Math.PI / 6), fromY + headlen * Math.sin(angle + Math.PI / 6));
    context.closePath();
    context.fill();
  }

  if (type === 'dimension') {
    const stopLen = 12 + width;
    const perpAngle = angle + Math.PI / 2;
    context.beginPath();
    context.moveTo(fromX + stopLen * Math.cos(perpAngle), fromY + stopLen * Math.sin(perpAngle));
    context.lineTo(fromX - stopLen * Math.cos(perpAngle), fromY - stopLen * Math.sin(perpAngle));
    context.moveTo(toX + stopLen * Math.cos(perpAngle), toY + stopLen * Math.sin(perpAngle));
    context.lineTo(toX - stopLen * Math.cos(perpAngle), toY - stopLen * Math.sin(perpAngle));
    context.stroke();
  }
};

export const drawCloudShape = (
  context: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number
) => {
  const minX = Math.min(x0, x1);
  const maxX = Math.max(x0, x1);
  const minY = Math.min(y0, y1);
  const maxY = Math.max(y0, y1);
  const w = maxX - minX;
  const h = maxY - minY;
  if (w < 15 || h < 15) return;

  const stepSize = 24;
  const stepsX = Math.max(1, Math.round(w / stepSize));
  const stepX = w / stepsX;
  const stepsY = Math.max(1, Math.round(h / stepSize));
  const stepY = h / stepsY;

  // 時計回りに完全一周する連続ポイントを生成
  const pts: { x: number; y: number }[] = [];

  // 1. 上辺 (左上 -> 右上)
  for (let i = 0; i < stepsX; i++) pts.push({ x: minX + i * stepX, y: minY });
  // 2. 右辺 (右上 -> 右下)
  for (let j = 0; j < stepsY; j++) pts.push({ x: maxX, y: minY + j * stepY });
  // 3. 下辺 (右下 -> 左下) ※ここをゼロからの減算に修正
  for (let i = 0; i < stepsX; i++) pts.push({ x: maxX - i * stepX, y: maxY });
  // 4. 左辺 (左下 -> 左上) ※ここをゼロからの減算に修正
  for (let j = 0; j < stepsY; j++) pts.push({ x: minX, y: maxY - j * stepY });

  context.beginPath();
  context.moveTo(pts[0].x, pts[0].y);

  for (let i = 0; i < pts.length; i++) {
    const p1 = pts[i];
    const p2 = pts[(i + 1) % pts.length];
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist === 0) continue;

    // 時計回りの進行方向に対して左側（外向き）の法線ベクトル
    const nx = dy / dist;
    const ny = -dx / dist;
    const mx = (p1.x + p2.x) / 2;
    const my = (p1.y + p2.y) / 2;

    // 外向きに自然に膨らむ丸み（モコモコ感）
    const bulge = dist * 0.55;
    context.quadraticCurveTo(mx + nx * bulge, my + ny * bulge, p2.x, p2.y);
  }
  context.closePath();
  context.stroke();
};

export const drawHatchingShape = (
  context: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  type: 'diagonal' | 'cross' | 'dots'
) => {
  const minX = Math.min(x0, x1);
  const maxX = Math.max(x0, x1);
  const minY = Math.min(y0, y1);
  const maxY = Math.max(y0, y1);
  const w = maxX - minX;
  const h = maxY - minY;
  if (w < 5 || h < 5) return;

  context.save();
  context.beginPath();
  context.rect(minX, minY, w, h);
  context.stroke();
  context.clip();

  context.beginPath();
  const spacing = 12;
  if (type === 'diagonal' || type === 'cross') {
    for (let x = minX - h; x < maxX + h; x += spacing) {
      context.moveTo(x, minY);
      context.lineTo(x + h, maxY);
    }
  }
  if (type === 'cross') {
    for (let x = minX - h; x < maxX + h; x += spacing) {
      context.moveTo(x + h, minY);
      context.lineTo(x, maxY);
    }
  }
  if (type === 'dots') {
    for (let x = minX + 6; x < maxX; x += spacing) {
      for (let y = minY + 6; y < maxY; y += spacing) {
        context.moveTo(x, y);
        context.arc(x, y, 1.5, 0, Math.PI * 2);
      }
    }
  }
  context.stroke();
  context.restore();
};

export const renderShape = (context: CanvasRenderingContext2D, shape: ActiveShape) => {
  context.save();
  context.lineWidth = shape.lineWidth;
  context.strokeStyle = shape.color;
  context.fillStyle = shape.color;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  applyLineDash(context, shape.lineStyle, shape.lineWidth);

  const { x0, y0, x1, y1 } = shape;

  switch (shape.type) {
    case 'line':
      context.beginPath();
      context.moveTo(x0, y0);
      context.lineTo(x1, y1);
      context.stroke();
      break;
    case 'arrow':
      drawArrowShape(context, x0, y0, x1, y1, shape.arrowStyle, shape.lineWidth);
      break;
    case 'rect':
      context.beginPath();
      context.rect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
      context.stroke();
      break;
    case 'circle':
      context.beginPath();
      const radius = Math.sqrt(Math.pow(x1 - x0, 2) + Math.pow(y1 - y0, 2));
      context.arc(x0, y0, radius, 0, 2 * Math.PI);
      context.stroke();
      break;
    case 'triangle':
      context.beginPath();
      context.moveTo(x0 + (x1 - x0) / 2, y0);
      context.lineTo(x1, y1);
      context.lineTo(x0, y1);
      context.closePath();
      context.stroke();
      break;
    case 'cross':
      context.beginPath();
      context.moveTo(x0, y0);
      context.lineTo(x1, y1);
      context.moveTo(x1, y0);
      context.lineTo(x0, y1);
      context.stroke();
      break;
    case 'cloud':
      drawCloudShape(context, x0, y0, x1, y1);
      break;
    case 'hatch':
      drawHatchingShape(context, x0, y0, x1, y1, shape.hatchType);
      break;
  }
  context.restore();
};