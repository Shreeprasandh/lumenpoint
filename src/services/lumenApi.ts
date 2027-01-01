import type { StudyPackPayload } from '../../server/handlers';

export interface TranscriptResponse {
  videoId: string;
  title: string;
  author: string;
  thumbnail: string;
  transcript: string;
  source: 'youtube' | 'manual';
  needsManualTranscript: boolean;
  message?: string;
}

export interface ChannelVideoItem {
  id: string;
  videoId: string;
  title: string;
  publishedAt: string;
  thumbnail: string;
}

export interface ChannelResponse {
  channelId: string;
  channelTitle: string;
  videos: ChannelVideoItem[];
}

async function postJson<T>(url: string, payload: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export function fetchVideoTranscript(urlOrId: string, fallbackText?: string, title?: string) {
  return postJson<TranscriptResponse>('/api/transcript', { urlOrId, fallbackText, title });
}

export function fetchChannelVideos(channelInput: string) {
  return postJson<ChannelResponse>('/api/channel', { channelInput });
}

export function generateStudyPack(title: string, transcript: string) {
  return postJson<StudyPackPayload>('/api/generate', {
    mode: 'full',
    title,
    transcript,
  });
}

export function askVideoTutor(
  title: string,
  transcript: string,
  question: string,
  history: { role: 'user' | 'assistant'; content: string }[]
) {
  return postJson<{ answer: string }>('/api/generate', {
    mode: 'chat',
    title,
    transcript,
    question,
    history,
  });
}
