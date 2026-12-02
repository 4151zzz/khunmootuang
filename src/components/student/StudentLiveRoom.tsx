import React, { useState, useEffect } from 'react';
import { WordCloudItem, LivePoll, LiveRoomConfig } from '../../types';
import { Send, MessageSquare, BarChart2, CheckCircle2, Sparkles, Radio } from 'lucide-react';
import { sound } from '../../services/soundService';
import confetti from 'canvas-confetti';

interface StudentLiveRoomProps {
  wordCloud: WordCloudItem[];
  poll: LivePoll;
  liveConfig: LiveRoomConfig;
  onSubmitWord: (word: string) => Promise<void> | void;
  onVotePoll: (optionIndex: number) => Promise<void> | void;
  classroomName?: string;
}

const VOTED_POLL_STORAGE_KEY = 'khunmoo_voted_poll_v1';

export const StudentLiveRoom: React.FC<StudentLiveRoomProps> = ({
  wordCloud,
  poll,
  liveConfig,
  onSubmitWord,
  onVotePoll,
  classroomName,
}) => {
  const [activeTab, setActiveTab] = useState<'wordcloud' | 'poll'>(liveConfig.activeMode);
  const [wordInput, setWordInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [mySentWords, setMySentWords] = useState<string[]>([]);
  const [justSentMsg, setJustSentMsg] = useState<string | null>(null);

  const [votedIndex, setVotedIndex] = useState<number | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const saved = localStorage.getItem(VOTED_POLL_STORAGE_KEY);
      if (!saved) return null;
      const parsed = JSON.parse(saved);
      if (parsed.question === poll.question && poll.totalVotes > 0) {
        return typeof parsed.optionIndex === 'number' ? parsed.optionIndex : null;
      }
    } catch {
      return null;
    }
    return null;
  });

  // Follow teacher's active mode when teacher switches on the projector
  useEffect(() => {
    setActiveTab(liveConfig.activeMode);
  }, [liveConfig.activeMode]);

  // Reset local vote lock if teacher resets poll votes to 0 or changes the question
  useEffect(() => {
    if (poll.totalVotes === 0) {
      setVotedIndex(null);
      localStorage.removeItem(VOTED_POLL_STORAGE_KEY);
      return;
    }
    try {
      const saved = localStorage.getItem(VOTED_POLL_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.question !== poll.question) {
          setVotedIndex(null);
        }
      }
    } catch {
      // ignore storage errors
    }
  }, [poll.question, poll.totalVotes]);

  const handleSendWord = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = wordInput.trim();
    if (!clean || isSending || !liveConfig.isOpen) return;

    setIsSending(true);
    try {
      await onSubmitWord(clean);
      sound.playCoin();
      confetti({
        particleCount: 35,
        spread: 55,
        origin: { y: 0.75 },
      });
      setMySentWords((prev) => [clean, ...prev].slice(0, 6));
      setWordInput('');
      setJustSentMsg(`ส่ง "${clean}" ขึ้นจอโปรเจกเตอร์แล้ว!`);
      setTimeout(() => setJustSentMsg(null), 2500);
    } finally {
      setIsSending(false);
    }
  };

  const handleVote = async (idx: number) => {
    if (votedIndex !== null || !liveConfig.isOpen) return;
    sound.playTap();
    setVotedIndex(idx);
    try {
      localStorage.setItem(
        VOTED_POLL_STORAGE_KEY,
        JSON.stringify({ question: poll.question, optionIndex: idx })
      );
    } catch {
      // ignore storage errors
    }
    await onVotePoll(idx);
    confetti({
      particleCount: 30,
      spread: 50,
      origin: { y: 0.75 },
    });
  };

  return (
    <div className="p-4 space-y-4">
      {/* Live Status Banner */}
      <div className="bg-slate-900 text-white rounded-2xl p-4 shadow-md border border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-purple-500/20 border border-purple-400/30 flex items-center justify-center">
            <Radio className={`w-4 h-4 ${liveConfig.isOpen ? 'text-emerald-400 animate-pulse' : 'text-slate-400'}`} />
          </div>
          <div>
            <div className="text-[11px] font-bold flex items-center gap-1.5 text-amber-300">
              <span className={`w-2 h-2 rounded-full ${liveConfig.isOpen ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'}`} />
              {liveConfig.isOpen ? 'จอสดหน้าห้องกำลังเปิดรับคำตอบ' : 'คุณครูปิดรับคำตอบชั่วคราว'}
            </div>
            <div className="text-xs text-slate-300 mt-0.5">
              {classroomName ? `ห้อง ${classroomName}` : 'Live Classroom Screen'}
            </div>
          </div>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="grid grid-cols-2 gap-2 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-sm">
        <button
          type="button"
          onClick={() => setActiveTab('wordcloud')}
          className={`py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
            activeTab === 'wordcloud'
              ? 'bg-purple-600 text-white shadow'
              : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          ส่งคำขึ้นจอ
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('poll')}
          className={`py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
            activeTab === 'poll'
              ? 'bg-purple-600 text-white shadow'
              : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <BarChart2 className="w-3.5 h-3.5" />
          โหวตโพลล์สด
        </button>
      </div>

      {/* WordCloud Input Mode */}
      {activeTab === 'wordcloud' && (
        <div className="bg-white rounded-3xl p-5 shadow-sm border border-slate-200 space-y-4">
          <div>
            <span className="text-[10px] font-bold bg-purple-100 text-purple-700 px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
              <Sparkles className="w-3 h-3" />
              คำถามจากคุณครู
            </span>
            <h3 className="text-base font-black text-slate-800 mt-2 leading-snug">
              {liveConfig.wordCloudQuestion}
            </h3>
          </div>

          <form onSubmit={handleSendWord} className="space-y-2.5">
            <input
              type="text"
              value={wordInput}
              onChange={(e) => setWordInput(e.target.value)}
              disabled={!liveConfig.isOpen || isSending}
              maxLength={40}
              placeholder={liveConfig.isOpen ? 'พิมพ์คำตอบสั้นๆ (ไม่เกิน 40 ตัวอักษร)...' : 'ปิดรับคำตอบชั่วคราว'}
              className="w-full px-4 py-3 rounded-2xl border border-slate-200 bg-slate-50 text-sm text-slate-800 placeholder-slate-400 outline-none focus:ring-2 focus:ring-purple-400 focus:bg-white transition-all disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!wordInput.trim() || !liveConfig.isOpen || isSending}
              className="w-full py-3 bg-gradient-to-r from-purple-600 to-rose-500 hover:from-purple-700 hover:to-rose-600 text-white font-bold text-sm rounded-2xl shadow-md flex items-center justify-center gap-2 active:scale-95 transition-all disabled:opacity-50 disabled:active:scale-100"
            >
              <Send className="w-4 h-4" />
              {isSending ? 'กำลังส่ง...' : 'ส่งคำตอบขึ้นจอทันที'}
            </button>
          </form>

          {justSentMsg && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold px-3.5 py-2.5 rounded-xl flex items-center gap-2 animate-fadeIn">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{justSentMsg}</span>
            </div>
          )}

          {mySentWords.length > 0 && (
            <div className="pt-2 border-t border-slate-100">
              <div className="text-[11px] font-bold text-slate-500 mb-1.5">คำที่คุณส่งไปแล้ว:</div>
              <div className="flex flex-wrap gap-1.5">
                {mySentWords.map((w, i) => (
                  <span key={i} className="text-xs bg-purple-50 text-purple-700 border border-purple-100 px-2.5 py-1 rounded-full font-bold">
                    {w}
                  </span>
                ))}
              </div>
            </div>
          )}

          {wordCloud.length > 0 && (
            <div className="pt-2 border-t border-slate-100">
              <div className="text-[11px] font-bold text-slate-400 mb-2">
                คำตอบบนจอขณะนี้ ({wordCloud.length} คำ)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {wordCloud.slice(0, 15).map((item) => (
                  <span
                    key={item.id}
                    className="text-xs font-bold px-2.5 py-1 rounded-full border"
                    style={{
                      color: item.color,
                      borderColor: `${item.color}33`,
                      backgroundColor: `${item.color}10`,
                    }}
                  >
                    {item.word} {item.count > 1 ? `×${item.count}` : ''}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Live Poll Voting Mode */}
      {activeTab === 'poll' && (
        <div className="bg-white rounded-3xl p-5 shadow-sm border border-slate-200 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[10px] font-bold bg-amber-100 text-amber-800 px-2.5 py-0.5 rounded-full">
                โพลล์สดหน้าห้อง
              </span>
              <h3 className="text-base font-black text-slate-800 mt-2 leading-snug">
                {poll.question}
              </h3>
            </div>
            <span className="text-[11px] font-bold text-slate-400 shrink-0 mt-1">
              {poll.totalVotes} โหวต
            </span>
          </div>

          <div className="space-y-2.5">
            {poll.options.map((opt, idx) => {
              const percent = poll.totalVotes > 0 ? Math.round((opt.count / poll.totalVotes) * 100) : 0;
              const isMyVote = votedIndex === idx;
              const hasVoted = votedIndex !== null;

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={hasVoted || !liveConfig.isOpen}
                  onClick={() => handleVote(idx)}
                  className={`w-full text-left rounded-2xl p-3.5 border transition-all relative overflow-hidden ${
                    isMyVote
                      ? 'border-purple-500 ring-2 ring-purple-200 bg-purple-50/40'
                      : hasVoted
                      ? 'border-slate-200 bg-slate-50/60'
                      : 'border-slate-200 hover:border-purple-400 hover:bg-purple-50/30 active:scale-[0.99]'
                  }`}
                >
                  {hasVoted && (
                    <div
                      className="absolute inset-y-0 left-0 opacity-15 transition-all duration-500"
                      style={{ width: `${percent}%`, backgroundColor: opt.color }}
                    />
                  )}
                  <div className="relative z-10 flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                      {isMyVote && <CheckCircle2 className="w-4 h-4 text-purple-600 shrink-0" />}
                      {opt.label}
                    </span>
                    {hasVoted && (
                      <span
                        className="text-xs font-black px-2 py-0.5 rounded-lg text-white shrink-0"
                        style={{ backgroundColor: opt.color }}
                      >
                        {percent}%
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {votedIndex !== null && (
            <div className="text-center text-xs font-bold text-emerald-600 bg-emerald-50 border border-emerald-200 rounded-xl py-2">
              ✓ บันทึกผลโหวตของคุณขึ้นจอโปรเจกเตอร์แล้ว!
            </div>
          )}
        </div>
      )}
    </div>
  );
};
