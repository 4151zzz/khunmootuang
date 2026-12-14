import React, { useState, useRef, useEffect } from 'react';
import { Student, Assignment, Submission, MascotType, WordCloudItem, LivePoll, LiveRoomConfig, ExamSession, ExamLog } from '../types';
import {
  CheckCircle2,
  Clock,
  Sparkles,
  Flame,
  BookOpen,
  Camera,
  Edit3,
  Check,
  RefreshCw,
  Upload,
  X,
  FileText,
  Plus,
  Images,
  Radio,
  Presentation,
  FileCheck2
} from 'lucide-react';
import { sound } from '../services/soundService';
import { LineUserProfile } from '../services/liffService';
import { alertService } from '../services/alertService';
import { storageService } from '../services/storageService';
import { StudentLiveRoom } from './student/StudentLiveRoom';
import { StudentExamView } from './student/StudentExamView';
import { StudentPresentationView } from './student/StudentPresentationView';

interface StudentPortalProps {
  currentStudent: Student;
  assignments: Assignment[];
  submissions: Submission[];
  wordCloud: WordCloudItem[];
  poll: LivePoll;
  liveConfig: LiveRoomConfig;
  exams: ExamSession[];
  initialTab?: 'assignments' | 'exams' | 'pets' | 'live' | 'present';
  initialRoomCode?: string;
  onTabChange?: (tab: 'assignments' | 'exams' | 'pets' | 'live' | 'present') => void;
  onOpenCanvas: (submission: Submission, student: Student, assignment: Assignment) => void;
  onOpenHatchModal: (student: Student) => void;
  onUploadHomework: (
    assignmentId: string,
    studentId: string,
    fileUrls: string[],
    fileNames?: string[]
  ) => void;
  onSubmitLiveWord: (word: string) => Promise<void> | void;
  onVoteLivePoll: (optionIndex: number) => Promise<void> | void;
  onUpdateExamLog: (examId: string, log: ExamLog) => Promise<void> | void;
  onAwardExamExp?: (studentId: string, exp: number) => void;
  mascot: MascotType;
  mascotImageUrl?: string;
  phpApiBaseUrl?: string;
  googleDriveScriptUrl?: string;
  lineProfile?: LineUserProfile | null;
  onRebind?: () => void;
}

// Compress and resize an image file so multiple files fit comfortably in Cloud Firestore (1MB total limit)
async function compressImageFile(file: File, maxWidth = 650, quality = 0.58): Promise<string> {
  if (!file.type.startsWith('image/')) {
    // Non-image file (e.g., PDF/Doc): return a clean visual placeholder card data URL with filename
    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 400;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, 600, 400);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 4;
      ctx.strokeRect(20, 20, 560, 360);
      ctx.fillStyle = '#e11d48';
      ctx.font = 'bold 28px Prompt, sans-serif';
      ctx.fillText('📄 ไฟล์เอกสารแนบ', 50, 120);
      ctx.fillStyle = '#1e293b';
      ctx.font = 'bold 22px Prompt, sans-serif';
      ctx.fillText(file.name.slice(0, 35), 50, 180);
      ctx.fillStyle = '#64748b';
      ctx.font = '18px Prompt, sans-serif';
      ctx.fillText(`ขนาดไฟล์: ${(file.size / 1024).toFixed(1)} KB`, 50, 230);
    }
    return canvas.toDataURL('image/jpeg', 0.8);
  }

  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / Math.max(img.width, 1));
        const width = Math.round(img.width * scale);
        const height = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', quality));
        } else {
          resolve(e.target?.result as string);
        }
      };
      img.onerror = () => resolve(e.target?.result as string);
      img.src = e.target?.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export const StudentPortal: React.FC<StudentPortalProps> = ({
  currentStudent,
  assignments,
  submissions,
  wordCloud,
  poll,
  liveConfig,
  exams,
  initialTab = 'assignments',
  initialRoomCode = '',
  onTabChange,
  onOpenCanvas,
  onOpenHatchModal,
  onUploadHomework,
  onSubmitLiveWord,
  onVoteLivePoll,
  onUpdateExamLog,
  onAwardExamExp,
  mascotImageUrl,
  phpApiBaseUrl,
  googleDriveScriptUrl,
  lineProfile,
  onRebind,
}) => {
  const [activeTab, setActiveTab] = useState<'assignments' | 'exams' | 'pets' | 'live' | 'present'>(initialTab);
  const [uploadingAsgId, setUploadingAsgId] = useState<string | null>(null);
  const [stagedFiles, setStagedFiles] = useState<{ url: string; name: string }[]>([]);
  const [isProcessingFiles, setIsProcessingFiles] = useState(false);
  const [lightboxUrls, setLightboxUrls] = useState<string[] | null>(null);
  const [lightboxIdx, setLightboxIdx] = useState(0);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    onTabChange?.(activeTab);
  }, [activeTab, onTabChange]);

  // Auto-open assignment if ?assignmentId=... is present in URL (from LINE Flex Card click)
  React.useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const paramAsgId = params.get('assignmentId') || params.get('id');
      if (paramAsgId && assignments.some((a) => a.id === paramAsgId)) {
        const existingSub = submissions.find(
          (s) => s.assignmentId === paramAsgId && s.studentId === currentStudent?.id
        );
        if (!existingSub || existingSub.status === 'pending') {
          setUploadingAsgId(paramAsgId);
        }
      }
    }
  }, [assignments.length, currentStudent?.id]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mascotName = 'คุณหมูทวง';
  const mascotAvatar = mascotImageUrl?.trim() || '/khunmoo-mascot.png';

  // Filter assignments for student's classroom (safe when currentStudent is undefined)
  const displayAssignments = assignments.filter(
    (a) => !a.classroom || !currentStudent?.classroom || a.classroom === currentStudent.classroom
  );

  const handleOpenUploadArea = (asgId: string, existingSub?: Submission) => {
    sound.playTick();
    setUploadingAsgId(asgId);
    if (existingSub?.fileUrls && existingSub.fileUrls.length > 0) {
      setStagedFiles(
        existingSub.fileUrls.map((u, idx) => ({
          url: u,
          name: existingSub.fileNames?.[idx] || `ไฟล์ที่ ${idx + 1}`
        }))
      );
    } else if (existingSub?.fileUrl) {
      setStagedFiles([{ url: existingSub.fileUrl, name: 'ไฟล์ที่ 1' }]);
    } else {
      setStagedFiles([]);
    }
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setIsProcessingFiles(true);
    try {
      const processed: { url: string; name: string }[] = [];
      for (const file of files) {
        const driveUrl = await storageService.uploadFileToGoogleDrive(file, googleDriveScriptUrl);
        if (driveUrl) {
          processed.push({ url: driveUrl, name: file.name });
          continue;
        }
        const phpUrl = await storageService.uploadFileToPhp(file, phpApiBaseUrl);
        if (phpUrl) {
          processed.push({ url: phpUrl, name: file.name });
        } else {
          const compressedUrl = await compressImageFile(file);
          processed.push({ url: compressedUrl, name: file.name });
        }
      }
      setStagedFiles((prev) => [...prev, ...processed]);
      sound.playCoin();
    } catch (err) {
      console.error('File processing error:', err);
      alertService.showWarning('ไม่สามารถอ่านไฟล์บางรายการได้', 'กรุณาลองเลือกไฟล์รูปภาพอีกครั้งครับ');
    } finally {
      setIsProcessingFiles(false);
      if (e.target) e.target.value = '';
    }
  };

  const handleRemoveStagedFile = (idx: number) => {
    sound.playTick();
    setStagedFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleConfirmMultiUpload = (asgId: string) => {
    if (stagedFiles.length === 0) {
      alertService.showWarning('ยังไม่ได้เลือกไฟล์', 'กรุณาเลือกรูปภาพหรือไฟล์อย่างน้อย 1 ไฟล์ก่อนกดส่งครับ');
      return;
    }
    sound.playCoin();
    const urls = stagedFiles.map((f) => f.url);
    const names = stagedFiles.map((f) => f.name);
    onUploadHomework(asgId, currentStudent.id, urls, names);
    setUploadingAsgId(null);
    setStagedFiles([]);
    alertService.showSuccess(
      `ส่งการบ้านสำเร็จ (${urls.length} ไฟล์)! 🎉`,
      'ได้รับ +15 EXP และไข่สุ่มสัตว์เลี้ยง 1 ฟองเรียบร้อยแล้ว!'
    );
  };

  if (!currentStudent) return null;

  return (
    <div
      className={`w-full mx-auto min-h-[100dvh] lg:min-h-0 bg-slate-100 pb-20 lg:pb-6 flex flex-col shadow-2xl sm:rounded-3xl sm:border sm:border-slate-300 sm:my-3 overflow-hidden transition-all ${
        activeTab === 'present' ? 'max-w-xl lg:max-w-7xl' : 'max-w-xl'
      }`}
    >
      
      {/* LINE LIFF Header Bar */}
      <div className="bg-[#24303c] text-white px-4 py-3 flex items-center justify-between shadow">
        <div className="flex items-center gap-2.5">
          {lineProfile?.pictureUrl ? (
            <img
              src={lineProfile.pictureUrl}
              alt="LINE"
              className="w-9 h-9 rounded-full border-2 border-emerald-400 object-cover"
            />
          ) : (
            <img
              src={mascotAvatar}
              alt={mascotName}
              className="w-9 h-9 rounded-full border-2 border-amber-400 object-cover bg-white"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = '/khunmoo-mascot.png';
              }}
            />
          )}
          <div>
            <div className="font-bold text-xs flex items-center gap-1">
              <span>{mascotName} LIFF</span>
              {lineProfile?.displayName && (
                <span className="text-[10px] text-emerald-400 font-normal">
                  ({lineProfile.displayName})
                </span>
              )}
            </div>
            <div className="text-[10px] text-slate-300">
              ห้อง {currentStudent.classroom} • เลขที่ {currentStudent.studentNumber}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onRebind && (
            <button
              onClick={onRebind}
              className="text-[10px] bg-white/10 hover:bg-white/20 text-slate-200 px-2.5 py-1 rounded-lg flex items-center gap-1 transition-all cursor-pointer"
              title="เปลี่ยนห้องหรือเลือกชื่อใหม่"
            >
              <RefreshCw className="w-3 h-3 text-amber-300" />
              <span>สลับห้อง/ชื่อ</span>
            </button>
          )}
          <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-full font-bold border border-emerald-500/30">
            ห้อง {currentStudent.classroom}
          </span>
        </div>
      </div>

      {/* Student Profile & Gamification Card */}
      <div
        className={`bg-gradient-to-br from-rose-500 via-pink-600 to-amber-500 text-white shadow-md ${
          activeTab === 'present'
            ? 'p-5 lg:px-5 lg:py-3 lg:flex lg:items-center lg:justify-between lg:gap-6'
            : 'p-5'
        }`}
      >
        <div className="flex items-center justify-between lg:gap-4">
          <div className="flex items-center gap-3">
            <div className="w-14 h-14 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center text-3xl shadow-inner border border-white/30">
              {currentStudent.avatar}
            </div>
            <div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="font-black text-base">{currentStudent.name}</h3>
                <span className="text-xs bg-white/25 px-1.5 py-0.2 rounded font-bold">
                  ({currentStudent.nickname})
                </span>
              </div>
              <div className="text-xs text-pink-100 mt-0.5">
                เลขที่ {currentStudent.studentNumber} • ชั้น {currentStudent.classroom}
              </div>
            </div>
          </div>

          <div className="text-right">
            <span className="text-xs font-bold text-amber-200 bg-black/25 px-2.5 py-0.5 rounded-full">
              Lv. {currentStudent.level}
            </span>
            <div className="flex items-center gap-1 text-xs font-bold text-white mt-1 justify-end">
              <Flame className="w-3.5 h-3.5 fill-amber-300 text-amber-300" />
              <span>{currentStudent.streakDays} วันติด</span>
            </div>
          </div>
        </div>

        {/* EXP Bar & Egg Counter */}
        <div
          className={`${
            activeTab === 'present'
              ? 'mt-4 pt-3 border-t border-white/20 lg:mt-0 lg:pt-0 lg:border-t-0 lg:flex-1 lg:max-w-md'
              : 'mt-4 pt-3 border-t border-white/20'
          } flex items-center justify-between text-xs`}
        >
          <div className="flex-1 mr-4">
            <div className="flex justify-between text-[11px] mb-1 font-bold text-pink-100">
              <span>{currentStudent.exp} EXP สะสม</span>
              <span>อีก {100 - (currentStudent.exp % 100)} EXP ขึ้นเลเวลใหม่</span>
            </div>
            <div className="w-full bg-black/20 h-2 rounded-full overflow-hidden">
              <div
                className="bg-amber-300 h-full rounded-full transition-all duration-500"
                style={{ width: `${currentStudent.exp % 100}%` }}
              />
            </div>
          </div>

          <button
            onClick={() => onOpenHatchModal(currentStudent)}
            className="bg-white text-slate-900 hover:bg-amber-100 font-black text-xs px-3 py-1.5 rounded-xl shadow-md flex items-center gap-1 active:scale-95 transition-all cursor-pointer"
          >
            <span>🥚</span>
            <span>ไข่ {currentStudent.unopenedEggs} ฟอง</span>
          </button>
        </div>
      </div>

      {/* Segmented Navigation Tab */}
      <div className="flex bg-white border-b border-slate-200 text-xs font-bold">
        <button
          onClick={() => setActiveTab('assignments')}
          className={`flex-1 py-3 text-center border-b-2 transition-all flex items-center justify-center gap-1 cursor-pointer ${
            activeTab === 'assignments'
              ? 'border-rose-500 text-rose-600 bg-rose-50/30'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>การบ้าน ({displayAssignments.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('exams')}
          className={`flex-1 py-3 text-center border-b-2 transition-all flex items-center justify-center gap-1 cursor-pointer ${
            activeTab === 'exams'
              ? 'border-indigo-500 text-indigo-600 bg-indigo-50/30'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <FileCheck2 className="w-3.5 h-3.5" />
          <span>
            ข้อสอบ (
            {
              exams.filter(
                (ex) =>
                  ex.active &&
                  (!ex.classroom || ex.classroom === 'ทุกห้อง' || ex.classroom === currentStudent.classroom)
              ).length
            }
            )
          </span>
        </button>
        <button
          onClick={() => setActiveTab('pets')}
          className={`flex-1 py-3 text-center border-b-2 transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            activeTab === 'pets'
              ? 'border-rose-500 text-rose-600 bg-rose-50/30'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>สัตว์เลี้ยง ({currentStudent.pets.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('live')}
          className={`flex-1 py-3 text-center border-b-2 transition-all flex items-center justify-center gap-1.5 ${
            activeTab === 'live'
              ? 'border-purple-600 text-purple-600 bg-purple-50/40'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Radio className={`w-3.5 h-3.5 ${liveConfig.isOpen ? 'text-emerald-500 animate-pulse' : ''}`} />
          <span>จอสด</span>
        </button>
        <button
          onClick={() => setActiveTab('present')}
          className={`flex-1 py-3 text-center border-b-2 transition-all flex items-center justify-center gap-1 cursor-pointer ${
            activeTab === 'present'
              ? 'border-indigo-600 text-indigo-600 bg-indigo-50/40'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Presentation className="w-3.5 h-3.5" />
          <span>สไลด์สด</span>
        </button>
      </div>

      {/* Hidden Multi-File Input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,.pdf,.doc,.docx"
        onChange={handleFilesSelected}
        className="hidden"
      />

      {/* Tab 1: Assignments list */}
      {activeTab === 'assignments' && (
        <div className="p-4 space-y-3.5 flex-1 overflow-y-auto">
          {displayAssignments.length === 0 ? (
            <div className="text-center py-12 bg-white rounded-3xl border border-dashed border-slate-200 p-6 shadow-sm">
              <div className="text-4xl mb-3">🎉</div>
              <h4 className="font-bold text-sm text-slate-800">ยังไม่มีการบ้านในขณะนี้</h4>
              <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
                คุณครูยังไม่ได้มอบหมายงานใหม่ เมื่อมีการบ้านใหม่ ระบบจะแจ้งเตือนผ่าน LINE ทันทีครับ
              </p>
            </div>
          ) : (
            displayAssignments.map((asg) => {
              const sub = submissions.find(
                (s) => s.assignmentId === asg.id && s.studentId === currentStudent.id
              );
              const isReturned = sub?.status === 'returned';
              const isSubmitted = Boolean(sub && sub.status !== 'pending' && !isReturned);
              const isGraded = sub?.status === 'graded';
              const allFiles =
                sub?.fileUrls && sub.fileUrls.length > 0
                  ? sub.fileUrls
                  : sub?.fileUrl
                  ? [sub.fileUrl]
                  : [];
              const isUploadingThis = uploadingAsgId === asg.id;

              return (
                <div
                  key={asg.id}
                  className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 px-2 py-0.5 rounded">
                          {asg.subject}
                        </span>
                        <span className="text-[10px] font-semibold bg-slate-100 text-slate-600 px-2 py-0.5 rounded">
                          ห้อง {asg.classroom}
                        </span>
                      </div>
                      <h4 className="font-bold text-slate-800 text-sm mt-1.5">{asg.title}</h4>
                    </div>
                    {isGraded ? (
                      <span className="text-xs font-black bg-emerald-100 text-emerald-800 px-2.5 py-1 rounded-xl shrink-0 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        {sub.score}/{sub.maxScore}
                      </span>
                    ) : isReturned ? (
                      <span className="text-[11px] font-bold bg-orange-100 text-orange-800 px-2.5 py-0.5 rounded-lg shrink-0 border border-orange-200">
                        🔄 ครูตีกลับให้แก้ไข
                      </span>
                    ) : isSubmitted ? (
                      <span className="text-[11px] font-bold bg-amber-100 text-amber-800 px-2.5 py-0.5 rounded-lg shrink-0">
                        ส่งแล้ว ({allFiles.length} ไฟล์) • รอตรวจ
                      </span>
                    ) : (
                      <span className="text-[11px] font-bold bg-rose-100 text-rose-700 px-2.5 py-0.5 rounded-lg shrink-0 animate-pulse">
                        ยังไม่ส่ง
                      </span>
                    )}
                  </div>

                  {asg.description && (
                    <p className="text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl border border-slate-100 leading-relaxed">
                      {asg.description}
                    </p>
                  )}

                  <div className="text-xs text-slate-500 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-rose-500" />
                      กำหนดส่ง: <strong className="text-rose-600">{asg.dueDate}</strong>
                    </span>
                    <span className="text-[11px] text-emerald-600 font-bold">
                      +{asg.maxScore} คะแนน
                    </span>
                  </div>

                  {/* Teacher comment / return reason */}
                  {isReturned ? (
                    <div className="p-2.5 bg-orange-50 rounded-xl text-xs text-orange-900 border border-orange-200">
                      <strong>🔄 ครูตีกลับให้แก้ไข:</strong> &ldquo;{sub?.returnReason || sub?.teacherComment || 'กรุณาแก้ไขและส่งงานใหม่อีกครั้ง'}&rdquo;
                    </div>
                  ) : sub?.teacherComment ? (
                    <div className="p-2.5 bg-emerald-50 rounded-xl text-xs text-emerald-900 border border-emerald-200">
                      <strong>💬 ข้อเสนอแนะจากครู:</strong> &ldquo;{sub.teacherComment}&rdquo;
                    </div>
                  ) : null}

                  {/* Submitted multiple files gallery preview */}
                  {allFiles.length > 0 && !isUploadingThis && (
                    <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200/80 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-700 flex items-center gap-1.5">
                          <Images className="w-3.5 h-3.5 text-emerald-600" />
                          ไฟล์งานที่ส่งแล้ว ({allFiles.length} ไฟล์)
                        </span>
                        {sub?.annotatedImageUrl && (
                          <span className="text-[10px] bg-emerald-100 text-emerald-700 font-bold px-2 py-0.5 rounded-full">
                            ✏️ มีรอยตรวจปากกาจากคุณครู
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                        {allFiles.map((url, idx) => {
                          const displayUrl = idx === 0 && sub?.annotatedImageUrl ? sub.annotatedImageUrl : url;
                          return (
                            <div
                              key={idx}
                              onClick={() => {
                                setLightboxUrls(allFiles);
                                setLightboxIdx(idx);
                              }}
                              className="relative group aspect-square rounded-xl overflow-hidden border border-slate-300 bg-white cursor-pointer shadow-2xs"
                            >
                              <img
                                src={displayUrl}
                                alt={`ไฟล์ที่ ${idx + 1}`}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                              />
                              <span className="absolute bottom-1 right-1 bg-black/70 text-white text-[9px] font-bold px-1.5 py-0.2 rounded">
                                #{idx + 1}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Multi-File Upload Drawer */}
                  {isUploadingThis && (
                    <div className="bg-emerald-50/70 border-2 border-emerald-300 rounded-2xl p-3.5 space-y-3 animate-fadeIn">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-emerald-900 flex items-center gap-1.5">
                          <Upload className="w-4 h-4 text-emerald-600" />
                          เลือกแนบรูป/ไฟล์ส่งการบ้าน (เลือกได้หลายไฟล์พร้อมกัน)
                        </span>
                        <button
                          onClick={() => {
                            setUploadingAsgId(null);
                            setStagedFiles([]);
                          }}
                          className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Staged files grid */}
                      {stagedFiles.length > 0 ? (
                        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                          {stagedFiles.map((file, idx) => (
                            <div
                              key={idx}
                              className="relative aspect-square rounded-xl overflow-hidden border-2 border-emerald-400 bg-white shadow-sm group"
                            >
                              <img
                                src={file.url}
                                alt={file.name}
                                className="w-full h-full object-cover"
                              />
                              <button
                                type="button"
                                onClick={() => handleRemoveStagedFile(idx)}
                                className="absolute top-1 right-1 w-6 h-6 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-md cursor-pointer"
                                title="ลบไฟล์นี้"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                              <div className="absolute inset-x-0 bottom-0 bg-black/65 text-white text-[9px] px-1.5 py-0.5 truncate">
                                {idx + 1}. {file.name}
                              </div>
                            </div>
                          ))}

                          {/* Add more files tile */}
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="aspect-square rounded-xl border-2 border-dashed border-emerald-400 bg-white/80 hover:bg-white flex flex-col items-center justify-center gap-1 text-emerald-700 font-bold text-[11px] transition-colors cursor-pointer"
                          >
                            <Plus className="w-5 h-5" />
                            <span>เพิ่มไฟล์อีก</span>
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="w-full py-6 border-2 border-dashed border-emerald-400 rounded-2xl bg-white hover:bg-emerald-50/50 flex flex-col items-center justify-center gap-1.5 text-emerald-800 transition-colors cursor-pointer"
                        >
                          <Camera className="w-7 h-7 text-emerald-600" />
                          <span className="font-extrabold text-xs">
                            แตะเพื่อเลือกรูปภาพ / ถ่ายรูป (เลือกได้หลายรูปพร้อมกัน)
                          </span>
                          <span className="text-[10px] text-slate-400">
                            รองรับรูปภาพ JPG, PNG และเอกสาร PDF
                          </span>
                        </button>
                      )}

                      {isProcessingFiles && (
                        <div className="text-center text-xs text-emerald-700 font-bold py-1">
                          ⏳ กำลังประมวลผลไฟล์รูปภาพ...
                        </div>
                      )}

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>เลือกเพิ่ม</span>
                        </button>

                        <button
                          type="button"
                          disabled={stagedFiles.length === 0 || isProcessingFiles}
                          onClick={() => handleConfirmMultiUpload(asg.id)}
                          className="flex-1 py-2.5 bg-[#06C755] hover:bg-[#05B34C] disabled:bg-slate-300 text-white font-extrabold text-xs rounded-xl shadow-md flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer"
                        >
                          <Check className="w-4 h-4" />
                          <span>ยืนยันส่งการบ้าน ({stagedFiles.length} ไฟล์)</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Actions: Send homework / Add more files / Draw */}
                  {!isUploadingThis && (
                    <div className="pt-2 border-t border-slate-100 flex items-center gap-2">
                      {isReturned ? (
                        <button
                          onClick={() => handleOpenUploadArea(asg.id, sub)}
                          className="flex-1 py-2.5 bg-orange-500 hover:bg-orange-600 text-white font-extrabold text-xs rounded-xl shadow-sm flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer"
                        >
                          <RefreshCw className="w-4 h-4" />
                          <span>แก้ไขและส่งงานใหม่</span>
                        </button>
                      ) : !isSubmitted ? (
                        <>
                          <button
                            onClick={() => {
                              handleOpenUploadArea(asg.id, sub);
                              setTimeout(() => fileInputRef.current?.click(), 50);
                            }}
                            className="flex-1 py-2.5 bg-[#06C755] hover:bg-[#05B34C] text-white font-extrabold text-xs rounded-xl shadow-sm flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer"
                          >
                            <Camera className="w-4 h-4" />
                            <span>เลือกรูป / ส่งงาน (ส่งได้หลายไฟล์)</span>
                          </button>

                          {sub && (
                            <button
                              onClick={() => onOpenCanvas(sub, currentStudent, asg)}
                              className="px-3 py-2.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs rounded-xl border border-indigo-200 flex items-center gap-1 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>วาดเขียน</span>
                            </button>
                          )}
                        </>
                      ) : (
                        <div className="w-full flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-emerald-600 flex items-center gap-1">
                            <Check className="w-4 h-4" />
                            ส่งงานเรียบร้อยแล้ว ({allFiles.length} ไฟล์)
                          </span>
                          <button
                            onClick={() => handleOpenUploadArea(asg.id, sub)}
                            className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5 text-emerald-600" />
                            <span>เพิ่ม/แก้ไขไฟล์</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Tab 2: Companion Pets */}
      {activeTab === 'pets' && (
        <div className="p-4 space-y-3 flex-1 overflow-y-auto">
          {currentStudent.pets.length > 0 ? (
            currentStudent.pets.map((pet) => (
              <div
                key={pet.id}
                className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200 flex items-center gap-4"
              >
                <div className="w-16 h-16 rounded-2xl bg-amber-50 flex items-center justify-center text-4xl shadow-inner border border-amber-200">
                  {pet.imageUrl}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="font-bold text-slate-800 text-sm">{pet.name}</h4>
                    <span className="text-[10px] bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full font-bold">
                      ★ {pet.rarity}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">{pet.description}</p>
                  <span className="text-[10px] text-slate-400 mt-1 block">
                    ได้รับเมื่อ {pet.obtainedAt}
                  </span>
                </div>
              </div>
            ))
          ) : (
            <div className="bg-white rounded-2xl p-8 text-center text-slate-400 text-xs">
              ยังไม่มีสัตว์เลี้ยง ส่งการบ้านตรงเวลาเพื่อรับไข่สุ่ม!
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Exams */}
      {activeTab === 'exams' && (
        <StudentExamView
          currentStudent={currentStudent}
          exams={exams}
          onUpdateExamLog={onUpdateExamLog}
          onAwardExamExp={onAwardExamExp}
        />
      )}

      {/* Tab 3: Live Room */}
      {activeTab === 'live' && (
        <div className="flex-1 overflow-y-auto">
          <StudentLiveRoom
            wordCloud={wordCloud}
            poll={poll}
            liveConfig={liveConfig}
            onSubmitWord={onSubmitLiveWord}
            onVotePoll={onVoteLivePoll}
            classroomName={currentStudent.classroom}
          />
        </div>
      )}

      {/* Tab 4: Real-time Interactive Presentation */}
      {activeTab === 'present' && (
        <div className="flex-1 overflow-y-auto">
          <StudentPresentationView
            currentStudent={currentStudent}
            initialRoomCode={initialRoomCode}
          />
        </div>
      )}

      {/* Lightbox for viewing submitted files */}
      {lightboxUrls && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex flex-col items-center justify-center p-4"
          onClick={() => setLightboxUrls(null)}
        >
          <div
            className="max-w-lg w-full bg-white rounded-3xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-3 bg-slate-900 text-white flex items-center justify-between text-xs font-bold">
              <span>
                ไฟล์งานที่ส่ง ({lightboxIdx + 1} / {lightboxUrls.length})
              </span>
              <button
                onClick={() => setLightboxUrls(null)}
                className="p-1 hover:bg-white/20 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-slate-950 flex items-center justify-center max-h-[65vh] overflow-hidden">
              <img
                src={lightboxUrls[lightboxIdx]}
                alt="Preview"
                className="max-h-[65vh] w-auto object-contain"
              />
            </div>
            {lightboxUrls.length > 1 && (
              <div className="p-3 bg-slate-100 flex items-center justify-center gap-2 overflow-x-auto">
                {lightboxUrls.map((u, idx) => (
                  <button
                    key={idx}
                    onClick={() => setLightboxIdx(idx)}
                    className={`w-12 h-12 rounded-lg overflow-hidden border-2 shrink-0 ${
                      lightboxIdx === idx ? 'border-rose-500 scale-105' : 'border-transparent opacity-60'
                    }`}
                  >
                    <img src={u} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  );
};
