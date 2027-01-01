import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Link2,
  Loader2,
  LogOut,
  Sparkles,
  UserCheck,
  Youtube,
} from 'lucide-react';
import {
  type CreatorChannel,
  type LocalUser,
  type SavedStudyPack,
  getCurrentUser,
  isSupabaseConfigured,
  listCreatorChannels,
  saveCreatorChannel,
  saveStudyPack,
  signInCreator,
  signOutCreator,
} from '../lib/storage';
import {
  type ChannelVideoItem,
  fetchChannelVideos,
  fetchVideoTranscript,
  generateStudyPack,
} from '../services/lumenApi';

interface CreatorStudioProps {
  onPublishedPack: (pack: SavedStudyPack) => void;
}

const CreatorStudio: React.FC<CreatorStudioProps> = ({ onPublishedPack }) => {
  const [user, setUser] = useState<LocalUser | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [channelInput, setChannelInput] = useState('@LumenPoint');
  const [channels, setChannels] = useState<CreatorChannel[]>([]);
  const [videos, setVideos] = useState<ChannelVideoItem[]>([]);
  const [activeChannelTitle, setActiveChannelTitle] = useState('');
  const [activeChannelId, setActiveChannelId] = useState('');
  const [channelLoading, setChannelLoading] = useState(false);
  const [channelError, setChannelError] = useState('');

  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [publishedIds, setPublishedIds] = useState<Record<string, boolean>>({});
  const [manualVideo, setManualVideo] = useState<ChannelVideoItem | null>(null);
  const [manualTranscript, setManualTranscript] = useState('');

  useEffect(() => {
    getCurrentUser().then(setUser);
    listCreatorChannels().then(setChannels);
  }, []);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const res = await signInCreator(email.trim(), password || 'local-demo', isSignUp);
      if (res.error) {
        setAuthError(res.error);
      } else if (res.user) {
        setUser(res.user);
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOutCreator();
    setUser(null);
  };

  const handleLoadChannel = async (inputOverride?: string) => {
    const query = (inputOverride ?? channelInput).trim();
    if (!query) return;
    setChannelError('');
    setChannelLoading(true);
    try {
      const res = await fetchChannelVideos(query);
      setActiveChannelId(res.channelId);
      setActiveChannelTitle(res.channelTitle);
      setVideos(res.videos);
      const saved = await saveCreatorChannel(res.channelId, res.channelTitle);
      setChannels((prev) => [saved, ...prev.filter((c) => c.channelId !== saved.channelId)]);
    } catch (err) {
      setChannelError(err instanceof Error ? err.message : 'Failed to load channel');
    } finally {
      setChannelLoading(false);
    }
  };

  const handleVisualizeVideo = async (video: ChannelVideoItem, fallbackText?: string) => {
    setGeneratingId(video.videoId);
    setChannelError('');
    try {
      const tr = await fetchVideoTranscript(video.videoId, fallbackText, video.title);
      if (tr.needsManualTranscript && !fallbackText) {
        setManualVideo(video);
        setGeneratingId(null);
        return;
      }

      const pack = await generateStudyPack(tr.title || video.title, tr.transcript);
      const saved = await saveStudyPack({
        videoId: video.videoId,
        title: tr.title || video.title,
        author: activeChannelTitle || tr.author,
        thumbnail: video.thumbnail,
        transcript: tr.transcript,
        pack,
        channelId: activeChannelId || undefined,
        isPublished: true,
      });

      setPublishedIds((prev) => ({ ...prev, [video.videoId]: true }));
      setManualVideo(null);
      setManualTranscript('');
      onPublishedPack(saved);
    } catch (err) {
      setChannelError(err instanceof Error ? err.message : 'Failed to visualize video');
    } finally {
      setGeneratingId(null);
    }
  };

  if (!user) {
    return (
      <div className="max-w-lg mx-auto bg-white rounded-3xl border border-[#683B2B]/15 p-8 shadow-sm">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 rounded-2xl bg-[#3D1F0F] text-[#FAF6F2] flex items-center justify-center">
            <Youtube className="w-5 h-5 text-[#B08401]" />
          </div>
          <div>
            <h3 className="text-xl font-bold text-[#3D1F0F]">Creator Studio Sign In</h3>
            <p className="text-xs text-[#683B2B]/75">
              Link your YouTube channel and publish interactive mindmaps for your audience.
            </p>
          </div>
        </div>

        <div className="mt-4 mb-5 px-3 py-2 rounded-xl bg-[#FAF6F2] border border-[#683B2B]/15 text-xs text-[#683B2B]">
          {isSupabaseConfigured
            ? 'Connected to Supabase Auth & Cloud Database.'
            : 'Running in Local Mode (instant sign-in). Add VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY to sync to cloud.'}
        </div>

        <form onSubmit={handleAuth} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#683B2B] mb-1">
              Creator Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="creator@channel.com"
              className="w-full px-4 py-2.5 rounded-xl border border-[#683B2B]/20 text-sm focus:outline-none focus:border-[#683B2B]"
            />
          </div>

          {isSupabaseConfigured && (
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#683B2B] mb-1">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-4 py-2.5 rounded-xl border border-[#683B2B]/20 text-sm focus:outline-none focus:border-[#683B2B]"
              />
            </div>
          )}

          {authError && <p className="text-xs text-red-600">{authError}</p>}

          <button
            type="submit"
            disabled={authLoading}
            className="w-full py-3 rounded-xl bg-[#683B2B] text-white text-sm font-semibold hover:bg-[#3D1F0F] transition-colors flex items-center justify-center gap-2"
          >
            {authLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserCheck className="w-4 h-4" />}
            {isSignUp ? 'Create Creator Account' : 'Enter Creator Studio'}
          </button>

          {isSupabaseConfigured && (
            <button
              type="button"
              onClick={() => setIsSignUp(!isSignUp)}
              className="w-full text-xs text-[#683B2B] hover:underline"
            >
              {isSignUp ? 'Already have an account? Sign in' : 'New creator? Create an account'}
            </button>
          )}
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Creator Header */}
      <div className="bg-white rounded-3xl border border-[#683B2B]/15 p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs uppercase tracking-wider text-[#B08401] font-semibold">
            Creator Workspace · {isSupabaseConfigured ? 'Cloud Sync' : 'Local Mode'}
          </div>
          <h3 className="text-xl font-bold text-[#3D1F0F]">Welcome, {user.name}</h3>
          <p className="text-xs text-[#683B2B]/75">{user.email}</p>
        </div>

        <button
          onClick={handleSignOut}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#683B2B]/20 text-xs font-medium text-[#683B2B] hover:bg-[#FAF6F2]"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </div>

      {/* Link Channel Bar */}
      <div className="bg-white rounded-3xl border border-[#683B2B]/15 p-6 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#3D1F0F]">
          <Link2 className="w-4 h-4 text-[#B08401]" />
          Link YouTube Channel (Free RSS Sync — No API Quota Needed)
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={channelInput}
            onChange={(e) => setChannelInput(e.target.value)}
            placeholder="Paste @handle, youtube.com/@channel, or UC... Channel ID"
            className="flex-1 px-4 py-3 rounded-xl border border-[#683B2B]/20 text-sm focus:outline-none focus:border-[#683B2B]"
          />
          <button
            onClick={() => handleLoadChannel()}
            disabled={channelLoading}
            className="px-6 py-3 rounded-xl bg-[#683B2B] text-white text-sm font-semibold hover:bg-[#3D1F0F] disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {channelLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Youtube className="w-4 h-4" />}
            Fetch Channel Videos
          </button>
        </div>

        {channels.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs text-[#683B2B]/70">Linked:</span>
            {channels.map((c) => (
              <button
                key={c.id}
                onClick={() => {
                  setChannelInput(c.channelId);
                  handleLoadChannel(c.channelId);
                }}
                className="text-xs px-3 py-1 rounded-full bg-[#FAF6F2] border border-[#683B2B]/20 text-[#683B2B] hover:bg-[#683B2B] hover:text-white transition-colors"
              >
                {c.channelTitle}
              </button>
            ))}
          </div>
        )}

        {channelError && <p className="text-xs text-red-600">{channelError}</p>}
      </div>

      {/* Manual Transcript Modal/Inline Box if a creator video has captions disabled */}
      {manualVideo && (
        <div className="bg-[#FAF6F2] rounded-3xl border border-[#B08401]/40 p-6 space-y-3">
          <div className="text-sm font-semibold text-[#3D1F0F]">
            Captions unavailable for “{manualVideo.title}” — paste your script or notes below:
          </div>
          <textarea
            rows={5}
            value={manualTranscript}
            onChange={(e) => setManualTranscript(e.target.value)}
            placeholder="Paste video script, transcript, or key bullet points..."
            className="w-full p-3 rounded-xl border border-[#683B2B]/20 bg-white text-sm focus:outline-none focus:border-[#683B2B]"
          />
          <div className="flex gap-3">
            <button
              onClick={() => handleVisualizeVideo(manualVideo, manualTranscript)}
              disabled={!manualTranscript.trim() || generatingId === manualVideo.videoId}
              className="px-4 py-2 rounded-xl bg-[#683B2B] text-white text-xs font-semibold hover:bg-[#3D1F0F] disabled:opacity-50"
            >
              Generate &amp; Publish
            </button>
            <button
              onClick={() => {
                setManualVideo(null);
                setManualTranscript('');
              }}
              className="px-4 py-2 rounded-xl border border-[#683B2B]/20 text-xs text-[#683B2B]"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Channel Videos Grid */}
      {videos.length > 0 && (
        <div className="space-y-3">
          <h4 className="text-sm font-semibold text-[#3D1F0F]">
            Recent Videos from {activeChannelTitle} ({videos.length})
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {videos.map((v) => {
              const isBusy = generatingId === v.videoId;
              const isDone = publishedIds[v.videoId];
              return (
                <div
                  key={v.videoId}
                  className="bg-white rounded-2xl border border-[#683B2B]/15 overflow-hidden flex flex-col"
                >
                  <img
                    src={v.thumbnail}
                    alt={v.title}
                    className="w-full aspect-video object-cover bg-[#FAF6F2]"
                  />
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <h5 className="text-sm font-semibold text-[#3D1F0F] line-clamp-2">{v.title}</h5>
                    <button
                      onClick={() => handleVisualizeVideo(v)}
                      disabled={isBusy}
                      className={`w-full py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                        isDone
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'bg-[#683B2B] text-white hover:bg-[#3D1F0F]'
                      }`}
                    >
                      {isBusy ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          Generating Visuals...
                        </>
                      ) : isDone ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Published · Open in Learner View
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-3.5 h-3.5" />
                          Visualize &amp; Publish
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default CreatorStudio;
