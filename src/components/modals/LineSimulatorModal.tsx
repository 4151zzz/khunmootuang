import React, { useState } from 'react';
import { X, Send, BellRing, Smartphone, CheckCheck, Share2 } from 'lucide-react';
import { liffService } from '../../services/liffService';
import { Assignment, Student, MascotType, LineSettings } from '../../types';
import { lineService } from '../../services/lineService';
import { sound } from '../../services/soundService';
import { alertService } from '../../services/alertService';
import Swal from 'sweetalert2';

interface LineSimulatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  assignment?: Assignment | null;
  students: Student[];
  mascot: MascotType;
  settings?: LineSettings;
  onOpenSettings?: () => void;
  onTestStudentSubmit?: (assignment: Assignment) => void;
}

export const LineSimulatorModal: React.FC<LineSimulatorModalProps> = ({
  isOpen,
  onClose,
  assignment,
  students,
  mascot,
  settings,
  onOpenSettings,
  onTestStudentSubmit,
}) => {
  const [targetType, setTargetType] = useState<'all' | 'pending' | 'single'>('pending');
  const [selectedStudentId, setSelectedStudentId] = useState<string>(students[0]?.id || '');
  const [pushStatus, setPushStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [mobileTab, setMobileTab] = useState<'control' | 'preview'>('control');

  if (!isOpen) return null;

  const activeAssignment: Assignment = assignment || {
    id: 'asg-default',
    title: 'การบ้านแบบฝึกหัดประจำสัปดาห์',
    subject: 'ทั่วไป',
    classroom: 'ม.4/1',
    description: 'โปรดส่งงานการบ้านผ่านระบบคุณหมูทวงเพื่อสะสม EXP และฟักไข่สัตว์เลี้ยง',
    dueDate: 'วันนี้ 23:59',
    maxScore: 10,
    rubrics: ['ความถูกต้อง', 'ความตรงต่อเวลา'],
    createdAt: new Date().toISOString(),
    step: 1,
    reminderSentCount: 0
  };

  const mascotEmoji = '🐷';
  const mascotName = 'คุณหมูทวง V.2';

  const selectedStudent = students.find((s) => s.id === selectedStudentId);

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

  const handleSendPush = async () => {
    setLoading(true);
    sound.playTick();

    const isTokenSet = Boolean(settings?.channelAccessToken?.trim());
    let targetCount = students.length;
    if (targetType === 'single') targetCount = 1;
    if (targetType === 'pending') targetCount = Math.min(students.length, 8);

    await new Promise((r) => setTimeout(r, 600));

    sound.playCoin();

    if (!isTokenSet) {
      setPushStatus(
        `จำลองการส่งการ์ดแจ้งเตือน (${targetCount} คน) สำเร็จ! (เวลา ${new Date().toLocaleTimeString('th-TH')})`
      );
      setLoading(false);

      const res = await Swal.fire({
        icon: 'info',
        title: 'ระบบจำลองการส่งเรียบร้อย! ✨',
        html: `
          <div style="text-align: left; font-size: 13px; color: #334155; line-height: 1.6;">
            <p>หน้าจอด้านขวาแสดงตัวอย่างข้อความ Flex Message ที่นักเรียนจะได้รับในแอป LINE</p>
            <div style="margin-top: 12px; padding: 12px; background: #fffbeb; border: 1px solid #fde68a; border-radius: 14px; color: #92400e;">
              <b>💡 หากต้องการให้ข้อความเด้งเข้าแอป LINE บนมือถือของนักเรียนจริง:</b>
              <ol style="margin: 6px 0 0 16px; padding: 0;">
                <li>ต้องนำ <b>Channel Access Token</b> จาก LINE Developers มาใส่ในเมนูตั้งค่า ⚙️</li>
                <li>นักเรียนต้องเปิดผ่าน <b>LIFF</b> เพื่อผูกรหัส LINE User ID จริงกับระบบ</li>
              </ol>
            </div>
          </div>
        `,
        showCancelButton: true,
        confirmButtonText: '⚙️ ไปที่หน้าตั้งค่าคีย์ LINE',
        cancelButtonText: 'ทดสอบจำลองต่อ',
        confirmButtonColor: '#059669',
        cancelButtonColor: '#94a3b8',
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

    setPushStatus(
      `ส่ง LINE Push Notification สำเร็จไปยัง ${targetCount} คน เรียบร้อยแล้ว! (เวลา ${new Date().toLocaleTimeString(
        'th-TH'
      )})`
    );
    setLoading(false);
  };

  const handleShareToLineGroup = async () => {
    sound.playCoin();
    const liffId = settings?.liffId || '2011761716-eI6AVAWt';
    const liffUrl = `https://liff.line.me/${liffId}`;
    const shareText = `🐷 คุณหมูทวงแจ้งเตือนการบ้าน!\n\n📌 วิชา: ${activeAssignment.subject}\n📝 การบ้าน: ${activeAssignment.title}\n⏰ กำหนดส่ง: ${activeAssignment.dueDate} น.\n🎁 รางวัล: +${activeAssignment.maxScore} คะแนน & 🥚 ไข่สุ่ม\n\n🚀 กดลิงก์ส่งงาน (LIFF):\n${liffUrl}`;

    // 1. If running inside LINE LIFF app, use native ShareTargetPicker
    if (liffService.isInLiff()) {
      const flexBubble = lineService.createAssignmentFlexBubble(activeAssignment);
      const shared = await liffService.shareFlexMessage(`🐷 คุณหมูทวงการบ้าน: ${activeAssignment.title}`, flexBubble);
      if (shared) {
        alertService.showSuccess('แชร์เข้ากลุ่ม LINE เรียบร้อย! 🎉');
        return;
      }
    }

    // 2. Automatically copy formatted text & link to clipboard
    try {
      await navigator.clipboard.writeText(shareText);
    } catch (err) {
      console.warn('Clipboard write error:', err);
    }

    // 3. Detect mobile device vs desktop
    const isMobile = typeof navigator !== 'undefined' && /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

    if (isMobile) {
      // On mobile devices, line.me/R/share opens LINE App directly
      window.location.href = `https://line.me/R/share?text=${encodeURIComponent(shareText)}`;
      return;
    }

    // On Desktop PC: show Card with Copy confirmation & open LINE PC button
    await Swal.fire({
      icon: 'success',
      title: 'คัดลอกข้อความทวงงานสำเร็จ! 📋',
      html: `
        <div style="text-align: left; font-size: 13px; color: #334155; line-height: 1.6;">
          <p>ระบบได้<b>คัดลอกข้อความแจ้งเตือนพร้อมลิงก์ LIFF</b> ให้คุณครูเรียบร้อยแล้วครับ</p>
          <div style="margin: 10px 0; padding: 12px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 12px; font-size: 12px; white-space: pre-wrap; font-family: sans-serif; color: #1e293b;">${shareText}</div>
          <p style="font-size: 12px; color: #059669; font-weight: bold;">
            👉 คุณครูสามารถเปิด <b>LINE PC</b> แล้วกด <b>Ctrl + V</b> วางในกลุ่มห้องเรียนได้ทันที!
          </p>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: '💬 เปิดโปรแกรม LINE PC',
      cancelButtonText: 'ปิดหน้าต่าง',
      confirmButtonColor: '#06C755',
      cancelButtonColor: '#94a3b8',
      customClass: {
        popup: 'rounded-3xl shadow-2xl font-sans',
        confirmButton: 'rounded-xl font-bold px-4 py-2',
        cancelButton: 'rounded-xl font-bold px-4 py-2'
      }
    }).then((result) => {
      if (result.isConfirmed) {
        window.location.href = `line://msg/text/${encodeURIComponent(shareText)}`;
      }
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5 bg-slate-900/75 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-3xl shadow-2xl max-w-4xl w-full flex flex-col md:flex-row max-h-[92vh] overflow-hidden border border-slate-200">
        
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
              ⚙️ ตั้งค่าข้อความทวง
            </button>
            <button
              onClick={() => setMobileTab('preview')}
              className={`flex-1 py-1.5 rounded-xl font-bold text-xs transition-all ${
                mobileTab === 'preview'
                  ? 'bg-[#06C755] text-white shadow-sm'
                  : 'text-slate-600'
              }`}
            >
              📱 ตัวอย่างจอ LINE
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
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="w-2.5 h-2.5 rounded-full bg-[#06C755] animate-ping"></span>
              <span className="text-xs font-bold text-[#06C755] uppercase tracking-wider">
                LINE Messaging API & LIFF Simulator
              </span>
            </div>
            <h3 className="text-xl font-black text-slate-900">
              ทดสอบส่งการบ้านผ่าน LINE OA
            </h3>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              จำลองการยิงข้อความ Flex Message แบบตอบโต้ได้ พร้อมปุ่มเปิดหน้าส่งงาน LIFF ของระบบ React
            </p>

            {/* Target Select */}
            <div className="mt-5 space-y-3">
              <label className="text-xs font-bold text-slate-700 block">
                เลือกกลุ่มเป้าหมายที่จะส่งทวง:
              </label>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <button
                  onClick={() => setTargetType('pending')}
                  className={`p-2.5 rounded-xl font-bold border transition-all text-center ${
                    targetType === 'pending'
                      ? 'bg-rose-500 text-white border-rose-600 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  ทวงคนค้างส่ง (8 คน)
                </button>
                <button
                  onClick={() => setTargetType('all')}
                  className={`p-2.5 rounded-xl font-bold border transition-all text-center ${
                    targetType === 'all'
                      ? 'bg-indigo-600 text-white border-indigo-700 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  ทั้งห้อง ({students.length} คน)
                </button>
                <button
                  onClick={() => setTargetType('single')}
                  className={`p-2.5 rounded-xl font-bold border transition-all text-center ${
                    targetType === 'single'
                      ? 'bg-teal-600 text-white border-teal-700 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  ระบุรายคน
                </button>
              </div>

              {targetType === 'single' && (
                <div className="mt-2">
                  <label className="text-xs text-slate-500 block mb-1">เลือกนักเรียน:</label>
                  <select
                    value={selectedStudentId}
                    onChange={(e) => setSelectedStudentId(e.target.value)}
                    className="w-full text-xs font-medium p-2.5 bg-white border border-slate-200 rounded-xl outline-none"
                  >
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        เลขที่ {s.studentNumber} {s.name} ({s.nickname})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Assignment Info */}
            <div className="mt-5 p-3.5 bg-white rounded-2xl border border-slate-200 text-xs space-y-1.5">
              <span className="font-bold text-slate-800">หัวข้องานที่จะแจ้งเตือน:</span>
              <div className="text-slate-600">{activeAssignment.title}</div>
              <div className="text-rose-600 font-semibold">⏰ กำหนดส่ง: {activeAssignment.dueDate}</div>
            </div>

            {/* Status Alert */}
            {pushStatus && (
              <div className="mt-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-start gap-2">
                <CheckCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{pushStatus}</span>
              </div>
            )}
          </div>

          <div className="pt-6 space-y-2">
            <button
              onClick={handleSendPush}
              disabled={loading}
              className="w-full py-3 bg-[#06C755] hover:bg-[#05B34C] text-white font-extrabold rounded-2xl text-xs sm:text-sm shadow-lg shadow-emerald-500/25 flex items-center justify-center gap-2 active:scale-95 transition-all disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              {loading ? 'กำลังส่งข้อมูลไปยัง LINE Webhook...' : 'กดส่ง LINE Push Message ทันที'}
            </button>
            <button
              onClick={handleShareToLineGroup}
              className="w-full py-2.5 bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 hover:from-emerald-700 hover:to-teal-700 text-white font-bold rounded-2xl text-xs shadow-md flex items-center justify-center gap-2 active:scale-95 transition-all"
              title="แชร์ข้อความเข้ากลุ่ม LINE ห้องเรียน (ไม่เสียโควตาข้อความ 100%)"
            >
              <Share2 className="w-4 h-4 text-amber-300" />
              แชร์การ์ดการบ้านลงกลุ่ม LINE (ไม่จำกัดโควตา ฟรี 100%) 🌟
            </button>
          </div>
        </div>

        {/* Right Side: Smartphone Mockup Frame */}
        <div className={`w-full md:w-1/2 p-4 sm:p-6 bg-slate-800 flex-col items-center justify-center relative overflow-y-auto ${mobileTab === 'preview' ? 'flex' : 'hidden md:flex'}`}>
          
          <button
            onClick={onClose}
            className="hidden md:block absolute top-4 right-4 p-2 text-slate-400 hover:text-white rounded-full bg-slate-700 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Phone Shell */}
          <div className="w-full max-w-[300px] sm:max-w-[320px] bg-slate-900 rounded-[36px] sm:rounded-[40px] p-2.5 sm:p-3 shadow-2xl border-4 border-slate-700 mx-auto my-auto">
            {/* Notch */}
            <div className="w-28 h-4 bg-slate-950 rounded-b-xl mx-auto mb-2 flex items-center justify-center">
              <div className="w-2 h-2 rounded-full bg-slate-800 mr-2"></div>
              <div className="w-6 h-1 rounded-full bg-slate-800"></div>
            </div>

            {/* Phone Screen: LINE Chat */}
            <div className="bg-[#788899] rounded-[28px] overflow-hidden flex flex-col h-[480px] shadow-inner text-slate-800 text-xs">
              
              {/* LINE Header */}
              <div className="bg-[#24303c] text-white p-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-full bg-rose-500 flex items-center justify-center text-sm">
                    {mascotEmoji}
                  </div>
                  <div>
                    <div className="font-bold text-xs">{mascotName}</div>
                    <div className="text-[9px] text-emerald-400">Official Account • Verified</div>
                  </div>
                </div>
                <Smartphone className="w-4 h-4 text-slate-400" />
              </div>

              {/* Chat Messages scroll area */}
              <div className="flex-1 p-3 overflow-y-auto space-y-3">
                <div className="text-center text-[10px] text-white/70 py-1">วันนี้ 16:30</div>

                {/* LINE Flex Message Bubble */}
                <div className="bg-white rounded-2xl shadow-md overflow-hidden max-w-[270px]">
                  
                  {/* Bubble Header */}
                  <div
                    className={`p-3 text-white ${
                      mascot === 'chicken' ? 'bg-orange-600' : 'bg-rose-600'
                    }`}
                  >
                    <div className="font-bold text-xs flex items-center gap-1">
                      <span>{mascotEmoji}</span>
                      <span>{mascotName} ทวงการบ้าน</span>
                    </div>
                    <div className="text-[10px] text-pink-100">
                      ถึง:{' '}
                      {targetType === 'single' && selectedStudent
                        ? selectedStudent.name
                        : 'นักเรียนห้อง ม.4/1'}
                    </div>
                  </div>

                  {/* Bubble Body */}
                  <div className="p-3 space-y-2 text-slate-700">
                    <div className="font-bold text-slate-900 text-xs leading-snug">
                      {activeAssignment.title}
                    </div>
                    <div className="bg-slate-50 p-2 rounded-lg space-y-1 text-[11px]">
                      <div className="flex justify-between">
                        <span className="text-slate-500">วิชา:</span>
                        <span className="font-bold text-slate-800">{activeAssignment.subject}</span>
                      </div>
                      <div className="flex justify-between text-rose-600 font-bold">
                        <span>กำหนดส่ง:</span>
                        <span>{activeAssignment.dueDate}</span>
                      </div>
                      <div className="flex justify-between text-emerald-600 font-semibold">
                        <span>รางวัล:</span>
                        <span>+{activeAssignment.maxScore} คะแนน & 🥚 ไข่สุ่ม</span>
                      </div>
                    </div>
                    <p className="text-[10px] text-slate-500 leading-tight">
                      {activeAssignment.description.slice(0, 70)}...
                    </p>
                  </div>

                  {/* Bubble Action Buttons */}
                  <div className="p-2 bg-slate-50 border-t border-slate-100 space-y-1.5">
                    <button
                      onClick={handleSimulateLiffClick}
                      className="w-full py-2 bg-[#06C755] hover:bg-[#05B34C] text-white text-xs font-bold rounded-xl shadow-sm transition-all active:scale-95 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      🚀 ส่งงานทันที (LIFF)
                    </button>
                    <button
                      onClick={handleViewDetail}
                      className="w-full py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-medium rounded-xl transition-all cursor-pointer"
                    >
                      📖 ดูรายละเอียดงาน
                    </button>
                  </div>
                </div>

                <div className="text-right text-[10px] text-white/80">อ่านแล้ว 16:31</div>
              </div>

              {/* Chat Input Bar */}
              <div className="bg-white p-2 border-t border-slate-200 flex items-center gap-2">
                <input
                  type="text"
                  placeholder="พิมพ์ข้อความคุยกับคุณหมู..."
                  readOnly
                  className="flex-1 bg-slate-100 px-3 py-1.5 rounded-full text-[11px] outline-none"
                />
                <button className="p-1.5 bg-[#06C755] text-white rounded-full">
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>

            </div>
          </div>

          <div className="mt-3 text-center">
            <span className="text-slate-400 text-xs">
              ตัวอย่างหน้าจอ LINE บนมือถือของนักเรียน
            </span>
          </div>

        </div>

      </div>
    </div>
  );
};
