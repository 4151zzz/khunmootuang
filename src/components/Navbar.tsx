import React from 'react';
import { UserRole, Classroom, TeacherAccount } from '../types';
import { Sparkles, Settings, Smartphone, Monitor, BookOpen, Users, Plus, LogOut } from 'lucide-react';
import { alertService } from '../services/alertService';
import { sound } from '../services/soundService';

interface NavbarProps {
  role: UserRole;
  setRole: (role: UserRole) => void;
  selectedClass: string;
  setSelectedClass: (cls: string) => void;
  classrooms: Classroom[];
  onOpenManageClass: () => void;
  onOpenLineGuide: () => void;
  onOpenSettings: () => void;
  onOpenLineModal: () => void;
  onAddClassroom?: (newClass: Classroom) => void;
  loggedInTeacher?: TeacherAccount | null;
  onLogoutTeacher?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  role,
  setRole,
  selectedClass,
  setSelectedClass,
  classrooms,
  onOpenManageClass,
  onOpenLineGuide,
  onOpenSettings,
  onOpenLineModal,
  onAddClassroom,
  loggedInTeacher,
  onLogoutTeacher,
}) => {
  const brandTitle = 'คุณหมูทวง V.2';
  const brandEmoji = '🐷';

  const handleQuickAddClass = async () => {
    const res = await alertService.promptAddClassroom();
    if (res) {
      if (classrooms.some((c) => c.name.toLowerCase() === res.name.toLowerCase())) {
        alertService.showWarning('มีห้องนี้อยู่แล้ว', `ห้อง ${res.name} มีอยู่ในระบบแล้วครับ`);
        return;
      }
      sound.playCoin();
      const newClass: Classroom = {
        id: `cls-${Date.now()}`,
        name: res.name,
        description: res.description,
        gradeLevel: res.name.includes('/') ? res.name.split('/')[0] : 'ม.ปลาย',
        academicYear: '2569'
      };
      if (onAddClassroom) {
        onAddClassroom(newClass);
      }
      setSelectedClass(newClass.name);
      alertService.showSuccess('เพิ่มห้องเรียนสำเร็จ! ✨', `ห้อง ${newClass.name} ถูกเพิ่มเข้าสู่ระบบแล้ว`);
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-sm transition-all w-full">
      <div className="max-w-7xl mx-auto px-2 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-1 sm:gap-2">
        
        {/* Brand */}
        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          <div className="relative group">
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-gradient-to-br from-pink-400 via-rose-500 to-amber-500 flex items-center justify-center shadow-md overflow-hidden border border-rose-200">
              <img
                src="/khunmoo-mascot.png"
                alt={brandTitle}
                className="w-full h-full object-cover"
              />
            </div>
            <span className="absolute -bottom-1 -right-1 bg-amber-400 text-[8px] sm:text-[10px] font-bold px-1 sm:px-1.5 py-0.2 rounded-full shadow border border-white">
              V.2
            </span>
          </div>

          <div>
            <div className="flex items-center gap-1 sm:gap-2">
              <h1 className="text-xs sm:text-lg md:text-xl font-bold bg-gradient-to-r from-rose-600 via-pink-600 to-amber-600 bg-clip-text text-transparent m-0 whitespace-nowrap">
                {brandTitle}
              </h1>
              <span className="hidden lg:inline-flex items-center gap-1 text-[11px] font-semibold bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full border border-emerald-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                LINE OA
              </span>
              <span className="hidden xl:inline-flex items-center gap-1 text-[11px] font-semibold bg-sky-100 text-sky-700 px-2 py-0.5 rounded-full border border-sky-200" title="ฐานข้อมูล Firebase Firestore ซิงค์สดแบบ Realtime">
                <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-ping"></span>
                Cloud Sync
              </span>
            </div>
            <p className="text-xs text-slate-500 hidden lg:block">
              ระบบจัดการชั้นเรียนครบวงจร • ทวงงาน • ตรวจ AI • Gamification
            </p>
          </div>
        </div>

        {/* Controls and Switchers */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          
          {/* Teacher Only Controls */}
          {role === 'teacher' && loggedInTeacher && (
            <>
              {/* Classroom Selector + Manage Button */}
              <div className="flex items-center bg-slate-100/90 rounded-xl p-0.5 sm:p-1 border border-slate-200">
                <BookOpen className="w-3 h-3 text-slate-500 ml-1 hidden sm:block" />
                <select
                  value={selectedClass}
                  onChange={(e) => setSelectedClass(e.target.value)}
                  className="bg-transparent text-[11px] sm:text-xs font-semibold text-slate-700 border-none outline-none px-1 sm:pr-2 py-0.5 cursor-pointer max-w-[62px] sm:max-w-none"
                >
                  {classrooms.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <button
                  onClick={onOpenManageClass}
                  className="p-1 sm:px-2 bg-white hover:bg-slate-200/70 text-slate-700 rounded-lg text-[10px] sm:text-[11px] font-bold shadow-xs border border-slate-200 transition-colors flex items-center gap-1"
                  title="จัดการห้องและนักเรียน"
                >
                  <Users className="w-3 h-3 text-rose-500" />
                  <span className="hidden md:inline">จัดการห้อง</span>
                </button>
                <button
                  onClick={handleQuickAddClass}
                  className="p-1 sm:px-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg text-[10px] sm:text-[11px] font-bold shadow-xs transition-colors flex items-center gap-1 active:scale-95"
                  title="เพิ่มห้องเรียนใหม่ด่วน"
                >
                  <Plus className="w-3 h-3" />
                  <span className="hidden md:inline">เพิ่มห้อง</span>
                </button>
              </div>
            </>
          )}

          {/* Role Mode Switcher (Teacher Dashboard vs Student LIFF View) */}
          <div className="bg-slate-100 p-0.5 sm:p-1 rounded-xl flex items-center border border-slate-200">
            <button
              onClick={() => setRole('teacher')}
              className={`flex items-center gap-1 px-1.5 sm:px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-semibold transition-all ${
                role === 'teacher'
                  ? 'bg-white text-slate-800 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="โหมดหน้าครู"
            >
              <Monitor className="w-3.5 h-3.5 text-rose-500" />
              <span className="hidden sm:inline">หน้าครู</span>
            </button>
            <button
              onClick={() => setRole('student')}
              className={`flex items-center gap-1 px-1.5 sm:px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-semibold transition-all ${
                role === 'student'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="โหมดหน้านักเรียน (LIFF)"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">นักเรียน</span>
            </button>
          </div>

          {/* Teacher Extra Actions */}
          {role === 'teacher' && loggedInTeacher && (
            <>
              {/* LINE Guide */}
              <button
                onClick={onOpenLineGuide}
                className="hidden xl:flex items-center gap-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all"
                title="ดูวิธีเชื่อมต่อ LINE OA และวิธีที่นักเรียนเข้าใช้งาน"
              >
                <span>📲 เชื่อม LINE</span>
              </button>

              {/* LINE Simulator Button */}
              <button
                onClick={onOpenLineModal}
                className="p-1.5 sm:px-2.5 sm:py-1.5 bg-[#06C755] hover:bg-[#05B34C] text-white rounded-xl text-xs font-bold shadow-sm transition-all active:scale-95 flex items-center gap-1"
                title="LINE Simulator & แชร์การบ้าน"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-200" />
                <span className="hidden lg:inline">LINE ทวงงาน</span>
              </button>

              {/* Settings */}
              <button
                onClick={onOpenSettings}
                className="p-1.5 sm:p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors border border-transparent hover:border-slate-200"
                title="ตั้งค่า API & ระบบ"
              >
                <Settings className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>

              {/* Logged-in Teacher Badge + Logout */}
              {onLogoutTeacher && (
                <button
                  onClick={onLogoutTeacher}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition-colors cursor-pointer"
                  title={`เข้าสู่ระบบในชื่อ ${loggedInTeacher.name} (คลิกเพื่อออกจากระบบ)`}
                >
                  <span className="hidden md:inline max-w-[110px] truncate">{loggedInTeacher.name}</span>
                  <LogOut className="w-3.5 h-3.5 shrink-0" />
                </button>
              )}
            </>
          )}
        </div>

      </div>
    </header>
  );
};
