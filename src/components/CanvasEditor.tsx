'use client';

import { useState, useRef, useEffect, useCallback } from 'react';

// 現場用ベクターイラスト（SVG）
const CUSTOM_ICONS: Record<string, { label: string; svg: string }> = {
  cone: {
    label: 'カラーコーン',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <ellipse cx="50" cy="88" rx="42" ry="9" fill="#1e293b"/>
      <polygon points="50,10 24,84 76,84" fill="#f97316"/>
      <polygon points="50,10 40,40 60,40" fill="#f97316"/>
      <polygon points="40,40 33,60 67,60 60,40" fill="#ffffff"/>
      <polygon points="30,70 26,82 74,82 70,70" fill="#ffffff"/>
    </svg>`,
  },
  abarrier: {
    label: 'Aバリ',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 80">
      <line x1="20" y1="75" x2="35" y2="20" stroke="#f59e0b" stroke-width="6" stroke-linecap="round"/>
      <line x1="80" y1="75" x2="65" y2="20" stroke="#f59e0b" stroke-width="6" stroke-linecap="round"/>
      <line x1="23" y1="58" x2="77" y2="58" stroke="#1e293b" stroke-width="3"/>
      <defs>
        <pattern id="stripes" width="16" height="16" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
          <line x1="0" y1="0" x2="0" y2="16" stroke="#1e293b" stroke-width="8" />
          <line x1="8" y1="0" x2="8" y2="16" stroke="#facc15" stroke-width="8" />
        </pattern>
      </defs>
      <rect x="10" y="22" width="80" height="18" rx="2" fill="url(#stripes)" stroke="#1e293b" stroke-width="1.5"/>
    </svg>`,
  },
  pipe: {
    label: '単管パイプ',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 40">
      <defs>
        <linearGradient id="pipeGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#94a3b8"/><stop offset="50%" stop-color="#f8fafc"/><stop offset="100%" stop-color="#64748b"/>
        </linearGradient>
      </defs>
      <rect x="5" y="14" width="90" height="12" rx="3" fill="url(#pipeGrad)" stroke="#334155" stroke-width="1.5"/>
      <rect x="25" y="9" width="14" height="22" rx="2" fill="#e2e8f0" stroke="#1e293b" stroke-width="1.5"/>
      <rect x="65" y="9" width="14" height="22" rx="2" fill="#e2e8f0" stroke="#1e293b" stroke-width="1.5"/>
    </svg>`,
  },
  signal: {
    label: '信号機',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 50 100">
      <rect x="8" y="8" width="34" height="84" rx="10" fill="#1e293b" stroke="#475569" stroke-width="2"/>
      <path d="M12 25 A 13 13 0 0 1 38 25" fill="none" stroke="#0f172a" stroke-width="3"/>
      <circle cx="25" cy="27" r="8" fill="#ef4444"/>
      <path d="M12 50 A 13 13 0 0 1 38 50" fill="none" stroke="#0f172a" stroke-width="3"/>
      <circle cx="25" cy="52" r="8" fill="#eab308"/>
      <path d="M12 75 A 13 13 0 0 1 38 75" fill="none" stroke="#0f172a" stroke-width="3"/>
      <circle cx="25" cy="77" r="8" fill="#10b981"/>
    </svg>`,
  },
  pin: {
    label: 'ピンマーク',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 90">
      <path d="M30 85 C 30 85, 6 45, 6 28 A 24 24 0 0 1 54 28 C 54 45, 30 85, 30 85 Z" fill="#ef4444" stroke="#991b1b" stroke-width="2"/>
      <circle cx="30" cy="28" r="9" fill="#ffffff"/>
    </svg>`,
  },
};

const EMOJI_CATEGORIES = [
  {
    name: '現場・保安',
    items: [
      { type: 'icon', id: 'cone', label: 'コーン' },
      { type: 'icon', id: 'abarrier', label: 'Aバリ' },
      { type: 'icon', id: 'pipe', label: '単管' },
      { type: 'icon', id: 'signal', label: '信号' },
      { type: 'icon', id: 'pin', label: 'ピン' },
      { type: 'emoji', val: '🛑' }, { type: 'emoji', val: '⛔' }, { type: 'emoji', val: '🚧' },
      { type: 'emoji', val: '⚠️' }, { type: 'emoji', val: '🚷' }, { type: 'emoji', val: '👷' },
      { type: 'emoji', val: '🔨' }, { type: 'emoji', val: '🧰' }, { type: 'emoji', val: '📏' },
      { type: 'emoji', val: '⚡' }, { type: 'emoji', val: '🧯' }, { type: 'emoji', val: '🚪' },
      { type: 'emoji', val: '🏢' }, { type: 'emoji', val: '🚻' }, { type: 'emoji', val: '🚗' },
      { type: 'emoji', val: '🚚' }, { type: 'emoji', val: '🏗️' },
    ],
  },
  {
    name: '指示・記号',
    items: [
      { type: 'emoji', val: '⭕' }, { type: 'emoji', val: '❌' }, { type: 'emoji', val: '❓' },
      { type: 'emoji', val: '❗' }, { type: 'emoji', val: '🆗' }, { type: 'emoji', val: '🎯' },
      { type: 'emoji', val: '🔍' }, { type: 'emoji', val: '💡' }, { type: 'emoji', val: '🔑' },
      { type: 'emoji', val: '📢' }, { type: 'emoji', val: '💬' }, { type: 'emoji', val: '➡️' },
      { type: 'emoji', val: '⬅️' }, { type: 'emoji', val: '⬆️' }, { type: 'emoji', val: '⬇️' },
      { type: 'emoji', val: '🔄' }, { type: 'emoji', val: '↔️' }, { type: 'emoji', val: '①' },
      { type: 'emoji', val: '②' }, { type: 'emoji', val: '③' },
    ],
  },
  {
    name: '感情・リアクション',
    items: [
      { type: 'emoji', val: '😀' }, { type: 'emoji', val: '😎' }, { type: 'emoji', val: '🤔' },
      { type: 'emoji', val: '👀' }, { type: 'emoji', val: '👍' }, { type: 'emoji', val: '👎' },
      { type: 'emoji', val: '👏' }, { type: 'emoji', val: '🫡' }, { type: 'emoji', val: '🏆' },
      { type: 'emoji', val: '🤝' }, { type: 'emoji', val: '🥺' }, { type: 'emoji', val: '🤯' },
      { type: 'emoji', val: '🔥' }, { type: 'emoji', val: '✨' }, { type: 'emoji', val: '🎉' },
      { type: 'emoji', val: '💯' }, { type: 'emoji', val: '🧍' }, { type: 'emoji', val: '🚶' },
    ],
  },
  {
    name: '自然・動物',
    items: [
      { type: 'emoji', val: '🐱' }, { type: 'emoji', val: '🦝' }, { type: 'emoji', val: '🦊' },
      { type: 'emoji', val: '🐶' }, { type: 'emoji', val: '🌳' }, { type: 'emoji', val: '🌿' },
      { type: 'emoji', val: '🏞️' }, { type: 'emoji', val: '🛣️' }, { type: 'emoji', val: '☀️' },
      { type: 'emoji', val: '☁️' }, { type: 'emoji', val: '☔' }, { type: 'emoji', val: '❄️' },
      { type: 'emoji', val: '💨' },
    ],
  },
];

interface ActiveShape {
  type: 'line' | 'arrow' | 'rect' | 'circle' | 'triangle' | 'cross' | 'cloud' | 'hatch' | 'stamp' | 'text';
  color: string;
  lineWidth: number;
  lineStyle: 'solid' | 'dashed' | 'dotted';
  arrowStyle: 'single' | 'double' | 'dimension';
  hatchType: 'diagonal' | 'cross' | 'dots';
  rotation: number; // 角度（-180° 〜 180°）
  stampData?: { type: 'emoji' | 'icon'; val: string; size: number };
  textData?: { text: string; fontSize: number };
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

interface Props {
  baseImage?: string | null;
  onSave: (dataUrl: string) => void;
  onCancel: () => void;
}

export default function CanvasEditor({ baseImage, onSave, onCancel }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ctx, setCtx] = useState<CanvasRenderingContext2D | null>(null);

  const [zoom, setZoom] = useState(1);
  const [mode, setMode] = useState<
    'pen' | 'line' | 'arrow' | 'rect' | 'circle' | 'triangle' | 'cross' | 'cloud' | 'hatch' | 'stamp' | 'text'
  >('pen');

  const [lineStyle, setLineStyle] = useState<'solid' | 'dashed' | 'dotted'>('solid');
  const [arrowStyle, setArrowStyle] = useState<'single' | 'double' | 'dimension'>('single');
  const [hatchType, setHatchType] = useState<'diagonal' | 'cross' | 'dots'>('diagonal');
  const [color, setColor] = useState('#ef4444');
  const [lineWidth, setLineWidth] = useState(3);

  const [selectedStamp, setSelectedStamp] = useState<{ type: 'emoji' | 'icon'; val: string }>({
    type: 'icon',
    val: 'cone',
  });
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [activeCategory, setActiveCategory] = useState(0);

  const [history, setHistory] = useState<ImageData[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [startPos, setStartPos] = useState({ x: 0, y: 0 });

  const [activeShape, setActiveShape] = useState<ActiveShape | null>(null);
  const [isDraggingShape, setIsDraggingShape] = useState(false);
  const [dragOffsetStart, setDragOffsetStart] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return;
    setCtx(context);

    canvas.width = 800;
    canvas.height = 600;
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);

    if (baseImage) {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(canvas.width / img.width, canvas.height / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        const dx = (canvas.width - w) / 2;
        const dy = (canvas.height - h) / 2;
        context.drawImage(img, dx, dy, w, h);
        saveHistoryState(context, canvas);
      };
      img.src = baseImage;
    } else {
      saveHistoryState(context, canvas);
    }
  }, [baseImage]);

  const saveHistoryState = (context: CanvasRenderingContext2D, canvas: HTMLCanvasElement) => {
    const imgData = context.getImageData(0, 0, canvas.width, canvas.height);
    setHistory((prev) => [...prev, imgData]);
  };

  const undo = () => {
    if (activeShape) {
      cancelActiveShape();
      return;
    }
    if (history.length <= 1) return;
    const newHistory = [...history];
    newHistory.pop();
    const prevData = newHistory[newHistory.length - 1];
    ctx?.putImageData(prevData, 0, 0);
    setHistory(newHistory);
  };

  const getCoords = (e: any) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: (clientX - rect.left) * (canvas.width / rect.width),
      y: (clientY - rect.top) * (canvas.height / rect.height),
    };
  };

  const applyLineDash = (context: CanvasRenderingContext2D, style: 'solid' | 'dashed' | 'dotted', width: number) => {
    if (style === 'dashed') {
      context.setLineDash([width * 3, width * 2]);
    } else if (style === 'dotted') {
      context.setLineDash([width, width * 1.5]);
    } else {
      context.setLineDash([]);
    }
  };

  // 矢印の描画
  const drawArrowShape = (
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

  // ☁️ 雲マーク
  const drawCloudShape = (context: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) => {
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

    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i < stepsX; i++) pts.push({ x: minX + i * stepX, y: minY });
    for (let i = 0; i < stepsY; i++) pts.push({ x: maxX, y: minY + i * stepY });
    for (let i = stepsX - 1; i >= 0; i--) pts.push({ x: maxX - i * stepX, y: maxY });
    for (let i = stepsY - 1; i >= 0; i--) pts.push({ x: minX, y: maxY - i * stepY });

    context.beginPath();
    context.moveTo(pts[0].x, pts[0].y);

    for (let i = 0; i < pts.length; i++) {
      const p1 = pts[i];
      const p2 = pts[(i + 1) % pts.length];
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist === 0) continue;

      const nx = dy / dist;
      const ny = -dx / dist;
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2;

      const bulge = dist * 0.65;
      context.quadraticCurveTo(mx + nx * bulge, my + ny * bulge, p2.x, p2.y);
    }
    context.closePath();
    context.stroke();
  };

  // ハッチング
  const drawHatchingShape = (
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

  // 単一図形の描画
  const renderShape = useCallback(
    (context: CanvasRenderingContext2D, shape: ActiveShape) => {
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
    },
    []
  );

  // マウス/タッチ開始
  const handlePointerDown = (e: any) => {
    if (activeShape) return;
    const { x, y } = getCoords(e);

    // 🔤 文字入力の仮配置
    if (mode === 'text') {
      setActiveShape({
        type: 'text',
        color,
        lineWidth,
        lineStyle: 'solid',
        arrowStyle: 'single',
        hatchType: 'diagonal',
        rotation: 0,
        textData: { text: 'メモ入力', fontSize: 32 },
        x0: x,
        y0: y,
        x1: x,
        y1: y,
      });
      return;
    }

    // 💮 スタンプの仮配置
    if (mode === 'stamp') {
      const size = selectedStamp.type === 'icon' ? 70 : 50;
      setActiveShape({
        type: 'stamp',
        color,
        lineWidth,
        lineStyle: 'solid',
        arrowStyle: 'single',
        hatchType: 'diagonal',
        rotation: 0,
        stampData: { type: selectedStamp.type, val: selectedStamp.val, size },
        x0: x,
        y0: y,
        x1: x,
        y1: y,
      });
      return;
    }

    setIsDrawing(true);
    setStartPos({ x, y });
    if (mode === 'pen') {
      if (!ctx) return;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineWidth = lineWidth;
      ctx.strokeStyle = color;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      applyLineDash(ctx, lineStyle, lineWidth);
    }
  };

  // ドラッグ中（描画中プレビュー）
  const handlePointerMove = (e: any) => {
    if (!isDrawing || !ctx || !canvasRef.current) return;
    e.preventDefault();
    const { x, y } = getCoords(e);

    if (mode === 'pen') {
      ctx.lineTo(x, y);
      ctx.stroke();
    } else {
      const last = history[history.length - 1];
      if (last) ctx.putImageData(last, 0, 0);

      const previewShape: ActiveShape = {
        type: mode,
        color,
        lineWidth,
        lineStyle,
        arrowStyle,
        hatchType,
        rotation: 0,
        x0: startPos.x,
        y0: startPos.y,
        x1: x,
        y1: y,
      };
      renderShape(ctx, previewShape);
    }
  };

  // 指を離した時（アプローチA：仮配置モードへ移行）
  const handlePointerUp = (e: any) => {
    if (!isDrawing || !ctx || !canvasRef.current) return;
    setIsDrawing(false);
    const { x, y } = getCoords(e);

    if (mode === 'pen') {
      ctx.closePath();
      saveHistoryState(ctx, canvasRef.current);
    } else {
      if (Math.abs(x - startPos.x) < 5 && Math.abs(y - startPos.y) < 5) {
        const last = history[history.length - 1];
        if (last) ctx.putImageData(last, 0, 0);
        return;
      }

      const newShape: ActiveShape = {
        type: mode,
        color,
        lineWidth,
        lineStyle,
        arrowStyle,
        hatchType,
        rotation: 0,
        x0: startPos.x,
        y0: startPos.y,
        x1: x,
        y1: y,
      };

      setActiveShape(newShape);
      const last = history[history.length - 1];
      if (last) ctx.putImageData(last, 0, 0);
      renderShape(ctx, newShape);
    }
  };

  // 仮配置図形のドラッグ移動
  const handleActiveShapeDragStart = (e: any) => {
    e.stopPropagation();
    setIsDraggingShape(true);
    const { x, y } = getCoords(e);
    setDragOffsetStart({ x, y });
  };

  const handleActiveShapeDragMove = (e: any) => {
    if (!isDraggingShape || !activeShape || !ctx) return;
    e.preventDefault();
    const { x, y } = getCoords(e);
    const dx = x - dragOffsetStart.x;
    const dy = y - dragOffsetStart.y;

    const updatedShape: ActiveShape = {
      ...activeShape,
      x0: activeShape.x0 + dx,
      y0: activeShape.y0 + dy,
      x1: activeShape.x1 + dx,
      y1: activeShape.y1 + dy,
    };

    setActiveShape(updatedShape);
    setDragOffsetStart({ x, y });

    if (updatedShape.type !== 'stamp' && updatedShape.type !== 'text') {
      const last = history[history.length - 1];
      if (last) ctx.putImageData(last, 0, 0);
      renderShape(ctx, updatedShape);
    }
  };

  const handleActiveShapeDragEnd = () => {
    setIsDraggingShape(false);
  };

  // 確定してキャンバスに焼き付ける（回転を適用）
  const commitActiveShape = () => {
    if (!activeShape || !ctx || !canvasRef.current) return;

    // 🔤 文字の確定描画（白フチ取り付き＋回転）
    if (activeShape.type === 'text' && activeShape.textData) {
      const { text, fontSize } = activeShape.textData;
      ctx.save();
      ctx.translate(activeShape.x0, activeShape.y0);
      ctx.rotate((activeShape.rotation * Math.PI) / 180);

      ctx.font = `bold ${fontSize}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // 反対色のフチ取り（白文字なら黒フチ、その他は白フチ）
      const outlineColor = activeShape.color.toLowerCase() === '#ffffff' ? '#000000' : '#ffffff';
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = Math.max(3, fontSize / 7);
      ctx.lineJoin = 'round';
      ctx.miterLimit = 2;
      ctx.strokeText(text, 0, 0);

      // 文字本体
      ctx.fillStyle = activeShape.color;
      ctx.fillText(text, 0, 0);
      ctx.restore();

      saveHistoryState(ctx, canvasRef.current);
      setActiveShape(null);
      return;
    }

    // 💮 スタンプの確定描画（回転付き）
    if (activeShape.type === 'stamp' && activeShape.stampData) {
      const stamp = activeShape.stampData;
      if (stamp.type === 'emoji') {
        ctx.save();
        ctx.translate(activeShape.x0, activeShape.y0);
        ctx.rotate((activeShape.rotation * Math.PI) / 180);

        ctx.font = `${stamp.size}px Arial`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(stamp.val, 0, 0);
        ctx.restore();

        saveHistoryState(ctx, canvasRef.current);
        setActiveShape(null);
      } else {
        const iconDef = CUSTOM_ICONS[stamp.val];
        if (!iconDef) return;
        const svgBlob = new Blob([iconDef.svg], { type: 'image/svg+xml;charset=utf-8' });
        const URL = window.URL || window.webkitURL || window;
        const blobURL = URL.createObjectURL(svgBlob);
        const img = new Image();
        img.onload = () => {
          ctx.save();
          ctx.translate(activeShape.x0, activeShape.y0);
          ctx.rotate((activeShape.rotation * Math.PI) / 180);
          const half = stamp.size / 2;
          ctx.drawImage(img, -half, -half, stamp.size, stamp.size);
          ctx.restore();

          URL.revokeObjectURL(blobURL);
          saveHistoryState(ctx, canvasRef.current!);
          setActiveShape(null);
        };
        img.src = blobURL;
      }
      return;
    }

    // 通常図形
    const last = history[history.length - 1];
    if (last) ctx.putImageData(last, 0, 0);
    renderShape(ctx, activeShape);
    saveHistoryState(ctx, canvasRef.current);
    setActiveShape(null);
  };

  const cancelActiveShape = () => {
    if (!ctx) return;
    const last = history[history.length - 1];
    if (last) ctx.putImageData(last, 0, 0);
    setActiveShape(null);
  };

  const handleSave = () => {
    if (activeShape) commitActiveShape();
    if (canvasRef.current) onSave(canvasRef.current.toDataURL('image/png'));
  };

  // バウンディングボックスの計算
  const getBounds = () => {
    if (!activeShape) return null;
    if (activeShape.type === 'stamp' && activeShape.stampData) {
      const s = activeShape.stampData.size;
      return {
        left: activeShape.x0 - s / 2,
        top: activeShape.y0 - s / 2,
        width: s,
        height: s,
      };
    }
    const minX = Math.min(activeShape.x0, activeShape.x1);
    const minY = Math.min(activeShape.y0, activeShape.y1);
    const maxX = Math.max(activeShape.x0, activeShape.x1);
    const maxY = Math.max(activeShape.y0, activeShape.y1);
    const pad = Math.max(12, activeShape.lineWidth * 2);
    return {
      left: minX - pad,
      top: minY - pad,
      width: Math.max(24, maxX - minX + pad * 2),
      height: Math.max(24, maxY - minY + pad * 2),
    };
  };

  const bounds = getBounds();

  return (
    <div className="fixed inset-0 z-50 bg-gray-950 text-white flex flex-col font-sans select-none">
      {/* ツールバー最上部 */}
      <div className="p-2.5 bg-gray-900 border-b border-gray-800 flex flex-wrap items-center gap-2.5 shadow-md">
        <button onClick={onCancel} className="px-3 py-1 bg-gray-800 rounded text-xs hover:bg-gray-700">✕ 閉じる</button>
        <button onClick={undo} disabled={history.length <= 1 && !activeShape} className="px-3 py-1 bg-gray-800 rounded text-xs hover:bg-gray-700 disabled:opacity-40">
          ↩️ 戻す
        </button>

        <div className="flex items-center gap-2 text-xs bg-gray-800 px-2 py-1 rounded">
          <span>🔍 ズーム:</span>
          <input type="range" min="0.5" max="2.5" step="0.1" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-20" />
          <span className="w-7 text-right">{Math.round(zoom * 100)}%</span>
        </div>

        <div className="flex-grow"></div>
        <button onClick={handleSave} className="px-4 py-1.5 bg-blue-600 text-white font-bold text-xs rounded-lg shadow hover:bg-blue-500">
          ✅ 画像を確定
        </button>
      </div>

      {/* 描画ツール選択バー */}
      <div className="p-2 bg-gray-900 flex flex-wrap items-center gap-2 border-b border-gray-800 text-xs">
        <select
          value={mode}
          onChange={(e: any) => {
            if (activeShape) commitActiveShape();
            setMode(e.target.value);
            if (e.target.value === 'stamp') setShowEmojiPicker(true);
          }}
          className="bg-gray-800 text-xs px-2 py-1.5 rounded outline-none border border-gray-700"
        >
          <option value="pen">✏️ ペン</option>
          <option value="text">🔤 文字入力</option>
          <option value="line">📏 直線</option>
          <option value="arrow">↗️ 矢印</option>
          <option value="rect">🔲 四角形</option>
          <option value="circle">⭕ 丸</option>
          <option value="triangle">🔺 三角形</option>
          <option value="cross">❌ バツ</option>
          <option value="cloud">☁️ 雲マーク</option>
          <option value="hatch">🏁 ハッチング</option>
          <option value="stamp">💮 スタンプ・イラスト</option>
        </select>

        {mode !== 'stamp' && mode !== 'hatch' && mode !== 'text' && (
          <select
            value={lineStyle}
            onChange={(e: any) => setLineStyle(e.target.value)}
            className="bg-gray-800 text-xs px-2 py-1.5 rounded outline-none border border-gray-700"
          >
            <option value="solid">実線 ――</option>
            <option value="dashed">破線 ╌╌</option>
            <option value="dotted">点線 ┈┈</option>
          </select>
        )}

        {mode === 'arrow' && (
          <select
            value={arrowStyle}
            onChange={(e: any) => setArrowStyle(e.target.value)}
            className="bg-gray-800 text-xs px-2 py-1.5 rounded outline-none border border-gray-700"
          >
            <option value="single">片矢印 ➡️</option>
            <option value="double">両矢印 ↔️</option>
            <option value="dimension">寸法線 |⟷|</option>
          </select>
        )}

        {mode === 'hatch' && (
          <select
            value={hatchType}
            onChange={(e: any) => setHatchType(e.target.value)}
            className="bg-gray-800 text-xs px-2 py-1.5 rounded outline-none border border-gray-700"
          >
            <option value="diagonal">斜線（45°）</option>
            <option value="cross">クロス（格子）</option>
            <option value="dots">ドット（点）</option>
          </select>
        )}

        {mode === 'stamp' && (
          <button
            type="button"
            onClick={() => setShowEmojiPicker(!showEmojiPicker)}
            className="px-2.5 py-1.5 bg-blue-600/80 rounded border border-blue-400 flex items-center gap-1.5 text-xs font-medium"
          >
            <span>選択中:</span>
            {selectedStamp.type === 'icon' ? (
              <span className="w-4 h-4 inline-block" dangerouslySetInnerHTML={{ __html: CUSTOM_ICONS[selectedStamp.val]?.svg || '' }} />
            ) : (
              <span>{selectedStamp.val}</span>
            )}
            <span>▼</span>
          </button>
        )}

        {mode !== 'stamp' && mode !== 'text' && (
          <div className="flex items-center gap-1.5 bg-gray-800 px-2 py-1 rounded">
            <span>太さ:</span>
            <input type="range" min="1" max="18" value={lineWidth} onChange={(e) => setLineWidth(Number(e.target.value))} className="w-16" />
          </div>
        )}

        <div className="flex gap-1.5 ml-auto">
          {['#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#000000', '#ffffff'].map((c) => (
            <button
              key={c}
              onClick={() => {
                setColor(c);
                if (activeShape) setActiveShape({ ...activeShape, color: c });
              }}
              className={`w-5 h-5 rounded-full border ${color === c ? 'border-white scale-110' : 'border-transparent'}`}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
      </div>

      {/* Discord風 絵文字・イラストパレット */}
      {showEmojiPicker && (
        <div className="absolute top-28 left-4 z-40 bg-gray-900 border border-gray-700 rounded-xl shadow-2xl p-3 w-80 max-w-[90vw] animate-in fade-in">
          <div className="flex items-center justify-between border-b border-gray-800 pb-2 mb-2">
            <span className="text-xs font-bold text-gray-300">スタンプを選択</span>
            <button onClick={() => setShowEmojiPicker(false)} className="text-gray-400 hover:text-white text-xs">✕</button>
          </div>
          <div className="flex gap-1 border-b border-gray-800 pb-1.5 mb-2 overflow-x-auto text-[11px]">
            {EMOJI_CATEGORIES.map((cat, idx) => (
              <button
                key={cat.name}
                onClick={() => setActiveCategory(idx)}
                className={`px-2 py-1 rounded whitespace-nowrap ${
                  activeCategory === idx ? 'bg-blue-600 text-white font-bold' : 'text-gray-400 hover:bg-gray-800'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-5 gap-2 max-h-56 overflow-y-auto p-1">
            {EMOJI_CATEGORIES[activeCategory].items.map((item, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  if (item.type === 'icon') {
                    setSelectedStamp({ type: 'icon', val: item.id! });
                  } else {
                    setSelectedStamp({ type: 'emoji', val: item.val! });
                  }
                  setShowEmojiPicker(false);
                  setMode('stamp');
                }}
                className="h-10 flex flex-col items-center justify-center p-1 rounded hover:bg-gray-800 transition border border-transparent hover:border-gray-700"
                title={item.type === 'icon' ? item.label : item.val}
              >
                {item.type === 'icon' ? (
                  <span className="w-6 h-6 inline-block" dangerouslySetInnerHTML={{ __html: CUSTOM_ICONS[item.id!]?.svg || '' }} />
                ) : (
                  <span className="text-xl">{item.val}</span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 🌟 仮配置操作バー（文字入力・サイズ・回転スライダー完備） */}
      {activeShape && (
        <div className="absolute top-24 left-1/2 -translate-x-1/2 bg-gray-900/95 border border-blue-500/80 text-white px-4 py-2 rounded-xl shadow-2xl flex flex-wrap items-center gap-3 z-30 animate-in fade-in max-w-[95vw]">
          {/* 文字入力の場合のインプット欄 */}
          {activeShape.type === 'text' && activeShape.textData && (
            <input
              type="text"
              value={activeShape.textData.text}
              placeholder="文字を入力..."
              onChange={(e) =>
                setActiveShape({
                  ...activeShape,
                  textData: { ...activeShape.textData!, text: e.target.value },
                })
              }
              className="bg-gray-800 border border-gray-600 rounded px-2 py-1 text-xs text-white outline-none focus:border-blue-400 w-32 sm:w-44"
            />
          )}

          {/* サイズスライダー（文字 or スタンプ） */}
          {activeShape.type === 'text' && activeShape.textData && (
            <div className="flex items-center gap-1.5 text-xs text-gray-300">
              <span>サイズ:</span>
              <input
                type="range"
                min="16"
                max="96"
                value={activeShape.textData.fontSize}
                onChange={(e) =>
                  setActiveShape({
                    ...activeShape,
                    textData: { ...activeShape.textData!, fontSize: Number(e.target.value) },
                  })
                }
                className="w-16"
              />
            </div>
          )}

          {activeShape.type === 'stamp' && activeShape.stampData && (
            <div className="flex items-center gap-1.5 text-xs text-gray-300">
              <span>サイズ:</span>
              <input
                type="range"
                min="20"
                max="180"
                value={activeShape.stampData.size}
                onChange={(e) =>
                  setActiveShape({
                    ...activeShape,
                    stampData: { ...activeShape.stampData!, size: Number(e.target.value) },
                  })
                }
                className="w-16"
              />
            </div>
          )}

          {/* 🔄 角度スライダー（文字またはスタンプ） */}
          {(activeShape.type === 'text' || activeShape.type === 'stamp') && (
            <div className="flex items-center gap-1.5 text-xs text-gray-300 border-l border-gray-700 pl-2">
              <span>🔄 角度:</span>
              <input
                type="range"
                min="-180"
                max="180"
                step="5"
                value={activeShape.rotation}
                onChange={(e) =>
                  setActiveShape({
                    ...activeShape,
                    rotation: Number(e.target.value),
                  })
                }
                className="w-20"
              />
              <span className="w-8 text-[11px] text-right font-mono">{activeShape.rotation}°</span>
              {activeShape.rotation !== 0 && (
                <button
                  type="button"
                  onClick={() => setActiveShape({ ...activeShape, rotation: 0 })}
                  className="text-[10px] bg-gray-800 hover:bg-gray-700 px-1.5 py-0.5 rounded text-gray-400 hover:text-white"
                  title="角度リセット"
                >
                  0°
                </button>
              )}
            </div>
          )}

          <div className="flex items-center gap-1.5 ml-auto">
            <button onClick={commitActiveShape} className="px-3 py-1 bg-blue-600 text-white font-bold text-xs rounded shadow hover:bg-blue-500 transition">
              ✅ 確定
            </button>
            <button onClick={cancelActiveShape} className="px-2 py-1 bg-rose-600 text-xs rounded hover:bg-rose-700 transition">
              取消
            </button>
          </div>
        </div>
      )}

      {/* メイン描画キャンバスエリア */}
      <div className="flex-grow overflow-auto bg-gray-950 flex items-center justify-center relative touch-none">
        <div
          style={{
            position: 'relative',
            transform: `scale(${zoom})`,
            transformOrigin: 'center center',
            boxShadow: '0 0 30px rgba(0,0,0,0.8)',
          }}
        >
          <canvas
            ref={canvasRef}
            className={`bg-white touch-none ${
              (mode === 'stamp' || mode === 'text') && !activeShape ? 'cursor-crosshair' : 'cursor-default'
            }`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
          />

          {/* 🔤 仮配置中のテキスト（回転スライダー連動） */}
          {activeShape && activeShape.type === 'text' && activeShape.textData && (
            <div
              className="absolute cursor-move select-none flex items-center justify-center p-1.5 border-2 border-dashed border-blue-400 bg-blue-500/10 rounded shadow-sm"
              style={{
                left: activeShape.x0,
                top: activeShape.y0,
                transform: `translate(-50%, -50%) rotate(${activeShape.rotation}deg)`,
                touchAction: 'none',
              }}
              onPointerDown={handleActiveShapeDragStart}
              onPointerMove={handleActiveShapeDragMove}
              onPointerUp={handleActiveShapeDragEnd}
            >
              <span
                style={{
                  fontSize: `${activeShape.textData.fontSize}px`,
                  fontWeight: 'bold',
                  color: activeShape.color,
                  WebkitTextStroke: `${Math.max(2, activeShape.textData.fontSize / 7)}px ${
                    activeShape.color.toLowerCase() === '#ffffff' ? '#000000' : '#ffffff'
                  }`,
                  paintOrder: 'stroke fill',
                  whiteSpace: 'nowrap',
                  lineHeight: 1,
                }}
              >
                {activeShape.textData.text || '文字入力'}
              </span>
            </div>
          )}

          {/* 💮 仮配置中のスタンプ（回転スライダー連動） */}
          {activeShape && activeShape.type === 'stamp' && activeShape.stampData && (
            <div
              className="absolute cursor-move select-none flex items-center justify-center border-2 border-dashed border-blue-400 bg-blue-500/10 rounded-sm"
              style={{
                left: activeShape.x0,
                top: activeShape.y0,
                width: activeShape.stampData.size,
                height: activeShape.stampData.size,
                transform: `translate(-50%, -50%) rotate(${activeShape.rotation}deg)`,
                touchAction: 'none',
              }}
              onPointerDown={handleActiveShapeDragStart}
              onPointerMove={handleActiveShapeDragMove}
              onPointerUp={handleActiveShapeDragEnd}
            >
              {activeShape.stampData.type === 'icon' ? (
                <div
                  className="w-full h-full drop-shadow-md pointer-events-none"
                  dangerouslySetInnerHTML={{ __html: CUSTOM_ICONS[activeShape.stampData.val]?.svg || '' }}
                />
              ) : (
                <div
                  className="text-center drop-shadow-md select-none pointer-events-none"
                  style={{ fontSize: `${activeShape.stampData.size * 0.8}px` }}
                >
                  {activeShape.stampData.val}
                </div>
              )}
            </div>
          )}

          {/* 通常図形（雲マーク・四角形等）の仮配置オーバーレイ */}
          {activeShape && activeShape.type !== 'stamp' && activeShape.type !== 'text' && bounds && (
            <div
              className="absolute cursor-move border-2 border-dashed border-blue-500 bg-blue-500/10 rounded-sm"
              style={{
                left: bounds.left,
                top: bounds.top,
                width: bounds.width,
                height: bounds.height,
                touchAction: 'none',
              }}
              onPointerDown={handleActiveShapeDragStart}
              onPointerMove={handleActiveShapeDragMove}
              onPointerUp={handleActiveShapeDragEnd}
            />
          )}
        </div>
      </div>
    </div>
  );
}