'use client';

import { useState } from 'react';
import { EMOJI_CATEGORIES, CUSTOM_ICONS } from './constants';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (stamp: { type: 'emoji' | 'icon'; val: string }) => void;
}

export default function EmojiPickerModal({ isOpen, onClose, onSelect }: Props) {
  const [activeCategory, setActiveCategory] = useState(0);

  if (!isOpen) return null;

  return (
    <div className="absolute top-28 left-4 z-40 bg-gray-900 border border-gray-700 rounded-xl shadow-2xl p-3 w-80 max-w-[90vw] animate-in fade-in select-none">
      <div className="flex items-center justify-between border-b border-gray-800 pb-2 mb-2">
        <span className="text-xs font-bold text-gray-300">スタンプを選択</span>
        <button onClick={onClose} className="text-gray-400 hover:text-white text-xs p-1">✕</button>
      </div>

      <div className="flex gap-1 border-b border-gray-800 pb-1.5 mb-2 overflow-x-auto text-[11px]">
        {EMOJI_CATEGORIES.map((cat, idx) => (
          <button
            key={cat.name}
            onClick={() => setActiveCategory(idx)}
            className={`px-2 py-1 rounded whitespace-nowrap transition ${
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
                onSelect({ type: 'icon', val: item.id! });
              } else {
                onSelect({ type: 'emoji', val: item.val! });
              }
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
  );
}