export interface ActiveShape {
  type: 'line' | 'arrow' | 'rect' | 'circle' | 'triangle' | 'cross' | 'cloud' | 'hatch' | 'stamp' | 'text';
  color: string;
  lineWidth: number;
  lineStyle: 'solid' | 'dashed' | 'dotted';
  arrowStyle: 'single' | 'double' | 'dimension';
  hatchType: 'diagonal' | 'cross' | 'dots';
  rotation: number;
  stampData?: { type: 'emoji' | 'icon'; val: string; size: number };
  textData?: { text: string; fontSize: number };
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface StampItem {
  type: 'icon' | 'emoji';
  id?: string;
  val?: string;
  label?: string;
}

export interface EmojiCategory {
  name: string;
  items: StampItem[];
}

export const CUSTOM_ICONS: Record<string, { label: string; svg: string }> = {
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

// 🌟 Discord絵文字準拠の全カテゴリセット
export const EMOJI_CATEGORIES: EmojiCategory[] = [
  {
    name: '現場・保安・標識',
    items: [
      { type: 'icon', id: 'cone', label: 'コーン' },
      { type: 'icon', id: 'abarrier', label: 'Aバリ' },
      { type: 'icon', id: 'pipe', label: '単管' },
      { type: 'icon', id: 'signal', label: '信号' },
      { type: 'icon', id: 'pin', label: 'ピン' },
      { type: 'emoji', val: '🛑' }, { type: 'emoji', val: '⛔' }, { type: 'emoji', val: '🚧' },
      { type: 'emoji', val: '⚠️' }, { type: 'emoji', val: '🚷' }, { type: 'emoji', val: '🚳' },
      { type: 'emoji', val: '🚭' }, { type: 'emoji', val: '🔞' }, { type: 'emoji', val: '📵' },
      { type: 'emoji', val: '♨️' }, { type: 'emoji', val: '🔰' }, { type: 'emoji', val: '♻️' },
      { type: 'emoji', val: '♿' }, { type: 'emoji', val: '🚻' }, { type: 'emoji', val: '🚹' },
      { type: 'emoji', val: '🚺' }, { type: 'emoji', val: '🚼' }, { type: 'emoji', val: '🛗' },
      { type: 'emoji', val: '📶' }, { type: 'emoji', val: '🈳' }, { type: 'emoji', val: '満' },
      { type: 'emoji', val: '有' }, { type: 'emoji', val: '無' }, { type: 'emoji', val: '👷' },
      { type: 'emoji', val: '🦺' }, { type: 'emoji', val: '🪜' }, { type: 'emoji', val: '⚡' },
      { type: 'emoji', val: '🧯' }, { type: 'emoji', val: '🚗' }, { type: 'emoji', val: '🚚' },
      { type: 'emoji', val: '🏗️' },
    ],
  },
  {
    name: '書類・オブジェクト',
    items: [
      { type: 'emoji', val: '📁' }, { type: 'emoji', val: '📂' }, { type: 'emoji', val: '📄' },
      { type: 'emoji', val: '📑' }, { type: 'emoji', val: '🧾' }, { type: 'emoji', val: '📊' },
      { type: 'emoji', val: '📈' }, { type: 'emoji', val: '📉' }, { type: 'emoji', val: '📅' },
      { type: 'emoji', val: '📆' }, { type: 'emoji', val: '📋' }, { type: 'emoji', val: '📝' },
      { type: 'emoji', val: '📦' }, { type: 'emoji', val: '📫' }, { type: 'emoji', val: '🪪' },
      { type: 'emoji', val: '🔒' }, { type: 'emoji', val: '🔓' }, { type: 'emoji', val: '🔑' },
      { type: 'emoji', val: '🔧' }, { type: 'emoji', val: '🔩' }, { type: 'emoji', val: '⚙️' },
      { type: 'emoji', val: '🔨' }, { type: 'emoji', val: '🪚' }, { type: 'emoji', val: '🧰' },
      { type: 'emoji', val: '📏' }, { type: 'emoji', val: '📐' }, { type: 'emoji', val: '📎' },
      { type: 'emoji', val: '✂️' }, { type: 'emoji', val: '🔦' }, { type: 'emoji', val: '🔋' },
      { type: 'emoji', val: '🗑️' },
    ],
  },
  {
    name: '指示・記号・ハート',
    items: [
      { type: 'emoji', val: '⭕' }, { type: 'emoji', val: '❌' }, { type: 'emoji', val: '❓' },
      { type: 'emoji', val: '❗' }, { type: 'emoji', val: '🆗' }, { type: 'emoji', val: '🎯' },
      { type: 'emoji', val: '🔍' }, { type: 'emoji', val: '💡' }, { type: 'emoji', val: '📢' },
      { type: 'emoji', val: '💬' }, { type: 'emoji', val: '💢' }, { type: 'emoji', val: '💥' },
      { type: 'emoji', val: '💤' }, { type: 'emoji', val: '➡️' }, { type: 'emoji', val: '⬅️' },
      { type: 'emoji', val: '⬆️' }, { type: 'emoji', val: '⬇️' }, { type: 'emoji', val: '↗️' },
      { type: 'emoji', val: '↘️' }, { type: 'emoji', val: '🔄' }, { type: 'emoji', val: '↔️' },
      { type: 'emoji', val: '↕️' }, { type: 'emoji', val: '①' }, { type: 'emoji', val: '②' },
      { type: 'emoji', val: '③' }, { type: 'emoji', val: '④' }, { type: 'emoji', val: '⑤' },
      { type: 'emoji', val: '❤️' }, { type: 'emoji', val: '🧡' }, { type: 'emoji', val: '💛' },
      { type: 'emoji', val: '💚' }, { type: 'emoji', val: '💙' }, { type: 'emoji', val: '💜' },
      { type: 'emoji', val: '🖤' }, { type: 'emoji', val: '🤍' }, { type: 'emoji', val: '💔' },
      { type: 'emoji', val: '❤️‍🔥' }, { type: 'emoji', val: '🌟' }, { type: 'emoji', val: '✨' },
    ],
  },
  {
    name: '感情・リアクション',
    items: [
      { type: 'emoji', val: '😀' }, { type: 'emoji', val: '😎' }, { type: 'emoji', val: '🤔' },
      { type: 'emoji', val: '👀' }, { type: 'emoji', val: '🫡' }, { type: 'emoji', val: '👍' },
      { type: 'emoji', val: '👎' }, { type: 'emoji', val: '👏' }, { type: 'emoji', val: '🙌' },
      { type: 'emoji', val: '🤝' }, { type: 'emoji', val: '✌️' }, { type: 'emoji', val: '👌' },
      { type: 'emoji', val: '👈' }, { type: 'emoji', val: '👉' }, { type: 'emoji', val: '👆' },
      { type: 'emoji', val: '👇' }, { type: 'emoji', val: '🥺' }, { type: 'emoji', val: '🤯' },
      { type: 'emoji', val: '🥳' }, { type: 'emoji', val: '😇' }, { type: 'emoji', val: '🤫' },
      { type: 'emoji', val: '🥱' }, { type: 'emoji', val: '😴' }, { type: 'emoji', val: '🔥' },
      { type: 'emoji', val: '🎉' }, { type: 'emoji', val: '💯' }, { type: 'emoji', val: '🧍' },
      { type: 'emoji', val: '🚶' },
    ],
  },
  {
    name: '自然・動物',
    items: [
      { type: 'emoji', val: '🐱' }, { type: 'emoji', val: '🐶' }, { type: 'emoji', val: '🦊' },
      { type: 'emoji', val: '🦝' }, { type: 'emoji', val: '🐻' }, { type: 'emoji', val: '🐼' },
      { type: 'emoji', val: '🐊' }, { type: 'emoji', val: '🐅' }, { type: 'emoji', val: '🐆' },
      { type: 'emoji', val: '🦓' }, { type: 'emoji', val: '🐘' }, { type: 'emoji', val: '🦏' },
      { type: 'emoji', val: '🐪' }, { type: 'emoji', val: '🦒' }, { type: 'emoji', val: '🐄' },
      { type: 'emoji', val: '🐖' }, { type: 'emoji', val: '🦌' }, { type: 'emoji', val: '🦉' },
      { type: 'emoji', val: '🕊️' }, { type: 'emoji', val: '🦆' }, { type: 'emoji', val: '🌳' },
      { type: 'emoji', val: '🌲' }, { type: 'emoji', val: '🌴' }, { type: 'emoji', val: '🌵' },
      { type: 'emoji', val: '🪵' }, { type: 'emoji', val: '🌿' }, { type: 'emoji', val: '🍀' },
      { type: 'emoji', val: '🍄' }, { type: 'emoji', val: '🛣️' }, { type: 'emoji', val: '🏞️' },
      { type: 'emoji', val: '☀️' }, { type: 'emoji', val: '☁️' }, { type: 'emoji', val: '☔' },
      { type: 'emoji', val: '❄️' }, { type: 'emoji', val: '💨' },
    ],
  },
  {
    name: '休憩・飲食物',
    items: [
      { type: 'emoji', val: '☕' }, { type: 'emoji', val: '🍵' }, { type: 'emoji', val: '🥤' },
      { type: 'emoji', val: '🧃' }, { type: 'emoji', val: '🍙' }, { type: 'emoji', val: '🍞' },
      { type: 'emoji', val: '🥪' }, { type: 'emoji', val: '🍜' }, { type: 'emoji', val: '🍛' },
      { type: 'emoji', val: '🍲' }, { type: 'emoji', val: '🥟' }, { type: 'emoji', val: '🍣' },
      { type: 'emoji', val: '🍢' }, { type: 'emoji', val: '🍱' }, { type: 'emoji', val: '🍦' },
      { type: 'emoji', val: '🍧' }, { type: 'emoji', val: '🍰' }, { type: 'emoji', val: '🍮' },
      { type: 'emoji', val: '🍩' }, { type: 'emoji', val: '🍺' }, { type: 'emoji', val: '🍻' },
    ],
  },
];