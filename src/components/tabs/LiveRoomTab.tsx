import React, { useState, useEffect } from 'react';
import { WordCloudItem, LivePoll, LiveRoomConfig, MascotType } from '../../types';
import {
  Send,
  Sparkles,
  BarChart2,
  MessageSquare,
  Maximize2,
  Minimize2,
  Copy,
  Check,
  Trash2,
  Edit3,
  Plus,
  X,
  PauseCircle,
  PlayCircle,
  ExternalLink,
  QrCode,
  RotateCcw,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { sound } from '../../services/soundService';
import confetti from 'canvas-confetti';

interface LiveRoomTabProps {
  wordCloud: WordCloudItem[];
  poll: LivePoll;
  liveConfig: LiveRoomConfig;
  selectedClass: string;
  onUpdateWordCloud: (items: WordCloudItem[]) => void;
  onUpdatePoll: (poll: LivePoll) => void;
  onUpdateLiveConfig: (config: LiveRoomConfig) => void;
  onSubmitWord: (word: string) => Promise<void> | void;
  onVotePoll: (optionIndex: number) => Promise<void> | void;
  mascot: MascotType;
}

const POLL_COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4'];

export const LiveRoomTab: React.FC<LiveRoomTabProps> = ({
  wordCloud,
  poll,
  liveConfig,
  selectedClass,
  onUpdateWordCloud,
  onUpdatePoll,
  onUpdateLiveConfig,
  onSubmitWord,
  onVotePoll,
  mascot,
}) => {
  const [newWordInput, setNewWordInput] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Edit WordCloud Question state
  const [isEditingPrompt, setIsEditingPrompt] = useState(false);
  const [promptDraft, setPromptDraft] = useState(liveConfig.wordCloudQuestion);

  // Edit Poll state
  const [isEditingPoll, setIsEditingPoll] = useState(false);
  const [pollQuestionDraft, setPollQuestionDraft] = useState(poll.question);
  const [pollOptionsDraft, setPollOptionsDraft] = useState<string[]>(poll.options.map((o) => o.label));

  useEffect(() => {
    setIsEditingPrompt(false);
    setIsEditingPoll(false);
    setNewWordInput('');
  }, [selectedClass]);

  useEffect(() => {
    setPromptDraft(liveConfig.wordCloudQuestion);
  }, [liveConfig.wordCloudQuestion, selectedClass]);

  useEffect(() => {
    setPollQuestionDraft(poll.question);
    setPollOptionsDraft(poll.options.map((o) => o.label));
  }, [poll, selectedClass]);

  const mascotEmoji = mascot === 'chicken' ? '🐔' : '🐷';
  const activeMode = liveConfig.activeMode;

  const classQuery = selectedClass ? `&class=${encodeURIComponent(selectedClass)}` : '';
  const liveStudentUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?role=student&tab=live${classQuery}`
      : `https://khunmootuang.web.app/?role=student&tab=live${classQuery}`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(liveStudentUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleAddWord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWordInput.trim()) return;

    const cleanWord = newWordInput.trim();
    setNewWordInput('');
    sound.playCoin();
    confetti({
      particleCount: 40,
      spread: 60,
      origin: { y: 0.8 },
    });
    await onSubmitWord(cleanWord);
  };

  const handleVotePoll = async (index: number) => {
    sound.playTap();
    await onVotePoll(index);
  };

  const handleSavePrompt = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = promptDraft.trim();
    if (!trimmed) return;
    onUpdateLiveConfig({ ...liveConfig, wordCloudQuestion: trimmed });
    setIsEditingPrompt(false);
  };

  const handleOpenPollEditor = () => {
    setPollQuestionDraft(poll.question);
    setPollOptionsDraft(poll.options.map((o) => o.label));
    setIsEditingPoll(true);
  };

  const handleSavePoll = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanQ = pollQuestionDraft.trim() || poll.question;
    const validOpts = pollOptionsDraft
      .map((lbl) => lbl.trim())
      .filter(Boolean);
    if (validOpts.length < 2) return;

    const nextOptions = validOpts.map((label, idx) => {
      const existing = poll.options[idx];
      return {
        label,
        count: existing && existing.label === label ? existing.count : 0,
        color: POLL_COLORS[idx % POLL_COLORS.length],
      };
    });

    const totalVotes = nextOptions.reduce((sum, o) => sum + o.count, 0);
    onUpdatePoll({
      question: cleanQ,
      options: nextOptions,
      totalVotes,
    });
    setIsEditingPoll(false);
  };

  const handleResetPollVotes = () => {
    onUpdatePoll({
      ...poll,
      options: poll.options.map((o) => ({ ...o, count: 0 })),
      totalVotes: 0,
    });
  };

  const maxWordCount = Math.max(...wordCloud.map((w) => w.count), 1);

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-bold bg-purple-100 text-purple-800 px-2.5 py-0.5 rounded-full flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-purple-600" />
              ระบบไลฟ์หน้าห้อง (Interactive Projector Screen)
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-800 m-0">
            หน้าจอขึ้นโปรเจกเตอร์สด: WordCloud & โพลล์ความเห็น 📡
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            เปิดฉายขึ้นจอหน้าห้อง ให้นักเรียนสแกน QR Code ส่งคำตอบและโหวตแบบเรียลไทม์
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Open / Pause Toggle */}
          <button
            type="button"
            onClick={() => onUpdateLiveConfig({ ...liveConfig, isOpen: !liveConfig.isOpen })}
            className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all ${
              liveConfig.isOpen
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
            }`}
          >
            {liveConfig.isOpen ? (
              <>
                <PauseCircle className="w-4 h-4" />
                กำลังเปิดรับคำตอบ
              </>
            ) : (
              <>
                <PlayCircle className="w-4 h-4" />
                พักรับคำตอบอยู่
              </>
            )}
          </button>

          {/* Mode Selector */}
          <div className="flex items-center bg-slate-100 p-1 rounded-2xl border border-slate-200 text-xs">
            <button
              type="button"
              onClick={() => onUpdateLiveConfig({ ...liveConfig, activeMode: 'wordcloud' })}
              className={`px-3.5 py-2 rounded-xl font-bold transition-all flex items-center gap-1.5 ${
                activeMode === 'wordcloud'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              WordCloud สด
            </button>
            <button
              type="button"
              onClick={() => onUpdateLiveConfig({ ...liveConfig, activeMode: 'poll' })}
              className={`px-3.5 py-2 rounded-xl font-bold transition-all flex items-center gap-1.5 ${
                activeMode === 'poll'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart2 className="w-3.5 h-3.5" />
              โพลล์คำถามหน้าห้อง
            </button>
          </div>

          {/* Fullscreen Projector Button */}
          <button
            type="button"
            onClick={() => setIsFullscreen(true)}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            ฉายเต็มจอ
          </button>
        </div>
      </div>

      {/* Main Projector Screen Frame */}
      <div
        className={
          isFullscreen
            ? 'fixed inset-0 z-50 bg-slate-950 text-white p-6 sm:p-10 flex flex-col justify-between overflow-y-auto'
            : 'bg-slate-950 text-white rounded-3xl p-6 sm:p-8 shadow-2xl border-4 border-slate-800 relative overflow-hidden'
        }
      >
        {/* Background ambient lighting */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-purple-600/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-96 h-96 bg-rose-600/10 rounded-full blur-3xl pointer-events-none" />

        {/* Top Info Bar */}
        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between pb-6 border-b border-white/10 gap-4">
          <div className="flex items-start gap-3 flex-1">
            <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center text-3xl shadow-inner shrink-0">
              {mascotEmoji}
            </div>
            <div className="flex-1">
              <div className="text-xs text-amber-300 font-bold uppercase tracking-wider flex items-center gap-2 flex-wrap">
                <span className="flex items-center gap-1.5">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      liveConfig.isOpen ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                    }`}
                  />
                  LIVE SCREEN • ห้อง {selectedClass}
                </span>
                {!liveConfig.isOpen && (
                  <span className="bg-amber-500/20 text-amber-200 px-2 py-0.5 rounded-full text-[10px]">
                    พักรับคำตอบ
                  </span>
                )}
              </div>

              {activeMode === 'wordcloud' ? (
                isEditingPrompt ? (
                  <form onSubmit={handleSavePrompt} className="mt-1.5 flex items-center gap-2 flex-wrap">
                    <input
                      type="text"
                      value={promptDraft}
                      onChange={(e) => setPromptDraft(e.target.value)}
                      className="bg-white/15 border border-white/30 rounded-xl px-3 py-1.5 text-sm text-white outline-none focus:ring-2 focus:ring-amber-400 min-w-[260px] flex-1"
                      autoFocus
                    />
                    <button
                      type="submit"
                      className="bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold px-3 py-1.5 rounded-xl"
                    >
                      บันทึก
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsEditingPrompt(false)}
                      className="bg-white/10 hover:bg-white/20 text-slate-300 text-xs font-bold px-2.5 py-1.5 rounded-xl"
                    >
                      ยกเลิก
                    </button>
                  </form>
                ) : (
                  <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                    <h3 className="text-xl sm:text-2xl font-black text-white">
                      {liveConfig.wordCloudQuestion}
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setPromptDraft(liveConfig.wordCloudQuestion);
                        setIsEditingPrompt(true);
                      }}
                      className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white transition-all"
                      title="แก้ไขคำถาม WordCloud"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    {wordCloud.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onUpdateWordCloud([])}
                        className="p-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/40 text-rose-300 hover:text-white transition-all flex items-center gap-1 text-[11px] font-bold px-2"
                        title="ล้างคำบนจอทั้งหมด"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        ล้างจอ
                      </button>
                    )}
                  </div>
                )
              ) : (
                <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                  <h3 className="text-xl sm:text-2xl font-black text-white">{poll.question}</h3>
                  <button
                    type="button"
                    onClick={handleOpenPollEditor}
                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white transition-all"
                    title="แก้ไขคำถาม/ตัวเลือกโพลล์"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  {poll.totalVotes > 0 && (
                    <button
                      type="button"
                      onClick={handleResetPollVotes}
                      className="p-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/40 text-amber-200 hover:text-white transition-all flex items-center gap-1 text-[11px] font-bold px-2"
                      title="รีเซ็ตผลโหวตเป็น 0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      รีเซ็ตโหวต
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Real Scannable QR Code & Quick Actions */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowQrModal(true)}
              className="flex items-center gap-3 bg-white/10 hover:bg-white/15 backdrop-blur-md px-3.5 py-2 rounded-2xl border border-white/15 transition-all text-left group"
              title="คลิกเพื่อขยาย QR Code ให้เด็กหลังห้องสแกน"
            >
              <div className="w-14 h-14 bg-white rounded-xl p-1 flex items-center justify-center shadow shrink-0 group-hover:scale-105 transition-transform">
                <QRCodeSVG value={liveStudentUrl} size={48} level="M" />
              </div>
              <div className="text-xs">
                <div className="text-amber-300 font-bold text-[11px] flex items-center gap-1">
                  <QrCode className="w-3 h-3" />
                  สแกนร่วมจอสด
                </div>
                <div className="text-slate-300 text-[10px] mt-0.5">คลิกเพื่อขยายใหญ่</div>
              </div>
            </button>

            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={handleCopyLink}
                className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-slate-200 flex items-center gap-1.5 border border-white/10 transition-all"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-emerald-300">คัดลอกแล้ว</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>คัดลอกลิงก์</span>
                  </>
                )}
              </button>

              <a
                href={liveStudentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1.5 rounded-xl bg-purple-500/30 hover:bg-purple-500/50 text-xs font-bold text-purple-100 flex items-center gap-1.5 border border-purple-400/30 transition-all"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>เปิดจอนักเรียน</span>
              </a>
            </div>

            {isFullscreen && (
              <button
                type="button"
                onClick={() => setIsFullscreen(false)}
                className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 ml-1"
                title="ออกจากโหมดเต็มจอ"
              >
                <Minimize2 className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        {/* Mode 1: Dynamic Word Cloud */}
        {activeMode === 'wordcloud' && (
          <div className="relative z-10 py-12 px-4 min-h-[380px] flex items-center justify-center">
            {wordCloud.length === 0 ? (
              <div className="text-center space-y-3 max-w-md">
                <div className="text-5xl">📡</div>
                <h4 className="text-lg font-bold text-slate-200">
                  รอคำตอบจากนักเรียน...
                </h4>
                <p className="text-xs text-slate-400 leading-relaxed">
                  ให้นักเรียนสแกน QR Code มุมขวาบน หรือกดแท็บ &ldquo;จอสด&rdquo; ใน LINE LIFF เพื่อส่งคำตอบขึ้นจอแบบเรียลไทม์
                </p>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6 max-w-4xl mx-auto">
                {wordCloud.map((item) => {
                  const scale = item.count / maxWordCount;
                  const fontSize = Math.floor(18 + scale * 38);

                  return (
                    <span
                      key={item.id}
                      className="font-bold transition-all hover:scale-125 cursor-pointer inline-block animate-fadeIn select-none"
                      style={{
                        fontSize: `${fontSize}px`,
                        color: item.color,
                        textShadow: `0 0 20px ${item.color}44`,
                        fontWeight: scale > 0.6 ? 800 : 600,
                      }}
                      onClick={() => {
                        sound.playTap();
                        onSubmitWord(item.word);
                      }}
                      title={`คำว่า "${item.word}" ส่งแล้ว ${item.count} ครั้ง`}
                    >
                      {item.word}
                      {item.count > 1 && (
                        <span className="text-[11px] ml-1 opacity-80 bg-white/20 px-1.5 py-0.5 rounded-full align-top">
                          {item.count}
                        </span>
                      )}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Mode 2: Live Poll Voting Bars */}
        {activeMode === 'poll' && (
          <div className="relative z-10 py-8 px-4 max-w-2xl mx-auto w-full space-y-4">
            <div className="text-right text-xs text-slate-400">
              โหวตแล้วทั้งหมด: <strong className="text-white text-sm">{poll.totalVotes}</strong> เสียง
            </div>

            {poll.options.map((opt, i) => {
              const percent = poll.totalVotes > 0 ? Math.round((opt.count / poll.totalVotes) * 100) : 0;
              return (
                <div
                  key={i}
                  onClick={() => handleVotePoll(i)}
                  className="group bg-white/10 hover:bg-white/15 border border-white/15 rounded-2xl p-4 transition-all cursor-pointer relative overflow-hidden"
                >
                  <div
                    className="absolute inset-y-0 left-0 opacity-20 transition-all duration-700"
                    style={{
                      width: `${percent}%`,
                      backgroundColor: opt.color,
                    }}
                  />

                  <div className="relative z-10 flex items-center justify-between gap-2">
                    <span className="font-bold text-sm sm:text-base text-white group-hover:text-amber-200 transition-colors">
                      {opt.label}
                    </span>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-xs text-slate-300 font-mono">{opt.count} โหวต</span>
                      <span
                        className="text-base font-black font-mono px-2.5 py-0.5 rounded-lg text-white"
                        style={{ backgroundColor: opt.color }}
                      >
                        {percent}%
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Bottom Fast Word Input for Teacher / Live Demo */}
        <div className="relative z-10 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4">
          <span className="text-xs text-slate-400">
            💬 ครูพิมพ์เพิ่มคำขึ้นจอเอง หรือให้นักเรียนส่งผ่าน QR Code:
          </span>

          <form onSubmit={handleAddWord} className="flex items-center gap-2 w-full sm:w-auto">
            <input
              type="text"
              placeholder="พิมพ์คำตอบสั้นๆ เช่น เข้าใจง่ายมาก..."
              value={newWordInput}
              onChange={(e) => setNewWordInput(e.target.value)}
              className="bg-white/10 border border-white/20 rounded-xl px-4 py-2 text-xs text-white placeholder-slate-400 outline-none focus:ring-2 focus:ring-rose-400 w-full sm:w-64"
            />
            <button
              type="submit"
              className="bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-600 hover:to-amber-600 text-white font-bold px-4 py-2 rounded-xl text-xs flex items-center gap-1 shadow-md active:scale-95 transition-all shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              ส่งขึ้นจอ
            </button>
          </form>
        </div>
      </div>

      {/* Enlarged QR Code Modal for Classroom Projection */}
      {showQrModal && (
        <div
          className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowQrModal(false)}
        >
          <div
            className="bg-white rounded-3xl p-6 sm:p-8 max-w-sm w-full text-center space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold bg-purple-100 text-purple-800 px-3 py-1 rounded-full">
                ห้อง {selectedClass}
              </span>
              <button
                type="button"
                onClick={() => setShowQrModal(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <h3 className="text-lg font-black text-slate-800">สแกนเพื่อส่งคำตอบ / โหวตสด</h3>
            <div className="bg-white p-4 rounded-2xl border-2 border-slate-100 inline-block shadow-inner">
              <QRCodeSVG value={liveStudentUrl} size={240} level="M" />
            </div>
            <p className="text-xs text-slate-500 break-all bg-slate-50 p-2.5 rounded-xl border border-slate-200">
              {liveStudentUrl}
            </p>
            <button
              type="button"
              onClick={handleCopyLink}
              className="w-full py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs flex items-center justify-center gap-1.5"
            >
              {copiedLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copiedLink ? 'คัดลอกลิงก์แล้ว!' : 'คัดลอกลิงก์ห้องสด'}
            </button>
          </div>
        </div>
      )}

      {/* Poll Editor Modal */}
      {isEditingPoll && (
        <div
          className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setIsEditingPoll(false)}
        >
          <form
            onSubmit={handleSavePoll}
            className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-800">ตั้งค่าคำถามโพลล์สด</h3>
              <button
                type="button"
                onClick={() => setIsEditingPoll(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">คำถามโพลล์</label>
              <input
                type="text"
                value={pollQuestionDraft}
                onChange={(e) => setPollQuestionDraft(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-800 outline-none focus:ring-2 focus:ring-purple-400"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-600">ตัวเลือก (อย่างน้อย 2 ข้อ)</label>
                {pollOptionsDraft.length < 6 && (
                  <button
                    type="button"
                    onClick={() => setPollOptionsDraft([...pollOptionsDraft, `ตัวเลือกที่ ${pollOptionsDraft.length + 1}`])}
                    className="text-xs font-bold text-purple-600 hover:text-purple-700 flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> เพิ่มตัวเลือก
                  </button>
                )}
              </div>

              {pollOptionsDraft.map((opt, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={opt}
                    onChange={(e) => {
                      const next = [...pollOptionsDraft];
                      next[idx] = e.target.value;
                      setPollOptionsDraft(next);
                    }}
                    required
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 outline-none focus:ring-2 focus:ring-purple-400"
                  />
                  {pollOptionsDraft.length > 2 && (
                    <button
                      type="button"
                      onClick={() => setPollOptionsDraft(pollOptionsDraft.filter((_, i) => i !== idx))}
                      className="p-2 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsEditingPoll(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-700 text-white shadow"
              >
                บันทึกโพลล์
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
