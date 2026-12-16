type MicrophoneSetupErrorCode =
  | 'INSECURE_CONTEXT'
  | 'GET_USER_MEDIA_UNSUPPORTED'
  | 'MEDIA_RECORDER_UNSUPPORTED';

class MicrophoneSetupError extends Error {
  constructor(public readonly code: MicrophoneSetupErrorCode) {
    super(code);
    this.name = 'MicrophoneSetupError';
  }
}

const AUDIO_MIME_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4;codecs=mp4a.40.2',
  'audio/mp4',
];

/**
 * Safari commonly prefers MP4 while Chromium prefers WebM. Use a format the
 * current browser advertises, or let the browser select its default.
 */
export async function createVoiceRecorder(): Promise<MediaRecorder> {
  if (!window.isSecureContext) {
    throw new MicrophoneSetupError('INSECURE_CONTEXT');
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new MicrophoneSetupError('GET_USER_MEDIA_UNSUPPORTED');
  }
  if (typeof MediaRecorder === 'undefined') {
    throw new MicrophoneSetupError('MEDIA_RECORDER_UNSUPPORTED');
  }

  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

  try {
    const mimeType = typeof MediaRecorder.isTypeSupported === 'function'
      ? AUDIO_MIME_TYPES.find((type) => MediaRecorder.isTypeSupported(type))
      : undefined;

    return mimeType
      ? new MediaRecorder(stream, { mimeType })
      : new MediaRecorder(stream);
  } catch (error) {
    stream.getTracks().forEach((track) => track.stop());
    throw error;
  }
}

export function stopRecorderStream(recorder: MediaRecorder | null | undefined) {
  recorder?.stream.getTracks().forEach((track) => track.stop());
}

export function getMicrophoneErrorMessage(error: unknown): string {
  if (!window.isSecureContext) {
    return 'Microphone requires HTTPS.';
  }

  if (error instanceof MicrophoneSetupError) {
    if (error.code === 'INSECURE_CONTEXT') return 'Microphone requires HTTPS.';
    return 'Voice recording is not supported by this browser. Please update your browser.';
  }

  const name = error instanceof DOMException
    ? error.name
    : typeof error === 'object' && error && 'name' in error
      ? String(error.name)
      : '';

  if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') {
    return 'Microphone permission denied. Allow it in site settings and try again.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No microphone found.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Microphone is unavailable or is being used by another app.';
  }
  if (name === 'NotSupportedError') {
    return 'Voice recording is not supported by this browser. Please update your browser.';
  }

  return 'Could not access the microphone.';
}

export function getVoiceRecordingType(recorder: MediaRecorder): string {
  return recorder.mimeType || 'audio/webm';
}

export function getVoiceFileExtension(mimeType: string): string {
  if (mimeType.includes('mp4') || mimeType.includes('aac')) return 'mp4';
  if (mimeType.includes('ogg')) return 'ogg';
  return 'webm';
}
