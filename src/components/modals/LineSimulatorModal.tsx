import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Send,
  Smartphone,
  CheckCheck,
  Share2,
  Users,
  CheckCircle2,
  Copy,
  Check,
  Image as ImageIcon,
  Sparkles
} from 'lucide-react';
import { liffService } from '../../services/liffService';
import { Assignment, Student, Submission, MascotType, LineSettings } from '../../types';
import { lineService, resolveMascotImageUrl } from '../../services/lineService';
import { sound } from '../../services/soundService';
import { alertService } from '../../services/alertService';
import Swal from 'sweetalert2';

interface LineSimulatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  assignment?: Assignment | null;
  assignments?: Assignment[];
  students: Student[];
  submissions?: Submission[];
  mascot: MascotType;
  settings?: LineSettings;
  onOpenSettings?: () => void;
  onTestStudentSubmit?: (assignment: Assignment) => void;
  initialStudentId?: string;
  selectedClass?: string;
  lineGroupId?: string;
  onSaveLineGroupId?: (className: string, groupId: string) => void;
}

export const LineSimulatorModal: React.FC<LineSimulatorModalProps> = ({
  isOpen,
  onClose,
  assignment,
  assignments = [],
  students,
  submissions = [],
  mascot,
  settings,
  onOpenSettings,
  onTestStudentSubmit,
  initialStudentId,
  selectedClass,
  lineGroupId,
  onSaveLineGroupId,
}) => {
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string>(
    assignment?.id ||
      (selectedClass
        ? assignments.find((a) => !a.classroom || a.classroom === selectedClass)?.id
        : assignments[0]?.id) ||
      ''
  );
  const [targetType, setTargetType] = useState<'all' | 'pending' | 'single'>(
    initialStudentId ? 'single' : 'pending'
  );
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    initialStudentId || students[0]?.id || ''
  );
  const [showPendingInCard, setShowPendingInCard] = useState<boolean>(true);
  const [mentionAll, setMentionAll] = useState<boolean>(true);
  const [customGroupId, setCustomGroupId] = useState<string>(lineGroupId || '');
  const [savedGroupNotice, setSavedGroupNotice] = useState<boolean>(false);

  useEffect(() => {
    setCustomGroupId(lineGroupId || '');
  }, [lineGroupId, selectedClass]);
  const [pushStatus, setPushStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [mobileTab, setMobileTab] = useState<'control' | 'preview'>('control');
  const [copiedText, setCopiedText] = useState(false);

  // Update selected assignment or student if parent prop / classroom changes
  useEffect(() => {
    if (assignment?.id) {
      setSelectedAssignmentId(assignment.id);
    } else if (assignments.length === 0) {
      setSelectedAssignmentId('');
    } else if (!assignments.some((a) => a.id === selectedAssignmentId)) {
      setSelectedAssignmentId(assignments[0].id);
    }
  }, [assignment?.id, assignments, selectedClass, selectedAssignmentId]);

  useEffect(() => {
    if (initialStudentId) {
      setSelectedStudentId(initialStudentId);
      setTargetType('single');
    }
  }, [initialStudentId]);

  // Active assignment
  const activeAssignment: Assignment = useMemo(() => {
    const classFallback = selectedClass
      ? assignments.find((a) => !a.classroom || a.classroom === selectedClass)
      : assignments[0];
    return (
      assignments.find((a) => a.id === selectedAssignmentId) ||
      assignment ||
      classFallback || {
        id: 'asg-default',
        title: 'การบ้านแบบฝึกหัดประจำสัปดาห์',
        subject: 'ทั่วไป',
        classroom: selectedClass || 'ห้องเรียน',
        description: 'โปรดส่งงานการบ้านผ่านระบบคุณหมูทวงเพื่อสะสม EXP และฟักไข่สัตว์เลี้ยง',
        dueDate: 'วันนี้ 23:59',
        maxScore: 10,
        rubrics: ['ความถูกต้อง', 'ความตรงต่อเวลา'],
        createdAt: new Date().toISOString(),
        step: 1,
        reminderSentCount: 0
      }
    );
  }, [assignments, selectedAssignmentId, assignment, selectedClass]);

  // Students belonging strictly to this classroom / assignment
  const classroomStudents = useMemo(() => {
    const targetClass = selectedClass || activeAssignment.classroom;
    if (targetClass) {
      return students
        .filter((s) => !s.classroom || s.classroom === targetClass)
        .sort((a, b) => a.studentNumber - b.studentNumber);
    }
    return [...students].sort((a, b) => a.studentNumber - b.studentNumber);
  }, [students, activeAssignment.classroom, selectedClass]);

  // Ensure selectedStudentId is valid within classroomStudents
  useEffect(() => {
    if (classroomStudents.length > 0 && !classroomStudents.some((s) => s.id === selectedStudentId)) {
      setSelectedStudentId(classroomStudents[0].id);
    }
  }, [classroomStudents, selectedStudentId]);

  // Helper to check if a student has submitted the activeAssignment
  const hasStudentSubmitted = (std: Student) => {
    return submissions.some((s) => {
      if (s.status === 'pending' || s.status === 'returned') return false;
      const matchesAsg =
        s.assignmentId === activeAssignment.id ||
        (assignments.length <= 1 && s.assignmentId === 'asg-default');
      if (!matchesAsg) return false;
      if (s.studentId === std.id) return true;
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
  };

  // Students who have not submitted this assignment yet
  const pendingStudents = useMemo(() => {
    return classroomStudents
      .filter((std) => !hasStudentSubmitted(std))
      .sort((a, b) => a.studentNumber - b.studentNumber);
  }, [classroomStudents, submissions, activeAssignment.id, students]);

  const submittedStudents = useMemo(() => {
    return classroomStudents
      .filter((std) => hasStudentSubmitted(std))
      .sort((a, b) => a.studentNumber - b.studentNumber);
  }, [classroomStudents, submissions, activeAssignment.id, students]);

  if (!isOpen) return null;

  const mascotEmoji = '🐷';
  const mascotName = 'คุณหมูทวง V.2';
  const mascotImgSrc = settings?.mascotImageUrl?.trim() || '/khunmoo-mascot.png';

  const selectedStudent = students.find((s) => s.id === selectedStudentId);

  const progressPct = Math.min(
    100,
    Math.max(5, Math.round((submittedStudents.length / Math.max(1, classroomStudents.length)) * 100))
  );

  const handleSimulateLiffClick = () => {
    sound.playCoin();
    if (onTestStudentSubmit) {
      onTestStudentSubmit(activeAssignment);
    } else {
      alertService.showSuccess('เปิดหน้าส่งการบ้าน (LIFF)', 'จำลองการเข้าสู่หน้าส่งการบ้านของนักเรียน');
    }
  };

  const handleViewDetail = () => {
    sound.playTick();
    Swal.fire({
      title: `📖 ${activeAssignment.title}`,
      html: `
        <div style="text-align: left; font-size: 13px; line-height: 1.6; color: #334155;">
          <p><b>วิชา:</b> ${activeAssignment.subject}</p>
          <p><b>ห้อง:</b> ${activeAssignment.classroom || 'ทั่วไป'}</p>
          <p><b>กำหนดส่ง:</b> <span style="color: #e11d48; font-weight: bold;">${activeAssignment.dueDate} น.</span></p>
          <p><b>คะแนนเต็ม:</b> <span style="color: #059669; font-weight: bold;">${activeAssignment.maxScore} คะแนน</span> (+15 EXP + 🥚 สุ่มไข่)</p>
          <hr style="margin: 12px 0; border: 0; border-top: 1px solid #e2e8f0;" />
          <p><b>คำอธิบายงาน:</b></p>
          <p style="background: #f8fafc; padding: 10px; border-radius: 10px; border: 1px solid #e2e8f0;">${activeAssignment.description || 'ไม่มีคำอธิบายเพิ่มเติม'}</p>
        </div>
      `,
      confirmButtonText: 'ปิด',
      confirmButtonColor: '#059669',
      customClass: {
        popup: 'rounded-3xl shadow-2xl font-sans'
      }
    });
  };

  const buildShareTextAndUrl = () => {
    const rawLiffId = liffService.extractLiffId(settings?.liffId);
    const hasValidLiff = liffService.isValidLiffId(rawLiffId);
    const submitUrl = hasValidLiff
      ? `https://liff.line.me/${rawLiffId}?role=student&assignmentId=${activeAssignment.id}`
      : `${window.location.origin}/?role=student&assignmentId=${activeAssignment.id}&class=${encodeURIComponent(
          activeAssignment.classroom || ''
        )}`;

    const listStr =
      targetType === 'single' && selectedStudent
        ? `• เลขที่ ${selectedStudent.studentNumber} ${selectedStudent.name}${
            selectedStudent.nickname ? ` (${selectedStudent.nickname})` : ''
          }`
        : pendingStudents.length > 0
        ? pendingStudents
            .map((s) => `• เลขที่ ${s.studentNumber} ${s.name}${s.nickname ? ` (${s.nickname})` : ''}`)
            .join('\n')
        : '🎉 ส่งงานครบทุกคนแล้ว เยี่ยมมาก!';

    const text = [
      `🐷 แจ้งเตือนการบ้านจาก "${mascotName}"`,
      `📚 วิชา: ${activeAssignment.subject} (ห้อง ${activeAssignment.classroom})`,
      `📝 หัวข้อ: ${activeAssignment.title}`,
      `⏰ กำหนดส่ง: ${activeAssignment.dueDate} น.`,
      `🎁 รางวัล: +${activeAssignment.maxScore} คะแนน (+15 EXP & 🥚 สุ่มไข่)`,
      ``,
      targetType === 'single' && selectedStudent
        ? `🚨 แจ้งเตือนส่งงานด่วน:`
        : `🚨 รายชื่อคนยังไม่ส่ง (${pendingStudents.length} คน):`,
      listStr,
      ``,
      `🚀 กดส่งการบ้านที่นี่ (แนบได้หลายไฟล์):`
    ].join('\n');

    return { text, submitUrl };
  };

  const handleCopyAnnouncementText = () => {
    sound.playCoin();
    const { text, submitUrl } = buildShareTextAndUrl();
    navigator.clipboard.writeText(`${text}\n${submitUrl}`);
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 2500);
    alertService.showSuccess(
      'คัดลอกข้อความและรายชื่อแล้ว! 📋',
      'สามารถกดวาง (Paste) ในกลุ่ม LINE ได้ทันทีครบทุกคนครับ'
    );
  };

  const handleSendPush = async () => {
    setLoading(true);
    sound.playTick();

    const token = settings?.channelAccessToken?.trim() || '';
    const isTokenSet = Boolean(token);
    let targetList = classroomStudents;
    if (targetType === 'single' && selectedStudent) targetList = [selectedStudent];
    if (targetType === 'pending') targetList = pendingStudents;
    const targetCount = targetList.length;

    if (!isTokenSet) {
      await new Promise((r) => setTimeout(r, 400));
      sound.playCoin();
      setPushStatus(
        `จำลองการส่งการ์ดแจ้งเตือน (${targetCount} คน) สำเร็จ! (เวลา ${new Date().toLocaleTimeString('th-TH')})`
      );
      setLoading(false);

      const res = await Swal.fire({
        icon: 'warning',
        title: 'ยังไม่ได้ใส่ LINE Channel Access Token ⚙️',
        html: `
          <div style="text-align: left; font-size: 13px; color: #334155; line-height: 1.6;">
            <p>เพื่อให้ปุ่ม <b>"ยิง Push API"</b> ส่งการ์ดเข้าแอป LINE บนมือถือของคุณครูและนักเรียนจริงๆ คุณครูต้องนำ <b>Channel Access Token (Long-lived)</b> จากเว็บ LINE Developers มาวางในเมนูตั้งค่า ⚙️ ก่อนครับ</p>
            <div style="margin-top: 12px; padding: 12px; background: #ecfdf5; border: 1px solid #6ee7b7; border-radius: 14px; color: #065f46;">
              <b>💡 ขั้นตอนเอา Channel Access Token (1 นาที):</b>
              <ol style="margin: 6px 0 0 16px; padding: 0;">
                <li>เข้าเว็บ <a href="https://developers.line.biz/console/" target="_blank" style="text-decoration: underline; font-weight: bold;">LINE Developers Console</a></li>
                <li>เลือก Channel ชนิด <b>Messaging API</b> ของคุณครู</li>
                <li>ไปที่แท็บ <b>Messaging API</b> เลื่อนลงล่างสุด กด <b>Issue</b> ที่หัวข้อ <b>Channel access token (long-lived)</b> แล้วก๊อปปี้มาใส่ในตั้งค่า ⚙️</li>
              </ol>
            </div>
          </div>
        `,
        showCancelButton: true,
        confirmButtonText: '⚙️ ไปใส่ Channel Access Token',
        cancelButtonText: 'ปิด',
        confirmButtonColor: '#059669',
        cancelButtonColor: '#64748b',
        customClass: {
          popup: 'rounded-3xl shadow-2xl font-sans',
          confirmButton: 'rounded-xl font-bold px-4 py-2',
          cancelButton: 'rounded-xl font-bold px-4 py-2'
        }
      });

      if (res.isConfirmed && onOpenSettings) {
        onOpenSettings();
      }
      return;
    }

    // Build real Flex Message payload
    const rawLiffId = liffService.extractLiffId(settings?.liffId);
    const targetStudentName =
      targetType === 'single' && selectedStudent
        ? `เลขที่ ${selectedStudent.studentNumber} ${selectedStudent.name}${
            selectedStudent.nickname ? ` (${selectedStudent.nickname})` : ''
          }`
        : undefined;

    const flexPayload = lineService.createAssignmentFlexBubble(
      activeAssignment,
      targetStudentName,
      showPendingInCard ? pendingStudents : undefined,
      rawLiffId,
      resolveMascotImageUrl(settings?.mascotImageUrl),
      submittedStudents.length,
      classroomStudents.length
    );

    const altText = `🐷 คุณหมูทวงการบ้าน: ${activeAssignment.title} (ค้างส่ง ${pendingStudents.length} คน)`;

    const effectiveGroupId = targetType !== 'single' ? (customGroupId.trim() || lineGroupId) : undefined;
    if (effectiveGroupId && onSaveLineGroupId && effectiveGroupId !== lineGroupId) {
      onSaveLineGroupId(activeAssignment.classroom || selectedClass || '', effectiveGroupId);
    }
    const result = await lineService.sendPushNotification(
      targetList,
      flexPayload,
      token,
      altText,
      effectiveGroupId,
      mentionAll
    );

    setLoading(false);

    if (result.success) {
      sound.playCoin();
      setPushStatus(
        `ยิงการ์ดเข้า LINE OA จริงสำเร็จแล้ว! (${targetCount} คน • เวลา ${result.timestamp})`
      );
      alertService.showSuccess(
        'ยิงการ์ดเข้า LINE สำเร็จแล้ว! 🎉📲',
        `ระบบส่งการ์ดคุณหมูทวงพร้อมรายชื่อคนค้างส่ง (${pendingStudents.length} คน) เข้าแชท LINE OA เรียบร้อยแล้ว ลองเปิดดูในแอป LINE ได้เลยครับ!`
      );
    } else {
      sound.playWarning();
      setPushStatus(`ส่งไม่สำเร็จ: ${result.error}`);
      await Swal.fire({
        icon: 'error',
        title: 'ส่งผ่าน LINE Push API ไม่สำเร็จ',
        html: `
          <div style="text-align: left; font-size: 13px; color: #334155; line-height: 1.6;">
            <p><b>สาเหตุจาก LINE Server:</b> <code style="color: #e11d48;">${result.error}</code></p>
            <p style="margin-top: 8px;">กรุณาตรวจสอบว่า:</p>
            <ul style="margin: 4px 0 0 18px; padding: 0;">
              <li><b>Channel Access Token</b> ในเมนูตั้งค่า ⚙️ ถูกต้องและเป็นของ Channel ชนิด <b>Messaging API</b></li>
              <li>คุณครูหรือนักเรียนได้กด <b>เพิ่มเพื่อน (Add Friend)</b> กับบัญชี LINE OA นั้นแล้ว</li>
            </ul>
          </div>
        `,
        confirmButtonText: '⚙️ ตรวจสอบตั้งค่า',
        showCancelButton: true,
        cancelButtonText: 'ปิด',
        confirmButtonColor: '#0f172a'
      }).then((r) => {
        if (r.isConfirmed && onOpenSettings) onOpenSettings();
      });
    }
  };

  const handleShareToLineGroup = async () => {
    sound.playCoin();
    const rawLiffId = liffService.extractLiffId(settings?.liffId);
    const hasValidLiff = liffService.isValidLiffId(rawLiffId);

    const targetStudentName =
      targetType === 'single' && selectedStudent
        ? `เลขที่ ${selectedStudent.studentNumber} ${selectedStudent.name}${
            selectedStudent.nickname ? ` (${selectedStudent.nickname})` : ''
          }`
        : undefined;

    // If user hasn't configured a real LIFF ID yet, prevent LINE 400 Bad Request and offer instant direct LINE share!
    if (!hasValidLiff) {
      const choice = await Swal.fire({
        icon: 'question',
        title: 'เลือกวิธีส่งเข้ากลุ่ม LINE 🐷💬',
        html: `
          <div style="text-align: left; font-size: 13px; color: #334155; line-height: 1.6;">
            <p>ขณะนี้ยังไม่ได้กรอก <b>LINE LIFF ID</b> ของคุณครูในเมนูตั้งค่า (หากส่ง Flex Card โดยไม่มี LIFF ID จริง ระบบ LINE จะแจ้ง <code>400 Bad Request</code>)</p>
            <div style="margin: 10px 0; padding: 12px; background: #ecfdf5; border: 1px solid #6ee7b7; border-radius: 14px; color: #065f46;">
              <b>✨ ส่งเข้ากลุ่ม LINE ได้ทันทีตอนนี้ (ไม่ต้องตั้งค่า LIFF):</b><br/>
              กดปุ่มสีเขียวด้านล่างเพื่อเปิดหน้าต่างเลือกกลุ่ม LINE ของคุณครู แล้วส่งประกาศการบ้านพร้อม <b>รายชื่อคนค้างส่ง (${pendingStudents.length} คน)</b> และลิงก์กดส่งงานเข้ากลุ่มได้ทันทีครับ!
            </div>
          </div>
        `,
        showCancelButton: true,
        showDenyButton: true,
        confirmButtonText: '🚀 ส่งเข้ากลุ่ม LINE ทันที (ไม่ต้องใช้ LIFF)',
        denyButtonText: '⚙️ ไปใส่รหัส LIFF ID (เพื่อส่ง Flex Card)',
        cancelButtonText: 'ยกเลิก',
        confirmButtonColor: '#06C755',
        denyButtonColor: '#0f172a',
        cancelButtonColor: '#94a3b8',
        customClass: {
          popup: 'rounded-3xl shadow-2xl font-sans',
          confirmButton: 'rounded-xl font-bold px-4 py-2 text-xs',
          denyButton: 'rounded-xl font-bold px-4 py-2 text-xs',
          cancelButton: 'rounded-xl font-bold px-4 py-2 text-xs'
        }
      });

      if (choice.isConfirmed) {
        const { text, submitUrl } = buildShareTextAndUrl();
        liffService.openUniversalLineShare(text, submitUrl);
      } else if (choice.isDenied && onOpenSettings) {
        onOpenSettings();
      }
      return;
    }

    const flexPayload = lineService.createAssignmentFlexBubble(
      activeAssignment,
      targetStudentName,
      showPendingInCard ? pendingStudents : undefined,
      rawLiffId,
      resolveMascotImageUrl(settings?.mascotImageUrl),
      submittedStudents.length,
      classroomStudents.length
    );

    await liffService.init(rawLiffId);

    const res = await liffService.shareFlexMessage(
      `🐷 คุณหมูทวงการบ้าน: ${activeAssignment.title} (ค้างส่ง ${pendingStudents.length} คน)`,
      flexPayload,
      rawLiffId
    );

    if (res.success) {
      alertService.showSuccess(
        'ส่งการ์ดคุณหมูทวงเข้ากลุ่ม LINE สำเร็จ! 🌟',
        `การ์ดการบ้านพร้อมรูปหมูทวงและรายชื่อคนค้างส่ง (${pendingStudents.length} คน) ถูกส่งเข้ากลุ่มเรียบร้อยแล้วครับ`
      );
      return;
    }

    if (res.status === 'need_login') {
      const currentOriginUrl = `${window.location.origin}${window.location.pathname}`;
      const loginChoice = await Swal.fire({
        icon: 'info',
        title: 'ส่งเข้ากลุ่ม LINE ✨',
        html: `
          <div style="text-align: left; font-size: 13px; color: #334155; line-height: 1.6;">
            <p>คุณครูสามารถเลือกส่งได้ 2 รูปแบบครับ:</p>
            <div style="margin: 8px 0; padding: 10px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 12px;">
              <b>1. ส่งเป็นการ์ด Flex Message (ปุ่มสีเขียว):</b> ต้องล็อกอิน LINE และใน LINE Developers ตรงช่อง <b>Endpoint URL</b> ของ LIFF ต้องตั้งเป็น <code>${currentOriginUrl}</code>
            </div>
            <div style="margin: 8px 0; padding: 10px; background: #ecfdf5; border: 1px solid #6ee7b7; border-radius: 12px; color: #065f46;">
              <b>2. ส่งข้อความ + รายชื่อคนไม่ส่ง + ลิงก์ส่งงานทันที (ปุ่มสีฟ้า):</b> ส่งเข้ากลุ่ม LINE ได้เลยโดยไม่ต้องตั้งค่า Endpoint!
            </div>
          </div>
        `,
        showCancelButton: true,
        showDenyButton: true,
        confirmButtonText: '🎴 ล็อกอินส่งการ์ด Flex Card',
        denyButtonText: '🚀 ส่งเข้ากลุ่ม LINE ทันที (ไม่ต้องล็อกอิน LIFF)',
        cancelButtonText: 'ยกเลิก',
        confirmButtonColor: '#06C755',
        denyButtonColor: '#0284c7',
        cancelButtonColor: '#94a3b8',
        customClass: {
          popup: 'rounded-3xl shadow-2xl font-sans',
          confirmButton: 'rounded-xl font-bold px-3 py-2 text-xs',
          denyButton: 'rounded-xl font-bold px-3 py-2 text-xs',
          cancelButton: 'rounded-xl font-bold px-3 py-2 text-xs'
        }
      });

      if (loginChoice.isConfirmed) {
        liffService.login(currentOriginUrl);
      } else if (loginChoice.isDenied) {
        const { text, submitUrl } = buildShareTextAndUrl();
        liffService.openUniversalLineShare(text, submitUrl);
      }
      return;
    }

    if (res.status === 'not_available' || res.status === 'error' || res.status === 'no_liff_id') {
      const { text, submitUrl } = buildShareTextAndUrl();
      const fallbackChoice = await Swal.fire({
        icon: 'warning',
        title: 'ส่งผ่าน LINE Share ทันที 📲',
        html: `
          <div style="text-align: left; font-size: 13px; color: #334155; line-height: 1.6;">
            <p>LIFF ID ที่ตั้งไว้อาจยังไม่ได้เปิดสวิตช์ <b>Share Target Picker</b> หรือ Endpoint URL ใน LINE Developers ยังไม่ตรงกับเว็บปัจจุบัน</p>
            <p style="margin-top: 8px; color: #047857; font-weight: bold;">👉 คุณครูสามารถกดปุ่มด้านล่างเพื่อแชร์รายชื่อคนค้างส่งและลิงก์ส่งงานเข้ากลุ่ม LINE ได้ทันทีครับ!</p>
          </div>
        `,
        showCancelButton: true,
        confirmButtonText: '🚀 แชร์เข้ากลุ่ม LINE ทันที',
        cancelButtonText: 'ปิด',
        confirmButtonColor: '#06C755',
        customClass: {
          popup: 'rounded-3xl shadow-2xl font-sans'
        }
      });
      if (fallbackChoice.isConfirmed) {
        liffService.openUniversalLineShare(text, submitUrl);
      }
      return;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5 bg-slate-900/75 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-3xl shadow-2xl max-w-5xl w-full flex flex-col md:flex-row max-h-[94vh] overflow-hidden border border-slate-200">
        
        {/* Mobile Tab Switcher */}
        <div className="md:hidden flex items-center justify-between bg-slate-100 border-b border-slate-200 p-2 gap-2">
          <div className="flex items-center gap-1 flex-1">
            <button
              onClick={() => setMobileTab('control')}
              className={`flex-1 py-1.5 rounded-xl font-bold text-xs transition-all ${
                mobileTab === 'control'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600'
              }`}
            >
              ⚙️ ตั้งค่า & รายชื่อ ({pendingStudents.length})
            </button>
            <button
              onClick={() => setMobileTab('preview')}
              className={`flex-1 py-1.5 rounded-xl font-bold text-xs transition-all ${
                mobileTab === 'preview'
                  ? 'bg-[#06C755] text-white shadow-sm'
                  : 'text-slate-600'
              }`}
            >
              📱 ดูการ์ดคุณหมูทวง
            </button>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-200 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Left Side: Control & Configuration */}
        <div className={`w-full md:w-1/2 p-4 sm:p-6 flex-col justify-between border-b md:border-b-0 md:border-r border-slate-200 bg-slate-50/50 overflow-y-auto ${mobileTab === 'control' ? 'flex' : 'hidden md:flex'}`}>
          <div className="space-y-3.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#06C755] animate-ping"></span>
                  <span className="text-xs font-bold text-[#06C755] uppercase tracking-wider">
                    LINE Flex Card & Pending Roster
                  </span>
                </div>
                <h3 className="text-lg sm:text-xl font-black text-slate-900">
                  ส่งการ์ดคุณหมูทวงผ่าน LINE 🐷✨
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                  การ์ดโฉมใหม่พร้อมรูปมาสคอตคุณหมูทวง และเด้งรายชื่อคนยังไม่ส่งตามห้องเรียนอัตโนมัติ
                </p>
              </div>
              <img
                src={mascotImgSrc}
                alt="คุณหมูทวง"
                className="w-12 h-12 rounded-2xl object-cover border-2 border-rose-300 shadow-sm shrink-0"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = '/khunmoo-mascot.png';
                }}
              />
            </div>

            {/* Select Assignment */}
            {assignments.length > 0 && (
              <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-2xs">
                <label className="text-xs font-bold text-slate-700 block mb-1.5">
                  📝 เลือกงานที่ต้องการทวง:
                </label>
                <select
                  value={activeAssignment.id}
                  onChange={(e) => setSelectedAssignmentId(e.target.value)}
                  className="w-full text-xs font-bold p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none text-slate-800 focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                >
                  {assignments.map((asg) => (
                    <option key={asg.id} value={asg.id}>
                      [{asg.classroom || 'ทั่วไป'}] {asg.title} ({asg.subject})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Target Select */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700 block">
                🎯 เลือกรูปแบบการทวงใน LINE:
              </label>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <button
                  onClick={() => setTargetType('pending')}
                  className={`p-2.5 rounded-xl font-bold border transition-all text-center flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                    targetType === 'pending'
                      ? 'bg-rose-500 text-white border-rose-600 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <span>ทวงคนค้างส่ง</span>
                  <span className={`text-[10px] font-semibold ${targetType === 'pending' ? 'text-rose-100' : 'text-rose-600'}`}>
                    ({pendingStudents.length} คน)
                  </span>
                </button>
                <button
                  onClick={() => setTargetType('all')}
                  className={`p-2.5 rounded-xl font-bold border transition-all text-center flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                    targetType === 'all'
                      ? 'bg-indigo-600 text-white border-indigo-700 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <span>ประกาศทั้งห้อง</span>
                  <span className={`text-[10px] font-semibold ${targetType === 'all' ? 'text-indigo-100' : 'text-slate-500'}`}>
                    ({classroomStudents.length} คน)
                  </span>
                </button>
                <button
                  onClick={() => setTargetType('single')}
                  className={`p-2.5 rounded-xl font-bold border transition-all text-center flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                    targetType === 'single'
                      ? 'bg-teal-600 text-white border-teal-700 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <span>ทวงรายบุคคล</span>
                  <span className={`text-[10px] font-semibold ${targetType === 'single' ? 'text-teal-100' : 'text-slate-500'}`}>
                    (เจาะจง 1 คน)
                  </span>
                </button>
              </div>

              {targetType === 'single' && (
                <div className="mt-2 bg-white p-2.5 rounded-xl border border-slate-200">
                  <label className="text-xs text-slate-500 block mb-1">เลือกนักเรียนที่จะส่งเตือน:</label>
                  <select
                    value={selectedStudentId}
                    onChange={(e) => setSelectedStudentId(e.target.value)}
                    className="w-full text-xs font-bold p-2 bg-slate-50 border border-slate-200 rounded-xl outline-none cursor-pointer"
                  >
                    {classroomStudents.map((s) => {
                      const isPend = pendingStudents.some((p) => p.id === s.id);
                      return (
                        <option key={s.id} value={s.id}>
                          เลขที่ {s.studentNumber} {s.name} ({s.nickname}) {isPend ? '🔴 [ยังไม่ส่ง]' : '🟢 [ส่งแล้ว]'}
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}
            </div>

            {/* Toggle: Show Pending Students in LINE Card */}
            <div className="flex items-center justify-between p-3 bg-white rounded-2xl border border-slate-200">
              <div className="pr-2">
                <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-rose-500" />
                  เด้งรายชื่อคนยังไม่ส่งในการ์ด LINE
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  ดึงเลขที่และชื่อนักเรียนที่ค้างส่งมาแสดงในการ์ดโดยอัตโนมัติ
                </div>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={showPendingInCard}
                  onChange={(e) => setShowPendingInCard(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-10 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#06C755]"></div>
              </label>
            </div>

            {/* Toggle: @All Mention in Group */}
            <div className="p-3 bg-amber-50/70 rounded-2xl border border-amber-200 space-y-2">
              <div className="flex items-center justify-between">
                <div className="pr-2">
                  <div className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                    <span>📢 แท็กทุกคนในกลุ่ม (@All)</span>
                  </div>
                  <div className="text-[11px] text-amber-800/80 mt-0.5">
                    ส่งข้อความ <code className="bg-white/80 px-1 rounded">@All</code> แจ้งเตือนทุกคนพร้อมการ์ด (ทำงานเมื่อยิง Push API เข้า Group ID)
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={mentionAll}
                    onChange={(e) => setMentionAll(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-10 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-500"></div>
                </label>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={customGroupId}
                  onChange={(e) => setCustomGroupId(e.target.value)}
                  placeholder="LINE Group ID (เช่น Cxxxx... สำหรับยิงเข้ากลุ่ม + @All)"
                  className="flex-1 px-3 py-1.5 bg-white border border-amber-200 rounded-xl text-[11px] font-mono text-slate-700 outline-none focus:ring-2 focus:ring-amber-400"
                />
                {onSaveLineGroupId && (
                  <button
                    type="button"
                    onClick={() => {
                      const targetRoom = activeAssignment.classroom || selectedClass || '';
                      if (!targetRoom) return;
                      sound.playCoin();
                      onSaveLineGroupId(targetRoom, customGroupId.trim());
                      setSavedGroupNotice(true);
                      setTimeout(() => setSavedGroupNotice(false), 2000);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-[11px] shrink-0 transition-all active:scale-95 cursor-pointer"
                  >
                    {savedGroupNotice ? '✓ บันทึกแล้ว' : 'บันทึก'}
                  </button>
                )}
              </div>
            </div>

            {/* Pending Students List Preview Box */}
            <div className="p-3 bg-rose-50/70 border border-rose-200/80 rounded-2xl">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-bold text-rose-700 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse"></span>
                  รายชื่อคนยังไม่ส่งในห้อง {activeAssignment.classroom} ({pendingStudents.length} คน):
                </span>
                <span className="text-[10px] text-emerald-700 font-bold bg-emerald-100 px-2 py-0.5 rounded-full">
                  ส่งแล้ว {submittedStudents.length}/{classroomStudents.length} คน
                </span>
              </div>

              {pendingStudents.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto p-1.5 bg-white/90 rounded-xl border border-rose-100">
                  {pendingStudents.map((std) => (
                    <button
                      key={std.id}
                      type="button"
                      onClick={() => {
                        setTargetType('single');
                        setSelectedStudentId(std.id);
                      }}
                      title="คลิกเพื่อเจาะจงทวงคนนี้"
                      className="inline-flex items-center gap-1 px-2 py-1 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-900 text-[11px] rounded-lg transition-colors font-medium cursor-pointer"
                    >
                      <span className="font-black text-white bg-rose-600 px-1.5 py-0.2 rounded text-[10px]">
                        #{std.studentNumber}
                      </span>
                      <span className="font-bold">{std.name}</span>
                      {std.nickname && <span className="text-rose-600 text-[10px]">({std.nickname})</span>}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-emerald-700 font-semibold py-2 px-3 bg-emerald-50 rounded-xl border border-emerald-200 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>สุดยอด! นักเรียนทุกคนในห้องนี้ส่งงานครบแล้ว</span>
                </div>
              )}
            </div>

            {/* Status Alert */}
            {pushStatus && (
              <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-start gap-2">
                <CheckCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{pushStatus}</span>
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="pt-3 space-y-2">
            <button
              onClick={handleShareToLineGroup}
              className="w-full py-3 bg-gradient-to-r from-[#06C755] via-emerald-600 to-teal-600 hover:from-[#05B34C] hover:to-teal-700 text-white font-extrabold rounded-2xl text-xs sm:text-sm shadow-lg shadow-emerald-500/25 flex items-center justify-center gap-2 active:scale-95 transition-all cursor-pointer"
            >
              <Share2 className="w-4 h-4 text-amber-200" />
              ส่งการ์ดคุณหมูทวงเข้ากลุ่ม LINE (ฟรี 100% ไม่เสียโควตา) 🌟
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={handleCopyAnnouncementText}
                className="py-2.5 px-3 bg-white hover:bg-slate-100 text-slate-800 font-bold rounded-xl text-xs border border-slate-300 flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer"
              >
                {copiedText ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-rose-500" />}
                <span>{copiedText ? 'คัดลอกรายชื่อแล้ว!' : 'คัดลอกข้อความ+รายชื่อ'}</span>
              </button>

              <button
                onClick={handleSendPush}
                disabled={loading}
                className="py-2.5 px-3 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5 text-[#06C755]" />
                <span>{loading ? 'กำลังส่ง...' : 'ยิง Push API'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Side: Smartphone Mockup Frame */}
        <div className={`w-full md:w-1/2 p-4 sm:p-6 bg-slate-900 flex-col items-center justify-center relative overflow-y-auto ${mobileTab === 'preview' ? 'flex' : 'hidden md:flex'}`}>
          
          <button
            onClick={onClose}
            className="hidden md:block absolute top-4 right-4 p-2 text-slate-400 hover:text-white rounded-full bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Phone Shell */}
          <div className="w-full max-w-[325px] sm:max-w-[345px] bg-slate-950 rounded-[38px] p-2.5 shadow-2xl border-4 border-slate-700 mx-auto my-auto">
            {/* Notch */}
            <div className="w-28 h-3.5 bg-slate-900 rounded-b-xl mx-auto mb-1.5 flex items-center justify-center">
              <div className="w-2 h-2 rounded-full bg-slate-800 mr-2"></div>
              <div className="w-6 h-1 rounded-full bg-slate-800"></div>
            </div>

            {/* Phone Screen: LINE Chat */}
            <div className="bg-[#8cabd9] rounded-[28px] overflow-hidden flex flex-col h-[540px] shadow-inner text-slate-800 text-xs">
              
              {/* LINE Header */}
              <div className="bg-[#24303c] text-white px-3.5 py-2.5 flex items-center justify-between shadow-sm">
                <div className="flex items-center gap-2.5">
                  <img
                    src={mascotImgSrc}
                    alt="คุณหมูทวง"
                    className="w-8 h-8 rounded-full object-cover border-2 border-amber-400 shadow-sm bg-white"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = '/khunmoo-mascot.png';
                    }}
                  />
                  <div>
                    <div className="font-bold text-xs flex items-center gap-1">
                      <span>{mascotName}</span>
                      <Sparkles className="w-3 h-3 text-amber-300" />
                    </div>
                    <div className="text-[9px] text-emerald-400">LINE Official • ห้อง {activeAssignment.classroom}</div>
                  </div>
                </div>
                <Smartphone className="w-4 h-4 text-slate-400" />
              </div>

              {/* Chat Messages scroll area */}
              <div className="flex-1 p-3 overflow-y-auto space-y-2.5">
                <div className="text-center">
                  <span className="bg-black/20 text-white text-[10px] px-2.5 py-0.5 rounded-full">
                    วันนี้ {new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.
                  </span>
                </div>

                {/* LINE Flex Message Bubble */}
                <div className="bg-white rounded-2xl shadow-xl overflow-hidden max-w-[295px] mx-auto border border-white/60">
                  
                  {/* Bubble Header with Pig Mascot Avatar */}
                  <div className="p-3 bg-gradient-to-r from-rose-600 via-pink-600 to-rose-500 text-white flex items-center gap-2.5">
                    <img
                      src={mascotImgSrc}
                      alt="คุณหมูทวง"
                      className="w-10 h-10 rounded-full object-cover border-2 border-pink-200 bg-white shrink-0 shadow"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).src = '/khunmoo-mascot.png';
                      }}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-extrabold text-xs truncate">
                          {mascotEmoji} {mascotName}
                        </span>
                        <span className="bg-amber-400 text-amber-950 text-[9px] font-black px-1.5 py-0.5 rounded-md shrink-0">
                          ทวงงานด่วน!
                        </span>
                      </div>
                      <div className="text-[10px] text-rose-100 truncate mt-0.5">
                        {targetType === 'single' && selectedStudent
                          ? `ส่งถึง: #${selectedStudent.studentNumber} ${selectedStudent.name}`
                          : `ประกาศห้อง ${activeAssignment.classroom || 'ทั่วไป'} • ส่งได้หลายไฟล์`}
                      </div>
                    </div>
                  </div>

                  {/* Bubble Hero Mascot Banner Image */}
                  <div className="relative h-32 w-full bg-slate-900 overflow-hidden">
                    <img
                      src={mascotImgSrc}
                      alt="Khun Moo Banner"
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).src = '/khunmoo-mascot.png';
                      }}
                    />
                    <div className="absolute inset-x-0 bottom-0 bg-slate-950/75 backdrop-blur-2xs px-3 py-1.5 flex items-center justify-between text-[10px]">
                      <span className="text-amber-300 font-bold flex items-center gap-1">
                        <ImageIcon className="w-3 h-3" /> แนบรูป/งานได้หลายไฟล์!
                      </span>
                      <span className="text-white font-bold bg-rose-600 px-1.5 py-0.2 rounded">
                        ค้างส่ง {pendingStudents.length} คน
                      </span>
                    </div>
                  </div>

                  {/* Bubble Body */}
                  <div className="p-3.5 space-y-2.5 text-slate-700">
                    {/* Badges */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[9px] font-extrabold bg-rose-100 text-rose-700 px-2 py-0.5 rounded-md">
                        📚 {activeAssignment.subject}
                      </span>
                      <span className="text-[9px] font-extrabold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md">
                        🏫 ห้อง {activeAssignment.classroom || 'ทั่วไป'}
                      </span>
                    </div>

                    {/* Title */}
                    <div className="font-black text-slate-900 text-sm leading-snug">
                      {activeAssignment.title}
                    </div>

                    {/* Metadata Box */}
                    <div className="bg-slate-50 p-2.5 rounded-xl space-y-1 text-[11px] border border-slate-200/80">
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500">⏰ กำหนดส่ง:</span>
                        <span className="font-extrabold text-rose-600">{activeAssignment.dueDate} น.</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500">🎁 รางวัล:</span>
                        <span className="font-extrabold text-emerald-600">
                          +{activeAssignment.maxScore} คะแนน (+15 EXP & 🥚)
                        </span>
                      </div>
                    </div>

                    {/* Pending Students Alert Box Inside LINE Card */}
                    {targetType === 'single' && selectedStudent ? (
                      <div className="bg-rose-50 border-2 border-rose-300 rounded-xl p-2.5 text-rose-900 text-[11px] leading-snug">
                        <div className="font-black text-rose-700">🚨 แจ้งเตือนส่งงานด่วน!</div>
                        <div className="font-bold text-rose-600 mt-0.5">
                          👤 เลขที่ {selectedStudent.studentNumber} {selectedStudent.name} ({selectedStudent.nickname})
                        </div>
                        <div className="text-[10px] text-rose-700 mt-1">
                          ส่งงานวันนี้รับ +15 EXP และสุ่มไข่สัตว์เลี้ยง 1 ฟองทันที! 🐷🥚
                        </div>
                      </div>
                    ) : showPendingInCard ? (
                      pendingStudents.length > 0 ? (
                        <div className="bg-rose-50/80 border border-rose-200 rounded-xl p-2.5 space-y-1.5">
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="font-extrabold text-rose-700">
                              🚨 รายชื่อคนยังไม่ส่ง ({pendingStudents.length} คน)
                            </span>
                            <span className="font-bold text-emerald-700">
                              ส่งแล้ว {submittedStudents.length}/{classroomStudents.length}
                            </span>
                          </div>

                          {/* Progress bar */}
                          <div className="w-full h-1.5 bg-rose-200/70 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-emerald-500 rounded-full transition-all"
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>

                          {/* Student Rows */}
                          <div className="space-y-1 max-h-36 overflow-y-auto pr-0.5 pt-0.5">
                            {pendingStudents.map((std, i) => (
                              <div
                                key={std.id}
                                className={`flex items-center justify-between px-2 py-1 rounded-lg text-[10px] ${
                                  i % 2 === 0 ? 'bg-rose-100/70' : 'bg-white'
                                }`}
                              >
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="bg-rose-600 text-white font-bold px-1.5 py-0.2 rounded text-[9px] shrink-0">
                                    #{std.studentNumber}
                                  </span>
                                  <span className="font-bold text-rose-950 truncate">
                                    {std.name} {std.nickname ? `(${std.nickname})` : ''}
                                  </span>
                                </div>
                                <span className="text-[9px] font-bold text-rose-600 shrink-0 ml-1">
                                  ค้างส่ง
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 text-center text-[11px] font-bold text-emerald-700">
                          🎉 ยอดเยี่ยม! ส่งงานครบทุกคนแล้ว 100%
                        </div>
                      )
                    ) : null}

                    {/* Description */}
                    {activeAssignment.description && (
                      <div className="border-t border-slate-100 pt-1.5">
                        <p className="text-[10px] text-slate-500 leading-tight">
                          💡 คำชี้แจง: {activeAssignment.description}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Bubble Action Buttons */}
                  <div className="p-2.5 bg-slate-50 border-t border-slate-100 space-y-1.5">
                    <button
                      onClick={handleSimulateLiffClick}
                      className="w-full py-2.5 bg-[#06C755] hover:bg-[#05B34C] text-white text-xs font-extrabold rounded-xl shadow-sm transition-all active:scale-95 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      🚀 กดส่งการบ้านทันที (แนบได้หลายไฟล์)
                    </button>
                    <button
                      onClick={handleViewDetail}
                      className="w-full py-1.5 bg-slate-200/80 hover:bg-slate-300 text-slate-700 text-[11px] font-bold rounded-xl transition-all cursor-pointer"
                    >
                      📖 ดูโจทย์และสถานะของฉัน
                    </button>
                  </div>
                </div>

                <div className="text-right text-[10px] text-white/90 pr-2 font-medium">
                  อ่านแล้ว • {new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })}
                </div>
              </div>

              {/* Chat Input Bar */}
              <div className="bg-white p-2 border-t border-slate-200 flex items-center gap-2">
                <input
                  type="text"
                  placeholder="พิมพ์ข้อความคุยกับคุณหมูทวง..."
                  readOnly
                  className="flex-1 bg-slate-100 px-3 py-1.5 rounded-full text-[11px] outline-none text-slate-400"
                />
                <button className="p-1.5 bg-[#06C755] text-white rounded-full">
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>

            </div>
          </div>

        </div>

      </div>
    </div>
  );
};
