import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import type { StudyPackPayload } from '../../server/handlers';

export interface SavedStudyPack {
  id: string;
  videoId: string;
  title: string;
  author: string;
  thumbnail: string;
  transcript: string;
  pack: StudyPackPayload;
  channelId?: string;
  isPublished: boolean;
  createdAt: string;
}

export interface CreatorChannel {
  id: string;
  channelId: string;
  channelTitle: string;
  createdAt: string;
}

export interface LocalUser {
  id: string;
  email: string;
  name: string;
}

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!)
  : null;

const LS_PACKS_KEY = 'lumenpoint_study_packs_v2';
const LS_CHANNELS_KEY = 'lumenpoint_creator_channels_v2';
const LS_USER_KEY = 'lumenpoint_local_user_v2';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export async function getCurrentUser(): Promise<LocalUser | null> {
  if (supabase) {
    const { data } = await supabase.auth.getUser();
    const u: User | null = data.user;
    if (!u) return null;
    return {
      id: u.id,
      email: u.email || '',
      name: (u.user_metadata?.full_name as string) || u.email?.split('@')[0] || 'Creator',
    };
  }
  return readJson<LocalUser | null>(LS_USER_KEY, null);
}

export async function signInCreator(email: string, password: string, isSignUp: boolean): Promise<{ user: LocalUser | null; error?: string }> {
  if (supabase) {
    const res = isSignUp
      ? await supabase.auth.signUp({ email, password })
      : await supabase.auth.signInWithPassword({ email, password });

    if (res.error) return { user: null, error: res.error.message };
    const u = res.data.user;
    if (!u || (isSignUp && !res.data.session)) {
      return { user: null, error: 'Account created — check your email to confirm your account before signing in.' };
    }
    return {
      user: {
        id: u.id,
        email: u.email || email,
        name: email.split('@')[0],
      },
    };
  }

  // Local mode sign-in (works immediately without Supabase keys)
  const localUser: LocalUser = {
    id: `local-${email.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
    email,
    name: email.split('@')[0] || 'Creator',
  };
  localStorage.setItem(LS_USER_KEY, JSON.stringify(localUser));
  return { user: localUser };
}

export async function signOutCreator(): Promise<void> {
  if (supabase) {
    await supabase.auth.signOut();
  }
  localStorage.removeItem(LS_USER_KEY);
}

export async function listSavedPacks(): Promise<SavedStudyPack[]> {
  if (supabase) {
    const { data, error } = await supabase
      .from('study_packs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(30);

    if (!error && data) {
      return data.map((row) => ({
        id: row.id as string,
        videoId: row.video_id as string,
        title: row.title as string,
        author: (row.author as string) || 'Creator',
        thumbnail: (row.thumbnail as string) || '',
        transcript: (row.transcript as string) || '',
        pack: row.pack_json as StudyPackPayload,
        channelId: (row.channel_id as string) || undefined,
        isPublished: Boolean(row.is_published),
        createdAt: row.created_at as string,
      }));
    }
  }
  return readJson<SavedStudyPack[]>(LS_PACKS_KEY, []);
}

export async function saveStudyPack(input: Omit<SavedStudyPack, 'id' | 'createdAt'>): Promise<SavedStudyPack> {
  const createdAt = new Date().toISOString();

  if (supabase) {
    const user = await getCurrentUser();
    if (user) {
      const { data: existingRow } = await supabase
        .from('study_packs')
        .select('id')
        .eq('user_id', user.id)
        .eq('video_id', input.videoId)
        .maybeSingle();

      const payload = {
        user_id: user.id,
        channel_id: input.channelId || null,
        video_id: input.videoId,
        title: input.title,
        author: input.author,
        thumbnail: input.thumbnail,
        transcript: input.transcript,
        pack_json: input.pack,
        is_published: input.isPublished,
      };

      const { data, error } = existingRow?.id
        ? await supabase.from('study_packs').update(payload).eq('id', existingRow.id).select().single()
        : await supabase.from('study_packs').insert(payload).select().single();

      if (!error && data) {
        return { ...input, id: data.id as string, createdAt: data.created_at as string };
      }
    }
  }

  const existing = readJson<SavedStudyPack[]>(LS_PACKS_KEY, []);
  const newPack: SavedStudyPack = {
    ...input,
    id: `pack-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt,
  };
  const deduped = existing.filter((p) => p.videoId !== input.videoId);
  localStorage.setItem(LS_PACKS_KEY, JSON.stringify([newPack, ...deduped].slice(0, 30)));
  return newPack;
}

export async function deleteStudyPack(id: string): Promise<void> {
  if (supabase) {
    const { error } = await supabase.from('study_packs').delete().eq('id', id);
    if (error) {
      throw new Error(error.message);
    }
  }
  const existing = readJson<SavedStudyPack[]>(LS_PACKS_KEY, []);
  localStorage.setItem(LS_PACKS_KEY, JSON.stringify(existing.filter((p) => p.id !== id)));
}

export async function listCreatorChannels(): Promise<CreatorChannel[]> {
  if (supabase) {
    const { data, error } = await supabase
      .from('creator_channels')
      .select('*')
      .order('created_at', { ascending: false });
    if (!error && data) {
      return data.map((row) => ({
        id: row.id as string,
        channelId: row.channel_id as string,
        channelTitle: row.channel_title as string,
        createdAt: row.created_at as string,
      }));
    }
  }
  return readJson<CreatorChannel[]>(LS_CHANNELS_KEY, []);
}

export async function saveCreatorChannel(channelId: string, channelTitle: string): Promise<CreatorChannel> {
  if (supabase) {
    const user = await getCurrentUser();
    if (user) {
      const { data, error } = await supabase
        .from('creator_channels')
        .upsert(
          { user_id: user.id, channel_id: channelId, channel_title: channelTitle },
          { onConflict: 'user_id,channel_id' }
        )
        .select()
        .single();
      if (!error && data) {
        return {
          id: data.id as string,
          channelId: data.channel_id as string,
          channelTitle: data.channel_title as string,
          createdAt: data.created_at as string,
        };
      }
    }
  }

  const existing = readJson<CreatorChannel[]>(LS_CHANNELS_KEY, []);
  const item: CreatorChannel = {
    id: `ch-${Date.now()}`,
    channelId,
    channelTitle,
    createdAt: new Date().toISOString(),
  };
  const deduped = existing.filter((c) => c.channelId !== channelId);
  localStorage.setItem(LS_CHANNELS_KEY, JSON.stringify([item, ...deduped]));
  return item;
}
