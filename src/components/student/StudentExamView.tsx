import React, { useState, useEffect, useMemo, useRef } from 'react';
import { ExamSession, ExamLog, Student } from '../../types';
import {
  BookOpen,
  Clock,
  FileCheck2,
  AlertTriangle,
  Award,
  CheckCircle2,
  Play,
  ShieldAlert,
  ChevronLeft,
} from 'lucide-react';
import { sound } from '../../services/soundService';
import { alertService } from '../../services/alertService';

interface StudentExamViewProps {
  currentStudent: Student;
  exams: ExamSession[];
  onUpdateExamLog: (examId: string, log: ExamLog) => Promise<void> | void;
  onAwardExamExp?: (studentId: string, exp: number) => void;
}

const getSubjectBadgeStyle = (subject: string) => {
  const palette = [
    'bg-rose-100 text-rose-800 border-rose-200',
    'bg-indigo-100 text-indigo-800 border-indigo-200',
    'bg-emerald-100 text-emerald-800 border-emerald-200',
    'bg-amber-100 text-amber-800 border-amber-200',
    'bg-sky-100 text-sky-800 border-sky-200',
    'bg-purple-100 text-purple-800 border-purple-200',
    'bg-teal-100 text-teal-800 border-teal-200',
  ];
  let hash = 0;
  for (let i = 0; i < subject.length; i++) {
    hash = (hash * 31 + subject.charCodeAt(i)) % palette.length;
  }
  return palette[Math.abs(hash) % palette.length];
};

export const StudentExamView: React.FC<StudentExamViewProps> = ({
  currentStudent,
  exams,
  onUpdateExamLog,
  onAwardExamExp,
}) => {
  const [selectedSubject, setSelectedSubject] = useState<string>('ทั้งหมด');
  const [takingExamId, setTakingExamId] = useState<string | null>(null);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [timeLeft, setTimeLeft] = useState<number>(0);
  const [switchCount, setSwitchCount] = useState<number>(0);
  const [alertBanner, setAlertBanner] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Filter active exams for student's classroom (or 'ทุกห้อง')
  const availableExams = useMemo(() => {
    return exams.filter((ex) => {
      const matchClass =
        !ex.classroom ||
        ex.classroom === 'ทุกห้อง' ||
        ex.classroom === currentStudent.classroom;
      const myLog = ex.logs.find((l) => l.studentId === currentStudent.id);
      const alreadyDone = myLog?.status === 'submitted' || myLog?.status === 'flagged';
      return matchClass && (ex.active || alreadyDone);
    });
  }, [exams, currentStudent.classroom, currentStudent.id]);

  // Unique subjects from available exams
  const subjects = useMemo(() => {
    const set = new Set<string>();
    availableExams.forEach((ex) => ex.subject?.trim() && set.add(ex.subject.trim()));
    return Array.from(set);
  }, [availableExams]);

  const filteredExams = useMemo(() => {
    if (selectedSubject === 'ทั้งหมด') return availableExams;
    return availableExams.filter((ex) => ex.subject.trim() === selectedSubject);
  }, [availableExams, selectedSubject]);

  const activeExam = useMemo(
    () => availableExams.find((ex) => ex.id === takingExamId) || null,
    [availableExams, takingExamId]
  );

  // Keep refs for auto-submit on timer end
  const answersRef = useRef(selectedAnswers);
  answersRef.current = selectedAnswers;
  const switchCountRef = useRef(switchCount);
  switchCountRef.current = switchCount;

  // Anti-cheat Focus Guard while taking an exam
  useEffect(() => {
    if (!activeExam) return;

    const handleFocusLoss = () => {
      sound.playWarning();
      setSwitchCount((prev) => {
        const next = prev + 1;
        const nowStr = new Date().toLocaleTimeString('th-TH');
        setAlertBanner(`⚠️ ตรวจพบการสลับออกจากหน้าจอสอบ! (ครั้งที่ ${next}) ระบบบันทึกแจ้งคุณครูแล้ว`);
        onUpdateExamLog(activeExam.id, {
          studentId: currentStudent.id,
          studentName: `${currentStudent.name} (${currentStudent.nickname})`,
          switchCount: next,
          lastBlurTime: nowStr,
          status: 'in_progress',
        });
        return next;
      });
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        handleFocusLoss();
      }
    };

    window.addEventListener('blur', handleFocusLoss);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('blur', handleFocusLoss);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [activeExam?.id, currentStudent.id, currentStudent.name, currentStudent.nickname]);

  // Countdown timer
  useEffect(() => {
    if (!activeExam) return;
    if (timeLeft <= 0) {
      handleFinishExam(true);
      return;
    }
    const timer = setInterval(() => {
      setTimeLeft((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [activeExam?.id, timeLeft]);

  const formatTimer = (secs: number) => {
    const safe = Math.max(0, secs);
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const handleStartExam = async (exam: ExamSession) => {
    sound.playTap();
    setTakingExamId(exam.id);
    setSelectedAnswers({});
    setSwitchCount(0);
    setAlertBanner(null);
    setTimeLeft((exam.durationMinutes || 15) * 60);

    await onUpdateExamLog(exam.id, {
      studentId: currentStudent.id,
      studentName: `${currentStudent.name} (${currentStudent.nickname})`,
      switchCount: 0,
      status: 'in_progress',
    });
  };

  const handleFinishExam = async (isAutoSubmit = false) => {
    if (!activeExam || isSubmitting) return;
    setIsSubmitting(true);

    try {
      const currentAnswers = answersRef.current;
      const currentSwitches = switchCountRef.current;
      let score = 0;
      activeExam.questions.forEach((q) => {
        if (currentAnswers[q.id] === q.correctIndex) {
          score++;
        }
      });

      await onUpdateExamLog(activeExam.id, {
        studentId: currentStudent.id,
        studentName: `${currentStudent.name} (${currentStudent.nickname})`,
        switchCount: currentSwitches,
        status: currentSwitches > 1 ? 'flagged' : 'submitted',
        score,
        totalQuestions: activeExam.questions.length,
        submittedAt: new Date().toLocaleTimeString('th-TH'),
        answers: currentAnswers,
        lastBlurTime: currentSwitches > 0 ? new Date().toLocaleTimeString('th-TH') : undefined,
      });

      sound.playCoin();
      if (onAwardExamExp) {
        onAwardExamExp(currentStudent.id, 20);
      }

      setTakingExamId(null);
      alertService.showSuccess(
        isAutoSubmit ? 'หมดเวลา! ส่งข้อสอบอัตโนมัติแล้ว ⏱️' : 'ส่งข้อสอบเรียบร้อยแล้ว! 🎉',
        `คุณได้ ${score} / ${activeExam.questions.length} คะแนน (ได้รับ +20 EXP)`
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // --- TAKING EXAM VIEW ---
  if (activeExam) {
    const answeredCount = activeExam.questions.filter((q) => selectedAnswers[q.id] !== undefined).length;
    const progressPct =
      activeExam.questions.length > 0
        ? Math.round((answeredCount / activeExam.questions.length) * 100)
        : 0;

    return (
      <div className="p-4 space-y-4">
        {/* Sticky Exam Header */}
        <div className="bg-gradient-to-r from-rose-500 via-pink-600 to-amber-500 text-white p-4 rounded-2xl shadow-md flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[10px] font-black bg-white/20 px-2 py-0.5 rounded-full">
              {activeExam.subject}
            </span>
            <h3 className="font-black text-sm mt-1 truncate">{activeExam.title}</h3>
            <div className="text-[11px] text-pink-100 mt-0.5">
              ตอบแล้ว {answeredCount} / {activeExam.questions.length} ข้อ ({progressPct}%)
            </div>
          </div>

          <div className="bg-black/30 backdrop-blur-md px-3 py-2 rounded-xl text-center border border-white/20 shrink-0">
            <span className="text-[9px] text-amber-200 block font-bold">เวลาที่เหลือ</span>
            <div className={`text-sm font-black font-mono ${timeLeft < 60 ? 'text-amber-300 animate-pulse' : ''}`}>
              {formatTimer(timeLeft)}
            </div>
          </div>
        </div>

        {/* Anti-cheat Alert Banner */}
        {alertBanner && (
          <div className="bg-rose-600 text-white p-3 rounded-2xl text-xs font-bold flex items-center justify-between gap-2 animate-pulse shadow">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
              <span>{alertBanner}</span>
            </div>
            <button
              onClick={() => setAlertBanner(null)}
              className="text-white/80 hover:text-white underline text-[11px] shrink-0"
            >
              ปิด
            </button>
          </div>
        )}

        {/* Anti-cheat Notice */}
        <div className="bg-amber-50 border border-amber-200 text-amber-900 px-3.5 py-2.5 rounded-2xl text-[11px] flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 font-medium">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
            ห้ามสลับหน้าจอหรือเปิดแอปอื่นระหว่างสอบ
          </span>
          {switchCount > 0 && (
            <span className="font-black text-rose-600 shrink-0">
              สลับจอ {switchCount} ครั้ง
            </span>
          )}
        </div>

        {/* Questions List */}
        <div className="space-y-3.5">
          {activeExam.questions.map((q, idx) => (
            <div key={q.id} className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200 space-y-3">
              <div className="font-bold text-slate-800 text-xs sm:text-sm flex items-start gap-2">
                <span className="w-6 h-6 rounded-lg bg-slate-900 text-white flex items-center justify-center text-xs shrink-0">
                  {idx + 1}
                </span>
                <span className="leading-relaxed">{q.question}</span>
              </div>

              <div className="space-y-2 pl-2">
                {q.options.map((opt, optIdx) => {
                  const isSelected = selectedAnswers[q.id] === optIdx;
                  return (
                    <button
                      key={optIdx}
                      type="button"
                      onClick={() => {
                        sound.playTap();
                        setSelectedAnswers((prev) => ({ ...prev, [q.id]: optIdx }));
                      }}
                      className={`w-full text-left p-3 rounded-xl border text-xs transition-all flex items-center gap-2.5 ${
                        isSelected
                          ? 'bg-rose-500 text-white font-bold border-rose-600 shadow-sm'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold border shrink-0 ${
                          isSelected ? 'border-white text-white' : 'border-slate-300 text-slate-500 bg-white'
                        }`}
                      >
                        {String.fromCharCode(65 + optIdx)}
                      </span>
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Submit / Cancel Buttons */}
        <div className="flex items-center gap-2 pt-2">
          <button
            type="button"
            onClick={() => setTakingExamId(null)}
            className="px-4 py-3 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold rounded-2xl text-xs flex items-center gap-1"
          >
            <ChevronLeft className="w-4 h-4" />
            ออก
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => handleFinishExam(false)}
            className="flex-1 py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-black rounded-2xl text-sm shadow-lg active:scale-95 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Award className="w-4 h-4" />
            {isSubmitting ? 'กำลังส่งคำตอบ...' : `ส่งกระดาษคำตอบ (${answeredCount}/${activeExam.questions.length})`}
          </button>
        </div>
      </div>
    );
  }

  // --- EXAM LIST BY SUBJECT ---
  return (
    <div className="p-4 space-y-4 flex-1 overflow-y-auto">
      {/* Subject Filter Pills */}
      {subjects.length > 0 && (
        <div className="bg-white rounded-2xl p-3 border border-slate-200 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 mb-2 flex items-center gap-1">
            <BookOpen className="w-3.5 h-3.5 text-rose-500" />
            เลือกดูตามรายวิชา
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => setSelectedSubject('ทั้งหมด')}
              className={`px-3 py-1 rounded-xl text-xs font-bold border transition-all ${
                selectedSubject === 'ทั้งหมด'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              ทั้งหมด ({availableExams.length})
            </button>
            {subjects.map((subj) => {
              const count = availableExams.filter((e) => e.subject.trim() === subj).length;
              return (
                <button
                  key={subj}
                  onClick={() => setSelectedSubject(subj)}
                  className={`px-3 py-1 rounded-xl text-xs font-bold border transition-all ${
                    selectedSubject === subj
                      ? 'bg-rose-500 text-white border-rose-600'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {subj} ({count})
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Exams List */}
      {filteredExams.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-3xl border border-dashed border-slate-200 p-6 shadow-sm">
          <div className="text-4xl mb-2">📝</div>
          <h4 className="font-bold text-slate-700 text-sm">ยังไม่มีข้อสอบที่เปิดให้ทำในขณะนี้</h4>
          <p className="text-xs text-slate-400 mt-1">
            รอคุณครูเปิดข้อสอบให้ห้อง {currentStudent.classroom} ก่อนนะครับ
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredExams.map((exam) => {
            const myLog = exam.logs.find((l) => l.studentId === currentStudent.id);
            const isCompleted = myLog?.status === 'submitted' || myLog?.status === 'flagged';

            return (
              <div
                key={exam.id}
                className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${getSubjectBadgeStyle(
                          exam.subject || 'ทั่วไป'
                        )}`}
                      >
                        {exam.subject || 'ทั่วไป'}
                      </span>
                      <span className="text-[10px] font-semibold text-slate-400">
                        ห้อง {exam.classroom || 'ทุกห้อง'}
                      </span>
                    </div>
                    <h4 className="font-black text-slate-800 text-sm">{exam.title}</h4>
                  </div>

                  {isCompleted ? (
                    <span className="inline-flex items-center gap-1 bg-emerald-100 text-emerald-800 text-[11px] font-bold px-2.5 py-1 rounded-full shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      ส่งแล้ว
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 bg-rose-100 text-rose-700 text-[11px] font-bold px-2.5 py-1 rounded-full shrink-0">
                      <Clock className="w-3.5 h-3.5" />
                      เปิดสอบ
                    </span>
                  )}
                </div>

                {exam.description && (
                  <p className="text-xs text-slate-500">{exam.description}</p>
                )}

                <div className="flex items-center gap-3 text-xs text-slate-600 font-semibold">
                  <span className="flex items-center gap-1">
                    <FileCheck2 className="w-3.5 h-3.5 text-indigo-500" />
                    {exam.questions.length} ข้อ
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-amber-500" />
                    {exam.durationMinutes} นาที
                  </span>
                </div>

                {isCompleted && myLog ? (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-bold text-slate-700">
                        คะแนนที่ได้:{' '}
                        <span className="text-emerald-600 font-black text-sm">
                          {myLog.score ?? 0} / {myLog.totalQuestions || exam.questions.length}
                        </span>
                      </div>
                      {myLog.submittedAt && (
                        <div className="text-[10px] text-slate-400">ส่งเมื่อ {myLog.submittedAt}</div>
                      )}
                    </div>
                    {myLog.switchCount > 0 && (
                      <span className="text-[10px] font-bold bg-rose-100 text-rose-700 px-2 py-1 rounded-lg">
                        สลับจอ {myLog.switchCount} ครั้ง
                      </span>
                    )}
                  </div>
                ) : (
                  <button
                    onClick={() => handleStartExam(exam)}
                    className="w-full py-2.5 bg-gradient-to-r from-rose-500 to-pink-600 hover:from-rose-600 hover:to-pink-700 text-white font-bold rounded-xl text-xs shadow-sm flex items-center justify-center gap-1.5 active:scale-95 transition-all"
                  >
                    <Play className="w-3.5 h-3.5 fill-white" />
                    เริ่มทำข้อสอบ
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
