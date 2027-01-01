import React, { useState } from 'react';
import {
  BookmarkCheck,
  BookmarkPlus,
  Brain,
  CheckCircle2,
  GitBranch,
  HelpCircle,
  ListChecks,
  MessageSquare,
  Send,
  XCircle,
} from 'lucide-react';
import type { StudyPackPayload } from '../../server/handlers';
import { askVideoTutor } from '../services/lumenApi';
import MindmapCanvas from './MindmapCanvas';

interface StudyWorkspaceProps {
  videoId: string;
  title: string;
  author: string;
  transcript: string;
  pack: StudyPackPayload;
  isSaved?: boolean;
  onSave?: () => Promise<void> | void;
}

type DockTab = 'mindmap' | 'breakdown' | 'quiz' | 'chat';

function cleanTutorText(raw: string): string {
  return raw
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/^\s*\*\s+/gm, '• ')
    .replace(/\*/g, '')
    .trim();
}

const StudyWorkspace: React.FC<StudyWorkspaceProps> = ({
  videoId,
  title,
  author,
  transcript,
  pack,
  isSaved = false,
  onSave,
}) => {
  const [activeTab, setActiveTab] = useState<DockTab>('mindmap');
  const [saving, setSaving] = useState(false);

  // Quiz state
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});

  // Chat state
  const [messages, setMessages] = useState<{ role: 'user' | 'assistant'; content: string }[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  const isRealYouTubeId = /^[a-zA-Z0-9_-]{11}$/.test(videoId);

  const handleSave = async () => {
    if (!onSave || saving) return;
    setSaving(true);
    try {
      await onSave();
    } finally {
      setSaving(false);
    }
  };

  const handleSendChat = async (questionOverride?: string) => {
    const q = (questionOverride ?? chatInput).trim();
    if (!q || chatLoading) return;

    const nextHistory = [...messages, { role: 'user' as const, content: q }];
    setMessages(nextHistory);
    if (!questionOverride) setChatInput('');
    setChatLoading(true);

    try {
      const res = await askVideoTutor(title, transcript, q, nextHistory);
      setMessages((prev) => [...prev, { role: 'assistant', content: res.answer }]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: err instanceof Error ? `Error: ${err.message}` : 'Unable to reach AI tutor.',
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const tabs: { id: DockTab; label: string; icon: React.ReactNode }[] = [
    { id: 'mindmap', label: 'Mindmap', icon: <GitBranch className="w-4 h-4" /> },
    { id: 'breakdown', label: 'Breakdown', icon: <ListChecks className="w-4 h-4" /> },
    { id: 'quiz', label: 'Quiz', icon: <HelpCircle className="w-4 h-4" /> },
    { id: 'chat', label: 'Ask AI', icon: <MessageSquare className="w-4 h-4" /> },
  ];

  const quizScore = pack.quiz.reduce(
    (acc, q, idx) => (selectedAnswers[idx] === q.correctIndex ? acc + 1 : acc),
    0
  );

  return (
    <div className="bg-white rounded-3xl border border-[#683B2B]/15 shadow-sm overflow-hidden">
      {/* Header Bar */}
      <div className="px-6 py-4 border-b border-[#683B2B]/10 bg-[#FAF6F2]/70 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="text-xs uppercase tracking-wider text-[#B08401] font-semibold">
            {author}
          </div>
          <h3 className="text-lg md:text-xl font-bold text-[#3D1F0F] truncate">{title}</h3>
        </div>
        {onSave && (
          <button
            onClick={handleSave}
            disabled={saving || isSaved}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-colors ${
              isSaved
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-[#683B2B] text-white hover:bg-[#3D1F0F]'
            }`}
          >
            {isSaved ? (
              <>
                <BookmarkCheck className="w-4 h-4" />
                Saved to Library
              </>
            ) : (
              <>
                <BookmarkPlus className="w-4 h-4" />
                {saving ? 'Saving...' : 'Save Study Pack'}
              </>
            )}
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left: Video / Summary */}
        <div className="lg:col-span-5 p-6 border-b lg:border-b-0 lg:border-r border-[#683B2B]/10 space-y-5 bg-[#FAF6F2]/30">
          {isRealYouTubeId ? (
            <div className="aspect-video rounded-2xl overflow-hidden bg-black shadow-sm">
              <iframe
                src={`https://www.youtube.com/embed/${videoId}`}
                title={title}
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          ) : (
            <div className="p-5 rounded-2xl bg-[#3D1F0F] text-[#FAF6F2] flex items-center gap-3">
              <Brain className="w-6 h-6 text-[#B08401] shrink-0" />
              <div>
                <div className="text-xs uppercase tracking-wider opacity-75">Custom Study Input</div>
                <div className="text-sm font-medium">Generated from your transcript / notes</div>
              </div>
            </div>
          )}

          <div>
            <h4 className="text-xs uppercase tracking-wider font-semibold text-[#683B2B]/70 mb-2">
              Core Thesis
            </h4>
            <p className="text-sm text-[#3D1F0F] leading-relaxed">{pack.summary}</p>
          </div>

          <div>
            <h4 className="text-xs uppercase tracking-wider font-semibold text-[#683B2B]/70 mb-2">
              Key Takeaways
            </h4>
            <ul className="space-y-2">
              {pack.keyTakeaways.map((point, idx) => (
                <li key={idx} className="flex items-start gap-2 text-sm text-[#3D1F0F]/90">
                  <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#B08401] shrink-0" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Right: 4-Tab Knowledge Dock */}
        <div className="lg:col-span-7 flex flex-col">
          <div className="flex border-b border-[#683B2B]/15 bg-[#FAF6F2]/50 overflow-x-auto">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-5 py-3.5 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
                  activeTab === tab.id
                    ? 'border-[#683B2B] text-[#3D1F0F] bg-white'
                    : 'border-transparent text-[#683B2B]/70 hover:text-[#3D1F0F]'
                }`}
              >
                {tab.icon}
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex-1">
            {activeTab === 'mindmap' && (
              <MindmapCanvas
                nodes={pack.mindmap.nodes}
                edges={pack.mindmap.edges}
                title={title}
              />
            )}

            {activeTab === 'breakdown' && (
              <div className="p-6 space-y-4 max-h-[480px] overflow-y-auto">
                <h4 className="text-sm font-semibold text-[#3D1F0F]">
                  Step-by-Step Concept Flow
                </h4>
                <div className="space-y-3">
                  {pack.conceptFlow.map((step) => (
                    <div
                      key={step.step}
                      className="p-4 rounded-2xl border border-[#683B2B]/15 bg-[#FAF6F2]/60 flex gap-4"
                    >
                      <div className="w-8 h-8 rounded-full bg-[#683B2B] text-white flex items-center justify-center text-xs font-bold shrink-0">
                        {step.step}
                      </div>
                      <div>
                        <h5 className="text-sm font-semibold text-[#3D1F0F]">{step.title}</h5>
                        <p className="text-xs text-[#683B2B]/85 mt-1 leading-relaxed">
                          {step.explanation}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'quiz' && (
              <div className="p-6 space-y-5 max-h-[480px] overflow-y-auto">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-[#3D1F0F]">Active Recall Check</h4>
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#FAF6F2] text-[#683B2B] border border-[#683B2B]/15">
                    Score: {quizScore} / {pack.quiz.length}
                  </span>
                </div>

                {pack.quiz.map((q, qIdx) => {
                  const picked = selectedAnswers[qIdx];
                  const answered = picked !== undefined;
                  return (
                    <div
                      key={qIdx}
                      className="p-4 rounded-2xl border border-[#683B2B]/15 bg-[#FAF6F2]/40 space-y-3"
                    >
                      <p className="text-sm font-semibold text-[#3D1F0F]">
                        {qIdx + 1}. {q.question}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {q.options.map((opt, oIdx) => {
                          const isCorrect = oIdx === q.correctIndex;
                          const isSelected = picked === oIdx;
                          let style =
                            'border-[#683B2B]/20 bg-white text-[#3D1F0F] hover:border-[#683B2B]';
                          if (answered) {
                            if (isCorrect) {
                              style = 'border-emerald-500 bg-emerald-50 text-emerald-900';
                            } else if (isSelected) {
                              style = 'border-red-400 bg-red-50 text-red-900';
                            } else {
                              style = 'border-[#683B2B]/10 bg-white/50 text-[#683B2B]/60';
                            }
                          }
                          return (
                            <button
                              key={oIdx}
                              onClick={() =>
                                setSelectedAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))
                              }
                              className={`text-left text-xs p-3 rounded-xl border transition-colors flex items-center justify-between gap-2 ${style}`}
                            >
                              <span>{opt}</span>
                              {answered && isCorrect && (
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                              )}
                              {answered && isSelected && !isCorrect && (
                                <XCircle className="w-4 h-4 text-red-500 shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                      {answered && (
                        <p className="text-xs text-[#683B2B] bg-white p-2.5 rounded-lg border border-[#683B2B]/10">
                          {q.explanation}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {activeTab === 'chat' && (
              <div className="flex flex-col h-[480px]">
                <div className="flex-1 p-5 overflow-y-auto space-y-3">
                  {messages.length === 0 && (
                    <div className="space-y-3">
                      <p className="text-xs text-[#683B2B]/75">
                        Ask anything about this video. Responses are grounded in the transcript.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {[
                          'Explain the core mechanism simply',
                          'What are the biggest trade-offs mentioned?',
                          'Give me a real-world analogy for this',
                        ].map((suggestion) => (
                          <button
                            key={suggestion}
                            onClick={() => handleSendChat(suggestion)}
                            className="text-xs px-3 py-1.5 rounded-full bg-[#FAF6F2] border border-[#683B2B]/20 text-[#683B2B] hover:bg-[#683B2B] hover:text-white transition-colors"
                          >
                            {suggestion}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {messages.map((m, idx) => (
                    <div
                      key={idx}
                      className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                          m.role === 'user'
                            ? 'bg-[#683B2B] text-white'
                            : 'bg-[#FAF6F2] text-[#3D1F0F] border border-[#683B2B]/15'
                        }`}
                      >
                        {m.role === 'assistant' ? cleanTutorText(m.content) : m.content}
                      </div>
                    </div>
                  ))}
                  {chatLoading && (
                    <div className="text-xs text-[#683B2B]/70 italic">Thinking from transcript...</div>
                  )}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSendChat();
                  }}
                  className="p-3 border-t border-[#683B2B]/15 flex gap-2 bg-[#FAF6F2]/50"
                >
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Ask a question about this video..."
                    className="flex-1 px-4 py-2.5 rounded-xl border border-[#683B2B]/20 bg-white text-sm text-[#3D1F0F] focus:outline-none focus:border-[#683B2B]"
                  />
                  <button
                    type="submit"
                    disabled={chatLoading || !chatInput.trim()}
                    className="px-4 py-2.5 rounded-xl bg-[#683B2B] text-white hover:bg-[#3D1F0F] disabled:opacity-50 transition-colors"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default StudyWorkspace;
