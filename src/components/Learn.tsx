import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  FileText,
  Loader2,
  Sparkles,
  Trash2,
  Youtube,
} from 'lucide-react';
import type { StudyPackPayload } from '../../server/handlers';
import {
  type SavedStudyPack,
  deleteStudyPack,
  listSavedPacks,
  saveStudyPack,
} from '../lib/storage';
import { fetchVideoTranscript, generateStudyPack } from '../services/lumenApi';
import CreatorStudio from './CreatorStudio';
import StudyWorkspace from './StudyWorkspace';

type StudioMode = 'learner' | 'creator';

interface ActiveSession {
  videoId: string;
  title: string;
  author: string;
  thumbnail: string;
  transcript: string;
  pack: StudyPackPayload;
  isSaved: boolean;
}

const DEMO_NOTES = {
  title: 'F1 2026 Power Unit Rules: The 50/50 Split Explained',
  author: 'Lumen Point Sample',
  text: `Formula 1's 2026 regulations completely reshape the power unit around a 50/50 split between the internal combustion engine (ICE) and electrical power. The complex MGU-H is removed to lower costs and attract new manufacturers, while the MGU-K electrical output triples from 120kW to 350kW. Because electrical energy is deployed so aggressively, thermal management and energy harvesting under braking become decisive. Teams must balance battery depletion on long straights with regeneration in heavy braking zones, alongside 100% sustainable synthetic fuels.`,
};

const Learn: React.FC = () => {
  const [mode, setMode] = useState<StudioMode>('learner');
  const [urlInput, setUrlInput] = useState('');
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [manualTitle, setManualTitle] = useState('');
  const [manualText, setManualText] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const [active, setActive] = useState<ActiveSession | null>(null);
  const [savedPacks, setSavedPacks] = useState<SavedStudyPack[]>([]);

  useEffect(() => {
    listSavedPacks().then((packs) => {
      setSavedPacks(packs);
      if (packs.length > 0 && !active) {
        const first = packs[0];
        setActive({
          videoId: first.videoId,
          title: first.title,
          author: first.author,
          thumbnail: first.thumbnail,
          transcript: first.transcript,
          pack: first.pack,
          isSaved: true,
        });
      }
    });
  }, []);

  const handleGenerateFromUrl = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const input = urlInput.trim();
    if (!input && !manualText.trim()) return;

    setErrorMsg('');
    setStatusMsg('Extracting video metadata & transcript...');
    setLoading(true);

    try {
      const tr = await fetchVideoTranscript(
        input,
        showPasteBox ? manualText : undefined,
        manualTitle || undefined
      );

      if (tr.needsManualTranscript && !manualText.trim()) {
        setShowPasteBox(true);
        setManualTitle(tr.title);
        setStatusMsg('');
        setErrorMsg(tr.message || 'Auto-captions unavailable. Paste transcript or notes below.');
        setLoading(false);
        return;
      }

      setStatusMsg('Synthesizing interactive mindmap, breakdown & quiz...');
      const pack = await generateStudyPack(tr.title, tr.transcript);

      setActive({
        videoId: tr.videoId,
        title: tr.title,
        author: tr.author,
        thumbnail: tr.thumbnail,
        transcript: tr.transcript,
        pack,
        isSaved: false,
      });
      setStatusMsg('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Something went wrong.');
      setStatusMsg('');
    } finally {
      setLoading(false);
    }
  };

  const handleRunDemo = async () => {
    setErrorMsg('');
    setLoading(true);
    setStatusMsg('Generating sample interactive study pack...');
    try {
      const pack = await generateStudyPack(DEMO_NOTES.title, DEMO_NOTES.text);
      setActive({
        videoId: 'demo-f1-2026',
        title: DEMO_NOTES.title,
        author: DEMO_NOTES.author,
        thumbnail: '',
        transcript: DEMO_NOTES.text,
        pack,
        isSaved: false,
      });
      setStatusMsg('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Demo generation failed.');
      setStatusMsg('');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveActive = async () => {
    if (!active) return;
    const saved = await saveStudyPack({
      videoId: active.videoId,
      title: active.title,
      author: active.author,
      thumbnail: active.thumbnail,
      transcript: active.transcript,
      pack: active.pack,
      isPublished: true,
    });
    setActive((prev) => (prev ? { ...prev, isSaved: true } : null));
    setSavedPacks((prev) => [saved, ...prev.filter((p) => p.videoId !== saved.videoId)]);
  };

  const handleDeletePack = async (id: string) => {
    await deleteStudyPack(id);
    setSavedPacks((prev) => prev.filter((p) => p.id !== id));
  };

  return (
    <div className="py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-10">
      {/* Section Header + Mode Switcher */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <span className="text-xs uppercase tracking-widest font-semibold text-[#B08401]">
            Interactive Learning Engine
          </span>
          <h2 className="text-4xl md:text-5xl font-bold text-[#3D1F0F] mt-1 tracking-tight">
            Lumen Studio
          </h2>
          <p className="text-[#683B2B]/80 mt-2 max-w-2xl text-sm md:text-base">
            Paste any YouTube video or study notes to generate an interactive mindmap, concept
            breakdown, quiz, and grounded AI tutor — or sign in as a Creator to visualize your
            entire channel.
          </p>
        </div>

        <div className="inline-flex p-1.5 rounded-2xl bg-[#F3ECE4] border border-[#683B2B]/15 self-start">
          <button
            onClick={() => setMode('learner')}
            className={`px-5 py-2.5 rounded-xl text-sm font-semibold transition-all flex items-center gap-2 ${
              mode === 'learner'
                ? 'bg-[#683B2B] text-white shadow-sm'
                : 'text-[#683B2B] hover:text-[#3D1F0F]'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            Learner Mode
          </button>
          <button
            onClick={() => setMode('creator')}
            className={`px-5 py-2.5 rounded-xl text-sm font-semibold transition-all flex items-center gap-2 ${
              mode === 'creator'
                ? 'bg-[#683B2B] text-white shadow-sm'
                : 'text-[#683B2B] hover:text-[#3D1F0F]'
            }`}
          >
            <Youtube className="w-4 h-4" />
            Creator Studio
          </button>
        </div>
      </div>

      {mode === 'creator' ? (
        <CreatorStudio
          onPublishedPack={(pack) => {
            setSavedPacks((prev) => [pack, ...prev.filter((p) => p.videoId !== pack.videoId)]);
            setActive({
              videoId: pack.videoId,
              title: pack.title,
              author: pack.author,
              thumbnail: pack.thumbnail,
              transcript: pack.transcript,
              pack: pack.pack,
              isSaved: true,
            });
            setMode('learner');
          }}
        />
      ) : (
        <div className="space-y-8">
          {/* Learner Input Card */}
          <form
            onSubmit={handleGenerateFromUrl}
            className="bg-white rounded-3xl border border-[#683B2B]/15 p-6 shadow-sm space-y-4"
          >
            <div className="flex flex-col md:flex-row gap-3">
              <div className="flex-1 relative">
                <Youtube className="w-5 h-5 text-[#683B2B]/50 absolute left-4 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="Paste any YouTube URL (e.g. https://www.youtube.com/watch?v=...) or Video ID"
                  className="w-full pl-12 pr-4 py-3.5 rounded-2xl border border-[#683B2B]/20 bg-[#FAF6F2]/50 text-sm text-[#3D1F0F] focus:outline-none focus:border-[#683B2B]"
                />
              </div>
              <button
                type="submit"
                disabled={loading || (!urlInput.trim() && !manualText.trim())}
                className="px-7 py-3.5 rounded-2xl bg-[#683B2B] text-white text-sm font-semibold hover:bg-[#3D1F0F] disabled:opacity-50 transition-colors flex items-center justify-center gap-2 shrink-0"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Generating...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-[#B08401]" />
                    Generate Mindmap
                  </>
                )}
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => setShowPasteBox(!showPasteBox)}
                  className="inline-flex items-center gap-1.5 text-[#683B2B] hover:text-[#B08401] font-medium"
                >
                  <FileText className="w-3.5 h-3.5" />
                  {showPasteBox ? 'Hide transcript/notes box' : 'Or paste transcript / study notes'}
                </button>
                <button
                  type="button"
                  onClick={handleRunDemo}
                  disabled={loading}
                  className="text-[#B08401] hover:underline font-semibold"
                >
                  Try instant sample (F1 2026)
                </button>
              </div>
              {statusMsg && <span className="text-[#683B2B] font-medium">{statusMsg}</span>}
            </div>

            {showPasteBox && (
              <div className="pt-2 space-y-3 border-t border-[#683B2B]/10">
                <input
                  type="text"
                  value={manualTitle}
                  onChange={(e) => setManualTitle(e.target.value)}
                  placeholder="Topic or Video Title (optional)"
                  className="w-full px-4 py-2.5 rounded-xl border border-[#683B2B]/20 text-sm focus:outline-none focus:border-[#683B2B]"
                />
                <textarea
                  rows={4}
                  value={manualText}
                  onChange={(e) => setManualText(e.target.value)}
                  placeholder="Paste transcript, lecture notes, or article text here..."
                  className="w-full p-3.5 rounded-xl border border-[#683B2B]/20 text-sm focus:outline-none focus:border-[#683B2B]"
                />
              </div>
            )}

            {errorMsg && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                {errorMsg}
              </div>
            )}
          </form>

          {/* Active Interactive Workspace */}
          {active && (
            <StudyWorkspace
              key={active.videoId + active.title}
              videoId={active.videoId}
              title={active.title}
              author={active.author}
              transcript={active.transcript}
              pack={active.pack}
              isSaved={active.isSaved}
              onSave={handleSaveActive}
            />
          )}

          {/* Saved Study Library */}
          {savedPacks.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-[#683B2B]/75">
                Saved Study Library ({savedPacks.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {savedPacks.map((item) => (
                  <div
                    key={item.id}
                    className="bg-white rounded-2xl border border-[#683B2B]/15 p-4 flex flex-col justify-between gap-3 hover:border-[#683B2B]/40 transition-colors"
                  >
                    <div
                      className="cursor-pointer"
                      onClick={() =>
                        setActive({
                          videoId: item.videoId,
                          title: item.title,
                          author: item.author,
                          thumbnail: item.thumbnail,
                          transcript: item.transcript,
                          pack: item.pack,
                          isSaved: true,
                        })
                      }
                    >
                      <div className="text-[11px] uppercase tracking-wider text-[#B08401] font-semibold">
                        {item.author}
                      </div>
                      <h4 className="text-sm font-bold text-[#3D1F0F] line-clamp-2 mt-0.5">
                        {item.title}
                      </h4>
                      <p className="text-xs text-[#683B2B]/75 line-clamp-2 mt-1">
                        {item.pack.summary}
                      </p>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-[#683B2B]/10">
                      <button
                        onClick={() =>
                          setActive({
                            videoId: item.videoId,
                            title: item.title,
                            author: item.author,
                            thumbnail: item.thumbnail,
                            transcript: item.transcript,
                            pack: item.pack,
                            isSaved: true,
                          })
                        }
                        className="text-xs font-semibold text-[#683B2B] hover:text-[#B08401]"
                      >
                        Open Workspace →
                      </button>
                      <button
                        onClick={() => handleDeletePack(item.id)}
                        className="p-1.5 text-[#683B2B]/50 hover:text-red-600"
                        title="Remove from library"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default Learn;
