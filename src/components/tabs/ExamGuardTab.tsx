import React, { useState, useEffect, useMemo } from 'react';
import { ExamSession, ExamQuestion, Student, Classroom, Assignment } from '../../types';
import {
  AlertTriangle,
  Clock,
  ShieldAlert,
  Award,
  RefreshCw,
  Smartphone,
  Plus,
  Edit3,
  Trash2,
  Copy,
  BookOpen,
  CheckCircle2,
  Play,
  Pause,
  Users,
  ChevronLeft,
  Save,
  X,
  RotateCcw,
  FileCheck2,
  FileSpreadsheet
} from 'lucide-react';
import { sound } from '../../services/soundService';
import { alertService } from '../../services/alertService';
import { downloadCsv } from '../../services/csvExportService';

interface ExamGuardTabProps {
  exams: ExamSession[];
  students: Student[];
  classrooms: Classroom[];
  assignments: Assignment[];
  selectedClass?: string;
  onSaveExams: (updated: ExamSession[]) => void;
  mascot: 'pig' | 'chicken';
}

const DEFAULT_SUBJECT_SUGGESTIONS = [
  'วิทยาการคำนวณ',
  'คณิตศาสตร์',
  'วิทยาศาสตร์',
  'ภาษาไทย',
  'ภาษาอังกฤษ',
  'สังคมศึกษา',
];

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

export const ExamGuardTab: React.FC<ExamGuardTabProps> = ({
  exams,
  students,
  classrooms,
  assignments,
  selectedClass,
  onSaveExams,
}) => {
  const [viewMode, setViewMode] = useState<'list' | 'editor' | 'monitor' | 'student_test'>('list');
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState<string>('ทั้งหมด');
  const [selectedExamId, setSelectedExamId] = useState<string>(() => exams[0]?.id || '');

  // Editor state
  const [editingExamId, setEditingExamId] = useState<string | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formSubject, setFormSubject] = useState('วิทยาการคำนวณ');
  const [formClassroom, setFormClassroom] = useState(selectedClass || classrooms[0]?.name || 'ทุกห้อง');
  const [formDuration, setFormDuration] = useState(20);
  const [formDescription, setFormDescription] = useState('');
  const [formActive, setFormActive] = useState(true);
  const [formQuestions, setFormQuestions] = useState<ExamQuestion[]>([]);

  // Student test simulator state
  const [testTimeLeft, setTestTimeLeft] = useState(15 * 60);
  const [testSwitches, setTestSwitches] = useState(0);
  const [testAlertBanner, setTestAlertBanner] = useState<string | null>(null);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [examSubmitted, setExamSubmitted] = useState(false);

  // Collect unique subjects only from exams matching the active classroom
  const allSubjects = useMemo(() => {
    const set = new Set<string>();
    exams.forEach((e) => {
      const matchClass =
        !selectedClass ||
        e.classroom === 'ทุกห้อง' ||
        e.classroom === selectedClass;
      if (matchClass && e.subject?.trim()) {
        set.add(e.subject.trim());
      }
    });
    return Array.from(set);
  }, [exams, selectedClass]);

  const subjectSuggestions = useMemo(() => {
    const set = new Set<string>(DEFAULT_SUBJECT_SUGGESTIONS);
    assignments.forEach((a) => a.subject?.trim() && set.add(a.subject.trim()));
    exams.forEach((e) => e.subject?.trim() && set.add(e.subject.trim()));
    return Array.from(set);
  }, [assignments, exams]);

  // Filter exams by subject and classroom
  const filteredExams = useMemo(() => {
    return exams.filter((e) => {
      const matchSubject =
        selectedSubjectFilter === 'ทั้งหมด' || e.subject.trim() === selectedSubjectFilter;
      const matchClass =
        !selectedClass ||
        e.classroom === 'ทุกห้อง' ||
        e.classroom === selectedClass;
      return matchSubject && matchClass;
    });
  }, [exams, selectedSubjectFilter, selectedClass]);

  const selectedExam = useMemo(
    () => filteredExams.find((e) => e.id === selectedExamId) || filteredExams[0] || null,
    [filteredExams, selectedExamId]
  );

  // Reset subject filter, active mode & selected exam when switching classrooms
  useEffect(() => {
    setSelectedSubjectFilter('ทั้งหมด');
    setFormClassroom(selectedClass || classrooms[0]?.name || 'ทุกห้อง');
    if (viewMode === 'monitor' || viewMode === 'student_test') {
      setViewMode('list');
    }
  }, [selectedClass]);

  useEffect(() => {
    if (filteredExams.length === 0) {
      if (selectedExamId !== '') setSelectedExamId('');
    } else if (!filteredExams.some((e) => e.id === selectedExamId)) {
      setSelectedExamId(filteredExams[0].id);
    }
  }, [filteredExams, selectedExamId]);

  // Anti-cheat Focus Guard for Simulator
  useEffect(() => {
    if (viewMode !== 'student_test' || examSubmitted) return;

    const handleFocusLoss = () => {
      sound.playWarning();
      setTestSwitches((prev) => {
        const next = prev + 1;
        setTestAlertBanner(`⚠️ ตรวจพบการสลับออกจากหน้าจอสอบ! (ครั้งที่ ${next}) ครูได้รับแจ้งเตือนแล้ว`);
        return next;
      });
    };

    const handleVisibilityChange = () => {
      if (document.hidden) handleFocusLoss();
    };

    window.addEventListener('blur', handleFocusLoss);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('blur', handleFocusLoss);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [viewMode, examSubmitted]);

  // Countdown timer for Simulator
  useEffect(() => {
    if (viewMode !== 'student_test' || examSubmitted || testTimeLeft <= 0) return;
    const timer = setInterval(() => {
      setTestTimeLeft((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [viewMode, examSubmitted, testTimeLeft]);

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m} นาที ${s.toString().padStart(2, '0')} วินาที`;
  };

  const exportExamScoresCSV = (exam: ExamSession) => {
    sound.playCoin();
    const statusMap: Record<string, string> = {
      submitted: 'ส่งข้อสอบแล้ว',
      in_progress: 'กำลังทำข้อสอบ',
      flagged: 'ถูกแจ้งเตือนสลับหน้าจอ'
    };

    const sortedStudents = [...students].sort((a, b) => a.studentNumber - b.studentNumber);
    const seenLogIds = new Set<string>();
    const totalQ = exam.questions.length;

    const rows: (string | number)[][] = sortedStudents.map((std) => {
      const log = exam.logs.find((l) => l.studentId === std.id);
      if (log) seenLogIds.add(log.studentId);
      return [
        std.classroom || selectedClass || exam.classroom,
        std.studentNumber,
        std.name,
        exam.title,
        exam.subject,
        log ? statusMap[log.status] || log.status : 'ยังไม่เข้าสอบ',
        log && typeof log.score === 'number' ? log.score : '-',
        log?.totalQuestions ?? totalQ,
        log?.switchCount ?? 0,
        log?.submittedAt || '-'
      ];
    });

    // Include any exam logs not matched to the current roster list (e.g. guest/simulator logs)
    exam.logs.forEach((log) => {
      if (!seenLogIds.has(log.studentId)) {
        rows.push([
          selectedClass || exam.classroom,
          '-',
          log.studentName,
          exam.title,
          exam.subject,
          statusMap[log.status] || log.status,
          typeof log.score === 'number' ? log.score : '-',
          log.totalQuestions ?? totalQ,
          log.switchCount ?? 0,
          log.submittedAt || '-'
        ]);
      }
    });

    downloadCsv(
      `คะแนนสอบ_${exam.title.slice(0, 20)}_${selectedClass || exam.classroom}.csv`,
      [
        'ห้อง',
        'เลขที่',
        'ชื่อ-นามสกุล',
        'ชื่อชุดข้อสอบ',
        'วิชา',
        'สถานะ',
        'คะแนนที่ได้',
        'คะแนนเต็ม',
        'สลับหน้าจอ (ครั้ง)',
        'เวลาส่ง'
      ],
      rows
    );
  };

  // --- CRUD Handlers ---
  const openCreateEditor = () => {
    sound.playTap();
    setEditingExamId(null);
    setFormTitle('');
    setFormSubject(
      selectedSubjectFilter !== 'ทั้งหมด'
        ? selectedSubjectFilter
        : subjectSuggestions[0] || 'วิทยาการคำนวณ'
    );
    setFormClassroom(selectedClass || classrooms[0]?.name || 'ทุกห้อง');
    setFormDuration(20);
    setFormDescription('อ่านคำถามให้ละเอียดและเลือกคำตอบที่ถูกต้องที่สุด ห้ามสลับหน้าจอระหว่างทำข้อสอบ');
    setFormActive(true);
    setFormQuestions([
      {
        id: Date.now(),
        question: '',
        options: ['', '', '', ''],
        correctIndex: 0,
      },
    ]);
    setViewMode('editor');
  };

  const openEditEditor = (exam: ExamSession) => {
    sound.playTap();
    setEditingExamId(exam.id);
    setFormTitle(exam.title);
    setFormSubject(exam.subject);
    setFormClassroom(exam.classroom || 'ทุกห้อง');
    setFormDuration(exam.durationMinutes || 20);
    setFormDescription(exam.description || '');
    setFormActive(exam.active);
    setFormQuestions(
      exam.questions.length > 0
        ? exam.questions.map((q) => ({ ...q, options: [...q.options] }))
        : [{ id: Date.now(), question: '', options: ['', '', '', ''], correctIndex: 0 }]
    );
    setViewMode('editor');
  };

  const handleDuplicateExam = (exam: ExamSession) => {
    sound.playCoin();
    const copy: ExamSession = {
      ...exam,
      id: `exam-${Date.now()}`,
      title: `${exam.title} (สำเนา)`,
      active: false,
      createdAt: new Date().toLocaleString('th-TH'),
      questions: exam.questions.map((q, idx) => ({ ...q, id: Date.now() + idx, options: [...q.options] })),
      logs: [],
    };
    onSaveExams([copy, ...exams]);
    alertService.showSuccess('คัดลอกข้อสอบแล้ว ✨', `สร้าง "${copy.title}" เรียบร้อย`);
  };

  const handleDeleteExam = async (exam: ExamSession) => {
    const confirmed = await alertService.confirmDelete({
      title: `ลบข้อสอบ "${exam.title}"?`,
      text: 'ข้อมูลคำถามและผลคะแนนของนักเรียนในชุดข้อสอบนี้จะถูกลบออกทั้งหมด',
    });
    if (!confirmed) return;
    sound.playTap();
    const next = exams.filter((e) => e.id !== exam.id);
    onSaveExams(next);
    if (selectedExamId === exam.id) {
      setSelectedExamId(next[0]?.id || '');
      if (viewMode === 'monitor' || viewMode === 'student_test') {
        setViewMode('list');
      }
    }
    alertService.showSuccess('ลบข้อสอบเรียบร้อย');
  };

  const handleToggleActive = (exam: ExamSession) => {
    sound.playTap();
    const next = exams.map((e) => (e.id === exam.id ? { ...e, active: !e.active } : e));
    onSaveExams(next);
  };

  // --- Question Builder Helpers ---
  const handleAddQuestion = () => {
    sound.playTap();
    setFormQuestions((prev) => [
      ...prev,
      {
        id: Date.now() + prev.length,
        question: '',
        options: ['', '', '', ''],
        correctIndex: 0,
      },
    ]);
  };

  const handleRemoveQuestion = (qIdx: number) => {
    if (formQuestions.length <= 1) {
      alertService.showWarning('ต้องมีอย่างน้อย 1 ข้อ', 'ข้อสอบต้องมีคำถามอย่างน้อย 1 ข้อครับ');
      return;
    }
    sound.playTap();
    setFormQuestions((prev) => prev.filter((_, i) => i !== qIdx));
  };

  const handleQuestionTextChange = (qIdx: number, text: string) => {
    setFormQuestions((prev) => prev.map((q, i) => (i === qIdx ? { ...q, question: text } : q)));
  };

  const handleOptionTextChange = (qIdx: number, optIdx: number, text: string) => {
    setFormQuestions((prev) =>
      prev.map((q, i) =>
        i === qIdx
          ? { ...q, options: q.options.map((o, oi) => (oi === optIdx ? text : o)) }
          : q
      )
    );
  };

  const handleCorrectIndexChange = (qIdx: number, optIdx: number) => {
    sound.playTap();
    setFormQuestions((prev) =>
      prev.map((q, i) => (i === qIdx ? { ...q, correctIndex: optIdx } : q))
    );
  };

  const handleAddOption = (qIdx: number) => {
    setFormQuestions((prev) =>
      prev.map((q, i) =>
        i === qIdx && q.options.length < 6 ? { ...q, options: [...q.options, ''] } : q
      )
    );
  };

  const handleRemoveOption = (qIdx: number, optIdx: number) => {
    setFormQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx || q.options.length <= 2) return q;
        const nextOpts = q.options.filter((_, oi) => oi !== optIdx);
        const nextCorrect =
          q.correctIndex === optIdx
            ? 0
            : q.correctIndex > optIdx
            ? q.correctIndex - 1
            : q.correctIndex;
        return { ...q, options: nextOpts, correctIndex: nextCorrect };
      })
    );
  };

  const handleSaveExamForm = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = formTitle.trim();
    const cleanSubject = formSubject.trim();

    if (!cleanTitle) {
      alertService.showWarning('กรุณาระบุชื่อข้อสอบ', 'เช่น แบบทดสอบบทที่ 1');
      return;
    }
    if (!cleanSubject) {
      alertService.showWarning('กรุณาระบุรายวิชา', 'เช่น วิทยาการคำนวณ หรือ คณิตศาสตร์');
      return;
    }

    for (let i = 0; i < formQuestions.length; i++) {
      const q = formQuestions[i];
      if (!q.question.trim()) {
        alertService.showWarning(`ข้อที่ ${i + 1} ยังไม่มีโจทย์`, 'กรุณากรอกคำถามให้ครบทุกข้อ');
        return;
      }
      if (q.options.some((o) => !o.trim())) {
        alertService.showWarning(`ข้อที่ ${i + 1} มีตัวเลือกว่าง`, 'กรุณากรอกตัวเลือกให้ครบทุกช่อง');
        return;
      }
    }

    sound.playCoin();

    if (editingExamId) {
      const next = exams.map((ex) =>
        ex.id === editingExamId
          ? {
              ...ex,
              title: cleanTitle,
              subject: cleanSubject,
              classroom: formClassroom,
              durationMinutes: Math.max(1, Number(formDuration) || 15),
              description: formDescription.trim(),
              active: formActive,
              questions: formQuestions.map((q, idx) => ({
                ...q,
                id: q.id || Date.now() + idx,
                question: q.question.trim(),
                options: q.options.map((o) => o.trim()),
              })),
            }
          : ex
      );
      onSaveExams(next);
      setSelectedExamId(editingExamId);
      alertService.showSuccess('บันทึกการแก้ไขข้อสอบแล้ว! ✨');
    } else {
      const newExam: ExamSession = {
        id: `exam-${Date.now()}`,
        title: cleanTitle,
        subject: cleanSubject,
        classroom: formClassroom,
        durationMinutes: Math.max(1, Number(formDuration) || 15),
        description: formDescription.trim(),
        createdAt: new Date().toLocaleString('th-TH'),
        active: formActive,
        questions: formQuestions.map((q, idx) => ({
          ...q,
          id: q.id || Date.now() + idx,
          question: q.question.trim(),
          options: q.options.map((o) => o.trim()),
        })),
        logs: [],
      };
      onSaveExams([newExam, ...exams]);
      setSelectedExamId(newExam.id);
      setSelectedSubjectFilter(cleanSubject);
      alertService.showSuccess(
        'สร้างข้อสอบใหม่สำเร็จ! 🎉',
        formActive
          ? `นักเรียนห้อง ${formClassroom} สามารถเข้าทำข้อสอบวิชา ${cleanSubject} ได้ทันที`
          : 'บันทึกเป็นฉบับร่างแล้ว (กดเปิดสอบเมื่อพร้อม)'
      );
    }

    setViewMode('list');
  };

  // --- Monitor & Simulator Helpers ---
  const openMonitorForExam = (exam: ExamSession) => {
    sound.playTap();
    setSelectedExamId(exam.id);
    setViewMode('monitor');
  };

  const openSimulatorForExam = (exam: ExamSession) => {
    sound.playTap();
    setSelectedExamId(exam.id);
    setExamSubmitted(false);
    setTestSwitches(0);
    setSelectedAnswers({});
    setTestAlertBanner(null);
    setTestTimeLeft((exam.durationMinutes || 15) * 60);
    setViewMode('student_test');
  };

  const handleResetStudentLog = async (exam: ExamSession, studentId: string, studentName: string) => {
    const ok = await alertService.confirmDelete({
      title: `รีเซ็ตสิทธิ์สอบของ ${studentName}?`,
      text: 'ประวัติการสอบเดิมของนักเรียนคนนี้จะถูกลบ เพื่อให้นักเรียนสามารถเข้าทำข้อสอบใหม่ได้',
    });
    if (!ok) return;
    sound.playTap();
    const next = exams.map((ex) =>
      ex.id === exam.id
        ? { ...ex, logs: ex.logs.filter((l) => l.studentId !== studentId) }
        : ex
    );
    onSaveExams(next);
  };

  const handleSubmitTestExam = () => {
    if (!selectedExam) return;
    sound.playCoin();
    setExamSubmitted(true);

    let score = 0;
    selectedExam.questions.forEach((q) => {
      if (selectedAnswers[q.id] === q.correctIndex) score++;
    });

    const existingLogs = selectedExam.logs.filter((l) => l.studentId !== 'test-std');
    const newLogs = [
      ...existingLogs,
      {
        studentId: 'test-std',
        studentName: 'นักเรียนจำลอง (ทดสอบระบบ)',
        switchCount: testSwitches,
        status: testSwitches > 1 ? ('flagged' as const) : ('submitted' as const),
        score,
        totalQuestions: selectedExam.questions.length,
        submittedAt: new Date().toLocaleTimeString('th-TH'),
        lastBlurTime: testSwitches > 0 ? new Date().toLocaleTimeString('th-TH') : undefined,
      },
    ];

    onSaveExams(
      exams.map((ex) => (ex.id === selectedExam.id ? { ...ex, logs: newLogs } : ex))
    );
  };

  return (
    <div className="space-y-6">
      {/* Header card */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 shadow-sm border border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span className="text-xs font-bold bg-rose-100 text-rose-800 px-2.5 py-0.5 rounded-full flex items-center gap-1">
              <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />
              คลังข้อสอบ &amp; ระบบคุมสอบ Anti-cheat
            </span>
            <span className="text-xs text-slate-500 font-medium">
              ห้อง {selectedClass || 'ทั้งหมด'}
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-800 m-0">
            สร้างข้อสอบแยกรายวิชา &amp; คุมสอบออนไลน์ 📝
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            สร้างข้อสอบได้ไม่จำกัด แยกตามรายวิชาที่ต้องการ เปิดให้นักเรียนสอบผ่านหน้า Student Portal พร้อมตรวจจับการสลับหน้าจอ
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {viewMode !== 'list' && (
            <button
              onClick={() => setViewMode('list')}
              className="px-4 py-2.5 rounded-2xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center gap-1.5 transition-all"
            >
              <ChevronLeft className="w-4 h-4" />
              กลับหน้ารายการข้อสอบ
            </button>
          )}
          {viewMode !== 'editor' && (
            <button
              onClick={openCreateEditor}
              className="px-4 py-2.5 rounded-2xl text-xs font-bold bg-gradient-to-r from-rose-500 to-pink-600 hover:from-rose-600 hover:to-pink-700 text-white shadow-md flex items-center gap-1.5 active:scale-95 transition-all"
            >
              <Plus className="w-4 h-4" />
              สร้างข้อสอบใหม่
            </button>
          )}
        </div>
      </div>

      {/* VIEW 1: EXAM LIST BY SUBJECT */}
      {viewMode === 'list' && (
        <div className="space-y-5">
          {/* Subject Filter Pills */}
          <div className="bg-white rounded-3xl p-4 shadow-sm border border-slate-200/80">
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-xs font-bold text-slate-600 flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-rose-500" />
                กรองตามรายวิชา
              </span>
              <span className="text-[11px] text-slate-400">
                ทั้งหมด {exams.length} ชุดข้อสอบ
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setSelectedSubjectFilter('ทั้งหมด')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all border ${
                  selectedSubjectFilter === 'ทั้งหมด'
                    ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                ทั้งหมด ({exams.length})
              </button>
              {allSubjects.map((subj) => {
                const count = exams.filter((e) => e.subject.trim() === subj).length;
                const isSelected = selectedSubjectFilter === subj;
                return (
                  <button
                    key={subj}
                    onClick={() => setSelectedSubjectFilter(subj)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all border ${
                      isSelected
                        ? 'bg-rose-500 text-white border-rose-600 shadow-sm'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {subj} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Exam Cards */}
          {filteredExams.length === 0 ? (
            <div className="bg-white rounded-3xl p-10 text-center border border-dashed border-slate-300 shadow-sm">
              <div className="text-4xl mb-2">📝</div>
              <h3 className="text-base font-black text-slate-800">
                ยังไม่มีข้อสอบในหมวดนี้
              </h3>
              <p className="text-xs text-slate-500 mt-1 mb-4">
                กดปุ่ม "สร้างข้อสอบใหม่" เพื่อเพิ่มข้อสอบและกำหนดรายวิชาได้เลยครับ
              </p>
              <button
                onClick={openCreateEditor}
                className="px-5 py-2.5 bg-rose-500 hover:bg-rose-600 text-white rounded-2xl text-xs font-bold inline-flex items-center gap-1.5 shadow-sm"
              >
                <Plus className="w-4 h-4" />
                สร้างข้อสอบชุดแรก
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredExams.map((exam) => {
                const submittedCount = exam.logs.filter(
                  (l) => l.status === 'submitted' || l.status === 'flagged'
                ).length;
                const inProgressCount = exam.logs.filter((l) => l.status === 'in_progress').length;
                const flaggedCount = exam.logs.filter((l) => l.switchCount > 0).length;

                return (
                  <div
                    key={exam.id}
                    className={`bg-white rounded-3xl p-5 border shadow-sm transition-all flex flex-col justify-between gap-4 ${
                      exam.active
                        ? 'border-emerald-200 ring-1 ring-emerald-100'
                        : 'border-slate-200/80'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${getSubjectBadgeStyle(
                              exam.subject || 'ทั่วไป'
                            )}`}
                          >
                            {exam.subject || 'ทั่วไป'}
                          </span>
                          <span className="text-[11px] font-bold bg-slate-100 text-slate-600 px-2.5 py-0.5 rounded-full">
                            ห้อง {exam.classroom || 'ทุกห้อง'}
                          </span>
                        </div>

                        <button
                          onClick={() => handleToggleActive(exam)}
                          className={`text-[11px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1 transition-all border ${
                            exam.active
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                              : 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200'
                          }`}
                          title={exam.active ? 'คลิกเพื่อปิดรับคำตอบ' : 'คลิกเพื่อเปิดให้นักเรียนสอบ'}
                        >
                          {exam.active ? (
                            <>
                              <Play className="w-3 h-3 fill-emerald-600 text-emerald-600" />
                              กำลังเปิดสอบ
                            </>
                          ) : (
                            <>
                              <Pause className="w-3 h-3" />
                              ปิดสอบอยู่
                            </>
                          )}
                        </button>
                      </div>

                      <h3 className="text-base font-black text-slate-800">{exam.title}</h3>
                      {exam.description && (
                        <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                          {exam.description}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-3 mt-3 text-xs text-slate-600 font-semibold">
                        <span className="flex items-center gap-1">
                          <FileCheck2 className="w-3.5 h-3.5 text-indigo-500" />
                          {exam.questions.length} ข้อ
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-amber-500" />
                          {exam.durationMinutes} นาที
                        </span>
                        <span className="flex items-center gap-1">
                          <Users className="w-3.5 h-3.5 text-emerald-500" />
                          ส่งแล้ว {submittedCount} คน
                        </span>
                        {inProgressCount > 0 && (
                          <span className="text-indigo-600 animate-pulse">
                            • กำลังสอบ {inProgressCount} คน
                          </span>
                        )}
                        {flaggedCount > 0 && (
                          <span className="text-rose-600">
                            • สลับจอ {flaggedCount} คน
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => openMonitorForExam(exam)}
                          className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1"
                        >
                          <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
                          คุมสอบ / ดูคะแนน
                        </button>
                        <button
                          onClick={() => openSimulatorForExam(exam)}
                          className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-bold transition-all flex items-center gap-1"
                          title="ทดลองทำข้อสอบชุดนี้"
                        >
                          <Smartphone className="w-3.5 h-3.5" />
                          ทดลองสอบ
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => openEditEditor(exam)}
                          className="p-2 text-slate-600 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-all"
                          title="แก้ไขข้อสอบ"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDuplicateExam(exam)}
                          className="p-2 text-slate-600 hover:text-amber-600 hover:bg-amber-50 rounded-xl transition-all"
                          title="คัดลอกข้อสอบ"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteExam(exam)}
                          className="p-2 text-slate-600 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all"
                          title="ลบข้อสอบ"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* VIEW 2: EXAM EDITOR / BUILDER */}
      {viewMode === 'editor' && (
        <form onSubmit={handleSaveExamForm} className="space-y-6">
          {/* Exam Metadata */}
          <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200/80 space-y-4">
            <h3 className="text-base font-black text-slate-800 flex items-center gap-2">
              <Edit3 className="w-4 h-4 text-rose-500" />
              {editingExamId ? 'แก้ไขชุดข้อสอบ' : 'สร้างชุดข้อสอบใหม่'}
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1.5">
                  ชื่อข้อสอบ *
                </label>
                <input
                  type="text"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="เช่น แบบทดสอบกลางภาค บทที่ 1"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-rose-400 focus:ring-2 focus:ring-rose-100 outline-none font-medium"
                  required
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1.5">
                  รายวิชา * (พิมพ์ชื่อวิชาใหม่ได้ตามต้องการ)
                </label>
                <input
                  type="text"
                  value={formSubject}
                  onChange={(e) => setFormSubject(e.target.value)}
                  placeholder="พิมพ์ชื่อรายวิชา เช่น วิทยาการคำนวณ, คณิตศาสตร์"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-rose-400 focus:ring-2 focus:ring-rose-100 outline-none font-medium"
                  required
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {subjectSuggestions.map((subj) => (
                    <button
                      key={subj}
                      type="button"
                      onClick={() => setFormSubject(subj)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all ${
                        formSubject.trim() === subj
                          ? 'bg-rose-500 text-white border-rose-600'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {subj}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1.5">
                  ห้องเรียนเป้าหมาย
                </label>
                <select
                  value={formClassroom}
                  onChange={(e) => setFormClassroom(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-rose-400 outline-none font-medium bg-white"
                >
                  <option value="ทุกห้อง">ทุกห้องเรียน</option>
                  {classrooms.map((c) => (
                    <option key={c.id} value={c.name}>
                      ห้อง {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1.5">
                  เวลาทำข้อสอบ (นาที)
                </label>
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={formDuration}
                  onChange={(e) => setFormDuration(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-rose-400 outline-none font-medium"
                />
              </div>

              <div className="md:col-span-2">
                <label className="font-bold text-slate-700 block mb-1.5">
                  คำชี้แจงสำหรับนักเรียน
                </label>
                <textarea
                  rows={2}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="คำแนะนำก่อนเริ่มทำข้อสอบ..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-rose-400 outline-none font-medium"
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-xs font-bold text-slate-700 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={formActive}
                onChange={(e) => setFormActive(e.target.checked)}
                className="w-4 h-4 accent-emerald-600 rounded"
              />
              <span>เปิดให้นักเรียนเข้าทำข้อสอบได้ทันทีในหน้า Student Portal</span>
            </label>
          </div>

          {/* Questions Builder */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-800">
                รายการคำถาม ({formQuestions.length} ข้อ)
              </h3>
              <button
                type="button"
                onClick={handleAddQuestion}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm"
              >
                <Plus className="w-4 h-4" />
                เพิ่มข้อคำถาม
              </button>
            </div>

            {formQuestions.map((q, qIdx) => (
              <div
                key={q.id}
                className="bg-white rounded-3xl p-5 shadow-sm border border-slate-200/80 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black bg-slate-900 text-white px-3 py-1 rounded-xl">
                    ข้อที่ {qIdx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemoveQuestion(qIdx)}
                    className="text-xs font-bold text-rose-500 hover:text-rose-700 flex items-center gap-1 px-2.5 py-1 rounded-lg hover:bg-rose-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    ลบข้อนี้
                  </button>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    โจทย์คำถาม *
                  </label>
                  <textarea
                    rows={2}
                    value={q.question}
                    onChange={(e) => handleQuestionTextChange(qIdx, e.target.value)}
                    placeholder={`พิมพ์คำถามข้อที่ ${qIdx + 1}...`}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-indigo-400 outline-none text-xs font-medium"
                    required
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700">
                      ตัวเลือก (คลิกปุ่มวงกลมเพื่อเลือกเฉลยที่ถูกต้อง)
                    </label>
                    {q.options.length < 6 && (
                      <button
                        type="button"
                        onClick={() => handleAddOption(qIdx)}
                        className="text-[11px] font-bold text-indigo-600 hover:underline"
                      >
                        + เพิ่มตัวเลือก
                      </button>
                    )}
                  </div>

                  {q.options.map((opt, optIdx) => {
                    const isCorrect = q.correctIndex === optIdx;
                    return (
                      <div key={optIdx} className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCorrectIndexChange(qIdx, optIdx)}
                          className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs font-black border transition-all shrink-0 ${
                            isCorrect
                              ? 'bg-emerald-500 text-white border-emerald-600 shadow-sm'
                              : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                          }`}
                          title="ตั้งเป็นคำตอบที่ถูกต้อง"
                        >
                          {isCorrect ? <CheckCircle2 className="w-4 h-4" /> : String.fromCharCode(65 + optIdx)}
                        </button>
                        <input
                          type="text"
                          value={opt}
                          onChange={(e) => handleOptionTextChange(qIdx, optIdx, e.target.value)}
                          placeholder={`ตัวเลือก ${String.fromCharCode(65 + optIdx)}`}
                          className={`flex-1 px-3 py-2 rounded-xl border text-xs outline-none ${
                            isCorrect
                              ? 'border-emerald-300 bg-emerald-50/40 font-semibold'
                              : 'border-slate-200'
                          }`}
                          required
                        />
                        {q.options.length > 2 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveOption(qIdx, optIdx)}
                            className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg"
                            title="ลบตัวเลือกนี้"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Save Bar */}
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className="px-5 py-2.5 rounded-2xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              className="px-6 py-2.5 rounded-2xl text-xs font-black bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white shadow-lg flex items-center gap-2 active:scale-95 transition-all"
            >
              <Save className="w-4 h-4" />
              บันทึกชุดข้อสอบ
            </button>
          </div>
        </form>
      )}

      {/* VIEW 3: TEACHER MONITOR */}
      {viewMode === 'monitor' && selectedExam && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-sm">
              <div className="flex items-center gap-2 mb-1">
                <span
                  className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${getSubjectBadgeStyle(
                    selectedExam.subject
                  )}`}
                >
                  {selectedExam.subject}
                </span>
                <span className="text-[11px] text-slate-400 font-semibold">
                  ห้อง {selectedExam.classroom}
                </span>
              </div>
              <div className="font-bold text-slate-800 text-sm mt-1">{selectedExam.title}</div>
              <div className="text-xs text-rose-600 font-semibold mt-1">
                {selectedExam.questions.length} ข้อ • เวลาทำสอบ {selectedExam.durationMinutes} นาที
              </div>
            </div>

            <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-sm flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-slate-500">นักเรียนที่กำลังสอบ / ส่งแล้ว</span>
                <div className="text-2xl font-black text-indigo-600 mt-1">
                  {selectedExam.logs.filter((l) => l.status === 'in_progress').length} /{' '}
                  {selectedExam.logs.length} คน
                </div>
              </div>
              <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
                <Clock className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white p-5 rounded-3xl border border-rose-200/80 shadow-sm flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-rose-700">พบการสลับหน้าจอ (Flagged)</span>
                <div className="text-2xl font-black text-rose-600 mt-1">
                  {selectedExam.logs.filter((l) => l.switchCount > 0).length} คน
                </div>
              </div>
              <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center font-bold">
                <AlertTriangle className="w-5 h-5" />
              </div>
            </div>
          </div>

          <div className="bg-white rounded-3xl shadow-sm border border-slate-200/80 overflow-hidden">
            <div className="p-4 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-600">
              <span>สถานะการทำข้อสอบรายบุคคล</span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => exportExamScoresCSV(selectedExam)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold transition-colors"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Export คะแนนสอบ (.csv)</span>
                </button>
                <span className="text-emerald-600 flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping"></span>
                  ตรวจจับ Focus สด
                </span>
              </div>
            </div>

            {selectedExam.logs.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                ยังไม่มีนักเรียนเริ่มทำข้อสอบชุดนี้
              </div>
            ) : (
              <div className="divide-y divide-slate-100 text-xs">
                {selectedExam.logs.map((log, index) => {
                  const isFlagged = log.switchCount > 0;
                  return (
                    <div
                      key={log.studentId || index}
                      className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isFlagged ? 'bg-rose-50/40' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center text-sm font-bold ${
                            isFlagged ? 'bg-rose-200 text-rose-900' : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {index + 1}
                        </div>
                        <div>
                          <div className="font-bold text-slate-800 text-sm">{log.studentName}</div>
                          <div className="text-[11px] text-slate-500">
                            สถานะ:{' '}
                            {log.status === 'submitted'
                              ? `ส่งข้อสอบแล้ว ${log.submittedAt ? `(${log.submittedAt})` : ''}`
                              : log.status === 'flagged'
                              ? 'ส่งแล้ว (พบสลับหน้าจอ)'
                              : 'กำลังทำข้อสอบ...'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 flex-wrap">
                        {isFlagged ? (
                          <div className="text-right">
                            <span className="inline-flex items-center gap-1 bg-rose-500 text-white font-black px-2.5 py-0.5 rounded-full text-[11px]">
                              <AlertTriangle className="w-3 h-3" /> ออกจากจอ {log.switchCount} ครั้ง!
                            </span>
                            {log.lastBlurTime && (
                              <div className="text-[10px] text-rose-600 mt-0.5">
                                ล่าสุดเวลา {log.lastBlurTime} น.
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 bg-emerald-100 text-emerald-800 font-bold px-2.5 py-0.5 rounded-full text-[11px]">
                            ✓ อยู่ในหน้าจอปกติ
                          </span>
                        )}

                        {log.score !== undefined && (
                          <div className="font-black text-sm bg-slate-100 text-slate-800 px-3 py-1 rounded-xl">
                            {log.score} / {log.totalQuestions || selectedExam.questions.length} คะแนน
                          </div>
                        )}

                        <button
                          onClick={() => handleResetStudentLog(selectedExam, log.studentId, log.studentName)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
                          title="รีเซ็ตให้นักเรียนสอบใหม่"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* VIEW 4: STUDENT TEST SIMULATOR */}
      {viewMode === 'student_test' && selectedExam && (
        <div className="max-w-2xl mx-auto bg-white rounded-3xl shadow-xl border-2 border-slate-200 overflow-hidden">
          <div className="bg-gradient-to-r from-amber-400 via-rose-500 to-pink-500 p-5 text-white flex items-center justify-between">
            <div>
              <span className="text-xs font-black uppercase tracking-wider bg-white/20 px-2.5 py-0.5 rounded-full">
                จำลองหน้าจอสอบ • {selectedExam.subject}
              </span>
              <h3 className="text-lg font-black mt-1">{selectedExam.title}</h3>
            </div>
            <div className="bg-black/30 backdrop-blur-md px-3.5 py-2 rounded-2xl text-center border border-white/20">
              <span className="text-[10px] text-amber-200 block font-bold">เวลาที่เหลือ</span>
              <div className="text-sm font-black font-mono tracking-wider">{formatTimer(testTimeLeft)}</div>
            </div>
          </div>

          {testAlertBanner && (
            <div className="bg-rose-600 text-white p-3.5 text-xs font-bold flex items-center justify-between animate-pulse">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0" />
                <span>{testAlertBanner}</span>
              </div>
              <button
                onClick={() => setTestAlertBanner(null)}
                className="text-white/80 hover:text-white underline text-[11px]"
              >
                รับทราบ
              </button>
            </div>
          )}

          <div className="p-4 bg-amber-50 border-b border-amber-200 text-amber-900 text-xs flex items-center gap-2">
            <span className="text-base">💡</span>
            <span>
              <strong>โหมดทดสอบสำหรับครู:</strong> ลองสลับแท็บหรือหน้าต่าง ระบบจะแจ้งเตือนและบันทึกสถิติทันที
            </span>
          </div>

          {!examSubmitted ? (
            <div className="p-6 space-y-6">
              <div className="flex items-center justify-between text-xs text-slate-500 pb-2 border-b border-slate-100">
                <span>จำนวนข้อสอบ: {selectedExam.questions.length} ข้อ</span>
                <span className="font-bold text-rose-600">สลับหน้าจอแล้ว: {testSwitches} ครั้ง</span>
              </div>

              {selectedExam.questions.map((q, idx) => (
                <div key={q.id} className="space-y-3 bg-slate-50 p-4 rounded-2xl border border-slate-200/80">
                  <div className="font-bold text-slate-800 text-sm flex items-start gap-2">
                    <span className="w-6 h-6 rounded-lg bg-slate-800 text-white flex items-center justify-center text-xs shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <span>{q.question}</span>
                  </div>
                  <div className="space-y-2 pl-8 text-xs">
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
                          className={`w-full text-left p-3 rounded-xl border transition-all flex items-center gap-3 ${
                            isSelected
                              ? 'bg-rose-500 text-white font-bold border-rose-600 shadow-sm'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <span
                            className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold border ${
                              isSelected ? 'border-white text-white' : 'border-slate-300 text-slate-500'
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

              <button
                onClick={handleSubmitTestExam}
                className="w-full py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-black rounded-2xl text-sm shadow-xl active:scale-95 transition-all flex items-center justify-center gap-2"
              >
                <Award className="w-4 h-4" />
                ส่งกระดาษคำตอบ
              </button>
            </div>
          ) : (
            <div className="p-8 text-center space-y-4">
              <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 text-3xl flex items-center justify-center mx-auto">
                🎉
              </div>
              <h4 className="text-xl font-black text-slate-800">ส่งข้อสอบเรียบร้อยแล้ว!</h4>
              <div className="inline-block bg-slate-100 p-4 rounded-2xl text-xs space-y-1">
                <div>
                  จำนวนการออกจากหน้าจอ: <strong className="text-rose-600">{testSwitches} ครั้ง</strong>
                </div>
                <div>
                  สถานะการตรวจจับ: <strong>{testSwitches > 0 ? '⚠️ แจ้งเตือนครูแล้ว' : '✓ ซื่อสัตย์ 100%'}</strong>
                </div>
              </div>
              <div>
                <button
                  onClick={() => {
                    setExamSubmitted(false);
                    setTestSwitches(0);
                    setSelectedAnswers({});
                    setTestTimeLeft((selectedExam.durationMinutes || 15) * 60);
                  }}
                  className="px-5 py-2.5 bg-slate-900 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 mx-auto"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> ทำใหม่อีกครั้ง
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
