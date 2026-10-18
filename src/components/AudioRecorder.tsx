'use client';

import React, { useEffect, useRef, useState } from 'react';

interface IWindow extends Window {
  webkitSpeechRecognition?: any;
  SpeechRecognition?: any;
}

interface AudioRecorderProps {
  onTranscript: (text: string) => void;
  isRecording: boolean;
  setIsRecording: (recording: boolean) => void;
}

export default function AudioRecorder({
  onTranscript,
  isRecording,
  setIsRecording,
}: AudioRecorderProps) {
  const recognitionRef = useRef<any>(null);
  const isRecordingRef = useRef(isRecording);
  const [interimText, setInterimText] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // isRecording の最新状態を ref で同期（再レンダリング時の abort ループを防止）
  useEffect(() => {
    isRecordingRef.current = isRecording;
  }, [isRecording]);

  useEffect(() => {
    const customWindow = window as unknown as IWindow;
    const SpeechRecognition =
      customWindow.SpeechRecognition || customWindow.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setErrorMessage('非対応ブラウザです（Chrome/Edge推奨）');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'ja-JP';
    recognition.continuous = true;
    recognition.interimResults = true; // リアルタイム認識を有効化

    recognition.onresult = (event: any) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; ++i) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          onTranscript(transcript);
          setInterimText('');
        } else {
          interim += transcript;
        }
      }
      if (interim) {
        setInterimText(interim);
      }
    };

    recognition.onerror = (event: any) => {
      console.warn('SpeechRecognition error:', event.error);
      if (event.error === 'not-allowed') {
        setErrorMessage('マイクの使用が許可されていません');
        setIsRecording(false);
      } else if (event.error === 'no-speech') {
        // 無音検知は無視
      } else {
        setErrorMessage(`エラー: ${event.error}`);
        setIsRecording(false);
      }
    };

    recognition.onend = () => {
      // ユーザーが手動停止していない場合は自動復帰
      if (isRecordingRef.current) {
        try {
          recognition.start();
        } catch {
          setIsRecording(false);
        }
      } else {
        setIsRecording(false);
        setInterimText('');
      }
    };

    recognitionRef.current = recognition;

    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.abort();
      }
    };
  }, [onTranscript, setIsRecording]); // isRecording を依存配列から除外

  const toggleRecording = () => {
    setErrorMessage(null);
    if (!recognitionRef.current) {
      alert('お使いのブラウザは音声認識に対応していません（Google Chrome / Edge 推奨）');
      return;
    }

    if (isRecording) {
      setIsRecording(false);
      isRecordingRef.current = false;
      recognitionRef.current.stop();
      setInterimText('');
    } else {
      setIsRecording(true);
      isRecordingRef.current = true;
      try {
        recognitionRef.current.start();
      } catch (err) {
        console.error('認識開始エラー:', err);
      }
    }
  };

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={toggleRecording}
          className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
            isRecording
              ? 'border-red-400 bg-red-50 text-red-600 animate-pulse ring-2 ring-red-200'
              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <span>{isRecording ? '⏹️' : '🎙️'}</span>
          <span>{isRecording ? '音声入力中（停止）' : '音声入力'}</span>
        </button>
        {errorMessage && (
          <span className="text-[11px] font-medium text-red-500">{errorMessage}</span>
        )}
      </div>

      {/* 発話中のリアルタイム表示 */}
      {isRecording && interimText && (
        <span className="text-[11px] text-slate-400 italic">
          認識中: 「{interimText}」
        </span>
      )}
    </div>
  );
}