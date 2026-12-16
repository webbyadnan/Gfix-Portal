import { useRef, useState, useCallback } from "react";
import { Mic, Square, Trash2, Send, Loader } from "lucide-react";
import { apiClient } from "../../api/client";
import { createVoiceRecorder, getMicrophoneErrorMessage, getVoiceFileExtension, getVoiceRecordingType, stopRecorderStream } from "../../lib/microphone";
import { useToast } from "./Toast";

interface VoiceNoteRecorderProps {
  onSend: (attachment: { url: string; type: string; name: string }) => void;
  disabled?: boolean;
}

type State = "idle" | "recording" | "recorded" | "uploading";

export default function VoiceNoteRecorder({ onSend, disabled }: VoiceNoteRecorderProps) {
  const toast = useToast();
  const [state, setState] = useState<State>("idle");
  const [seconds, setSeconds] = useState(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const mediaRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const startRecording = useCallback(async () => {
    let recorder: MediaRecorder | null = null;
    try {
      recorder = await createVoiceRecorder();
      const mimeType = getVoiceRecordingType(recorder);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      recorder.onstop = () => {
        stopRecorderStream(recorder);
        const b = new Blob(chunksRef.current, { type: mimeType });
        setBlob(b);
        setAudioUrl(URL.createObjectURL(b));
        setState("recorded");
      };
      recorder.start(250);
      mediaRef.current = recorder;
      setSeconds(0);
      setState("recording");
      timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
    } catch (error) {
      stopRecorderStream(recorder);
      console.error('[VoiceNoteRecorder] Microphone access failed.', error);
      toast.error(getMicrophoneErrorMessage(error));
    }
  }, [toast]);

  const stopRecording = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    mediaRef.current?.stop();
  }, []);

  const discard = useCallback(() => {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl(null);
    setBlob(null);
    setSeconds(0);
    setState("idle");
  }, [audioUrl]);

  const sendVoiceNote = useCallback(async () => {
    if (!blob) return;
    setState("uploading");
    try {
      const ext = getVoiceFileExtension(blob.type);
      const file = new File([blob], `voice-note-${Date.now()}.${ext}`, { type: blob.type });
      const formData = new FormData();
      formData.append("file", file);
      const { data } = await apiClient.post<{ url: string; name: string; type: string }>("/api/upload", formData, { headers: { "Content-Type": "multipart/form-data" } });
      onSend({ url: data.url, type: blob.type, name: data.name || `Voice Note.${ext}` });
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      setAudioUrl(null);
      setBlob(null);
      setSeconds(0);
      setState("idle");
    } catch (error) {
      setState("recorded");
      console.error('[VoiceNoteRecorder] Voice note upload failed.', error);
      toast.error("Failed to upload voice note. Please try again.");
    }
  }, [blob, audioUrl, onSend, toast]);

  const fmt = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`;

  if (state === "idle") {
    return (
      <button className="voice-btn" title="Record voice note" disabled={disabled} onClick={startRecording} style={btnStyle}>
        <Mic size={18} />
      </button>
    );
  }

  if (state === "recording") {
    return (
      <div style={rowStyle}>
        <span className="voice-pulse" style={{ width: 8, height: 8, borderRadius: "50%", background: "#ef4444", animation: "pulse 1s infinite" }} />
        <span style={{ fontSize: 13, color: "var(--text-muted)", minWidth: 36 }}>{fmt(seconds)}</span>
        <button className="voice-btn" title="Stop recording" onClick={stopRecording} style={{ ...btnStyle, background: "#ef4444", color: "#fff" }}>
          <Square size={16} fill="#fff" />
        </button>
      </div>
    );
  }

  if (state === "recorded") {
    return (
      <div style={{ ...rowStyle, gap: 6 }}>
        <audio src={audioUrl!} controls style={{ height: 32, maxWidth: 180 }} />
        <button title="Discard" onClick={discard} style={{ ...btnStyle, color: "var(--text-muted)" }}><Trash2 size={16} /></button>
        <button title="Send voice note" onClick={sendVoiceNote} style={{ ...btnStyle, background: "var(--accent)", color: "#fff" }}><Send size={16} /></button>
      </div>
    );
  }

  // uploading
  return (
    <div style={rowStyle}>
      <Loader size={18} style={{ animation: "spin 1s linear infinite" }} />
      <span style={{ fontSize: 12, color: "var(--text-muted)" }}>Uploading…</span>
    </div>
  );
}

const btnStyle: React.CSSProperties = { display: "flex", alignItems: "center", justifyContent: "center", width: 34, height: 34, borderRadius: "50%", border: "1px solid var(--border)", background: "transparent", cursor: "pointer", flexShrink: 0, transition: "background 0.15s" };
const rowStyle: React.CSSProperties = { display: "flex", alignItems: "center", gap: 8, padding: "0 4px" };
