import React, { useState, useEffect } from 'react';
import {
  Student,
  Assignment,
  Submission,
  AttendanceRecord,
  ExamSession,
  ExamLog,
  WordCloudItem,
  LivePoll,
  LiveRoomConfig,
  LineSettings,
  MascotType,
  UserRole,
  OwnedPet,
  Classroom
} from './types';
import { storageService } from './services/storageService';
import { sound } from './services/soundService';
import { Navbar } from './components/Navbar';
import { MascotBanner } from './components/MascotBanner';
import { AssignmentsTab } from './components/tabs/AssignmentsTab';
import { AttendanceTab } from './components/tabs/AttendanceTab';
import { SeatingGridTab } from './components/tabs/SeatingGridTab';
import { ExamGuardTab } from './components/tabs/ExamGuardTab';
import { LiveRoomTab } from './components/tabs/LiveRoomTab';
import { GamificationTab } from './components/tabs/GamificationTab';
import { GalleryTab } from './components/tabs/GalleryTab';
import { RandomizerTab } from './components/tabs/RandomizerTab';
import { StudentPortal } from './components/StudentPortal';
import { StudentOnboarding } from './components/student/StudentOnboarding';
import { StudentLiveRoom } from './components/student/StudentLiveRoom';
import { liffService, LineUserProfile } from './services/liffService';

// Modals
import { AiGradingModal } from './components/modals/AiGradingModal';
import { CanvasAnnotateModal } from './components/modals/CanvasAnnotateModal';
import { EggHatchModal } from './components/modals/EggHatchModal';
import { LineSimulatorModal } from './components/modals/LineSimulatorModal';
import { SettingsModal } from './components/modals/SettingsModal';
import { ManageClassModal } from './components/modals/ManageClassModal';
import { LineConnectGuideModal } from './components/modals/LineConnectGuideModal';

// Icons
import {
  FileText,
  UserCheck,
  Grid,
  ShieldAlert,
  Radio,
  Sparkles,
  Image,
  Shuffle
} from 'lucide-react';

export function App() {
  // Auto-detect role: If opened inside LINE app or URL param specifies ?role=student, default to student view!
  const [role, setRole] = useState<UserRole>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const paramRole = params.get('role') || params.get('mode');
      if (paramRole === 'student') return 'student';
      if (paramRole === 'teacher') return 'teacher';
      // If opened inside LINE In-App Browser, default to student!
      if (/Line/i.test(navigator.userAgent)) {
        return 'student';
      }
    }
    return 'teacher';
  });
  const mascot: MascotType = 'pig';
  const [classrooms, setClassrooms] = useState<Classroom[]>(() => storageService.getClassrooms());
  const [selectedClass, setSelectedClass] = useState(() => classrooms[0]?.name || 'ม.4/1');
  const [activeStep, setActiveStep] = useState(2); // default 2: ทวงงาน

  const [students, setStudents] = useState<Student[]>(() => storageService.getStudents());
  const [assignments, setAssignments] = useState<Assignment[]>(() => storageService.getAssignments());
  const [submissions, setSubmissions] = useState<Submission[]>(() => storageService.getSubmissions());
  const [attendance, setAttendance] = useState<AttendanceRecord>(() => storageService.getAttendance());
  const [exams, setExams] = useState<ExamSession[]>(() => storageService.getExams());
  const [wordCloud, setWordCloud] = useState<WordCloudItem[]>(() => storageService.getWordCloud());
  const [poll, setPoll] = useState<LivePoll>(() => storageService.getPoll());
  const [liveConfig, setLiveConfig] = useState<LiveRoomConfig>(() => storageService.getLiveConfig());
  const [settings, setSettings] = useState<LineSettings>(() => storageService.getSettings());

  const [isDirectLiveMode, setIsDirectLiveMode] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return params.get('tab') === 'live' || params.get('live') === '1';
    }
    return false;
  });

  const [showManageClassModal, setShowManageClassModal] = useState(false);
  const [showLineGuideModal, setShowLineGuideModal] = useState(false);

  // Active teacher tab
  const [activeTab, setActiveTab] = useState<
    'assignments' | 'attendance' | 'seating' | 'exam' | 'liveroom' | 'gamification' | 'gallery' | 'randomizer'
  >('assignments');

  // Active student for Student Portal view
  const [activeStudentId, setActiveStudentId] = useState<string>(students[0]?.id || 'std-1');
  const [lineProfile, setLineProfile] = useState<LineUserProfile | null>(null);
  const [boundStudentId, setBoundStudentId] = useState<string | null>(() => {
    return typeof window !== 'undefined' ? localStorage.getItem('khunmoo_bound_student_id') : null;
  });
  const [isSwitchingStudent, setIsSwitchingStudent] = useState(false);

  // Initialize LINE LIFF SDK & automatically retrieve real LINE profile
  useEffect(() => {
    const initLiff = async () => {
      try {
        const profile = await liffService.init(settings.liffId);
        if (profile) {
          setLineProfile(profile);
          // Check if this LINE userId is already registered in the class list
          const matched = students.find((s) => s.lineUserId === profile.userId);
          if (matched) {
            setBoundStudentId(matched.id);
            localStorage.setItem('khunmoo_bound_student_id', matched.id);
          }
        }
      } catch (err) {
        console.warn('LIFF init error:', err);
      }
    };
    initLiff();
  }, [settings.liffId]);

  // Auto-remember & auto-bind student once both LINE profile and Firestore students finish loading
  useEffect(() => {
    if (!lineProfile?.userId || students.length === 0 || isSwitchingStudent) return;
    const matched = students.find((s) => s.lineUserId === lineProfile.userId);
    if (matched && boundStudentId !== matched.id) {
      setBoundStudentId(matched.id);
      localStorage.setItem('khunmoo_bound_student_id', matched.id);
    }
  }, [lineProfile, students, boundStudentId, isSwitchingStudent]);

  // Modals state
  const [aiModalData, setAiModalData] = useState<{
    submission: Submission;
    student: Student;
    assignment: Assignment;
  } | null>(null);

  const [canvasModalData, setCanvasModalData] = useState<{
    submission: Submission;
    student: Student;
    assignment: Assignment;
  } | null>(null);

  const [hatchModalStudent, setHatchModalStudent] = useState<Student | null>(null);
  const [showLineModal, setShowLineModal] = useState(false);
  const [selectedAssignmentForLine, setSelectedAssignmentForLine] = useState<Assignment | null>(null);
  const [targetStudentForLine, setTargetStudentForLine] = useState<string | undefined>(undefined);
  const [showSettingsModal, setShowSettingsModal] = useState(false);

  const handleOpenLineModal = (asg?: Assignment, targetStudentId?: string) => {
    const classAsgs = assignments.filter((a) => !a.classroom || a.classroom === selectedClass);
    setSelectedAssignmentForLine(asg || classAsgs[0] || assignments[0] || null);
    setTargetStudentForLine(targetStudentId);
    setShowLineModal(true);
  };

  const handleBindStudentLine = (studentId: string, lineUserId: string, _lineDisplayName: string) => {
    setStudents((prev) =>
      prev.map((s) => (s.id === studentId ? { ...s, lineUserId } : s))
    );
  };

  // Real-time synchronization with Firebase Cloud Firestore
  useEffect(() => {
    const unsubscribe = storageService.initRealtimeSync({
      onClassroomsChange: (data) => setClassrooms(data),
      onStudentsChange: (data) => setStudents(data),
      onAssignmentsChange: (data) => setAssignments(data),
      onSubmissionsChange: (data) => setSubmissions(data),
      onAttendanceChange: (data) => setAttendance(data),
      onExamsChange: (data) => setExams(data),
      onWordCloudChange: (data) => setWordCloud(data),
      onPollChange: (data) => setPoll(data),
      onLiveConfigChange: (data) => setLiveConfig(data),
      onSettingsChange: (data) => setSettings(data),
    });

    return () => {
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    storageService.saveClassrooms(classrooms);
  }, [classrooms]);

  // Keep selectedClass in sync if the currently selected classroom is deleted/renamed from Firestore or ManageClassModal
  useEffect(() => {
    if (classrooms.length > 0 && !classrooms.some((c) => c.name === selectedClass)) {
      setSelectedClass(classrooms[0].name);
    }
  }, [classrooms, selectedClass]);

  // Remove orphaned assignments whose classroom was already deleted (e.g. legacy ม.4/1 default assignment)
  useEffect(() => {
    if (classrooms.length === 0 || assignments.length === 0) return;
    const validNames = new Set(classrooms.map((c) => c.name));
    const cleaned = assignments.filter((a) => !a.classroom || validNames.has(a.classroom));
    if (cleaned.length !== assignments.length) {
      setAssignments(cleaned);
      storageService.saveAssignments(cleaned, true);
    }
  }, [classrooms, assignments]);

  useEffect(() => {
    storageService.saveStudents(students);
  }, [students]);

  useEffect(() => {
    storageService.saveAssignments(assignments);
  }, [assignments]);

  useEffect(() => {
    storageService.saveSubmissions(submissions);
  }, [submissions]);

  useEffect(() => {
    storageService.saveAttendance(attendance);
  }, [attendance]);

  useEffect(() => {
    storageService.saveExams(exams);
  }, [exams]);

  useEffect(() => {
    storageService.saveWordCloud(wordCloud);
  }, [wordCloud]);

  useEffect(() => {
    storageService.savePoll(poll);
  }, [poll]);

  useEffect(() => {
    storageService.saveLiveConfig(liveConfig);
  }, [liveConfig]);

  useEffect(() => {
    storageService.saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    storageService.saveMascot(mascot);
  }, [mascot]);

  // Handlers
  const handleUpdateSubmission = (updated: Submission) => {
    setSubmissions((prev) => {
      const exists = prev.some((s) => s.id === updated.id);
      return exists ? prev.map((s) => (s.id === updated.id ? updated : s)) : [...prev, updated];
    });
    storageService.addOrUpdateSubmission(updated);
  };

  const handleSubmitLiveWord = async (word: string) => {
    const next = await storageService.submitLiveWord(word);
    setWordCloud(next);
  };

  const handleVoteLivePoll = async (optionIndex: number) => {
    const next = await storageService.voteLivePoll(optionIndex);
    setPoll(next);
  };

  const handleSaveExams = (updatedExams: ExamSession[]) => {
    setExams(updatedExams);
    storageService.saveExams(updatedExams, true);
  };

  const handleUpdateExamLog = async (examId: string, log: ExamLog) => {
    const next = await storageService.updateExamLog(examId, log);
    setExams(next);
  };

  const handleCreateAssignment = (newAssignment: Assignment) => {
    setAssignments((prev) => {
      const next = [newAssignment, ...prev];
      storageService.saveAssignments(next, true);
      return next;
    });
  };

  const handleUpdateAssignment = (updated: Assignment) => {
    setAssignments((prev) => {
      const next = prev.map((a) => (a.id === updated.id ? updated : a));
      storageService.saveAssignments(next, true);
      return next;
    });
  };

  const handleAwardPoints = (studentId: string, points: number, _reason: string) => {
    setStudents((prev) =>
      prev.map((s) => {
        if (s.id === studentId) {
          const newExp = s.exp + points;
          const newLevel = Math.floor(newExp / 100) + 1;
          return {
            ...s,
            exp: newExp,
            level: newLevel
          };
        }
        return s;
      })
    );
  };

  const handleGiftEgg = (studentId: string) => {
    setStudents((prev) =>
      prev.map((s) => {
        if (s.id === studentId) {
          return { ...s, unopenedEggs: s.unopenedEggs + 1 };
        }
        return s;
      })
    );
  };

  const handlePetHatched = (newPet: OwnedPet) => {
    if (!hatchModalStudent) return;
    setStudents((prev) =>
      prev.map((s) => {
        if (s.id === hatchModalStudent.id) {
          return {
            ...s,
            unopenedEggs: Math.max(0, s.unopenedEggs - 1),
            exp: s.exp + 25,
            pets: [newPet, ...s.pets]
          };
        }
        return s;
      })
    );
  };

  const handleUploadHomework = (
    assignmentId: string,
    studentId: string,
    fileUrls: string[] | string = [],
    fileNames?: string[]
  ) => {
    const urls = Array.isArray(fileUrls) ? fileUrls : [fileUrls];
    const primaryUrl =
      urls[0] || 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?auto=format&fit=crop&w=800&q=80';

    const existingIndex = submissions.findIndex(
      (s) => s.assignmentId === assignmentId && s.studentId === studentId
    );
    const targetAsg = assignments.find((a) => a.id === assignmentId);

    const updatedSub: Submission = {
      id: existingIndex >= 0 ? submissions[existingIndex].id : `sub-${Date.now()}`,
      assignmentId,
      studentId,
      submittedAt: new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }),
      fileUrl: primaryUrl,
      fileUrls: urls,
      fileNames: fileNames || urls.map((_, idx) => `ไฟล์ที่ ${idx + 1}`),
      status: 'submitted_ontime',
      maxScore: targetAsg?.maxScore || 10,
      peerLikes: existingIndex >= 0 ? submissions[existingIndex].peerLikes : 0,
      peerComments: existingIndex >= 0 ? submissions[existingIndex].peerComments : []
    };

    if (existingIndex >= 0) {
      setSubmissions((prev) => prev.map((s, i) => (i === existingIndex ? updatedSub : s)));
    } else {
      setSubmissions((prev) => [...prev, updatedSub]);
    }
    storageService.addOrUpdateSubmission(updatedSub);

    // Only award bonus EXP and egg on first-time submission for this assignment
    if (existingIndex < 0 || submissions[existingIndex].status === 'pending') {
      setStudents((prev) =>
        prev.map((s) => {
          if (s.id === studentId) {
            const newExp = s.exp + 15;
            const updatedStd = {
              ...s,
              exp: newExp,
              level: Math.floor(newExp / 100) + 1,
              unopenedEggs: s.unopenedEggs + 1,
              streakDays: s.streakDays + 1
            };
            storageService.addOrUpdateStudent(updatedStd);
            return updatedStd;
          }
          return s;
        })
      );
    }
  };

  const handleApplyAiGrade = (
    score: number,
    comment: string,
    aiFeedback: {
      strengths: string;
      suggestions: string;
      suggestedScore: number;
      rubricBreakdown: { criteria: string; passed: boolean; note: string }[];
    }
  ) => {
    if (!aiModalData) return;
    const { submission } = aiModalData;

    const updated: Submission = {
      ...submission,
      score,
      status: 'graded',
      teacherComment: comment,
      aiFeedback: {
        strengths: aiFeedback.strengths,
        suggestions: aiFeedback.suggestions,
        suggestedScore: aiFeedback.suggestedScore,
        criteriaReview: aiFeedback.rubricBreakdown
      }
    };

    handleUpdateSubmission(updated);
  };

  const handleSaveCanvasAnnotation = (annotatedDataUrl: string) => {
    if (!canvasModalData) return;
    const { submission } = canvasModalData;
    const updated: Submission = {
      ...submission,
      annotatedImageUrl: annotatedDataUrl
    };
    handleUpdateSubmission(updated);
  };

  // Students in the currently selected classroom
  const selectedClassStudents = students.filter(
    (s) => !s.classroom || s.classroom === selectedClass
  );
  const selectedClassAssignments = assignments.filter(
    (a) => !a.classroom || a.classroom === selectedClass
  );
  const primaryClassAssignment = selectedClassAssignments[0] || assignments[0];

  // Pending count for the banner (scoped to selectedClass)
  const pendingSubmissionsCount = selectedClassStudents.filter((std) => {
    const sub = submissions.find(
      (s) => s.assignmentId === primaryClassAssignment?.id && s.studentId === std.id
    );
    return !sub || sub.status === 'pending';
  }).length;

  const currentStudent =
    students.find((s) => s.id === boundStudentId) ||
    students.find((s) => s.id === activeStudentId) ||
    students[0];

  const teacherTabs = [
    { id: 'assignments', label: 'การบ้าน & ตรวจงาน (6 ขั้น)', icon: FileText },
    { id: 'attendance', label: 'เช็คชื่อเข้าเรียน', icon: UserCheck },
    { id: 'seating', label: 'ผังห้อง & แต้มพิเศษ', icon: Grid },
    { id: 'exam', label: 'ระบบสอบ Anti-cheat', icon: ShieldAlert },
    { id: 'liveroom', label: 'จอสด (WordCloud/Poll)', icon: Radio },
    { id: 'gamification', label: 'Gamification & ไข่สุ่ม', icon: Sparkles },
    { id: 'gallery', label: 'แกลเลอรีผลงาน', icon: Image },
    { id: 'randomizer', label: 'กาชาปอง & สุ่มกลุ่ม', icon: Shuffle },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 selection:bg-pink-200 selection:text-pink-900">
      
      {/* Top Navbar: ONLY rendered for Teacher Dashboard */}
      {role === 'teacher' && (
        <Navbar
          role={role}
          setRole={setRole}
          selectedClass={selectedClass}
          setSelectedClass={setSelectedClass}
          classrooms={classrooms}
          onOpenManageClass={() => setShowManageClassModal(true)}
          onOpenLineGuide={() => setShowLineGuideModal(true)}
          onOpenSettings={() => setShowSettingsModal(true)}
          onOpenLineModal={() => handleOpenLineModal()}
          onAddClassroom={(newClass) => {
            setClassrooms((prev) => {
              const next = prev.some((c) => c.id === newClass.id || c.name === newClass.name)
                ? prev
                : [...prev, newClass];
              storageService.saveClassrooms(next, true);
              return next;
            });
          }}
        />
      )}

      {/* Main Content Area */}
      <main className={`flex-1 w-full mx-auto transition-all ${role === 'student' ? 'max-w-xl p-0 sm:px-4 sm:py-6' : 'max-w-7xl px-2.5 sm:px-6 lg:px-8 py-3 sm:py-6'}`}>
        
        {/* Role Mode 1: Teacher Dashboard */}
        {role === 'teacher' && (
          <div className="space-y-4 sm:space-y-6">
            
            {/* Mascot Banner with 6 Steps */}
            <MascotBanner
              mascot={mascot}
              mascotImageUrl={settings.mascotImageUrl}
              pendingCount={pendingSubmissionsCount}
              totalStudents={selectedClassStudents.length}
              activeStep={activeStep}
              onStepClick={(step) => {
                setActiveStep(step);
                setActiveTab('assignments');
              }}
              onQuickRemind={() => handleOpenLineModal()}
            />

            {/* Feature Tabs Bar - Smooth swipeable on mobile */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar touch-pan-x -mx-2.5 px-2.5 sm:mx-0 sm:px-0">
              {teacherTabs.map((t) => {
                const Icon = t.icon;
                const isActive = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => {
                      sound.playTick();
                      setActiveTab(t.id as typeof activeTab);
                    }}
                    className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold transition-all shrink-0 border ${
                      isActive
                        ? 'bg-slate-900 text-white border-slate-950 shadow-md'
                        : 'bg-white text-slate-600 hover:text-slate-900 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${isActive ? 'text-amber-400' : 'text-slate-400'}`} />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Active Tab Content */}
            <div className="mt-4">
              {activeTab === 'assignments' && (
                <AssignmentsTab
                  assignments={assignments}
                  students={students}
                  submissions={submissions}
                  selectedClass={selectedClass}
                  activeStep={activeStep}
                  setActiveStep={setActiveStep}
                  onOpenAiGrading={(sub, std, asg) => setAiModalData({ submission: sub, student: std, assignment: asg })}
                  onOpenCanvas={(sub, std, asg) => setCanvasModalData({ submission: sub, student: std, assignment: asg })}
                  onOpenLineModal={(asg, targetStudentId) => handleOpenLineModal(asg, targetStudentId)}
                  onUpdateSubmission={handleUpdateSubmission}
                  onCreateAssignment={handleCreateAssignment}
                  onUpdateAssignment={handleUpdateAssignment}
                  onDeleteAssignment={(asgId) => {
                    setAssignments((prev) => {
                      const next = prev.filter((a) => a.id !== asgId);
                      storageService.saveAssignments(next, true);
                      return next;
                    });
                    setSubmissions((prev) => {
                      const nextSubs = prev.filter((s) => s.assignmentId !== asgId);
                      storageService.saveSubmissions(nextSubs, true);
                      return nextSubs;
                    });
                  }}
                  mascot={mascot}
                />
              )}

              {activeTab === 'attendance' && (
                <AttendanceTab
                  students={students}
                  attendance={attendance}
                  selectedClass={selectedClass}
                  onUpdateAttendance={setAttendance}
                />
              )}

              {activeTab === 'seating' && (
                <SeatingGridTab
                  students={students}
                  onAwardPoints={handleAwardPoints}
                  mascot={mascot}
                />
              )}

              {activeTab === 'exam' && (
                <ExamGuardTab
                  exams={exams}
                  students={students}
                  classrooms={classrooms}
                  assignments={assignments}
                  selectedClass={selectedClass}
                  onSaveExams={handleSaveExams}
                  mascot={mascot}
                />
              )}

              {activeTab === 'liveroom' && (
                <LiveRoomTab
                  wordCloud={wordCloud}
                  poll={poll}
                  liveConfig={liveConfig}
                  selectedClass={selectedClass}
                  onUpdateWordCloud={setWordCloud}
                  onUpdatePoll={setPoll}
                  onUpdateLiveConfig={setLiveConfig}
                  onSubmitWord={handleSubmitLiveWord}
                  onVotePoll={handleVoteLivePoll}
                  mascot={mascot}
                />
              )}

              {activeTab === 'gamification' && (
                <GamificationTab
                  students={students}
                  onOpenHatchModal={(std) => setHatchModalStudent(std)}
                  onGiftEgg={handleGiftEgg}
                  mascot={mascot}
                />
              )}

              {activeTab === 'gallery' && (
                <GalleryTab
                  submissions={submissions}
                  students={students}
                  assignments={assignments}
                  onUpdateSubmission={handleUpdateSubmission}
                  mascot={mascot}
                />
              )}

              {activeTab === 'randomizer' && (
                <RandomizerTab
                  students={students}
                  mascot={mascot}
                />
              )}
            </div>

          </div>
        )}

        {/* Role Mode 2: Student LIFF Portal */}
        {role === 'student' && (
          <div>
            {isDirectLiveMode && !boundStudentId && !isSwitchingStudent ? (
              <div className="max-w-md mx-auto min-h-screen bg-slate-100 pb-10 flex flex-col shadow-2xl rounded-3xl overflow-hidden border border-slate-300">
                <div className="bg-[#24303c] text-white px-4 py-3 flex items-center justify-between shadow">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-full bg-rose-500 flex items-center justify-center text-lg shadow-sm">
                      🐷
                    </div>
                    <div>
                      <div className="font-bold text-xs">คุณหมูทวง จอสด</div>
                      <div className="text-[10px] text-slate-300">ห้อง {selectedClass}</div>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setIsDirectLiveMode(false);
                      setIsSwitchingStudent(true);
                    }}
                    className="text-[11px] bg-white/10 hover:bg-white/20 text-amber-300 font-bold px-2.5 py-1 rounded-lg transition-all"
                  >
                    เข้าหน้าส่งงาน / เลือกชื่อ
                  </button>
                </div>
                <StudentLiveRoom
                  wordCloud={wordCloud}
                  poll={poll}
                  liveConfig={liveConfig}
                  onSubmitWord={handleSubmitLiveWord}
                  onVotePoll={handleVoteLivePoll}
                  classroomName={selectedClass}
                />
              </div>
            ) : !boundStudentId || isSwitchingStudent ? (
              <StudentOnboarding
                classrooms={classrooms}
                students={students}
                mascot={mascot}
                lineProfile={lineProfile}
                onComplete={async (studentId, updatedStudents) => {
                  if (updatedStudents) {
                    setStudents(updatedStudents);
                    const newStd = updatedStudents.find((s) => s.id === studentId);
                    if (newStd) {
                      await storageService.addOrUpdateStudent(newStd);
                    }
                    storageService.saveStudents(updatedStudents, true);
                  }
                  setBoundStudentId(studentId);
                  localStorage.setItem('khunmoo_bound_student_id', studentId);
                  setIsSwitchingStudent(false);
                }}
              />
            ) : (
              <div className="space-y-4">
                <StudentPortal
                  currentStudent={currentStudent}
                  assignments={assignments}
                  submissions={submissions}
                  wordCloud={wordCloud}
                  poll={poll}
                  liveConfig={liveConfig}
                  exams={exams}
                  initialTab={isDirectLiveMode ? 'live' : 'assignments'}
                  onOpenCanvas={(sub, std, asg) => setCanvasModalData({ submission: sub, student: std, assignment: asg })}
                  onOpenHatchModal={(std) => setHatchModalStudent(std)}
                  onUploadHomework={handleUploadHomework}
                  onSubmitLiveWord={handleSubmitLiveWord}
                  onVoteLivePoll={handleVoteLivePoll}
                  onUpdateExamLog={handleUpdateExamLog}
                  onAwardExamExp={(stdId, exp) => handleAwardPoints(stdId, exp, 'ทำข้อสอบออนไลน์')}
                  mascot={mascot}
                  mascotImageUrl={settings.mascotImageUrl}
                  lineProfile={lineProfile}
                  onRebind={() => setIsSwitchingStudent(true)}
                />
              </div>
            )}
          </div>
        )}

      </main>

      {/* Global Modals */}
      {aiModalData && (
        <AiGradingModal
          isOpen={true}
          onClose={() => setAiModalData(null)}
          submission={aiModalData.submission}
          student={aiModalData.student}
          assignment={aiModalData.assignment}
          geminiApiKey={settings.geminiApiKey}
          onApplyGrade={handleApplyAiGrade}
          mascot={mascot}
        />
      )}

      {canvasModalData && (
        <CanvasAnnotateModal
          isOpen={true}
          onClose={() => setCanvasModalData(null)}
          imageUrl={canvasModalData.submission.fileUrl}
          studentName={canvasModalData.student.name}
          assignmentTitle={canvasModalData.assignment.title}
          onSaveAnnotation={handleSaveCanvasAnnotation}
          mascot={mascot}
        />
      )}

      {hatchModalStudent && (
        <EggHatchModal
          isOpen={true}
          onClose={() => setHatchModalStudent(null)}
          onPetHatched={handlePetHatched}
          mascot={mascot}
        />
      )}

      {showLineModal && (
        <LineSimulatorModal
          isOpen={true}
          onClose={() => setShowLineModal(false)}
          assignment={selectedAssignmentForLine || selectedClassAssignments[0]}
          assignments={assignments}
          students={students}
          submissions={submissions}
          selectedClass={selectedClass}
          mascot={mascot}
          settings={settings}
          initialStudentId={targetStudentForLine}
          onOpenSettings={() => {
            setShowLineModal(false);
            setShowSettingsModal(true);
          }}
          onTestStudentSubmit={() => {
            setShowLineModal(false);
            setRole('student');
          }}
        />
      )}

      {showSettingsModal && (
        <SettingsModal
          isOpen={true}
          onClose={() => setShowSettingsModal(false)}
          settings={settings}
          onSaveSettings={(next) => {
            setSettings(next);
            storageService.saveSettings(next, true);
          }}
        />
      )}

      {showManageClassModal && (
        <ManageClassModal
          isOpen={true}
          onClose={() => setShowManageClassModal(false)}
          classrooms={classrooms}
          students={students}
          selectedClass={selectedClass}
          onSelectClass={setSelectedClass}
          onSaveClassrooms={(next) => {
            setClassrooms(next);
            storageService.saveClassrooms(next, true);
            // Also remove assignments belonging to deleted classrooms
            const validNames = new Set(next.map((c) => c.name));
            setAssignments((prevAsgs) => {
              const filtered = prevAsgs.filter((a) => !a.classroom || validNames.has(a.classroom));
              if (filtered.length !== prevAsgs.length) {
                storageService.saveAssignments(filtered, true);
              }
              return filtered;
            });
          }}
          onSaveStudents={(next) => {
            setStudents(next);
            storageService.saveStudents(next, true);
          }}
        />
      )}

      {showLineGuideModal && (
        <LineConnectGuideModal
          isOpen={true}
          onClose={() => setShowLineGuideModal(false)}
          students={students}
          classrooms={classrooms}
          selectedClass={selectedClass}
          onBindStudentLine={handleBindStudentLine}
          mascot={mascot}
        />
      )}

    </div>
  );
}

export default App;
