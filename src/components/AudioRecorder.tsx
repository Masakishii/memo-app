'use client';

import React, { useEffect, useRef } from 'react';

// Web Speech API の型定義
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

  useEffect(() => {
    const customWindow = window as unknown as IWindow;
    const SpeechRecognition =
      customWindow.SpeechRecognition || customWindow.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      console.warn('このブラウザは Web Speech API に対応していません。');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'ja-JP';
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event: any) => {
      let finalTranscript = '';
      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          finalTranscript += event.results[i][0].transcript;
        }
      }
      if (finalTranscript) {
        onTranscript(finalTranscript);
      }
    };

    recognition.onerror = (event: any) => {
      console.error('Speech recognition error:', event.error);
      setIsRecording(false);
    };

    recognition.onend = () => {
      setIsRecording(false);
    };

    recognitionRef.current = recognition;

    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.abort();
      }
    };
  }, [onTranscript, setIsRecording]);

  const toggleRecording = () => {
    if (!recognitionRef.current) {
      alert('お使いのブラウザは音声認識に対応していません。（Chrome / Edge 推奨）');
      return;
    }

    if (isRecording) {
      recognitionRef.current.stop();
      setIsRecording(false);
    } else {
      try {
        recognitionRef.current.start();
        setIsRecording(true);
      } catch (err) {
        console.error('認識開始エラー:', err);
      }
    }
  };

  return (
    <button
      type="button"
      onClick={toggleRecording}
      className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
        isRecording
          ? 'border-red-400 bg-red-50 text-red-600 animate-pulse'
          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
      }`}
    >
      <span>{isRecording ? '⏹️' : '🎙️'}</span>
      <span>{isRecording ? '音声認識中...' : '音声入力'}</span>
    </button>
  );
}