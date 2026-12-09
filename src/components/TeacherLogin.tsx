import React, { useState } from 'react';
import { Lock, User, LogIn, AlertCircle, ExternalLink } from 'lucide-react';
import { TeacherAccount } from '../types';
import { sound } from '../services/soundService';

interface TeacherLoginProps {
  phpApiBaseUrl?: string;
  onLoginSuccess: (teacher: TeacherAccount) => void;
}

const DEFAULT_PHP_BASE = 'https://saluang.ac.th/data/public_html/khunmoo-api/php-backend';

export const TeacherLogin: React.FC<TeacherLoginProps> = ({
  phpApiBaseUrl,
  onLoginSuccess,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const rawBase = (phpApiBaseUrl || '').trim();
  const cleanPhpBase =
    rawBase && !rawBase.includes('script.google.com')
      ? rawBase
          .replace(/\/(upload|line-push|line-webhook|delete|teacher-auth|index)\.php$/i, '')
          .replace(/\/+$/, '')
      : DEFAULT_PHP_BASE;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setErrorMsg('กรุณากรอกชื่อผู้ใช้และรหัสผ่าน');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`${cleanPhpBase}/teacher-auth.php`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim(),
          password,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success && data?.teacher) {
        sound.playCoin();
        onLoginSuccess(data.teacher as TeacherAccount);
      } else {
        sound.playWarning();
        setErrorMsg(data?.error || `เข้าสู่ระบบไม่สำเร็จ (HTTP ${res.status})`);
      }
    } catch {
      sound.playWarning();
      setErrorMsg('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ PHP ได้ กรุณาตรวจสอบอินเทอร์เน็ต');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-5rem)] flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-br from-rose-500 via-pink-600 to-amber-500 text-white p-6 text-center">
          <div className="w-20 h-20 rounded-3xl bg-white/20 backdrop-blur-md mx-auto flex items-center justify-center shadow-lg border-2 border-amber-300/70 mb-3 overflow-hidden">
            <img
              src="/khunmoo-mascot.png"
              alt="คุณหมูทวง"
              className="w-full h-full object-cover"
            />
          </div>
          <h2 className="text-xl font-black">เข้าสู่ระบบสำหรับคุณครู</h2>
          <p className="text-xs text-pink-100 mt-1">
            คุณหมูทวง V.2 • ระบบจัดการชั้นเรียนอัจฉริยะ
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl flex items-start gap-2 font-semibold">
              <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div>
            <label className="font-bold text-slate-700 block mb-1.5">
              ชื่อผู้ใช้ (Username):
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="กรอก Username ของคุณครู"
                autoComplete="username"
                className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-300 rounded-2xl text-sm text-slate-800 outline-none focus:ring-2 focus:ring-rose-400 focus:bg-white transition-all"
                required
              />
            </div>
          </div>

          <div>
            <label className="font-bold text-slate-700 block mb-1.5">
              รหัสผ่าน (Password):
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="กรอกรหัสผ่าน"
                autoComplete="current-password"
                className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-300 rounded-2xl text-sm text-slate-800 outline-none focus:ring-2 focus:ring-rose-400 focus:bg-white transition-all"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-600 hover:to-amber-600 text-white font-black text-sm rounded-2xl shadow-lg flex items-center justify-center gap-2 active:scale-95 transition-all disabled:opacity-50 cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>{loading ? 'กำลังตรวจสอบ...' : 'เข้าสู่ระบบหน้าครู'}</span>
          </button>

          {/* Footer helper link */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-end text-[11px] text-slate-500">
            <a
              href={`${cleanPhpBase}/index.php`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 text-indigo-600 hover:underline font-semibold"
            >
              <span>เพิ่ม/จัดการบัญชีครู (index.php)</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </form>
      </div>
    </div>
  );
};
