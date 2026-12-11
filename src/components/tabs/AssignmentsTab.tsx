import React, { useState, useEffect } from 'react';
import {
  Assignment,
  Student,
  Submission,
  MascotType
} from '../../types';
import {
  Plus,
  BellRing,
  CheckCircle,
  FileSpreadsheet,
  Sparkles,
  Edit2,
  Images,
  X,
  Trash2,
  RotateCcw
} from 'lucide-react';
import { sound } from '../../services/soundService';
import { alertService } from '../../services/alertService';
import { downloadCsv } from '../../services/csvExportService';

interface AssignmentsTabProps {
  assignments: Assignment[];
  students: Student[];
  submissions: Submission[];
  selectedClass: string;
  activeStep: number;
  setActiveStep: (step: number) => void;
  onOpenAiGrading: (submission: Submission, student: Student, assignment: Assignment) => void;
  onOpenCanvas: (submission: Submission, student: Student, assignment: Assignment) => void;
  onOpenLineModal: (assignment: Assignment, targetStudentId?: string) => void;
  onUpdateSubmission: (updated: Submission) => void;
  onDeleteSubmission?: (submissionId: string) => void;
  onCreateAssignment: (newAssignment: Assignment) => void;
  onUpdateAssignment?: (updated: Assignment) => void;
  onDeleteAssignment?: (assignmentId: string) => void;
  onClearAllAssignments?: () => void;
  mascot: MascotType;
}

export const AssignmentsTab: React.FC<AssignmentsTabProps> = ({
  assignments,
  students,
  submissions,
  selectedClass,
  activeStep,
  setActiveStep,
  onOpenAiGrading,
  onOpenCanvas,
  onOpenLineModal,
  onUpdateSubmission,
  onDeleteSubmission,
  onCreateAssignment,
  onUpdateAssignment,
  onDeleteAssignment,
  onClearAllAssignments,
  mascot,
}) => {
  // Filter assignments strictly by selectedClass so deleted/other classrooms don't leak in
  const displayAssignments = assignments.filter(
    (a) => !a.classroom || a.classroom === selectedClass
  );

  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string>(
    displayAssignments[0]?.id || ''
  );
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingAssignmentId, setEditingAssignmentId] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<'all' | 'pending' | 'returned' | 'submitted' | 'graded'>('all');
  const [previewFilesModal, setPreviewFilesModal] = useState<{
    studentName: string;
    urls: string[];
    index: number;
  } | null>(null);

  // Sync selectedAssignmentId and filters when classroom changes
  useEffect(() => {
    if (displayAssignments.length === 0) {
      if (selectedAssignmentId !== '') setSelectedAssignmentId('');
    } else if (!displayAssignments.some((a) => a.id === selectedAssignmentId)) {
      setSelectedAssignmentId(displayAssignments[0].id);
    }
  }, [selectedClass, displayAssignments, selectedAssignmentId]);

  useEffect(() => {
    setFilterStatus('all');
    setPreviewFilesModal(null);
  }, [selectedClass]);

  // New assignment form state
  const [newTitle, setNewTitle] = useState('');
  const [newSubject, setNewSubject] = useState('วิทยาการคำนวณ');
  const [newDueDate, setNewDueDate] = useState('พรุ่งนี้ 17:00');
  const [newMaxScore, setNewMaxScore] = useState(10);
  const [newDescription, setNewDescription] = useState('');
  const [newRubrics, setNewRubrics] = useState('ความถูกต้อง, ความคิดสร้างสรรค์, การส่งตรงเวลา');

  const currentAssignment =
    displayAssignments.find((a) => a.id === selectedAssignmentId) || displayAssignments[0];

  // Filter students by the current assignment's classroom or selectedClass
  const targetClassroom = currentAssignment?.classroom || selectedClass;
  const classroomStudents = students
    .filter((s) => !s.classroom || s.classroom === targetClassroom)
    .sort((a, b) => a.studentNumber - b.studentNumber);

  // Map submissions with student info (match by studentId OR studentNumber/name in same classroom)
  const enrichedSubmissions = classroomStudents.map((std) => {
    const sub = submissions.find((s) => {
      if (s.assignmentId !== currentAssignment?.id) return false;
      if (s.studentId === std.id) return true;
      // Fallback: if student submitted under a duplicate student record with the same number/name
      const subStudent = students.find((st) => st.id === s.studentId);
      if (
        subStudent &&
        subStudent.classroom === std.classroom &&
        (subStudent.studentNumber === std.studentNumber ||
          subStudent.name.trim() === std.name.trim())
      ) {
        return true;
      }
      return false;
    });
    return {
      student: std,
      submission: sub || {
        id: `sub-gen-${std.id}-${currentAssignment?.id || 'default'}`,
        assignmentId: currentAssignment?.id || '',
        studentId: std.id,
        status: 'pending' as const,
        maxScore: currentAssignment?.maxScore || 10,
        peerLikes: 0,
        peerComments: []
      }
    };
  });

  const submittedCount = enrichedSubmissions.filter(
    (s) => s.submission.status !== 'pending' && s.submission.status !== 'returned'
  ).length;
  const returnedCount = enrichedSubmissions.filter((s) => s.submission.status === 'returned').length;
  const pendingCount = enrichedSubmissions.filter((s) => s.submission.status === 'pending').length;
  const gradedCount = enrichedSubmissions.filter((s) => s.submission.status === 'graded').length;

  const filteredList = enrichedSubmissions.filter((item) => {
    if (filterStatus === 'pending') return item.submission.status === 'pending';
    if (filterStatus === 'returned') return item.submission.status === 'returned';
    if (filterStatus === 'submitted') return item.submission.status.startsWith('submitted');
    if (filterStatus === 'graded') return item.submission.status === 'graded';
    return true;
  });

  const handleOpenCreateModal = () => {
    setEditingAssignmentId(null);
    setNewTitle('');
    setNewSubject('วิทยาการคำนวณ');
    setNewDueDate('พรุ่งนี้ 17:00');
    setNewMaxScore(10);
    setNewDescription('');
    setNewRubrics('ความถูกต้อง, ความคิดสร้างสรรค์, การส่งตรงเวลา');
    setShowCreateModal(true);
  };

  const handleOpenEditModal = () => {
    if (!currentAssignment) return;
    setEditingAssignmentId(currentAssignment.id);
    setNewTitle(currentAssignment.title);
    setNewSubject(currentAssignment.subject);
    setNewDueDate(currentAssignment.dueDate);
    setNewMaxScore(currentAssignment.maxScore);
    setNewDescription(currentAssignment.description);
    setNewRubrics(currentAssignment.rubrics.join(', '));
    setShowCreateModal(true);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle) return;

    sound.playCoin();
    const parsedRubrics = newRubrics
      .split(',')
      .map((r) => r.trim())
      .filter(Boolean);

    if (editingAssignmentId && currentAssignment && onUpdateAssignment) {
      onUpdateAssignment({
        ...currentAssignment,
        title: newTitle.trim(),
        subject: newSubject.trim(),
        description: newDescription.trim(),
        dueDate: newDueDate.trim(),
        maxScore: Number(newMaxScore) || 10,
        rubrics: parsedRubrics,
      });
      setEditingAssignmentId(null);
      setShowCreateModal(false);
      setNewTitle('');
      setNewDescription('');
      return;
    }

    const created: Assignment = {
      id: `asg-${Date.now()}`,
      title: newTitle.trim(),
      subject: newSubject.trim(),
      classroom: selectedClass,
      description: newDescription.trim(),
      dueDate: newDueDate.trim(),
      maxScore: Number(newMaxScore) || 10,
      rubrics: parsedRubrics,
      createdAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
      step: 1,
      reminderSentCount: 0
    };

    onCreateAssignment(created);
    setSelectedAssignmentId(created.id);
    setShowCreateModal(false);
    setNewTitle('');
    setNewDescription('');
  };

  const exportGradebookCSV = () => {
    if (!currentAssignment) return;
    sound.playCoin();
    const headers = [
      'ห้อง',
      'เลขที่',
      'ชื่อ-นามสกุล',
      'ชื่อเล่น',
      'สถานะการส่ง',
      'จำนวนไฟล์ที่ส่ง',
      'คะแนนที่ได้',
      'คะแนนเต็ม',
      'ข้อเสนอแนะ'
    ];
    const rows = enrichedSubmissions.map(({ student, submission }) => {
      const filesCount =
        submission.fileUrls?.length || (submission.fileUrl ? 1 : 0);
      return [
        student.classroom || selectedClass,
        student.studentNumber,
        student.name,
        student.nickname,
        submission.status === 'graded'
          ? 'ตรวจแล้ว'
          : submission.status === 'returned'
          ? 'ตีกลับแก้ไข'
          : submission.status === 'pending'
          ? 'ยังไม่ส่ง'
          : 'ส่งแล้ว',
        filesCount,
        submission.score ?? '-',
        submission.maxScore,
        submission.teacherComment || ''
      ];
    });

    downloadCsv(
      `คะแนน_${currentAssignment.title.slice(0, 20)}_${selectedClass}.csv`,
      headers,
      rows
    );
  };

  const exportAllScoresCSV = () => {
    sound.playCoin();
    const sortedAsgs = [...displayAssignments];
    const headers = [
      'ห้อง',
      'เลขที่',
      'ชื่อ-นามสกุล',
      'ชื่อเล่น',
      ...sortedAsgs.map((a) => `${a.title} (${a.maxScore})`),
      'คะแนนรวม',
      'คะแนนเต็มรวม',
      'ร้อยละ (%)',
      'ส่งแล้ว (ชิ้น)',
      'EXP สะสม',
      'เลเวล'
    ];

    const totalMaxScore = sortedAsgs.reduce((acc, a) => acc + (a.maxScore || 0), 0);

    const rows = classroomStudents.map((std) => {
      let earnedSum = 0;
      let submittedTotal = 0;

      const asgScores = sortedAsgs.map((asg) => {
        const sub = submissions.find((s) => {
          if (s.assignmentId !== asg.id) return false;
          if (s.studentId === std.id) return true;
          const subStudent = students.find((st) => st.id === s.studentId);
          return Boolean(
            subStudent &&
              subStudent.classroom === std.classroom &&
              (subStudent.studentNumber === std.studentNumber ||
                subStudent.name.trim() === std.name.trim())
          );
        });
        if (sub && sub.status !== 'pending' && sub.status !== 'returned') {
          submittedTotal++;
        }
        if (sub && typeof sub.score === 'number') {
          earnedSum += sub.score;
          return sub.score;
        }
        if (sub?.status === 'returned') return 'ตีกลับแก้ไข';
        return sub && sub.status !== 'pending' ? 'รอตรวจ' : '-';
      });

      const pct = totalMaxScore > 0 ? ((earnedSum / totalMaxScore) * 100).toFixed(1) : '0.0';

      return [
        std.classroom || selectedClass,
        std.studentNumber,
        std.name,
        std.nickname,
        ...asgScores,
        earnedSum,
        totalMaxScore,
        pct,
        submittedTotal,
        std.exp,
        std.level
      ];
    });

    downloadCsv(`สรุปคะแนนรวม_${selectedClass}.csv`, headers, rows);
  };

  const mascotEmoji = mascot === 'chicken' ? '🐔' : '🐷';

  const handleReturnSubmission = async (submission: Submission, student: Student) => {
    const reason = await alertService.promptReturnReason(
      student.name,
      submission.returnReason || (submission.teacherComment !== 'ส่งงานที่โต๊ะครูเรียบร้อย' ? submission.teacherComment : '')
    );
    if (reason === null) return;
    sound.playWarning();
    onUpdateSubmission({
      ...submission,
      status: 'returned',
      score: undefined,
      returnReason: reason,
      returnedAt: new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }),
      teacherComment: reason,
    });
    alertService.showSuccess('ตีกลับงานเรียบร้อย 🔄', `แจ้งแก้ไขไปยัง ${student.name} แล้ว`);
  };

  const handleDeleteStudentSubmission = async (submission: Submission, student: Student) => {
    const confirmed = await alertService.confirmDelete({
      title: `ลบงานที่ส่งของ ${student.name}?`,
      text: 'ไฟล์งานที่ส่งและคะแนนของงานนี้จะถูกลบออก และสถานะจะกลับเป็น "ยังไม่ส่ง"',
      confirmText: 'ใช่, ลบงานที่ส่ง!',
    });
    if (!confirmed) return;
    sound.playTap();
    if (onDeleteSubmission) {
      onDeleteSubmission(submission.id);
    } else {
      onUpdateSubmission({
        ...submission,
        status: 'pending',
        submittedAt: undefined,
        fileUrl: undefined,
        fileUrls: undefined,
        fileNames: undefined,
        annotatedImageUrl: undefined,
        score: undefined,
        teacherComment: undefined,
        aiFeedback: undefined,
        returnReason: undefined,
        returnedAt: undefined,
      });
    }
    alertService.showSuccess('ลบงานที่ส่งเรียบร้อยแล้ว');
  };

  return (
    <div className="space-y-6">
      
      {/* Top Bar: Assignment Selector + Actions */}
      <div className="bg-white p-3.5 sm:p-5 rounded-3xl shadow-sm border border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 w-full lg:w-auto">
          <label className="text-xs font-bold text-slate-500 uppercase tracking-wider shrink-0">
            เลือกการบ้าน ({selectedClass}):
          </label>
          <select
            value={currentAssignment?.id || ''}
            onChange={(e) => setSelectedAssignmentId(e.target.value)}
            className="font-bold text-xs sm:text-sm bg-slate-100 text-slate-800 border border-slate-200 rounded-2xl px-3 sm:px-4 py-2 outline-none cursor-pointer focus:ring-2 focus:ring-rose-400 w-full sm:w-auto max-w-full truncate"
          >
            {displayAssignments.length === 0 ? (
              <option value="">(ยังไม่มีการบ้านในห้องนี้)</option>
            ) : (
              displayAssignments.map((a) => (
                <option key={a.id} value={a.id}>
                  [{a.classroom}] [{a.subject}] {a.title}
                </option>
              ))
            )}
          </select>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap w-full lg:w-auto">
          <button
            onClick={() => onOpenLineModal(currentAssignment)}
            className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 bg-[#06C755] hover:bg-[#05B34C] text-white rounded-2xl text-[11px] sm:text-xs font-bold shadow-sm active:scale-95 transition-all cursor-pointer"
          >
            <BellRing className="w-3.5 h-3.5" />
            <span>LINE ทวงงาน (เด้งชื่อคนไม่ส่ง)</span>
          </button>

          <button
            onClick={exportGradebookCSV}
            disabled={!currentAssignment}
            className="inline-flex items-center gap-1 px-2.5 sm:px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-emerald-800 rounded-2xl text-[11px] sm:text-xs font-bold border border-emerald-200 transition-colors cursor-pointer"
            title="ส่งออกคะแนนของงานนี้เป็นไฟล์ CSV"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>Export งานนี้ (.csv)</span>
          </button>

          <button
            onClick={exportAllScoresCSV}
            disabled={classroomStudents.length === 0}
            className="inline-flex items-center gap-1 px-2.5 sm:px-3.5 py-2 bg-teal-50 hover:bg-teal-100 disabled:opacity-50 text-teal-800 rounded-2xl text-[11px] sm:text-xs font-bold border border-teal-200 transition-colors cursor-pointer"
            title="ส่งออกสรุปคะแนนทุกงานและรายชื่อนักเรียนในห้องนี้เป็นไฟล์ CSV"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-teal-600" />
            <span>Export รวมคะแนน (.csv)</span>
          </button>

          <button
            onClick={handleOpenCreateModal}
            className="inline-flex items-center gap-1 px-3 sm:px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl text-[11px] sm:text-xs font-bold shadow-md active:scale-95 transition-all cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-amber-400" />
            <span>มอบหมายงานใหม่</span>
          </button>

          {currentAssignment && onUpdateAssignment && (
            <button
              onClick={handleOpenEditModal}
              className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-2xl text-[11px] sm:text-xs font-bold border border-indigo-200 transition-colors cursor-pointer"
              title="แก้ไขรายละเอียดการบ้านหัวข้อนี้"
            >
              <Edit2 className="w-3.5 h-3.5 text-indigo-600" />
              <span>แก้ไขงาน</span>
            </button>
          )}

          {currentAssignment && onDeleteAssignment && (
            <button
              onClick={async () => {
                const ok = await alertService.confirmDelete({
                  title: `ลบการบ้าน "${currentAssignment.title}"?`,
                  text: 'ข้อมูลการส่งงานและคะแนนของหัวข้อนี้จะถูกลบออกทั้งหมด',
                  confirmText: 'ใช่, ลบการบ้านนี้'
                });
                if (ok) {
                  sound.playWarning();
                  onDeleteAssignment(currentAssignment.id);
                }
              }}
              className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-2xl text-[11px] sm:text-xs font-bold border border-rose-200 transition-colors cursor-pointer"
              title="ลบการบ้านหัวข้อนี้"
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-600" />
              <span>ลบงานนี้</span>
            </button>
          )}
        </div>
      </div>

      {/* Empty State Card if no assignments */}
      {displayAssignments.length === 0 && (
        <div className="bg-white rounded-3xl p-12 text-center border-2 border-dashed border-slate-200 shadow-sm">
          <div className="w-16 h-16 rounded-2xl bg-rose-50 text-rose-500 flex items-center justify-center text-3xl mx-auto mb-4">
            📝
          </div>
          <h3 className="text-lg font-black text-slate-800">ยังไม่มีการบ้านในระบบ</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1 mb-6">
            เริ่มต้นมอบหมายงานแรกให้นักเรียนห้อง {selectedClass} เพื่อใช้งานระบบทวงงานผ่าน LINE และการตรวจงานอัตโนมัติ
          </p>
          <button
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl text-xs font-bold shadow-md transition-all active:scale-95 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-amber-400" />
            <span>+ สร้างการบ้านชิ้นแรก</span>
          </button>
        </div>
      )}

      {/* Assignment Overview Card */}
      {currentAssignment && (
        <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200/80 relative overflow-hidden">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-2 mb-1 flex-wrap">
                <span className="text-xs font-bold bg-rose-100 text-rose-700 px-2.5 py-0.5 rounded-full">
                  {currentAssignment.subject}
                </span>
                <span className="text-xs font-bold bg-indigo-50 text-indigo-700 px-2.5 py-0.5 rounded-full border border-indigo-200">
                  ห้อง {currentAssignment.classroom}
                </span>
                <span className="text-xs text-slate-500 font-medium">
                  กำหนดส่ง: <strong className="text-rose-600">{currentAssignment.dueDate}</strong>
                </span>
                <span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">
                  เต็ม {currentAssignment.maxScore} คะแนน
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-800 m-0">
                {currentAssignment.title}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                {currentAssignment.description}
              </p>
            </div>

            {/* Progress Metrics */}
            <div className="flex items-center gap-3 bg-slate-50 p-3 rounded-2xl border border-slate-200 shrink-0">
              <div className="text-center px-3 border-r border-slate-200">
                <div className="text-lg font-black text-emerald-600">{submittedCount}</div>
                <div className="text-[11px] text-slate-500">ส่งแล้ว</div>
              </div>
              <div className="text-center px-3 border-r border-slate-200">
                <div className="text-lg font-black text-rose-600">{pendingCount}</div>
                <div className="text-[11px] text-slate-500">ยังไม่ส่ง</div>
              </div>
              <div className="text-center px-3">
                <div className="text-lg font-black text-indigo-600">{gradedCount}</div>
                <div className="text-[11px] text-slate-500">ตรวจแล้ว</div>
              </div>
            </div>
          </div>

          {/* Rubrics Pills */}
          <div className="pt-4 flex items-center justify-between flex-wrap gap-2 text-xs">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-bold text-slate-700">เกณฑ์ Rubrics:</span>
              {currentAssignment.rubrics.map((rb, i) => (
                <span
                  key={i}
                  className="bg-emerald-50 text-emerald-700 border border-emerald-200/80 px-2.5 py-0.5 rounded-xl font-medium"
                >
                  ✓ {rb}
                </span>
              ))}
            </div>

            <div className="text-[11px] text-slate-500 flex items-center gap-1">
              <span>{mascotEmoji} รองรับการแนบส่งงานทีละหลายไฟล์</span>
            </div>
          </div>
        </div>
      )}

      {/* Submissions Filter & Table */}
      <div className="bg-white rounded-3xl shadow-sm border border-slate-200/80 overflow-hidden">
        
        {/* Filter Tab bar */}
        <div className="p-3 sm:p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50">
          <div className="flex items-center gap-1 bg-slate-200/60 p-1 rounded-2xl text-xs overflow-x-auto max-w-full no-scrollbar">
            <button
              onClick={() => setFilterStatus('all')}
              className={`px-2.5 sm:px-3 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap cursor-pointer ${
                filterStatus === 'all' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ทั้งหมด ({enrichedSubmissions.length})
            </button>
            <button
              onClick={() => setFilterStatus('pending')}
              className={`px-2.5 sm:px-3 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap cursor-pointer ${
                filterStatus === 'pending'
                  ? 'bg-rose-500 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ยังไม่ส่ง ({pendingCount})
            </button>
            <button
              onClick={() => setFilterStatus('returned')}
              className={`px-2.5 sm:px-3 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap cursor-pointer ${
                filterStatus === 'returned'
                  ? 'bg-orange-500 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ตีกลับแก้ไข ({returnedCount})
            </button>
            <button
              onClick={() => setFilterStatus('submitted')}
              className={`px-2.5 sm:px-3 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap cursor-pointer ${
                filterStatus === 'submitted'
                  ? 'bg-amber-500 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              รอตรวจ ({submittedCount - gradedCount})
            </button>
            <button
              onClick={() => setFilterStatus('graded')}
              className={`px-2.5 sm:px-3 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap cursor-pointer ${
                filterStatus === 'graded'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ตรวจแล้ว ({gradedCount})
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500 hidden sm:inline">เลือกดูขั้นตอน:</span>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5, 6].map((st) => (
                <button
                  key={st}
                  onClick={() => setActiveStep(st)}
                  className={`w-6 h-6 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    activeStep === st ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Student Submissions List */}
        <div className="divide-y divide-slate-100">
          {filteredList.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-xs">
              ไม่พบรายชื่อนักเรียนในหมวดหมู่นี้ (สามารถเพิ่มรายชื่อนักเรียนได้ที่ปุ่ม &ldquo;จัดการห้อง&rdquo; ด้านบน)
            </div>
          ) : (
            filteredList.map(({ student, submission }) => {
              const isPending = submission.status === 'pending';
              const isReturned = submission.status === 'returned';
              const isGraded = submission.status === 'graded';
              const allFiles =
                submission.fileUrls && submission.fileUrls.length > 0
                  ? submission.fileUrls
                  : submission.fileUrl
                  ? [submission.fileUrl]
                  : [];

              return (
                <div
                  key={student.id}
                  className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/80 transition-colors"
                >
                  {/* Student Info */}
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-pink-100 to-amber-100 flex items-center justify-center text-2xl border border-slate-200 shadow-sm shrink-0">
                      {student.avatar}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md">
                          เลขที่ {student.studentNumber}
                        </span>
                        <h4 className="font-bold text-slate-800 text-sm">{student.name}</h4>
                        <span className="text-xs text-slate-500">({student.nickname})</span>
                      </div>

                      <div className="flex items-center gap-2 mt-1 text-xs text-slate-500 flex-wrap">
                        <span>EXP: <strong className="text-indigo-600">{student.exp}</strong></span>
                        <span>•</span>
                        <span>Streak: 🔥 {student.streakDays} วัน</span>
                        {submission.submittedAt && (
                          <>
                            <span>•</span>
                            <span className="text-emerald-700 font-medium">
                              ส่งเมื่อ {submission.submittedAt} ({allFiles.length} ไฟล์)
                            </span>
                          </>
                        )}
                      </div>

                      {/* Multi-file thumbnails for Teacher */}
                      {allFiles.length > 0 && (
                        <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                          {allFiles.map((url, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() =>
                                setPreviewFilesModal({
                                  studentName: `${student.name} (${student.nickname})`,
                                  urls: allFiles,
                                  index: idx
                                })
                              }
                              className="relative w-10 h-10 rounded-lg overflow-hidden border border-slate-300 hover:border-rose-500 transition-all group cursor-pointer"
                              title={`คลิกดูไฟล์ที่ ${idx + 1}`}
                            >
                              <img
                                src={idx === 0 && submission.annotatedImageUrl ? submission.annotatedImageUrl : url}
                                alt={`ไฟล์ ${idx + 1}`}
                                className="w-full h-full object-cover"
                              />
                              <span className="absolute bottom-0 right-0 bg-black/70 text-white text-[8px] px-1">
                                #{idx + 1}
                              </span>
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewFilesModal({
                                studentName: `${student.name} (${student.nickname})`,
                                urls: allFiles,
                                index: 0
                              })
                            }
                            className="text-[11px] text-indigo-600 hover:underline font-bold flex items-center gap-1 ml-1 cursor-pointer"
                          >
                            <Images className="w-3.5 h-3.5" />
                            <span>ดูทั้ง {allFiles.length} ไฟล์</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Status Badge & Feedback snippet */}
                  <div className="flex flex-col md:items-center gap-1 text-xs">
                    {isPending ? (
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-rose-100 text-rose-700 font-bold border border-rose-200 w-fit">
                        <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse"></span>
                        ยังไม่ส่งการบ้าน
                      </span>
                    ) : isReturned ? (
                      <div className="text-left md:text-center">
                        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-orange-100 text-orange-800 font-bold border border-orange-200 w-fit">
                          <RotateCcw className="w-3.5 h-3.5 text-orange-600" />
                          ตีกลับให้แก้ไข{submission.returnedAt ? ` (${submission.returnedAt} น.)` : ''}
                        </span>
                        {(submission.returnReason || submission.teacherComment) && (
                          <p className="text-[11px] text-orange-700 mt-1 max-w-xs line-clamp-1 italic">
                            &ldquo;{submission.returnReason || submission.teacherComment}&rdquo;
                          </p>
                        )}
                      </div>
                    ) : isGraded ? (
                      <div className="text-left md:text-center">
                        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold border border-emerald-200">
                          <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                          ตรวจแล้ว ({submission.score} / {submission.maxScore} คะแนน)
                        </span>
                        {submission.teacherComment && (
                          <p className="text-[11px] text-slate-500 mt-1 max-w-xs line-clamp-1 italic">
                            &ldquo;{submission.teacherComment}&rdquo;
                          </p>
                        )}
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-100 text-amber-800 font-bold border border-amber-200 w-fit">
                        {allFiles.length > 0 ? `ส่งแล้ว (${allFiles.length} ไฟล์) • รอตรวจ` : 'ส่งที่โต๊ะครูแล้ว • รอตรวจ'}
                      </span>
                    )}
                  </div>

                  {/* Actions per student */}
                  <div className="flex items-center gap-2 flex-wrap">
                    {/* Desk submission quick checkbox */}
                    <label
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition-all select-none ${
                        !isPending
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-emerald-50/50 hover:border-emerald-200'
                      }`}
                      title="ติ๊กเพื่อเช็คชื่อว่านักเรียนส่งงานที่โต๊ะครูแล้ว"
                    >
                      <input
                        type="checkbox"
                        checked={!isPending}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          sound.playTap();
                          if (checked) {
                            onUpdateSubmission({
                              ...submission,
                              status: submission.score !== undefined ? 'graded' : 'submitted_ontime',
                              returnReason: undefined,
                              returnedAt: undefined,
                              submittedAt:
                                submission.submittedAt ||
                                `${new Date().toLocaleTimeString('th-TH', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })} น. (ส่งที่โต๊ะครู)`,
                              teacherComment:
                                submission.teacherComment || 'ส่งงานที่โต๊ะครูเรียบร้อย',
                            });
                          } else {
                            onUpdateSubmission({
                              ...submission,
                              status: 'pending',
                              submittedAt: undefined,
                              score: undefined,
                              returnReason: undefined,
                              returnedAt: undefined,
                              teacherComment:
                                submission.teacherComment === 'ส่งงานที่โต๊ะครูเรียบร้อย'
                                  ? undefined
                                  : submission.teacherComment,
                            });
                          }
                        }}
                        className="w-3.5 h-3.5 accent-emerald-600 rounded cursor-pointer"
                      />
                      <span>ส่งที่โต๊ะครู</span>
                    </label>
                    {isPending ? (
                      <button
                        onClick={() => onOpenLineModal(currentAssignment, student.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-xl text-xs font-bold border border-rose-200 transition-colors cursor-pointer"
                      >
                        <BellRing className="w-3.5 h-3.5" />
                        ทวงรายคน (LINE)
                      </button>
                    ) : (
                      <>
                        {/* Canvas Tool */}
                        <button
                          onClick={() => onOpenCanvas(submission, student, currentAssignment)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-xl text-xs font-bold border border-indigo-200 transition-colors cursor-pointer"
                          title="เปิดกระดานเขียน/วาดตรวจบนใบงาน"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          เขียนบนรูป
                        </button>

                        {/* AI Grading Assistant */}
                        <button
                          onClick={() => onOpenAiGrading(submission, student, currentAssignment)}
                          className="inline-flex items-center gap-1 px-3.5 py-1.5 bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-600 hover:to-amber-600 text-white rounded-xl text-xs font-bold shadow-sm active:scale-95 transition-all cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-amber-200" />
                          AI ช่วยตรวจ
                        </button>

                        {/* Return for Revision */}
                        <button
                          type="button"
                          onClick={() => handleReturnSubmission(submission, student)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-orange-50 hover:bg-orange-100 text-orange-700 rounded-xl text-xs font-bold border border-orange-200 transition-colors cursor-pointer"
                          title="ตีกลับงานให้นักเรียนแก้ไขแล้วส่งใหม่"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>ตีกลับ</span>
                        </button>

                        {/* Delete Submission */}
                        <button
                          type="button"
                          onClick={() => handleDeleteStudentSubmission(submission, student)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl text-xs font-bold border border-rose-200 transition-colors cursor-pointer"
                          title="ลบงานที่ส่งและคะแนนของนักเรียนคนนี้"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>ลบ</span>
                        </button>
                      </>
                    )}

                    {/* Fast Grade inline input if already submitted */}
                    {!isPending && (
                      <div className="flex items-center gap-1 bg-slate-100 px-2 py-1 rounded-xl border border-slate-200">
                        <input
                          type="number"
                          min="0"
                          max={currentAssignment.maxScore}
                          value={submission.score ?? ''}
                          placeholder="คะแนน"
                          onChange={(e) => {
                            const val = e.target.value === '' ? undefined : Number(e.target.value);
                            onUpdateSubmission({
                              ...submission,
                              score: val,
                              status: val !== undefined ? 'graded' : 'submitted_ontime',
                              returnReason: val !== undefined ? undefined : submission.returnReason,
                              returnedAt: val !== undefined ? undefined : submission.returnedAt,
                            });
                          }}
                          className="w-12 text-center text-xs font-bold bg-transparent outline-none"
                        />
                        <span className="text-[11px] text-slate-400">/{currentAssignment.maxScore}</span>
                      </div>
                    )}
                  </div>

                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Create / Edit Assignment Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-3xl shadow-2xl max-w-lg w-full p-6 border border-slate-200">
            <h3 className="text-lg font-black text-slate-900 mb-1">
              {editingAssignmentId
                ? `✏️ แก้ไขการบ้าน (${currentAssignment?.classroom || selectedClass})`
                : `📝 สร้างงานใหม่สำหรับห้อง ${selectedClass}`}
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              {editingAssignmentId
                ? 'ปรับปรุงหัวข้อ กำหนดส่ง คะแนนเต็ม หรือเกณฑ์การตรวจของงานนี้'
                : `กำหนดหัวข้อ เกณฑ์ และส่งการ์ดคุณหมูทวงเข้า LINE ของนักเรียนห้อง ${selectedClass}`}
            </p>

            <form onSubmit={handleCreateSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">หัวข้องาน / ใบงาน:</label>
                <input
                  type="text"
                  required
                  placeholder="เช่น ใบงานที่ 4: การทำงานแบบมีเงื่อนไข"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-rose-400 font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">วิชา:</label>
                  <input
                    type="text"
                    value={newSubject}
                    onChange={(e) => setNewSubject(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl outline-none"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">คะแนนเต็ม:</label>
                  <input
                    type="number"
                    value={newMaxScore}
                    onChange={(e) => setNewMaxScore(Number(e.target.value))}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl outline-none font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">วันและเวลาที่กำหนดส่ง:</label>
                <input
                  type="text"
                  value={newDueDate}
                  onChange={(e) => setNewDueDate(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl outline-none text-rose-600 font-bold"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">เกณฑ์ Rubrics (คั่นด้วยจุลภาค):</label>
                <input
                  type="text"
                  value={newRubrics}
                  onChange={(e) => setNewRubrics(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl outline-none"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">คำอธิบายรายละเอียดงาน:</label>
                <textarea
                  rows={3}
                  placeholder="เขียนคำชี้แจงเพิ่มเติมให้นักเรียน..."
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl outline-none"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateModal(false);
                    setEditingAssignmentId(null);
                  }}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-xl font-bold cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-600 hover:to-amber-600 text-white rounded-xl font-bold shadow-md active:scale-95 transition-all cursor-pointer"
                >
                  {editingAssignmentId ? 'บันทึกการแก้ไข' : 'ยืนยันมอบหมายงาน'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Multi-file Lightbox Modal for Teacher */}
      {previewFilesModal && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          onClick={() => setPreviewFilesModal(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-2xl w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 bg-slate-900 text-white flex items-center justify-between text-xs font-bold">
              <span>
                📁 ผลงานของ {previewFilesModal.studentName} (ไฟล์ที่ {previewFilesModal.index + 1} จาก {previewFilesModal.urls.length})
              </span>
              <button
                onClick={() => setPreviewFilesModal(null)}
                className="p-1 hover:bg-white/20 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-slate-950 flex items-center justify-center max-h-[65vh] overflow-hidden">
              <img
                src={previewFilesModal.urls[previewFilesModal.index]}
                alt="Student work"
                className="max-h-[65vh] w-auto object-contain"
              />
            </div>
            {previewFilesModal.urls.length > 1 && (
              <div className="p-3 bg-slate-100 flex items-center justify-center gap-2 overflow-x-auto">
                {previewFilesModal.urls.map((u, idx) => (
                  <button
                    key={idx}
                    onClick={() => setPreviewFilesModal({ ...previewFilesModal, index: idx })}
                    className={`w-14 h-14 rounded-xl overflow-hidden border-2 shrink-0 cursor-pointer ${
                      previewFilesModal.index === idx ? 'border-rose-500 scale-105 shadow' : 'border-transparent opacity-60'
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
