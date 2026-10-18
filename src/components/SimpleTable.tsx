'use client';

import React, { useState, useRef } from 'react';
import { toPng } from 'html-to-image';

interface SimpleTableProps {
  onSave: (imageUrl: string) => void;
  onCancel: () => void;
}

export default function SimpleTable({ onSave, onCancel }: SimpleTableProps) {
  // 初期状態: 3行 x 3列の空テーブル
  const [data, setData] = useState<string[][]>([
    ['項目', '仕様 / 内容', '備考'],
    ['配管径', '50A SGP', '要干渉確認'],
    ['支持間隔', '1.8m', '既設吊りボルト利用'],
  ]);

  const [isExporting, setIsExporting] = useState(false);
  const tableContainerRef = useRef<HTMLDivElement>(null);

  // セル編集ハンドラ
  const handleCellChange = (rowIndex: number, colIndex: number, value: string) => {
    const updated = data.map((row, rIdx) => {
      if (rIdx !== rowIndex) return row;
      const newRow = [...row];
      newRow[colIndex] = value;
      return newRow;
    });
    setData(updated);
  };

  // 行の追加
  const addRow = () => {
    const colCount = data[0]?.length || 1;
    setData([...data, new Array(colCount).fill('')]);
  };

  // 行の削除（最低1行保持）
  const removeRow = () => {
    if (data.length <= 1) return;
    setData(data.slice(0, -1));
  };

  // 列の追加
  const addColumn = () => {
    setData(data.map((row) => [...row, '']));
  };

  // 列の削除（最低1列保持）
  const removeColumn = () => {
    if ((data[0]?.length || 0) <= 1) return;
    setData(data.map((row) => row.slice(0, -1)));
  };

  // 表をPNG画像化して添付
  const handleGenerateImage = async () => {
    if (!tableContainerRef.current) return;
    try {
      setIsExporting(true);
      // html-to-image によるキャプチャ
      const dataUrl = await toPng(tableContainerRef.current, {
        backgroundColor: '#ffffff',
        pixelRatio: 2, // 鮮明度を上げるためRetina相当でレンダリング
      });
      onSave(dataUrl);
    } catch (err) {
      console.error('表の画像化に失敗しました:', err);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
      {/* ツールバー */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
        <span className="text-sm font-semibold text-slate-800">簡易表エディタ</span>
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <div className="flex items-center rounded border border-slate-200 bg-slate-50 p-0.5">
            <span className="px-1.5 font-medium text-slate-500">行:</span>
            <button
              type="button"
              onClick={addRow}
              className="rounded px-1.5 py-0.5 font-bold hover:bg-slate-200 active:scale-95"
              title="行を追加"
            >
              ＋
            </button>
            <button
              type="button"
              onClick={removeRow}
              className="rounded px-1.5 py-0.5 font-bold hover:bg-slate-200 active:scale-95"
              title="行を削除"
            >
              －
            </button>
          </div>

          <div className="flex items-center rounded border border-slate-200 bg-slate-50 p-0.5">
            <span className="px-1.5 font-medium text-slate-500">列:</span>
            <button
              type="button"
              onClick={addColumn}
              className="rounded px-1.5 py-0.5 font-bold hover:bg-slate-200 active:scale-95"
              title="列を追加"
            >
              ＋
            </button>
            <button
              type="button"
              onClick={removeColumn}
              className="rounded px-1.5 py-0.5 font-bold hover:bg-slate-200 active:scale-95"
              title="列を削除"
            >
              －
            </button>
          </div>
        </div>
      </div>

      {/* 画像化対象となるテーブル領域 */}
      <div className="overflow-x-auto rounded border border-slate-200 bg-slate-50 p-2">
        <div
          ref={tableContainerRef}
          className="inline-block min-w-full bg-white p-2"
        >
          <table className="w-full border-collapse border border-slate-400 text-xs">
            <tbody>
              {data.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className={`border border-slate-400 p-1 ${
                        rIdx === 0 ? 'bg-slate-100 font-semibold' : 'bg-white'
                      }`}
                    >
                      <input
                        type="text"
                        value={cell}
                        onChange={(e) => handleCellChange(rIdx, cIdx, e.target.value)}
                        className="w-full min-w-[70px] bg-transparent px-1 py-0.5 outline-none focus:bg-amber-50"
                        placeholder="入力..."
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* フッター操作ボタン */}
      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-slate-200 px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          キャンセル
        </button>
        <button
          type="button"
          onClick={handleGenerateImage}
          disabled={isExporting}
          className="rounded-lg bg-teal-600 px-4 py-1.5 text-xs font-medium text-white transition hover:bg-teal-700 disabled:opacity-50"
        >
          {isExporting ? '生成中...' : '表を画像化して添付'}
        </button>
      </div>
    </div>
  );
}