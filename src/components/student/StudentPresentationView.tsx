import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  LogOut,
  Lock,
  MonitorPlay,
  Send,
  Sparkles,
  Star,
  ZoomIn,
  X,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  PresentationParticipant,
  PresentationResponse,
  PresentationSession,
  PresentationSlide,
  Student,
} from '../../types';
import { presentationService } from '../../services/presentationService';
import { sound } from '../../services/soundService';
import { alertService } from '../../services/alertService';

interface StudentPresentationViewProps {
  currentStudent?: Student;
  initialRoomCode?: string;
}

const MCQ_BUTTON_STYLES: Record<string, string> = {
  A: 'from-rose-500 to-pink-600 shadow-rose-500/25',
  B: 'from-sky-500 to-blue-600 shadow-sky-500/25',
  C: 'from-amber-400 to-orange-500 shadow-amber-500/25',
  D: 'from-emerald-500 to-teal-600 shadow-emerald-500/25',
};

export const StudentPresentationView: React.FC<StudentPresentationViewProps> = ({
  currentStudent,
  initialRoomCode = '',
}) => {
  const [roomInput, setRoomInput] = useState<string>(initialRoomCode);
  const [nameInput, setNameInput] = useState<string>(currentStudent?.name || '');
  const [numInput, setNumInput] = useState<string>(
    currentStudent?.studentNumber ? String(currentStudent.studentNumber) : ''
  );

  const [joinedRoomCode, setJoinedRoomCode] = useState<string>('');
  const [participantId, setParticipantId] = useState<string>(() => {
    if (currentStudent?.id) return currentStudent.id;
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('khunmoo_present_pid');
      if (saved) return saved;
      const created = `guest_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      localStorage.setItem('khunmoo_present_pid', created);
      return created;
    }
    return `guest_${Date.now()}`;
  });

  const [isJoining, setIsJoining] = useState(false);
  const [session, setSession] = useState<PresentationSession | null>(null);
  const [slidesMap, setSlidesMap] = useState<Record<number, PresentationSlide>>({});
  const [slide, setSlide] = useState<PresentationSlide | null>(null);
  const [loadingSlide, setLoadingSlide] = useState(false);
  const [participants, setParticipants] = useState<PresentationParticipant[]>([]);
  const [responses, setResponses] = useState<PresentationResponse[]>([]);

  const [shortAnswerText, setShortAnswerText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [zoomedImageUrl, setZoomedImageUrl] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const prevStarsRef = useRef<number | null>(null);
  const autoJoinedRef = useRef<string>('');

  // Keep student defaults synced if logged-in student changes
  useEffect(() => {
    if (currentStudent) {
      setParticipantId(currentStudent.id);
      setNameInput(currentStudent.name);
      setNumInput(String(currentStudent.studentNumber));
    }
  }, [currentStudent]);

  useEffect(() => {
    if (initialRoomCode && !roomInput) {
      setRoomInput(initialRoomCode);
    }
  }, [initialRoomCode, roomInput]);

  // Auto-join when opened from StudentPortal or QR with a known room code & student identity
  useEffect(() => {
    if (
      currentStudent &&
      /^\d{6}$/.test(initialRoomCode) &&
      joinedRoomCode === '' &&
      autoJoinedRef.current !== `${currentStudent.id}_${initialRoomCode}`
    ) {
      autoJoinedRef.current = `${currentStudent.id}_${initialRoomCode}`;
      performJoin(initialRoomCode, currentStudent.name, currentStudent.studentNumber);
    }
  }, [currentStudent, initialRoomCode, joinedRoomCode]);

  const performJoin = async (code: string, name: string, studentNumber: number) => {
    setIsJoining(true);
    try {
      const res = await presentationService.joinSession(code, {
        id: participantId,
        name,
        studentNumber,
        classroom: currentStudent?.classroom,
      });
      if (!res.ok || !res.session) {
        alertService.showWarning('เข้าห้องไม่สำเร็จ', res.error || 'กรุณาตรวจสอบรหัส 6 หลักอีกครั้ง');
        return;
      }
      prevStarsRef.current = null;
      setSession(res.session);
      setJoinedRoomCode(res.session.roomCode);
      sound.playCoin();
    } catch (err) {
      console.error('Join presentation error:', err);
      alertService.showError('เชื่อมต่อไม่สำเร็จ', 'กรุณาลองใหม่อีกครั้ง');
    } finally {
      setIsJoining(false);
    }
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanRoom = roomInput.replace(/\D/g, '').slice(0, 6);
    const cleanName = nameInput.trim();
    const parsedNum = parseInt(numInput.trim(), 10);

    if (!/^\d{6}$/.test(cleanRoom)) {
      alertService.showWarning('รหัสห้องไม่ถูกต้อง', 'กรุณากรอกรหัสห้องเรียน 6 หลัก');
      return;
    }
    if (!cleanName) {
      alertService.showWarning('กรุณากรอกชื่อ', 'กรุณากรอกชื่อ-นามสกุลก่อนเข้าห้องเรียน');
      return;
    }
    if (!parsedNum || parsedNum < 1) {
      alertService.showWarning('กรุณากรอกเลขที่', 'กรุณากรอกเลขที่ตั้งแต่ 1 ขึ้นไป');
      return;
    }
    await performJoin(cleanRoom, cleanName, parsedNum);
  };

  // Subscribe to session, ALL slides (preloaded for 0ms flipping!), participants & responses after joining
  useEffect(() => {
    if (!joinedRoomCode) {
      setSlidesMap({});
      return;
    }
    const unsubSession = presentationService.subscribeSession(joinedRoomCode, setSession);
    const unsubSlides = presentationService.subscribeSlides(joinedRoomCode, (list) => {
      const nextMap: Record<number, PresentationSlide> = {};
      list.forEach((s) => {
        nextMap[s.index] = s;
        // Pre-decode slide image in browser memory so switching slides renders with zero flicker/delay
        const preImg = new Image();
        preImg.src = s.imageUrl;
        preImg.decode?.().catch(() => {});
      });
      setSlidesMap(nextMap);
    });
    const unsubParts = presentationService.subscribeParticipants(joinedRoomCode, setParticipants);
    const unsubResp = presentationService.subscribeResponses(joinedRoomCode, setResponses);
    return () => {
      unsubSession();
      unsubSlides();
      unsubParts();
      unsubResp();
    };
  }, [joinedRoomCode]);

  // Instantaneous current slide lookup from preloaded slidesMap, with getSlide fallback if still arriving
  useEffect(() => {
    if (!joinedRoomCode || !session || session.totalSlides <= 0) {
      setSlide(null);
      setLoadingSlide(false);
      return;
    }

    const preloaded = slidesMap[session.currentSlide];
    if (preloaded) {
      setSlide(preloaded);
      setLoadingSlide(false);
      return;
    }

    let cancelled = false;
    setLoadingSlide(true);
    presentationService
      .getSlide(joinedRoomCode, session.currentSlide)
      .then((sl) => {
        if (!cancelled) setSlide(sl);
      })
      .catch(() => {
        if (!cancelled) setSlide(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingSlide(false);
      });

    return () => {
      cancelled = true;
    };
  }, [joinedRoomCode, session?.currentSlide, session?.totalSlides, slidesMap]);

  // Countdown timer ticker
  useEffect(() => {
    if (!session?.timerEndAt) return;
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(id);
  }, [session?.timerEndAt]);

  const myParticipant = participants.find((p) => p.id === participantId);
  const myStars = myParticipant?.stars ?? 0;

  // Celebrate whenever teacher awards a star!
  useEffect(() => {
    if (!joinedRoomCode) return;
    if (prevStarsRef.current === null) {
      prevStarsRef.current = myStars;
      return;
    }
    if (myStars > prevStarsRef.current) {
      sound.playCoin();
      confetti({ particleCount: 55, spread: 60, origin: { y: 0.25 } });
    }
    prevStarsRef.current = myStars;
  }, [myStars, joinedRoomCode]);

  const currentSlideNum = session?.currentSlide || 1;
  const myResponse = responses.find(
    (r) => r.slideIndex === currentSlideNum && r.participantId === participantId
  );

  // Sync draft when returning to a slide where student already answered
  useEffect(() => {
    if (myResponse?.type === 'short_answer') {
      setShortAnswerText(myResponse.answer);
    } else {
      setShortAnswerText('');
    }
  }, [currentSlideNum, myResponse?.id]);

  const handleMcqAnswer = async (choice: string) => {
    if (!joinedRoomCode || !session?.isQuestionOpen || isSubmitting) return;
    setIsSubmitting(true);
    sound.playTap();
    try {
      await presentationService.submitResponse(
        joinedRoomCode,
        currentSlideNum,
        {
          id: participantId,
          name: myParticipant?.name || nameInput.trim(),
          studentNumber: myParticipant?.studentNumber || parseInt(numInput, 10) || 1,
        },
        'mcq',
        choice
      );
      sound.playCoin();
    } catch (err) {
      console.error('Submit MCQ error:', err);
      alertService.showError('ส่งคำตอบไม่สำเร็จ', 'กรุณาลองกดอีกครั้ง');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleShortAnswerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = shortAnswerText.trim();
    if (!clean || !joinedRoomCode || !session?.isQuestionOpen || isSubmitting) return;
    setIsSubmitting(true);
    sound.playTap();
    try {
      await presentationService.submitResponse(
        joinedRoomCode,
        currentSlideNum,
        {
          id: participantId,
          name: myParticipant?.name || nameInput.trim(),
          studentNumber: myParticipant?.studentNumber || parseInt(numInput, 10) || 1,
        },
        'short_answer',
        clean
      );
      sound.playCoin();
    } catch (err) {
      console.error('Submit short answer error:', err);
      alertService.showError('ส่งคำตอบไม่สำเร็จ', 'กรุณาลองส่งใหม่อีกครั้ง');
    } finally {
      setIsSubmitting(false);
    }
  };

  const remainingTimerSec = session?.timerEndAt
    ? Math.max(0, Math.ceil((session.timerEndAt - nowMs) / 1000))
    : 0;

  const formatClock = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // --- Screen 1: Join Session Form ---
  if (!joinedRoomCode || !session) {
    return (
      <div className="p-4 sm:p-5 max-w-md mx-auto w-full">
        <div className="bg-white rounded-3xl shadow-md border border-slate-200/80 overflow-hidden">
          <div className="bg-gradient-to-br from-indigo-600 via-violet-600 to-rose-500 text-white p-5 text-center">
            <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center text-2xl mx-auto mb-2">
              📊
            </div>
            <h3 className="font-black text-base">เข้าห้องเรียนนำเสนอสไลด์สด</h3>
            <p className="text-[11px] text-indigo-100 mt-0.5">
              กรอกรหัสห้องเรียน 6 หลักจากหน้าจอครูเพื่อดูสไลด์และร่วมตอบคำถาม
            </p>
          </div>

          <form onSubmit={handleJoinSubmit} className="p-5 space-y-3.5 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                รหัสห้องเรียน 6 หลัก (Room Code)
              </label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={6}
                placeholder="เช่น 482915"
                value={roomInput}
                onChange={(e) => setRoomInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="w-full text-center font-mono text-2xl font-black tracking-[0.25em] py-3 px-4 rounded-2xl bg-slate-50 border-2 border-indigo-200 focus:border-indigo-500 focus:bg-white outline-none text-indigo-700"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="block font-bold text-slate-700 mb-1">ชื่อ - นามสกุล</label>
                <input
                  type="text"
                  placeholder="เช่น ด.ช. ธนภัทร ใจดี"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-indigo-500 outline-none font-medium"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">เลขที่</label>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  placeholder="เช่น 15"
                  value={numInput}
                  onChange={(e) => setNumInput(e.target.value.replace(/\D/g, ''))}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-indigo-500 outline-none font-bold text-center"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isJoining}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 disabled:opacity-50 text-white font-black text-sm shadow-lg transition-all active:scale-98 cursor-pointer"
            >
              {isJoining ? '⏳ กำลังเชื่อมต่อห้องเรียน...' : '🚀 เข้าร่วมห้องเรียนสด'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // --- Screen 2: Live Synced Presentation View ---
  const isPicked = session.pickedParticipantId === participantId;
  const isTeacherPresenting = Boolean(session.isPresenting);

  return (
    <div className="p-3 sm:p-4 lg:p-5 grid grid-cols-1 lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[380px_minmax(0,1fr)] lg:grid-rows-[auto_1fr] gap-3.5 lg:gap-5 items-start">
      {/* Top Status & Star Counter Pill Bar (Left top on desktop) */}
      <div className="lg:col-start-1 lg:row-start-1 bg-slate-900 text-white rounded-2xl px-3.5 py-2.5 lg:p-4 shadow-md flex items-center justify-between gap-2 lg:flex-col lg:items-stretch lg:gap-3">
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-1.5 text-[11px] font-bold text-indigo-200">
            <span className="font-mono bg-white/10 px-2 py-0.5 rounded-lg text-white">
              ห้อง {joinedRoomCode}
            </span>
            <span className="inline-flex items-center gap-1 text-slate-300">
              {isTeacherPresenting ? (
                <>
                  <Lock className="w-3 h-3 text-emerald-400" />
                  <span>หน้า {session.totalSlides > 0 ? currentSlideNum : 0}/{session.totalSlides}</span>
                </>
              ) : (
                <>
                  <Clock className="w-3 h-3 text-amber-400" />
                  <span className="text-amber-300">รอครูนำเสนอ</span>
                </>
              )}
            </span>
          </div>
          <div className="text-xs lg:text-sm font-bold truncate mt-0.5 lg:mt-1.5">
            #{myParticipant?.studentNumber || numInput} {myParticipant?.name || nameInput}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 lg:pt-2.5 lg:border-t lg:border-white/10 lg:justify-between">
          {session.timerEndAt && (
            <div
              className={`font-mono font-black text-xs px-2.5 py-1.5 rounded-xl flex items-center gap-1 ${
                remainingTimerSec === 0
                  ? 'bg-rose-600 text-white animate-pulse'
                  : 'bg-indigo-600 text-white'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{formatClock(remainingTimerSec)}</span>
            </div>
          )}

          {/* Student Star Counter Badge */}
          <div
            className="bg-amber-400 text-slate-950 font-black text-xs px-3 py-1.5 rounded-xl flex items-center gap-1 shadow"
            title="จำนวนดาวสะสมของคุณ"
          >
            <Star className="w-3.5 h-3.5 fill-slate-950" />
            <span>{myStars} ดาว</span>
          </div>

          <button
            type="button"
            onClick={() => {
              setJoinedRoomCode('');
              setSession(null);
            }}
            className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 cursor-pointer"
            title="ออกจากห้อง / เปลี่ยนรหัสห้อง"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Locked Slide Image Display (Right dominant column on desktop) */}
      <div className="lg:col-start-2 lg:row-start-1 lg:row-span-2 lg:sticky lg:top-4 bg-white rounded-3xl p-2.5 lg:p-4 shadow-sm border border-slate-200/80">
        {!isTeacherPresenting ? (
          <div className="aspect-video lg:min-h-[62vh] rounded-2xl bg-gradient-to-br from-indigo-50 via-white to-violet-50 border-2 border-dashed border-indigo-200 flex flex-col items-center justify-center text-center p-6 sm:p-10">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-3xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shadow-xl shadow-indigo-500/25 mb-4 animate-pulse">
              <MonitorPlay className="w-8 h-8 sm:w-10 sm:h-10" />
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-[11px] font-black mb-2">
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
              <span>เชื่อมต่อห้องเรียนสำเร็จแล้ว</span>
            </div>
            <h3 className="text-lg sm:text-xl font-black text-slate-800">รอครูนำเสนอ...</h3>
            <p className="text-xs sm:text-sm text-slate-500 mt-1.5 max-w-md leading-relaxed">
              คุณเข้าห้องเรียนรหัส <span className="font-mono font-bold text-indigo-700">{joinedRoomCode}</span> เรียบร้อยแล้ว
              หน้าจอสไลด์จะแสดงขึ้นมาอัตโนมัติทันทีเมื่อคุณครูกดเริ่มนำเสนอ
            </p>
          </div>
        ) : (
          <>
            <div className="hidden lg:flex items-center justify-between px-2 pb-2.5 text-xs text-slate-600">
              <span className="font-bold flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-emerald-500" />
                <span>
                  สไลด์หน้า {session.totalSlides > 0 ? currentSlideNum : 0} / {session.totalSlides} • ซิงค์สดจากหน้าจอครู
                </span>
              </span>
              {slide && (
                <button
                  type="button"
                  onClick={() => setZoomedImageUrl(slide.imageUrl)}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center gap-1 transition-all cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                  <span>ขยายเต็มจอ</span>
                </button>
              )}
            </div>
            {loadingSlide && !slide ? (
              <div className="aspect-video lg:min-h-[55vh] rounded-2xl bg-slate-100 flex items-center justify-center text-xs font-bold text-slate-400">
                ⏳ กำลังโหลดสไลด์หน้า {currentSlideNum}...
              </div>
            ) : slide ? (
              <div className="relative rounded-2xl overflow-hidden bg-slate-50 border border-slate-100">
                <img
                  src={slide.imageUrl}
                  alt={`สไลด์ ${slide.index}`}
                  onClick={() => setZoomedImageUrl(slide.imageUrl)}
                  className="w-full h-auto object-contain max-h-[48vh] lg:max-h-[76vh] mx-auto cursor-zoom-in"
                />
                <button
                  type="button"
                  onClick={() => setZoomedImageUrl(slide.imageUrl)}
                  className="lg:hidden absolute bottom-2 right-2 p-1.5 rounded-xl bg-slate-900/75 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                  <span>ขยาย</span>
                </button>
              </div>
            ) : (
              <div className="aspect-video lg:min-h-[55vh] rounded-2xl bg-slate-50 border-2 border-dashed border-slate-200 flex flex-col items-center justify-center text-center p-4">
                <Sparkles className="w-7 h-7 text-indigo-400 mb-1.5" />
                <div className="text-xs font-bold text-slate-600">รอคุณครูเปิดสไลด์...</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  ยังไม่มีหน้าสไลด์ในห้องนี้ กรุณารอสักครู่
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Left Bottom Interactive Column on desktop */}
      <div className="lg:col-start-1 lg:row-start-2 space-y-3.5">
        {!isTeacherPresenting ? (
          <div className="bg-white rounded-3xl p-4 shadow-sm border border-indigo-100 text-center space-y-2">
            <div className="text-xs font-black text-indigo-700">
              ⏳ รอคุณครูกดเริ่มนำเสนอและเปิดคำถาม
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              เมื่อคุณครูเริ่มนำเสนอสไลด์และเปิดคำถาม ปุ่มตัวเลือก A-D หรือช่องพิมพ์คำตอบจะเด้งขึ้นมาที่นี่อัตโนมัติครับ
            </p>
          </div>
        ) : (
          <>
            {/* Random Picker Spotlight Banner */}
        {isPicked && (
          <div className="bg-gradient-to-r from-amber-400 to-rose-500 text-slate-950 rounded-2xl p-3.5 shadow-lg flex items-center gap-3 animate-bounce">
            <div className="text-2xl">🎉</div>
            <div>
              <div className="font-black text-sm">คุณถูกสุ่มชื่อขึ้นมาตอบคำถาม!</div>
              <div className="text-[11px] font-bold text-slate-900/80">
                เตรียมพร้อมตอบคำถามของคุณครูได้เลยครับ
              </div>
            </div>
          </div>
        )}

        {/* Real-time Interactive Response Area */}
        {session.activeTool === 'mcq' && (() => {
          const mcqOpts = session.mcqOptions || ['A', 'B', 'C', 'D'];
          const choiceLabels = session.mcqChoiceLabels || {};
          const hasChoiceLabels = mcqOpts.some((opt) => Boolean(choiceLabels[opt]?.trim()));
          const correctOpt = !session.isQuestionOpen ? session.mcqCorrectOption : null;
          const isMyCorrect = Boolean(correctOpt && myResponse?.type === 'mcq' && myResponse.answer === correctOpt);
          return (
        <div className="bg-white rounded-3xl p-4 shadow-sm border border-rose-200 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-black px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700">
              เลือกคำตอบ ({mcqOpts.join(' / ')})
            </span>
            <span
              className={`text-[11px] font-bold ${
                session.isQuestionOpen ? 'text-emerald-600' : 'text-slate-400'
              }`}
            >
              {session.isQuestionOpen ? '● เปิดให้ตอบอยู่' : 'หมดเวลาตอบแล้ว'}
            </span>
          </div>

          {session.questionPrompt && (
            <div className="text-sm font-bold text-slate-800 bg-slate-50 p-3 rounded-2xl border border-slate-100">
              {session.questionPrompt}
            </div>
          )}

          {session.isQuestionOpen ? (
            hasChoiceLabels ? (
              <div className="grid grid-cols-1 gap-2.5">
                {mcqOpts.map((opt) => {
                  const chosen = myResponse?.type === 'mcq' && myResponse.answer === opt;
                  const grad = MCQ_BUTTON_STYLES[opt] || MCQ_BUTTON_STYLES.A;
                  const labelText = choiceLabels[opt]?.trim();
                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => handleMcqAnswer(opt)}
                      className={`w-full p-2.5 rounded-2xl border-2 text-left transition-all active:scale-[0.98] flex items-center gap-3 cursor-pointer ${
                        chosen
                          ? 'bg-slate-900 border-slate-900 text-white shadow-lg ring-2 ring-indigo-300'
                          : 'bg-slate-50 hover:bg-white border-slate-200 hover:border-indigo-300 text-slate-800 shadow-sm'
                      }`}
                    >
                      <span
                        className={`w-10 h-10 rounded-xl bg-gradient-to-br ${grad} text-white font-black text-base flex items-center justify-center shrink-0 shadow`}
                      >
                        {opt}
                      </span>
                      <span className="flex-1 text-sm font-bold leading-snug break-words">
                        {labelText || `ตัวเลือก ${opt}`}
                      </span>
                      {chosen && <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                {mcqOpts.map((opt) => {
                  const chosen = myResponse?.type === 'mcq' && myResponse.answer === opt;
                  const grad = MCQ_BUTTON_STYLES[opt] || MCQ_BUTTON_STYLES.A;
                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => handleMcqAnswer(opt)}
                      className={`py-4 rounded-2xl font-black text-xl text-white bg-gradient-to-br ${grad} shadow-md active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer ${
                        chosen ? 'ring-4 ring-slate-900 scale-[1.02]' : 'opacity-95 hover:opacity-100'
                      }`}
                    >
                      <span>{opt}</span>
                      {chosen && <CheckCircle2 className="w-5 h-5" />}
                    </button>
                  );
                })}
              </div>
            )
          ) : (
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-600 space-y-1.5">
              <div>🔒 คุณครูปิดรับคำตอบสำหรับข้อนี้แล้ว</div>
              {myResponse?.type === 'mcq' && (
                <div className="font-black text-rose-600">
                  คำตอบที่คุณส่งไว้: {myResponse.answer}
                  {choiceLabels[myResponse.answer]?.trim()
                    ? ` (${choiceLabels[myResponse.answer].trim()})`
                    : ''}
                </div>
              )}
              {correctOpt && (
                <div
                  className={`mt-2 p-2.5 rounded-xl font-black border ${
                    isMyCorrect
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                      : 'bg-indigo-50 border-indigo-200 text-indigo-800'
                  }`}
                >
                  {isMyCorrect ? '🎉 ตอบถูกต้อง! ' : ''}
                  เฉลย: ข้อ {correctOpt}
                  {choiceLabels[correctOpt]?.trim() ? ` — ${choiceLabels[correctOpt].trim()}` : ''}
                </div>
              )}
            </div>
          )}

          {myResponse?.type === 'mcq' && session.isQuestionOpen && (
            <div className="text-center text-xs font-bold text-emerald-600 flex items-center justify-center gap-1">
              <CheckCircle2 className="w-4 h-4" />
              <span>
                ส่งตัวเลือก {myResponse.answer}
                {choiceLabels[myResponse.answer]?.trim()
                  ? ` (${choiceLabels[myResponse.answer].trim()})`
                  : ''}{' '}
                แล้ว (แตะตัวเลือกอื่นเพื่อเปลี่ยนได้)
              </span>
            </div>
          )}
        </div>
          );
        })()}

      {session.activeTool === 'short_answer' && (
        <div className="bg-white rounded-3xl p-4 shadow-sm border border-sky-200 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-black px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-700">
              พิมพ์คำตอบสั้น (Short Answer)
            </span>
            <span
              className={`text-[11px] font-bold ${
                session.isQuestionOpen ? 'text-emerald-600' : 'text-slate-400'
              }`}
            >
              {session.isQuestionOpen ? '● เปิดให้ตอบอยู่' : 'หมดเวลาตอบแล้ว'}
            </span>
          </div>

          {session.questionPrompt && (
            <div className="text-sm font-bold text-slate-800 bg-slate-50 p-3 rounded-2xl border border-slate-100">
              {session.questionPrompt}
            </div>
          )}

          {session.isQuestionOpen ? (
            <form onSubmit={handleShortAnswerSubmit} className="space-y-2.5">
              <textarea
                rows={3}
                value={shortAnswerText}
                onChange={(e) => setShortAnswerText(e.target.value)}
                placeholder="พิมพ์คำตอบของคุณที่นี่..."
                className="w-full text-sm px-3.5 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-sky-500 outline-none resize-none"
              />
              <button
                type="submit"
                disabled={!shortAnswerText.trim() || isSubmitting}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-600 hover:from-sky-600 hover:to-indigo-700 disabled:opacity-50 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-md active:scale-98 transition-all cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>{myResponse?.type === 'short_answer' ? 'อัปเดตคำตอบ' : 'ส่งคำตอบขึ้นหน้าจอครู'}</span>
              </button>
            </form>
          ) : (
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-600">
              🔒 คุณครูปิดรับคำตอบสำหรับข้อนี้แล้ว
              {myResponse?.type === 'short_answer' && (
                <div className="mt-1 font-bold text-sky-700">
                  คำตอบที่คุณส่ง: &ldquo;{myResponse.answer}&rdquo;
                </div>
              )}
            </div>
          )}

          {myResponse?.type === 'short_answer' && session.isQuestionOpen && (
            <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-bold flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="truncate">ส่งแล้ว: &ldquo;{myResponse.answer}&rdquo;</span>
            </div>
          )}
        </div>
      )}

      {session.activeTool === 'none' && (
        <div className="bg-white/80 rounded-2xl p-3 text-center text-[11px] text-slate-500 border border-slate-200">
          👀 ดูสไลด์ตามที่คุณครูนำเสนอ — กล่องคำถามจะเด้งขึ้นมาอัตโนมัติเมื่อคุณครูกดเปิดคำถาม
        </div>
      )}
          </>
        )}
      </div>

      {/* Fullscreen Lightbox on Tap */}
      {zoomedImageUrl && (
        <div
          onClick={() => setZoomedImageUrl(null)}
          className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-2"
        >
          <button
            type="button"
            onClick={() => setZoomedImageUrl(null)}
            className="absolute top-3 right-3 p-2 rounded-full bg-white/15 text-white"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={zoomedImageUrl}
            alt="Zoomed slide"
            className="max-w-full max-h-[92vh] object-contain"
          />
        </div>
      )}
    </div>
  );
};
