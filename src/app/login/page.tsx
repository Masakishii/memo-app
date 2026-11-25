'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';

interface Note {
  id: string;
  content: string;
  image_url: string | null;
  csv_data?: string | null;
  created_at: string;
}

interface SharedMediaItem {
  media_id: string;
  media_type: string;
  storage_url: string;
  taken_at?: string;
}

interface SavedSpaceEntry {
  siteKey: string;
  siteName: string;
  isPrivate?: boolean;
}

interface AppBrowserSettings {
  syncUrl: string;
  siteKey: string;
  siteName: string;
  discordWebhookUrl: string;
  todoistToken: string;
  geminiApiKey: string;
  savedSpaces: SavedSpaceEntry[];
}

interface TodoistTask {
  id: string;
  content: string;
  created_at?: string;
  due?: {
    date: string;
  };
}

interface ClientAnalysisResult {
  mode: 'expense' | 'construction' | 'schedule' | 'general';
  category: string;
  tags: string[];
  purpose: string;
  summary: string;
  todos: string[];
  expense?: { date: string; store: string; amount: number; tax: number };
  construction?: { equipment: string[]; safety_check: string; next_step: string };
  schedule?: { title: string; start: string; end: string };
}

const STORAGE_KEY_SETTINGS = 'logmemo_browser_settings_v2';
const STORAGE_KEY_LOCAL_NOTES = 'logmemo_local_notes_cache_v1';
const DEFAULT_SYNC_URL = '';
const DEFAULT_PRIVATE_KEY = 'private_main_2026';

function parseTableData(text: string): string[][] | null {
  if (!text) return null;
  const lines = text.trim().split('\n').filter((l) => l.trim().length > 0);
  if (lines.length < 2) return null;
  const rows = lines.map((line) => line.split(/,|\t/).map((cell) => cell.trim()));
  const colCount = rows[0].length;
  if (colCount >= 2 && rows.every((r) => r.length === colCount)) return rows;
  return null;
}

// ブラウザ直接実行用 Gemini 解析 ＆ Discord AI Embed 送信フォールバック
async function runClientSideAiAndDiscord(params: {
  content: string;
  base64Image: string | null;
  csvData: string | null;
  geminiApiKey: string;
  discordWebhookUrl: string;
  todoistToken: string;
}): Promise<{ ok: boolean; error?: string }> {
  const apiKey = params.geminiApiKey.trim();
  const webhookUrl = params.discordWebhookUrl.trim();
  const tdToken = params.todoistToken.trim();
  if (!apiKey) return { ok: false, error: 'Gemini APIキー未設定' };

  try {
    const parts: Array<Record<string, unknown>> = [];
    if (params.base64Image && params.base64Image.startsWith('data:')) {
      const match = params.base64Image.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
      if (match) {
        parts.push({ inline_data: { mime_type: match[1], data: match[2] } });
      }
    }

    const currentDate = new Date().toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' });
    const aiText = params.csvData
      ? `${params.content}\n\n【以下のCSV表データを読み取って集計・要約してください】\n${params.csvData}`
      : params.content;

    const promptText = `
あなたは建設現場・オフィス・日常の業務をサポートする優秀なAIアシスタントです。
入力されたテキストや画像を解析し、内容から最も適切な「モード（mode）」を自動判定して、以下のJSONフォーマットで出力してください。
現在の日時は「${currentDate}」です。「明日」「来週」「明後日」といった相対的な表現は必ず現在日時を基準にして正確な日付に計算してください。

【解析・抽出ルール】
1. mode: expense(領収書/金額), construction(現場/図面/資材), schedule(予定/日時), general(一般)
2. purpose: このメモの「趣旨・一番伝えたいこと」を1〜2文で簡潔に記載
3. tags: 後日検索用のキーワードタグを3〜6個抽出（記号なし単語のみ）
4. todos: やるべきこと・確認事項を具体的に箇条書きで抽出（なければ空配列）
5. schedule: 日時や予定があればタイトルと開始(start)・終了(end)を "YYYYMMDDTHHMMSS" 形式で抽出

【JSON出力フォーマット（これ以外のテキストは出力しないこと）】
{
  "mode": "construction",
  "category": "作業工程",
  "tags": ["解体工事", "要確認"],
  "purpose": "メモの趣旨",
  "summary": "内容の全体要約",
  "todos": ["タスク1"],
  "expense": { "date": "", "store": "", "amount": 0, "tax": 0 },
  "construction": { "equipment": [], "safety_check": "", "next_step": "" },
  "schedule": { "title": "予定タイトル", "start": "20261126T090000", "end": "20261126T100000" }
}`;

    parts.push({ text: aiText.trim() ? `メモ内容:\n${aiText}\n\n${promptText}` : promptText });

    const isOAuth = apiKey.startsWith('AQ.');
    const endpoint = isOAuth
      ? 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent'
      : `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (isOAuth) headers['Authorization'] = `Bearer ${apiKey}`;

    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: { responseMimeType: 'application/json' },
      }),
    });

    if (!res.ok) {
      const errTxt = await res.text();
      if (isOAuth) {
        return {
          ok: false,
          error: 'Geminiキー形式エラー: Google AI Studio の「AIzaSy...」で始まるAPIキーを設定してください',
        };
      }
      return { ok: false, error: `Gemini APIエラー (${res.status}): ${errTxt.slice(0, 90)}` };
    }

    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const cleanJson = rawText.replace(/```json\n?|```/g, '').trim();
    const analysis = JSON.parse(cleanJson) as ClientAnalysisResult;

    // Todoist 自動登録
    let isTodoistAdded = false;
    if (analysis.todos && analysis.todos.length > 0 && tdToken) {
      let okCnt = 0;
      for (const task of analysis.todos) {
        try {
          const tdRes = await fetch('https://api.todoist.com/api/v1/tasks', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${tdToken}`,
            },
            body: JSON.stringify({ content: task }),
          });
          if (tdRes.ok) okCnt++;
        } catch {
          // ignore
        }
      }
      isTodoistAdded = okCnt > 0;
    }

    // Discord AI解析結果 Embed 送信
    if (webhookUrl) {
      const fields = [{ name: '🏷️ 分類', value: analysis.category || '未分類', inline: true }];
      if (analysis.tags?.length > 0) {
        fields.push({
          name: '🔖 関連タグ',
          value: analysis.tags.map((t) => `\`#${t}\``).join(' '),
          inline: true,
        });
      }
      if (analysis.schedule?.start && analysis.schedule?.end) {
        const calUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(
          analysis.schedule.title
        )}&dates=${analysis.schedule.start}/${analysis.schedule.end}`;
        fields.push({
          name: '📅 予定抽出',
          value: `**${analysis.schedule.title}**\n[👉 カレンダーに登録](${calUrl})`,
          inline: false,
        });
      }
      if (analysis.purpose) {
        fields.push({ name: '🎯 メモの趣旨', value: analysis.purpose, inline: false });
      }
      if (analysis.todos?.length > 0) {
        fields.push({
          name: `📋 ToDo / 確認事項 ${isTodoistAdded ? '✅ Todoist自動登録済' : '⚠️ Todoist未登録'}`,
          value: analysis.todos.map((t) => `・[ ] ${t}`).join('\n'),
          inline: false,
        });
      }
      if (analysis.summary) {
        fields.push({
          name: '📝 要約 / 文字起こし',
          value: analysis.summary.length > 400 ? `${analysis.summary.slice(0, 400)}...` : analysis.summary,
          inline: false,
        });
      }
      if (analysis.mode === 'expense' && analysis.expense) {
        fields.push({
          name: '💰 経費情報',
          value: `${analysis.expense.store} / ¥${Number(analysis.expense.amount || 0).toLocaleString()} (税 ¥${Number(
            analysis.expense.tax || 0
          ).toLocaleString()})`,
          inline: false,
        });
      }
      if (analysis.mode === 'construction' && analysis.construction) {
        if (analysis.construction.equipment?.length > 0) {
          fields.push({ name: '🔧 機材', value: analysis.construction.equipment.join(', '), inline: true });
        }
        if (analysis.construction.safety_check) {
          fields.push({ name: '⚠️ 安全確認', value: analysis.construction.safety_check, inline: true });
        }
      }

      const searchTags = `#LogMemo #${analysis.mode} #${(analysis.category || '未分類').replace(/[\s#]+/g, '_')} ${(
        analysis.tags || []
      )
        .map((t) => `#${t.replace(/[\s#]+/g, '_')}`)
        .join(' ')}`.trim();
      const colorMap: Record<string, number> = {
        expense: 0xf59e0b,
        construction: 0xef4444,
        schedule: 0x3b82f6,
        general: 0x10b981,
      };

      await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: `🔍 **検索用タグ**: ${searchTags}`,
          embeds: [
            {
              title: `🤖 AI 解析結果 [${analysis.mode.toUpperCase()}]`,
              color: colorMap[analysis.mode] || 0x10b981,
              fields,
              timestamp: new Date().toISOString(),
            },
          ],
        }),
      });
    }

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: `AI解析エラー: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

// ---------------------------------------------------------------------------
// 内蔵 簡易キャンバスエディタコンポーネント（文字・ハッチング・雲マーク対応）
// ---------------------------------------------------------------------------
type DrawToolMode =
  | 'pen'
  | 'text'
  | 'line'
  | 'arrow'
  | 'rect'
  | 'circle'
  | 'triangle'
  | 'cross'
  | 'cloud'
  | 'hatch'
  | 'stamp';

interface PendingShape {
  type: Exclude<DrawToolMode, 'pen'>;
  color: string;
  lineWidth: number;
  lineStyle: 'solid' | 'dashed' | 'dotted';
  hatchType: 'diagonal' | 'cross' | 'dots';
  rotation: number;
  text: string;
  fontSize: number;
  emoji: string;
  emojiSize: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function applyCanvasLineDash(
  context: CanvasRenderingContext2D,
  style: 'solid' | 'dashed' | 'dotted',
  width: number
) {
  if (style === 'dashed') {
    context.setLineDash([width * 3, width * 2]);
  } else if (style === 'dotted') {
    context.setLineDash([width, width * 1.5]);
  } else {
    context.setLineDash([]);
  }
}

function drawCloudOutline(
  context: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number
) {
  const minX = Math.min(x0, x1);
  const maxX = Math.max(x0, x1);
  const minY = Math.min(y0, y1);
  const maxY = Math.max(y0, y1);
  const w = maxX - minX;
  const h = maxY - minY;
  if (w < 12 || h < 12) return;

  const stepSize = 24;
  const stepsX = Math.max(1, Math.round(w / stepSize));
  const stepX = w / stepsX;
  const stepsY = Math.max(1, Math.round(h / stepSize));
  const stepY = h / stepsY;

  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i < stepsX; i++) pts.push({ x: minX + i * stepX, y: minY });
  for (let j = 0; j < stepsY; j++) pts.push({ x: maxX, y: minY + j * stepY });
  for (let i = 0; i < stepsX; i++) pts.push({ x: maxX - i * stepX, y: maxY });
  for (let j = 0; j < stepsY; j++) pts.push({ x: minX, y: maxY - j * stepY });

  context.beginPath();
  context.moveTo(pts[0].x, pts[0].y);
  for (let i = 0; i < pts.length; i++) {
    const p1 = pts[i];
    const p2 = pts[(i + 1) % pts.length];
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const dist = Math.hypot(dx, dy);
    if (dist === 0) continue;
    const nx = dy / dist;
    const ny = -dx / dist;
    const mx = (p1.x + p2.x) / 2;
    const my = (p1.y + p2.y) / 2;
    const bulge = dist * 0.55;
    context.quadraticCurveTo(mx + nx * bulge, my + ny * bulge, p2.x, p2.y);
  }
  context.closePath();
  context.stroke();
}

function drawHatchBox(
  context: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  hatchType: 'diagonal' | 'cross' | 'dots'
) {
  const minX = Math.min(x0, x1);
  const maxX = Math.max(x0, x1);
  const minY = Math.min(y0, y1);
  const maxY = Math.max(y0, y1);
  const w = maxX - minX;
  const h = maxY - minY;
  if (w < 6 || h < 6) return;

  context.save();
  context.setLineDash([]);
  context.beginPath();
  context.rect(minX, minY, w, h);
  context.stroke();
  context.clip();

  context.beginPath();
  const spacing = 12;
  if (hatchType === 'diagonal' || hatchType === 'cross') {
    for (let x = minX - h; x < maxX + h; x += spacing) {
      context.moveTo(x, minY);
      context.lineTo(x + h, maxY);
    }
  }
  if (hatchType === 'cross') {
    for (let x = minX - h; x < maxX + h; x += spacing) {
      context.moveTo(x + h, minY);
      context.lineTo(x, maxY);
    }
  }
  if (hatchType === 'dots') {
    for (let x = minX + 6; x < maxX; x += spacing) {
      for (let y = minY + 6; y < maxY; y += spacing) {
        context.moveTo(x, y);
        context.arc(x, y, 1.6, 0, Math.PI * 2);
      }
    }
  }
  context.stroke();
  context.restore();
}

function renderPendingShapeToContext(context: CanvasRenderingContext2D, shape: PendingShape) {
  context.save();
  context.strokeStyle = shape.color;
  context.fillStyle = shape.color;
  context.lineWidth = shape.lineWidth;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  applyCanvasLineDash(context, shape.lineStyle, shape.lineWidth);

  const { x0, y0, x1, y1 } = shape;

  if (shape.type === 'line' || shape.type === 'arrow') {
    context.beginPath();
    context.moveTo(x0, y0);
    context.lineTo(x1, y1);
    context.stroke();
    if (shape.type === 'arrow') {
      context.setLineDash([]);
      const ang = Math.atan2(y1 - y0, x1 - x0);
      const head = 14 + shape.lineWidth;
      context.beginPath();
      context.moveTo(x1, y1);
      context.lineTo(x1 - head * Math.cos(ang - Math.PI / 6), y1 - head * Math.sin(ang - Math.PI / 6));
      context.lineTo(x1 - head * Math.cos(ang + Math.PI / 6), y1 - head * Math.sin(ang + Math.PI / 6));
      context.closePath();
      context.fill();
    }
  } else if (shape.type === 'rect') {
    context.beginPath();
    context.rect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
    context.stroke();
  } else if (shape.type === 'circle') {
    const r = Math.hypot(x1 - x0, y1 - y0);
    context.beginPath();
    context.arc(x0, y0, r, 0, Math.PI * 2);
    context.stroke();
  } else if (shape.type === 'triangle') {
    context.beginPath();
    context.moveTo(x0 + (x1 - x0) / 2, y0);
    context.lineTo(x1, y1);
    context.lineTo(x0, y1);
    context.closePath();
    context.stroke();
  } else if (shape.type === 'cross') {
    context.beginPath();
    context.moveTo(x0, y0);
    context.lineTo(x1, y1);
    context.moveTo(x1, y0);
    context.lineTo(x0, y1);
    context.stroke();
  } else if (shape.type === 'cloud') {
    drawCloudOutline(context, x0, y0, x1, y1);
  } else if (shape.type === 'hatch') {
    drawHatchBox(context, x0, y0, x1, y1, shape.hatchType);
  } else if (shape.type === 'text') {
    context.setLineDash([]);
    context.translate(x0, y0);
    context.rotate((shape.rotation * Math.PI) / 180);
    const fs = shape.fontSize || 32;
    context.font = `bold ${fs}px sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    const outlineColor = shape.color.toLowerCase() === '#ffffff' ? '#000000' : '#ffffff';
    context.strokeStyle = outlineColor;
    context.lineWidth = Math.max(3, fs / 7);
    context.strokeText(shape.text || 'メモ入力', 0, 0);
    context.fillStyle = shape.color;
    context.fillText(shape.text || 'メモ入力', 0, 0);
  } else if (shape.type === 'stamp') {
    context.setLineDash([]);
    context.translate(x0, y0);
    context.rotate((shape.rotation * Math.PI) / 180);
    context.font = `${shape.emojiSize || 48}px sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(shape.emoji || '⭕', 0, 0);
  }

  context.restore();
}

function InlineCanvasEditor({
  baseImage,
  onSave,
  onCancel,
}: {
  baseImage?: string | null;
  onSave: (dataUrl: string) => void;
  onCancel: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ctx, setCtx] = useState<CanvasRenderingContext2D | null>(null);
  const [zoom, setZoom] = useState(1);
  const [mode, setMode] = useState<DrawToolMode>('pen');
  const [lineStyle, setLineStyle] = useState<'solid' | 'dashed' | 'dotted'>('solid');
  const [hatchType, setHatchType] = useState<'diagonal' | 'cross' | 'dots'>('diagonal');
  const [color, setColor] = useState('#ef4444');
  const [lineWidth, setLineWidth] = useState(3);
  const [selectedEmoji, setSelectedEmoji] = useState('⭕');

  const [history, setHistory] = useState<ImageData[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [startPos, setStartPos] = useState({ x: 0, y: 0 });

  const [pendingShape, setPendingShape] = useState<PendingShape | null>(null);
  const [isDraggingShape, setIsDraggingShape] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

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
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const scale = Math.min(canvas.width / img.width, canvas.height / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        context.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
        setHistory([context.getImageData(0, 0, canvas.width, canvas.height)]);
      };
      img.src = baseImage;
    } else {
      setHistory([context.getImageData(0, 0, canvas.width, canvas.height)]);
    }
  }, [baseImage]);

  const getCoords = (e: React.PointerEvent<HTMLElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  };

  const redrawWithPending = (shape: PendingShape | null) => {
    if (!ctx) return;
    const last = history[history.length - 1];
    if (last) ctx.putImageData(last, 0, 0);
    if (shape && shape.type !== 'text' && shape.type !== 'stamp') {
      renderPendingShapeToContext(ctx, shape);
    }
  };

  const commitPendingShape = () => {
    if (!pendingShape || !ctx || !canvasRef.current) return;
    const last = history[history.length - 1];
    if (last) ctx.putImageData(last, 0, 0);
    renderPendingShapeToContext(ctx, pendingShape);
    setHistory((prev) => [...prev, ctx.getImageData(0, 0, canvasRef.current!.width, canvasRef.current!.height)]);
    setPendingShape(null);
  };

  const cancelPendingShape = () => {
    if (!ctx) return;
    const last = history[history.length - 1];
    if (last) ctx.putImageData(last, 0, 0);
    setPendingShape(null);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (pendingShape) return;
    if (!ctx || !canvasRef.current) return;
    const { x, y } = getCoords(e);

    if (mode === 'text') {
      setPendingShape({
        type: 'text',
        color,
        lineWidth,
        lineStyle: 'solid',
        hatchType,
        rotation: 0,
        text: 'メモ入力',
        fontSize: 32,
        emoji: selectedEmoji,
        emojiSize: 48,
        x0: x,
        y0: y,
        x1: x,
        y1: y,
      });
      return;
    }

    if (mode === 'stamp') {
      setPendingShape({
        type: 'stamp',
        color,
        lineWidth,
        lineStyle: 'solid',
        hatchType,
        rotation: 0,
        text: '',
        fontSize: 32,
        emoji: selectedEmoji,
        emojiSize: 52,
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
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      applyCanvasLineDash(ctx, lineStyle, lineWidth);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !ctx || !canvasRef.current) return;
    const { x, y } = getCoords(e);
    if (mode === 'pen') {
      ctx.lineTo(x, y);
      ctx.stroke();
    } else {
      const preview: PendingShape = {
        type: mode,
        color,
        lineWidth,
        lineStyle,
        hatchType,
        rotation: 0,
        text: '',
        fontSize: 32,
        emoji: selectedEmoji,
        emojiSize: 48,
        x0: startPos.x,
        y0: startPos.y,
        x1: x,
        y1: y,
      };
      redrawWithPending(preview);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !ctx || !canvasRef.current) return;
    setIsDrawing(false);
    const { x, y } = getCoords(e);

    if (mode === 'pen') {
      ctx.closePath();
      ctx.setLineDash([]);
      setHistory((prev) => [...prev, ctx.getImageData(0, 0, canvasRef.current!.width, canvasRef.current!.height)]);
    } else {
      if (Math.hypot(x - startPos.x, y - startPos.y) < 6) {
        const last = history[history.length - 1];
        if (last) ctx.putImageData(last, 0, 0);
        return;
      }
      const created: PendingShape = {
        type: mode,
        color,
        lineWidth,
        lineStyle,
        hatchType,
        rotation: 0,
        text: '',
        fontSize: 32,
        emoji: selectedEmoji,
        emojiSize: 48,
        x0: startPos.x,
        y0: startPos.y,
        x1: x,
        y1: y,
      };
      setPendingShape(created);
      redrawWithPending(created);
    }
  };

  const handlePendingDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    setIsDraggingShape(true);
    setDragStart(getCoords(e));
  };

  const handlePendingDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingShape || !pendingShape) return;
    const pt = getCoords(e);
    const dx = pt.x - dragStart.x;
    const dy = pt.y - dragStart.y;
    const next: PendingShape = {
      ...pendingShape,
      x0: pendingShape.x0 + dx,
      y0: pendingShape.y0 + dy,
      x1: pendingShape.x1 + dx,
      y1: pendingShape.y1 + dy,
    };
    setPendingShape(next);
    setDragStart(pt);
    redrawWithPending(next);
  };

  const handlePendingDragEnd = () => {
    setIsDraggingShape(false);
  };

  const undo = () => {
    if (pendingShape) {
      cancelPendingShape();
      return;
    }
    if (history.length <= 1 || !ctx) return;
    const next = history.slice(0, -1);
    ctx.putImageData(next[next.length - 1], 0, 0);
    setHistory(next);
  };

  const handleFinalSave = () => {
    if (!canvasRef.current) return;
    if (pendingShape && ctx) {
      const last = history[history.length - 1];
      if (last) ctx.putImageData(last, 0, 0);
      renderPendingShapeToContext(ctx, pendingShape);
    }
    onSave(canvasRef.current.toDataURL('image/png'));
  };

  const getPendingBounds = () => {
    if (!pendingShape) return null;
    if (pendingShape.type === 'stamp') {
      const s = pendingShape.emojiSize;
      return { left: pendingShape.x0 - s / 2, top: pendingShape.y0 - s / 2, width: s, height: s };
    }
    const minX = Math.min(pendingShape.x0, pendingShape.x1);
    const minY = Math.min(pendingShape.y0, pendingShape.y1);
    const maxX = Math.max(pendingShape.x0, pendingShape.x1);
    const maxY = Math.max(pendingShape.y0, pendingShape.y1);
    const pad = Math.max(12, pendingShape.lineWidth * 2);
    return {
      left: minX - pad,
      top: minY - pad,
      width: Math.max(24, maxX - minX + pad * 2),
      height: Math.max(24, maxY - minY + pad * 2),
    };
  };

  const bounds = getPendingBounds();

  return (
    <div className="fixed inset-0 z-50 bg-gray-950 text-white flex flex-col select-none">
      <div className="p-2.5 bg-gray-900 border-b border-gray-800 flex flex-wrap items-center gap-2">
        <button type="button" onClick={onCancel} className="px-3 py-1 bg-gray-800 hover:bg-gray-700 rounded text-xs">
          ✕ 閉じる
        </button>
        <button
          type="button"
          onClick={undo}
          disabled={history.length <= 1 && !pendingShape}
          className="px-3 py-1 bg-gray-800 hover:bg-gray-700 rounded text-xs disabled:opacity-40"
        >
          ↩️ 戻す
        </button>

        <div className="flex items-center gap-1.5 text-xs bg-gray-800 px-2 py-1 rounded">
          <span>🔍</span>
          <input
            type="range"
            min="0.6"
            max="2.2"
            step="0.1"
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="w-16"
          />
          <span className="w-8 text-right font-mono">{Math.round(zoom * 100)}%</span>
        </div>

        <div className="flex-grow" />
        <button
          type="button"
          onClick={handleFinalSave}
          className="px-4 py-1.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-lg shadow"
        >
          ✅ 画像を確定
        </button>
      </div>

      <div className="p-2 bg-gray-900 border-b border-gray-800 flex flex-wrap items-center gap-2 text-xs">
        <select
          value={mode}
          onChange={(e) => {
            if (pendingShape) commitPendingShape();
            setMode(e.target.value as DrawToolMode);
          }}
          className="bg-gray-800 px-2 py-1.5 rounded border border-gray-700 font-bold"
        >
          <option value="pen">✏️ ペン</option>
          <option value="text">🔤 文字入力</option>
          <option value="cloud">☁️ 雲マーク</option>
          <option value="hatch">🏁 ハッチング</option>
          <option value="line">📏 直線</option>
          <option value="arrow">↗️ 矢印</option>
          <option value="rect">🔲 四角形</option>
          <option value="circle">⭕ 丸</option>
          <option value="triangle">🔺 三角形</option>
          <option value="cross">❌ バツ</option>
          <option value="stamp">💮 スタンプ</option>
        </select>

        {mode !== 'text' && mode !== 'stamp' && mode !== 'hatch' && (
          <select
            value={lineStyle}
            onChange={(e) => setLineStyle(e.target.value as 'solid' | 'dashed' | 'dotted')}
            className="bg-gray-800 px-2 py-1.5 rounded border border-gray-700"
          >
            <option value="solid">実線 ――</option>
            <option value="dashed">破線 ╌╌</option>
            <option value="dotted">点線 ┈┈</option>
          </select>
        )}

        {mode === 'hatch' && (
          <select
            value={hatchType}
            onChange={(e) => {
              const nextHt = e.target.value as 'diagonal' | 'cross' | 'dots';
              setHatchType(nextHt);
              if (pendingShape && pendingShape.type === 'hatch') {
                const updated = { ...pendingShape, hatchType: nextHt };
                setPendingShape(updated);
                redrawWithPending(updated);
              }
            }}
            className="bg-gray-800 px-2 py-1.5 rounded border border-gray-700 text-amber-200 font-bold"
          >
            <option value="diagonal">斜線（45°）</option>
            <option value="cross">クロス（格子）</option>
            <option value="dots">ドット（点）</option>
          </select>
        )}

        {mode === 'stamp' && (
          <div className="flex gap-1">
            {['⭕', '❌', '⚠️', '🚧', '📍', '✅', '🔧', '💡'].map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => setSelectedEmoji(em)}
                className={`px-2 py-1 rounded ${selectedEmoji === em ? 'bg-blue-600' : 'bg-gray-800'}`}
              >
                {em}
              </button>
            ))}
          </div>
        )}

        {mode !== 'text' && mode !== 'stamp' && (
          <div className="flex items-center gap-1 bg-gray-800 px-2 py-1 rounded">
            <span>太さ:</span>
            <input
              type="range"
              min="1"
              max="16"
              value={lineWidth}
              onChange={(e) => setLineWidth(Number(e.target.value))}
              className="w-16"
            />
          </div>
        )}

        <div className="flex gap-1.5 ml-auto">
          {['#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#000000', '#ffffff'].map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setColor(c);
                if (pendingShape) {
                  const updated = { ...pendingShape, color: c };
                  setPendingShape(updated);
                  redrawWithPending(updated);
                }
              }}
              className={`w-5 h-5 rounded-full border ${color === c ? 'border-white scale-110' : 'border-gray-600'}`}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
      </div>

      {pendingShape && (
        <div className="absolute top-24 left-1/2 -translate-x-1/2 bg-gray-900/95 border border-blue-500 text-white px-3.5 py-2 rounded-xl shadow-2xl flex flex-wrap items-center gap-2.5 z-30 max-w-[95vw] text-xs">
          {pendingShape.type === 'text' && (
            <>
              <input
                type="text"
                value={pendingShape.text}
                placeholder="文字を入力..."
                onChange={(e) => setPendingShape({ ...pendingShape, text: e.target.value })}
                className="bg-gray-800 border border-gray-600 rounded px-2.5 py-1 text-white outline-none focus:border-blue-400 w-36 sm:w-48 font-bold"
              />
              <div className="flex items-center gap-1 text-gray-300">
                <span>サイズ:</span>
                <input
                  type="range"
                  min="16"
                  max="72"
                  value={pendingShape.fontSize}
                  onChange={(e) => setPendingShape({ ...pendingShape, fontSize: Number(e.target.value) })}
                  className="w-16"
                />
              </div>
              <div className="flex items-center gap-1 text-gray-300">
                <span>角度:</span>
                <input
                  type="range"
                  min="-180"
                  max="180"
                  step="5"
                  value={pendingShape.rotation}
                  onChange={(e) => setPendingShape({ ...pendingShape, rotation: Number(e.target.value) })}
                  className="w-16"
                />
              </div>
            </>
          )}

          {pendingShape.type === 'stamp' && (
            <div className="flex items-center gap-1 text-gray-300">
              <span>大きさ:</span>
              <input
                type="range"
                min="24"
                max="140"
                value={pendingShape.emojiSize}
                onChange={(e) => setPendingShape({ ...pendingShape, emojiSize: Number(e.target.value) })}
                className="w-20"
              />
            </div>
          )}

          {pendingShape.type !== 'text' && pendingShape.type !== 'stamp' && (
            <span className="text-gray-300">ドラッグで位置微調整</span>
          )}

          <div className="flex items-center gap-1.5 ml-auto">
            <button
              type="button"
              onClick={commitPendingShape}
              className="px-3 py-1 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded shadow"
            >
              ✅ 確定
            </button>
            <button
              type="button"
              onClick={cancelPendingShape}
              className="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded"
            >
              取消
            </button>
          </div>
        </div>
      )}

      <div className="flex-grow overflow-auto flex items-center justify-center p-2 relative touch-none">
        <div
          style={{
            position: 'relative',
            transform: `scale(${zoom})`,
            transformOrigin: 'center center',
          }}
        >
          <canvas
            ref={canvasRef}
            className="bg-white max-w-full max-h-full touch-none shadow-2xl cursor-crosshair"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
          />

          {pendingShape && pendingShape.type === 'text' && (
            <div
              className="absolute cursor-move select-none flex items-center justify-center p-1.5 border-2 border-dashed border-blue-400 bg-blue-500/10 rounded"
              style={{
                left: pendingShape.x0,
                top: pendingShape.y0,
                transform: `translate(-50%, -50%) rotate(${pendingShape.rotation}deg)`,
                touchAction: 'none',
              }}
              onPointerDown={handlePendingDragStart}
              onPointerMove={handlePendingDragMove}
              onPointerUp={handlePendingDragEnd}
            >
              <span
                style={{
                  fontSize: `${pendingShape.fontSize}px`,
                  fontWeight: 'bold',
                  color: pendingShape.color,
                  WebkitTextStroke: `${Math.max(2, pendingShape.fontSize / 7)}px ${
                    pendingShape.color.toLowerCase() === '#ffffff' ? '#000000' : '#ffffff'
                  }`,
                  paintOrder: 'stroke fill',
                  whiteSpace: 'nowrap',
                  lineHeight: 1,
                }}
              >
                {pendingShape.text || 'メモ入力'}
              </span>
            </div>
          )}

          {pendingShape && pendingShape.type === 'stamp' && (
            <div
              className="absolute cursor-move select-none flex items-center justify-center border-2 border-dashed border-blue-400 bg-blue-500/10 rounded"
              style={{
                left: pendingShape.x0,
                top: pendingShape.y0,
                width: pendingShape.emojiSize,
                height: pendingShape.emojiSize,
                transform: `translate(-50%, -50%) rotate(${pendingShape.rotation}deg)`,
                touchAction: 'none',
                fontSize: `${pendingShape.emojiSize * 0.8}px`,
              }}
              onPointerDown={handlePendingDragStart}
              onPointerMove={handlePendingDragMove}
              onPointerUp={handlePendingDragEnd}
            >
              {pendingShape.emoji}
            </div>
          )}

          {pendingShape && pendingShape.type !== 'text' && pendingShape.type !== 'stamp' && bounds && (
            <div
              className="absolute cursor-move border-2 border-dashed border-blue-500 bg-blue-500/10 rounded-sm"
              style={{
                left: bounds.left,
                top: bounds.top,
                width: bounds.width,
                height: bounds.height,
                touchAction: 'none',
              }}
              onPointerDown={handlePendingDragStart}
              onPointerMove={handlePendingDragMove}
              onPointerUp={handlePendingDragEnd}
            />
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 内蔵 Todoist タスク一括整理パネル（ブラウザ直接APIフォールバック対応）
// ---------------------------------------------------------------------------
function InlineTodoistPanel({
  todoistToken = '',
  syncUrl = '',
  siteKey = '',
}: {
  todoistToken?: string;
  syncUrl?: string;
  siteKey?: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [tasks, setTasks] = useState<TodoistTask[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'close' | 'delete' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const buildHeaders = () => {
    const headers: Record<string, string> = {};
    if (todoistToken.trim()) headers['X-Todoist-Token'] = todoistToken.trim();
    if (syncUrl.trim()) headers['X-Sync-Url'] = syncUrl.trim();
    if (siteKey.trim()) headers['X-Site-Key'] = siteKey.trim();
    return headers;
  };

  const fetchTasks = async () => {
    setLoading(true);
    setError(null);
    setConfirmAction(null);
    try {
      let data: any = null;
      const res = await fetch('/api/todoist', {
        headers: buildHeaders(),
      }).catch(() => null);

      if (res && res.ok) {
        data = await res.json();
      } else if (todoistToken.trim()) {
        const directRes = await fetch('https://api.todoist.com/api/v1/tasks', {
          headers: { Authorization: `Bearer ${todoistToken.trim()}` },
        });
        if (!directRes.ok) {
          throw new Error(`Todoist API エラー [${directRes.status}]`);
        }
        data = await directRes.json();
      } else {
        const errJson = res ? await res.json().catch(() => ({})) : {};
        throw new Error(errJson?.error || 'Todoistトークンを設定してください');
      }

      let taskList: TodoistTask[] = [];
      if (Array.isArray(data)) {
        taskList = data;
      } else if (Array.isArray(data?.items)) {
        taskList = data.items;
      } else if (Array.isArray(data?.tasks)) {
        taskList = data.tasks;
      } else if (Array.isArray(data?.results)) {
        taskList = data.results;
      }

      setTasks(taskList);
      setSelectedIds([]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'タスクを取得できませんでした';
      setError(msg);
      setTasks([]);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleAccordion = () => {
    const nextOpen = !isOpen;
    setIsOpen(nextOpen);
    if (nextOpen && tasks.length === 0) {
      fetchTasks();
    }
  };

  const handleSelectAll = () => {
    if (!Array.isArray(tasks)) return;
    if (selectedIds.length === tasks.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(tasks.map((t) => t.id));
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const executeBatchAction = async (action: 'close' | 'delete') => {
    if (selectedIds.length === 0) return;
    setConfirmAction(null);
    setProcessing(true);
    try {
      const res = await fetch('/api/todoist', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...buildHeaders(),
        },
        body: JSON.stringify({ taskIds: selectedIds, action }),
      }).catch(() => null);

      if (!res || !res.ok) {
        if (todoistToken.trim()) {
          await Promise.all(
            selectedIds.map((id) =>
              fetch(
                action === 'delete'
                  ? `https://api.todoist.com/api/v1/tasks/${encodeURIComponent(id)}`
                  : `https://api.todoist.com/api/v1/tasks/${encodeURIComponent(id)}/close`,
                {
                  method: action === 'delete' ? 'DELETE' : 'POST',
                  headers: { Authorization: `Bearer ${todoistToken.trim()}` },
                }
              )
            )
          );
        } else {
          throw new Error('一括処理に失敗しました');
        }
      }
      await fetchTasks();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '処理エラー');
    } finally {
      setProcessing(false);
    }
  };

  const safeTasks = Array.isArray(tasks) ? tasks : [];

  return (
    <div className="mt-6 rounded-xl overflow-hidden shadow-sm border border-slate-700 bg-white">
      <button
        type="button"
        onClick={handleToggleAccordion}
        className="w-full px-5 py-3.5 flex items-center justify-between text-left font-semibold text-white bg-[#253243] hover:bg-[#1e2938] transition"
      >
        <span className="flex items-center gap-2 text-sm tracking-wide">
          <span>📋</span>
          <span>Todoist タスク一括整理</span>
          {safeTasks.length > 0 && (
            <span className="text-xs px-2 py-0.5 rounded-full bg-red-500 text-white font-bold ml-1">
              {safeTasks.length}件
            </span>
          )}
        </span>
        <span className="text-gray-300 text-xs font-normal">
          {isOpen ? '▲ 閉じる' : '▼ 開く'}
        </span>
      </button>

      {isOpen && (
        <div className="p-4 border-t border-gray-200 bg-gray-50/50">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSelectAll}
                disabled={safeTasks.length === 0}
                className="text-xs px-3 py-1.5 rounded bg-white border border-gray-300 hover:bg-gray-100 text-gray-700 transition"
              >
                {selectedIds.length === safeTasks.length && safeTasks.length > 0 ? '全解除' : '全選択'}
              </button>
              <button
                type="button"
                onClick={fetchTasks}
                disabled={loading}
                className="text-xs px-3 py-1.5 rounded bg-white border border-gray-300 hover:bg-gray-100 text-gray-700 transition flex items-center gap-1"
              >
                🔄 再読み込み
              </button>
            </div>

            <div className="flex items-center gap-2">
              {confirmAction ? (
                <div className="flex items-center gap-1.5 bg-amber-50 border border-amber-300 px-2.5 py-1 rounded-lg">
                  <span className="text-[11px] font-bold text-amber-800">
                    {selectedIds.length}件を{confirmAction === 'close' ? '完了' : '削除'}しますか？
                  </span>
                  <button
                    type="button"
                    onClick={() => executeBatchAction(confirmAction)}
                    className="text-[11px] px-2 py-0.5 rounded bg-rose-600 text-white font-bold"
                  >
                    実行
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmAction(null)}
                    className="text-[11px] px-2 py-0.5 rounded bg-white border text-gray-600"
                  >
                    取消
                  </button>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setConfirmAction('close')}
                    disabled={selectedIds.length === 0 || processing}
                    className="text-xs px-3 py-1.5 rounded bg-emerald-600 text-white font-medium hover:bg-emerald-700 disabled:opacity-40 transition shadow-sm"
                  >
                    ✅ 選択分を一括完了 ({selectedIds.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmAction('delete')}
                    disabled={selectedIds.length === 0 || processing}
                    className="text-xs px-3 py-1.5 rounded bg-rose-600 text-white font-medium hover:bg-rose-700 disabled:opacity-40 transition shadow-sm"
                  >
                    🗑️ 削除
                  </button>
                </>
              )}
            </div>
          </div>

          {error && (
            <div className="text-xs text-rose-600 bg-rose-50 border border-rose-200 p-2.5 rounded-lg mb-3">
              ⚠️ {error}
            </div>
          )}

          {loading ? (
            <div className="text-center py-6 text-xs text-gray-500">Todoistからタスクを取得中...</div>
          ) : safeTasks.length === 0 ? (
            <div className="text-center py-6 text-xs text-gray-400">未完了タスクはありません</div>
          ) : (
            <ul className="divide-y divide-gray-200 bg-white rounded-lg border border-gray-200 max-h-72 overflow-y-auto">
              {safeTasks.map((task) => (
                <li
                  key={task.id}
                  onClick={() => toggleSelect(task.id)}
                  className={`py-2 px-3 flex items-center justify-between cursor-pointer transition text-sm ${
                    selectedIds.includes(task.id) ? 'bg-blue-50 text-blue-900 font-medium' : 'hover:bg-gray-50 text-gray-700'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(task.id)}
                      onChange={() => {}}
                      className="rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                    <span>{task.content}</span>
                  </div>
                  {task.due?.date && (
                    <span className="text-[11px] text-gray-400 shrink-0 ml-2">
                      📅 {task.due.date}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// メイン画面（LogMemo）
// ---------------------------------------------------------------------------
export default function App() {
  const [settings, setSettings] = useState<AppBrowserSettings>({
    syncUrl: DEFAULT_SYNC_URL,
    siteKey: DEFAULT_PRIVATE_KEY,
    siteName: '🏠 プライベート（個人メモ）',
    discordWebhookUrl: '',
    todoistToken: '',
    geminiApiKey: '',
    savedSpaces: [
      { siteKey: DEFAULT_PRIVATE_KEY, siteName: '🏠 プライベート（個人メモ）', isPrivate: true },
    ],
  });
  const [draftSettings, setDraftSettings] = useState<AppBrowserSettings>(settings);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showSecrets, setShowSecrets] = useState(false);

  const [notes, setNotes] = useState<Note[]>([]);
  const [content, setContent] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [deletingNoteId, setDeletingNoteId] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<{ type: 'ok' | 'warn'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [showTableEditor, setShowTableEditor] = useState(false);
  const [showCanvasEditor, setShowCanvasEditor] = useState(false);
  const [showMamezuModal, setShowMamezuModal] = useState(false);
  const [mamezuList, setMamezuList] = useState<SharedMediaItem[]>([]);
  const [loadingMamezu, setLoadingMamezu] = useState(false);

  const [tableRows, setTableRows] = useState<string[][]>([
    ['項目', '内容・メモ', '備考'],
    ['', '', ''],
    ['', '', ''],
  ]);

  useEffect(() => {
    try {
      const savedRaw = localStorage.getItem(STORAGE_KEY_SETTINGS);
      let loaded: AppBrowserSettings = {
        syncUrl: DEFAULT_SYNC_URL,
        siteKey: DEFAULT_PRIVATE_KEY,
        siteName: '🏠 プライベート（個人メモ）',
        discordWebhookUrl: '',
        todoistToken: '',
        geminiApiKey: '',
        savedSpaces: [
          { siteKey: DEFAULT_PRIVATE_KEY, siteName: '🏠 プライベート（個人メモ）', isPrivate: true },
        ],
      };

      if (savedRaw) {
        const parsed = JSON.parse(savedRaw);
        loaded = { ...loaded, ...parsed };
      }

      for (const k of ['mamezu_studio_cloud_cfg_v1', 'genba_cloud_sync_config_v1', 'genba_fieldnote_cloud_sync_v1']) {
        const raw = localStorage.getItem(k);
        if (!raw) continue;
        const p = JSON.parse(raw);
        if (!loaded.syncUrl && (p.apiUrl || p.activeUrl)) {
          loaded.syncUrl = p.apiUrl || p.activeUrl;
        }
        if (!loaded.discordWebhookUrl && p.discordUrl) {
          loaded.discordWebhookUrl = p.discordUrl;
        }
        if (Array.isArray(p.savedSites)) {
          p.savedSites.forEach((st: { siteKey?: string; siteName?: string }) => {
            if (
              st.siteKey &&
              st.siteKey !== 'COMMON_SHARED_POOL' &&
              !loaded.savedSpaces.some((x) => x.siteKey === st.siteKey)
            ) {
              loaded.savedSpaces.push({
                siteKey: st.siteKey,
                siteName: `🏗️ ${st.siteName || st.siteKey}`,
                isPrivate: false,
              });
            }
          });
        }
      }

      setSettings(loaded);
      setDraftSettings(loaded);
    } catch {
      // ignore
    }
  }, []);

  const persistSettings = (next: AppBrowserSettings) => {
    setSettings(next);
    setDraftSettings(next);
    try {
      localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const buildApiHeaders = useCallback(
    (targetSettings: AppBrowserSettings = settings) => {
      const headers: Record<string, string> = {
        'X-Site-Key': targetSettings.siteKey.trim() || DEFAULT_PRIVATE_KEY,
        'X-Site-Name': encodeURIComponent(targetSettings.siteName.trim() || 'プライベートメモ'),
      };
      if (targetSettings.syncUrl.trim()) {
        headers['X-Sync-Url'] = targetSettings.syncUrl.trim();
      }
      if (targetSettings.discordWebhookUrl.trim()) {
        headers['X-Discord-Webhook'] = targetSettings.discordWebhookUrl.trim();
      }
      if (targetSettings.todoistToken.trim()) {
        headers['X-Todoist-Token'] = targetSettings.todoistToken.trim();
      }
      if (targetSettings.geminiApiKey.trim()) {
        headers['X-Gemini-Key'] = targetSettings.geminiApiKey.trim();
      }
      return headers;
    },
    [settings]
  );

  const fetchNotes = useCallback(
    async (targetSettings: AppBrowserSettings = settings) => {
      const activeUrl = targetSettings.syncUrl.trim();
      const activeKey = targetSettings.siteKey.trim() || DEFAULT_PRIVATE_KEY;

      if (!activeUrl) {
        try {
          const rawLocal = localStorage.getItem(`${STORAGE_KEY_LOCAL_NOTES}_${activeKey}`);
          setNotes(rawLocal ? JSON.parse(rawLocal) : []);
        } catch {
          setNotes([]);
        }
        setFetching(false);
        return;
      }

      setFetching(true);
      try {
        const res = await fetch('/api/notes', {
          headers: buildApiHeaders(targetSettings),
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data)) setNotes(data);
      } catch {
        // ignore
      } finally {
        setFetching(false);
      }
    },
    [buildApiHeaders, settings]
  );

  useEffect(() => {
    fetchNotes(settings);
  }, [fetchNotes, settings]);

  const handleQuickSwitchSpace = (nextKey: string) => {
    if (nextKey === '__OPEN_SETTINGS__') {
      setDraftSettings(settings);
      setShowSettingsModal(true);
      return;
    }
    const found = settings.savedSpaces.find((s) => s.siteKey === nextKey);
    const nextSettings: AppBrowserSettings = {
      ...settings,
      siteKey: nextKey,
      siteName: found ? found.siteName : nextKey,
    };
    persistSettings(nextSettings);
  };

  const handleSaveSettingsModal = () => {
    const cleanUrl = draftSettings.syncUrl.trim().replace(/\/+$/, '');
    const cleanKey = draftSettings.siteKey.trim() || DEFAULT_PRIVATE_KEY;
    const cleanName = draftSettings.siteName.trim() || cleanKey;

    const updatedSpaces = [...draftSettings.savedSpaces];
    const existingIdx = updatedSpaces.findIndex((s) => s.siteKey === cleanKey);
    if (existingIdx >= 0) {
      updatedSpaces[existingIdx] = { ...updatedSpaces[existingIdx], siteName: cleanName };
    } else {
      updatedSpaces.push({ siteKey: cleanKey, siteName: cleanName, isPrivate: false });
    }

    const nextSettings: AppBrowserSettings = {
      ...draftSettings,
      syncUrl: cleanUrl,
      siteKey: cleanKey,
      siteName: cleanName,
      savedSpaces: updatedSpaces,
    };
    persistSettings(nextSettings);
    setShowSettingsModal(false);
  };

  const handleSyncSpacesFromCloud = async () => {
    const base = draftSettings.syncUrl.trim().replace(/\/+$/, '');
    if (!base) return;
    try {
      const res = await fetch(`${base}/api/sites`);
      const data = await res.json();
      if (!data?.ok || !Array.isArray(data.sites)) return;

      const merged = [...draftSettings.savedSpaces];
      data.sites.forEach((s: { site_key?: string; site_name?: string }) => {
        if (
          s.site_key &&
          s.site_key !== 'COMMON_SHARED_POOL' &&
          !merged.some((x) => x.siteKey === s.site_key)
        ) {
          merged.push({
            siteKey: s.site_key,
            siteName: `🏗️ ${s.site_name || s.site_key}`,
            isPrivate: false,
          });
        }
      });
      setDraftSettings({ ...draftSettings, savedSpaces: merged });
    } catch {
      // ignore
    }
  };

  const openMamezuPicker = async () => {
    setShowMamezuModal(true);
    const base = settings.syncUrl.trim().replace(/\/+$/, '');
    if (!base) {
      setMamezuList([]);
      setLoadingMamezu(false);
      return;
    }
    setLoadingMamezu(true);
    try {
      const res = await fetch(`${base}/api/media`, {
        headers: { 'X-Site-Key': settings.siteKey.trim() || DEFAULT_PRIVATE_KEY },
      });
      const data = await res.json();
      setMamezuList(Array.isArray(data?.media) ? data.media : []);
    } catch {
      setMamezuList([]);
    } finally {
      setLoadingMamezu(false);
    }
  };

  const startListening = () => {
    if (typeof window === 'undefined') return;
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) return;
    const recognition = new SpeechRecognition();
    recognition.lang = 'ja-JP';
    recognition.onstart = () => setIsListening(true);
    recognition.onresult = (e: any) =>
      setContent((prev) => (prev ? prev + '\n' + e.results[0][0].transcript : e.results[0][0].transcript));
    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);
    recognition.start();
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => setImage(reader.result as string);
    reader.readAsDataURL(file);
  };

  const updateCell = (rIdx: number, cIdx: number, val: string) => {
    setTableRows(tableRows.map((row, r) => (r === rIdx ? row.map((cell, c) => (c === cIdx ? val : cell)) : row)));
  };
  const addTableRow = () => setTableRows([...tableRows, Array(tableRows[0].length).fill('')]);
  const removeTableRow = () => {
    if (tableRows.length > 1) setTableRows(tableRows.slice(0, -1));
  };
  const addTableCol = () => setTableRows(tableRows.map((row) => [...row, '']));
  const removeTableCol = () => {
    if (tableRows[0].length > 1) setTableRows(tableRows.map((row) => row.slice(0, -1)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    let csvPayload = null;
    if (showTableEditor) {
      const filledRows = tableRows.filter((r) => r.some((c) => c.trim().length > 0));
      if (filledRows.length > 0) csvPayload = filledRows.map((r) => r.join(',')).join('\n');
    }
    if (!content.trim() && !image && !csvPayload) return;

    const activeUrl = settings.syncUrl.trim();
    const activeKey = settings.siteKey.trim() || DEFAULT_PRIVATE_KEY;
    const savedContent = content.trim();
    const savedImage = image;

    setLoading(true);
    setStatusBanner(null);
    try {
      const res = await fetch('/api/notes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...buildApiHeaders(settings),
        },
        body: JSON.stringify({ content: savedContent, image: savedImage, csvData: csvPayload }),
      }).catch(() => null);

      const resData = res ? await res.json().catch(() => ({})) : {};

      // 1. Discord通常送信のブラウザ直接フォールバック
      let discordOk = !!resData?.discordSent;
      if (!discordOk && settings.discordWebhookUrl.trim()) {
        try {
          const timeStr = new Date().toLocaleTimeString('ja-JP', {
            timeZone: 'Asia/Tokyo',
            hour: '2-digit',
            minute: '2-digit',
          });
          const icon = savedImage ? '📷' : csvPayload ? '📊' : '📝';
          const title = savedContent ? savedContent.split('\n')[0].slice(0, 30) : '新規メモ';
          const header = `${icon} **【${title}】** \`(${timeStr})\``;
          const bodyMsg = savedContent ? `${header}\n${savedContent}` : header;

          const fd = new FormData();
          fd.append('content', bodyMsg);
          if (savedImage && savedImage.startsWith('data:')) {
            const imgBlob = await (await fetch(savedImage)).blob();
            fd.append('files[0]', imgBlob, 'memo-image.png');
          }
          const directRes = await fetch(settings.discordWebhookUrl.trim(), { method: 'POST', body: fd });
          if (directRes.ok) discordOk = true;
        } catch {
          // ignore
        }
      }

      // 2. Gemini AI 解析 ＆ Todoist登録 ＆ AI解析結果Embedのブラウザ直接フォールバック
      let aiOk = !!resData?.aiAnalyzed;
      let aiErrText = resData?.aiError || '';
      if (!aiOk && settings.geminiApiKey.trim()) {
        const clientAi = await runClientSideAiAndDiscord({
          content: savedContent,
          base64Image: savedImage,
          csvData: csvPayload,
          geminiApiKey: settings.geminiApiKey,
          discordWebhookUrl: settings.discordWebhookUrl,
          todoistToken: settings.todoistToken,
        });
        aiOk = clientAi.ok;
        if (!clientAi.ok && clientAi.error) {
          aiErrText = clientAi.error;
        }
      }

      if (activeUrl && res && res.ok) {
        await fetchNotes(settings);
      } else {
        const nextList: Note[] = [
          {
            id: `local_${Date.now()}`,
            content: savedContent || '（画像/表のみ）',
            image_url: savedImage,
            csv_data: csvPayload,
            created_at: new Date().toISOString(),
          },
          ...notes,
        ].slice(0, 30);
        setNotes(nextList);
        try {
          localStorage.setItem(`${STORAGE_KEY_LOCAL_NOTES}_${activeKey}`, JSON.stringify(nextList));
        } catch {
          // ignore
        }
      }

      const msgs: string[] = ['💾 メモを保存しました'];
      if (discordOk) msgs.push('🚀 Discord送信OK');
      else if (settings.discordWebhookUrl.trim()) msgs.push('⚠️ Discord送信失敗');
      else msgs.push('ℹ️ Discord未設定');

      if (aiOk) msgs.push('🤖 AI解析＆返信完了');
      else if (aiErrText) msgs.push(`⚠️ ${aiErrText}`);
      else if (!settings.geminiApiKey.trim()) msgs.push('ℹ️ AIキー未設定');

      setStatusBanner({
        type: aiErrText || (!discordOk && settings.discordWebhookUrl.trim()) ? 'warn' : 'ok',
        text: msgs.join(' ／ '),
      });

      setContent('');
      setImage(null);
      setShowTableEditor(false);
      setTableRows([
        ['項目', '内容・メモ', '備考'],
        ['', '', ''],
        ['', '', ''],
      ]);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err: unknown) {
      setStatusBanner({
        type: 'warn',
        text: `⚠️ 保存エラー: ${err instanceof Error ? err.message : '通信に失敗しました'}`,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteNote = async (id: string) => {
    setDeletingNoteId(null);
    const activeKey = settings.siteKey.trim() || DEFAULT_PRIVATE_KEY;
    const nextList = notes.filter((n) => n.id !== id);
    setNotes(nextList);
    try {
      localStorage.setItem(`${STORAGE_KEY_LOCAL_NOTES}_${activeKey}`, JSON.stringify(nextList));
      await fetch(`/api/notes?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: buildApiHeaders(settings),
      });
    } catch {
      // ignore
    }
  };

  const safeNotes = Array.isArray(notes) ? notes : [];
  const configuredApiCount = [
    settings.discordWebhookUrl,
    settings.todoistToken,
    settings.geminiApiKey,
  ].filter((v) => v.trim().length > 0).length;

  return (
    <main className="max-w-2xl mx-auto px-4 py-6 min-h-screen text-gray-800 bg-white">
      {showCanvasEditor && (
        <InlineCanvasEditor
          baseImage={image}
          onSave={(dataUrl) => {
            setImage(dataUrl);
            setShowCanvasEditor(false);
          }}
          onCancel={() => setShowCanvasEditor(false)}
        />
      )}

      <header className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">LogMemo</h1>
          <p className="text-xs text-gray-500 mt-0.5">プライベート ＆ 現場メモ ＆ AIタスク抽出ハブ</p>
        </div>

        <div className="flex items-center gap-1.5">
          <select
            value={settings.siteKey}
            onChange={(e) => handleQuickSwitchSpace(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-xs font-bold text-slate-800 max-w-[165px] truncate outline-none cursor-pointer"
            title="プライベート用IDと現場IDを切り替え"
          >
            {settings.savedSpaces.map((sp) => (
              <option key={sp.siteKey} value={sp.siteKey}>
                {sp.siteName}
              </option>
            ))}
            <option value="__OPEN_SETTINGS__">＋ 新しいIDを追加・管理...</option>
          </select>

          <button
            type="button"
            onClick={() => {
              setDraftSettings(settings);
              setShowSettingsModal(true);
            }}
            className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1 shrink-0 shadow-2xs"
            title="APIキー・Webhook・ID設定"
          >
            <span>⚙️ API・ID設定</span>
            <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 text-[10px]">
              {configuredApiCount}/3
            </span>
          </button>
        </div>
      </header>

      <form onSubmit={handleSubmit} className="bg-white rounded-2xl p-4 shadow-sm border border-gray-200 space-y-3">
        {statusBanner && (
          <div
            className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-between gap-2 ${
              statusBanner.type === 'ok'
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-amber-50 text-amber-800 border border-amber-300'
            }`}
          >
            <span>{statusBanner.text}</span>
            <button type="button" onClick={() => setStatusBanner(null)} className="text-xs opacity-60 hover:opacity-100">
              ✕
            </button>
          </div>
        )}
        <div className="relative">
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="メモを入力...（AI解析でTodoist登録・予定抽出も自動実行）"
            rows={3}
            className="w-full p-3 pr-11 rounded-xl border border-gray-100 bg-gray-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/40 resize-none text-sm placeholder:text-gray-400"
          />
          <button
            type="button"
            onClick={startListening}
            className={`absolute bottom-3 right-3 w-7 h-7 flex items-center justify-center rounded-full shadow-sm transition border ${
              isListening ? 'bg-red-500 text-white border-red-600 animate-pulse' : 'bg-white border-gray-200 text-gray-500 hover:text-gray-700'
            }`}
          >
            <span className="text-xs">{isListening ? '🔴' : '🎤'}</span>
          </button>
        </div>

        {showTableEditor && (
          <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-2">
            <div className="flex justify-between text-xs text-gray-600 font-medium">
              <span>📊 テーブル入力</span>
              <button type="button" onClick={() => setShowTableEditor(false)} className="text-gray-400 hover:text-gray-600">
                ✕ 閉じる
              </button>
            </div>
            <div className="flex gap-2 mb-2">
              <button type="button" onClick={addTableRow} className="px-2 py-1 text-[11px] bg-white border border-gray-300 rounded hover:bg-gray-100">
                行＋
              </button>
              <button type="button" onClick={removeTableRow} className="px-2 py-1 text-[11px] bg-white border border-gray-300 rounded hover:bg-gray-100">
                行－
              </button>
              <button type="button" onClick={addTableCol} className="px-2 py-1 text-[11px] bg-white border border-gray-300 rounded ml-4 hover:bg-gray-100">
                列＋
              </button>
              <button type="button" onClick={removeTableCol} className="px-2 py-1 text-[11px] bg-white border border-gray-300 rounded hover:bg-gray-100">
                列－
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-gray-300 text-xs bg-white">
                <tbody>
                  {tableRows.map((row, rIdx) => (
                    <tr key={rIdx}>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="border border-gray-300 p-1">
                          <input
                            type="text"
                            value={cell}
                            placeholder={rIdx === 0 ? `列${cIdx + 1}` : ''}
                            onChange={(e) => updateCell(rIdx, cIdx, e.target.value)}
                            className={`w-full p-1 outline-none text-xs ${rIdx === 0 ? 'font-semibold bg-gray-50' : ''}`}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {image && (
          <div className="relative inline-block mt-2">
            <img src={image} alt="プレビュー" className="h-20 w-auto rounded-lg border border-gray-200 object-cover" />
            <button
              type="button"
              onClick={() => {
                setImage(null);
                if (fileInputRef.current) fileInputRef.current.value = '';
              }}
              className="absolute -top-1.5 -right-1.5 bg-gray-700 text-white rounded-full w-4 h-4 flex items-center justify-center text-[10px] hover:bg-black"
            >
              ✕
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <label className="cursor-pointer text-xs px-2.5 py-1.5 rounded-lg border bg-white text-gray-700 flex items-center gap-1 shadow-2xs hover:bg-gray-50">
              <span>📷 写真</span>
              <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageChange} className="hidden" />
            </label>
            <button
              type="button"
              onClick={openMamezuPicker}
              className="text-xs px-2.5 py-1.5 rounded-lg border border-cyan-200 bg-cyan-50/70 hover:bg-cyan-100 text-cyan-800 flex items-center gap-1 shadow-2xs"
            >
              <span>📐 豆図読込</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowCanvasEditor(true);
                setShowTableEditor(false);
              }}
              className="text-xs px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 flex items-center gap-1 shadow-2xs"
            >
              <span>✍️ {image ? '写真に書込' : '描画'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowTableEditor(!showTableEditor);
              }}
              className={`text-xs px-2.5 py-1.5 rounded-lg border flex gap-1 shadow-2xs ${
                showTableEditor ? 'border-blue-400 bg-blue-50 text-blue-700' : 'bg-white hover:bg-gray-50'
              }`}
            >
              <span>📊 表入力</span>
            </button>
          </div>
          <button
            type="submit"
            disabled={loading || (!content.trim() && !image && !showTableEditor)}
            className="px-4 py-1.5 text-sm font-semibold rounded-lg bg-[#537cf4] text-white hover:bg-[#436ce0] disabled:opacity-40 transition"
          >
            {loading ? '保存・AI解析中...' : 'メモ保存'}
          </button>
        </div>
      </form>

      <InlineTodoistPanel
        todoistToken={settings.todoistToken}
        syncUrl={settings.syncUrl}
        siteKey={settings.siteKey}
      />

      <section className="mt-8 space-y-4">
        <div className="flex justify-between text-xs text-gray-400">
          <span className="font-medium text-gray-500">
            直近のメモ履歴（{settings.siteName}）
          </span>
          <button type="button" onClick={() => fetchNotes(settings)} className="text-blue-600 hover:underline">
            🔄 再読込
          </button>
        </div>
        {fetching ? (
          <div className="text-center py-8 text-xs text-gray-400">読み込み中...</div>
        ) : safeNotes.length === 0 ? (
          <div className="text-center py-8 text-xs text-gray-400 border border-dashed border-gray-200 rounded-xl">
            このID（{settings.siteKey}）にはまだメモがありません
          </div>
        ) : (
          <div className="space-y-3">
            {safeNotes.map((note) => {
              const tableData = parseTableData(note.content || note.csv_data || '');
              return (
                <div key={note.id} className="p-4 bg-white rounded-xl border border-gray-200/90 shadow-2xs space-y-2.5">
                  <div className="flex justify-between gap-2">
                    <div className="space-y-2 w-full">
                      {note.content && !tableData && (
                        <p className="text-sm whitespace-pre-wrap leading-relaxed text-gray-800">{note.content}</p>
                      )}
                      {tableData && (
                        <div className="space-y-1.5">
                          {note.content && note.csv_data && <p className="text-sm font-medium">{note.content}</p>}
                          <div className="overflow-x-auto">
                            <table className="w-full border-collapse border border-gray-300 text-xs">
                              <thead>
                                <tr>
                                  {tableData[0].map((th, i) => (
                                    <th key={i} className="border border-gray-300 bg-gray-50/80 p-2 text-left font-semibold">
                                      {th}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {tableData.slice(1).map((row, rIdx) => (
                                  <tr key={rIdx}>
                                    {row.map((td, cIdx) => (
                                      <td key={cIdx} className="border border-gray-300 p-2">
                                        {td}
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>
                    {deletingNoteId === note.id ? (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleDeleteNote(note.id)}
                          className="px-2 py-0.5 rounded bg-rose-600 text-white text-[11px] font-bold"
                        >
                          削除確定
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingNoteId(null)}
                          className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 text-[11px]"
                        >
                          取消
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setDeletingNoteId(note.id)}
                        className="text-xs text-gray-300 hover:text-rose-500 p-1 shrink-0"
                      >
                        🗑️
                      </button>
                    )}
                  </div>
                  {note.image_url && (
                    <div className="pt-1">
                      <img
                        src={note.image_url}
                        alt="添付"
                        className="max-h-48 rounded-lg border border-gray-200 object-cover"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                    </div>
                  )}
                  <div className="text-[11px] text-gray-400">{new Date(note.created_at).toLocaleString('ja-JP')}</div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ブラウザ入力形式：APIキー ＆ プライベートID・現場ID 設定モーダル */}
      {showSettingsModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3">
          <div className="bg-white rounded-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <h3 className="font-bold text-sm">⚙️ APIキー ＆ プライベート・現場ID設定（ブラウザ保存）</h3>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="text-slate-300 hover:text-white px-2"
              >
                ✕
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">1. 保存先スペース（プライベートID / 現場ID）</span>
                  <button
                    type="button"
                    onClick={handleSyncSpacesFromCloud}
                    className="px-2 py-1 rounded bg-cyan-600 text-white text-[11px] font-bold hover:bg-cyan-700"
                  >
                    🔄 クラウドから現場ID取得
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] text-gray-500 mb-1">登録済みIDから選択</label>
                  <select
                    value={draftSettings.siteKey}
                    onChange={(e) => {
                      const found = draftSettings.savedSpaces.find((s) => s.siteKey === e.target.value);
                      setDraftSettings({
                        ...draftSettings,
                        siteKey: e.target.value,
                        siteName: found ? found.siteName : e.target.value,
                      });
                    }}
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 font-bold text-gray-800 bg-white"
                  >
                    {draftSettings.savedSpaces.map((sp) => (
                      <option key={sp.siteKey} value={sp.siteKey}>
                        {sp.siteName}（{sp.siteKey}）
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-gray-500 mb-1">IDキー（新規入力で追加可）</label>
                    <input
                      type="text"
                      value={draftSettings.siteKey}
                      onChange={(e) => setDraftSettings({ ...draftSettings, siteKey: e.target.value })}
                      placeholder="例: private_main_2026"
                      className="w-full border border-gray-300 rounded-xl px-3 py-2 font-mono font-bold text-gray-900 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-gray-500 mb-1">表示名（ラベル）</label>
                    <input
                      type="text"
                      value={draftSettings.siteName}
                      onChange={(e) => setDraftSettings({ ...draftSettings, siteName: e.target.value })}
                      placeholder="例: 🏠 プライベート"
                      className="w-full border border-gray-300 rounded-xl px-3 py-2 text-gray-900 bg-white"
                    />
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-blue-50/50 border border-blue-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">2. 連携 APIキー ＆ Webhook（この端末に保存）</span>
                  <button
                    type="button"
                    onClick={() => setShowSecrets(!showSecrets)}
                    className="text-[11px] text-blue-700 font-bold hover:underline"
                  >
                    {showSecrets ? '🙈 キーを隠す' : '👁️ 入力内容を表示'}
                  </button>
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    🤖 Gemini API キー（Google AI Studio の「AIzaSy...」形式）
                  </label>
                  <input
                    type={showSecrets ? 'text' : 'password'}
                    value={draftSettings.geminiApiKey}
                    onChange={(e) => setDraftSettings({ ...draftSettings, geminiApiKey: e.target.value })}
                    placeholder="AIzaSy..."
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 font-mono text-gray-800 bg-white"
                  />
                  <p className="text-[10px] text-gray-500 mt-1">
                    ※ Google AI Studio（aistudio.google.com）で発行した AIzaSy... から始まるキーを入力してください
                  </p>
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    ✅ Todoist API トークン（タスク一覧 ＆ AI自動登録用）
                  </label>
                  <input
                    type={showSecrets ? 'text' : 'password'}
                    value={draftSettings.todoistToken}
                    onChange={(e) => setDraftSettings({ ...draftSettings, todoistToken: e.target.value })}
                    placeholder="Todoist の API トークン"
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 font-mono text-gray-800 bg-white"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    🚀 Discord Webhook URL（メモ・画像・AI解析通知用）
                  </label>
                  <input
                    type={showSecrets ? 'text' : 'password'}
                    value={draftSettings.discordWebhookUrl}
                    onChange={(e) => setDraftSettings({ ...draftSettings, discordWebhookUrl: e.target.value })}
                    placeholder="https://discord.com/api/webhooks/..."
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 font-mono text-gray-800 bg-white"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-600 mb-1">
                    ☁️ Cloudflare 同期サーバーURL（未入力時は端末保存のみ）
                  </label>
                  <input
                    type="url"
                    value={draftSettings.syncUrl}
                    onChange={(e) => setDraftSettings({ ...draftSettings, syncUrl: e.target.value })}
                    placeholder="https://...（必要な場合のみ入力）"
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 font-mono text-gray-700 bg-white"
                  />
                </div>
              </div>
            </div>

            <div className="px-5 py-3 bg-gray-50 border-t border-gray-200 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="px-4 py-2 rounded-xl bg-white border border-gray-300 text-xs font-bold text-gray-700"
              >
                キャンセル
              </button>
              <button
                type="button"
                onClick={handleSaveSettingsModal}
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm"
              >
                💾 設定を保存して適用
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 豆図スタジオ・クラウド共有プール読込モーダル */}
      {showMamezuModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3">
          <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="font-bold text-sm">📐 クラウド写真・豆図プールから読込（ID: {settings.siteKey}）</h3>
              <button type="button" onClick={() => setShowMamezuModal(false)} className="text-slate-300 hover:text-white px-2">
                ✕
              </button>
            </div>
            <div className="p-4 overflow-y-auto flex-1">
              {loadingMamezu ? (
                <div className="text-center py-10 text-xs text-gray-400">読み込み中...</div>
              ) : !settings.syncUrl.trim() ? (
                <div className="text-center py-10 text-xs text-gray-400">
                  「⚙️ API・ID設定」で Cloudflare 同期サーバーURL を入力すると豆図・写真プールを読み込めます
                </div>
              ) : mamezuList.length === 0 ? (
                <div className="text-center py-10 text-xs text-gray-400">
                  このIDで共有されている豆図・写真はまだありません
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {mamezuList.map((item) => (
                    <button
                      key={item.media_id}
                      type="button"
                      onClick={() => {
                        setImage(item.storage_url);
                        setShowMamezuModal(false);
                      }}
                      className="border border-gray-200 hover:border-blue-500 rounded-xl p-2 bg-gray-50 text-left space-y-1.5"
                    >
                      <img src={item.storage_url} alt={item.media_id} className="w-full h-28 object-contain bg-white rounded border" />
                      <div className="text-[10px] font-bold text-gray-700 truncate">
                        {item.media_type === 'mamezu' ? '📐 豆図' : '📷 現場写真'} {item.taken_at || ''}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}