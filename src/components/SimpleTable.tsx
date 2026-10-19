'use client';

import React, { useState, useRef } from 'react';
import { toPng } from 'html-to-image';

interface SimpleTableProps {
  onSave: (imageUrl: string, csvData: string) => void;
  onCancel: () => void;
}

export default function SimpleTable({ onSave, onCancel }: SimpleTableProps) {
  const [data, setData] = useState<string[][]>([
    ['項目', '仕様 / 内容', '備考'],
    ['配管径', '50A SGP', '要干渉確認'],
    ['支持間隔', '1.8m', '既設吊りボルト利用'],
  ]);

  const [isExporting, setIsExporting] = useState(false);
  const tableContainerRef = useRef<HTMLDivElement>(null);

  const handleCellChange = (rowIndex: number, colIndex: number, value: string) => {
    const updated = data.map((row, rIdx) => {
      if (rIdx !== rowIndex) return row;
      const newRow = [...row];
      newRow[colIndex] = value;
      return newRow;
    });
    setData(updated);
  };

  const addRow = () => setData([...data, new Array(data[0]?.length || 1).fill('')]);
  const removeRow = () => { if (data.length > 1) setData(data.slice(0, -1)); };
  const addColumn = () => setData(data.map((row) => [...row, '']));
  const removeColumn = () => { if ((data[0]?.length || 0) > 1) setData(data.map((row) => row.slice(0, -1))); };

  const handleGenerateImageAndCSV = async () => {
    if (!tableContainerRef.current) return;
    try {
      setIsExporting(true);
      // 画像生成
      const dataUrl = await toPng(tableContainerRef.current, {
        backgroundColor: '#ffffff',
        pixelRatio: 2,
      });

      // CSV生成
      const csvContent = data.map(row => 
        row.map(cell => `"${cell.replace(/"/g, '""')}"`).join(',')
      ).join('\n');

      onSave(dataUrl, csvContent);
    } catch (err) {
      console.error('生成エラー:', err);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
        <span className="text-sm font-semibold text-slate-800">📊 簡易表エディタ</span>
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <div className="flex items-center rounded border border-slate-200 bg-slate-50 p-0.5">
            <span className="px-1.5 font-medium text-slate-500">行</span>
            <button type="button" onClick={addRow} className="rounded px-1.5 py-0.5 font-bold hover:bg-slate-200">＋</button>
            <button type="button" onClick={removeRow} className="rounded px-1.5 py-0.5 font-bold hover:bg-slate-200">－</button>
          </div>
          <div className="flex items-center rounded border border-slate-200 bg-slate-50 p-0.5">
            <span className="px-1.5 font-medium text-slate-500">列</span>
            <button type="button" onClick={addColumn} className="rounded px-1.5 py-0.5 font-bold hover:bg-slate-200">＋</button>
            <button type="button" onClick={removeColumn} className="rounded px-1.5 py-0.5 font-bold hover:bg-slate-200">－</button>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto rounded border border-slate-200 bg-slate-50 p-2">
        <div
          ref={tableContainerRef}
          className="inline-block bg-white p-2"
          style={{ minWidth: 'max-content' }}
        >
          <table className="border-collapse border border-slate-400 text-xs w-full">
            <tbody>
              {data.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className={`border border-slate-400 p-1 align-top ${
                        rIdx === 0 ? 'bg-slate-100 font-semibold' : 'bg-white'
                      }`}
                    >
                      <div className="relative min-w-[80px]">
                        <div className="invisible whitespace-pre-wrap break-words px-1 py-0.5 min-h-[24px]">
                          {cell + ' '}
                        </div>
                        <textarea
                          value={cell}
                          onChange={(e) => handleCellChange(rIdx, cIdx, e.target.value)}
                          className="absolute inset-0 w-full h-full resize-none bg-transparent px-1 py-0.5 outline-none focus:bg-amber-50"
                          placeholder="入力..."
                        />
                      </div>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 pt-1">
        <button type="button" onClick={onCancel} className="rounded-lg border border-slate-200 px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50">キャンセル</button>
        <button type="button" onClick={handleGenerateImageAndCSV} disabled={isExporting} className="rounded-lg bg-teal-600 px-4 py-1.5 text-xs font-medium text-white transition hover:bg-teal-700 disabled:opacity-50">
          {isExporting ? '生成中...' : '画像とCSVを添付'}
        </button>
      </div>
    </div>
  );
}