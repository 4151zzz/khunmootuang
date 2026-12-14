import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BarChart3,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Copy,
  FileSpreadsheet,
  FileUp,
  Layers,
  Maximize2,
  Menu,
  MessageSquareText,
  MonitorPlay,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  Save,
  Shuffle,
  Sparkles,
  Square,
  Star,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import confetti from 'canvas-confetti';
import {
  PresentationParticipant,
  PresentationResponse,
  PresentationSession,
  PresentationSlide,
  SlideQuestionConfig,
} from '../../types';
import { presentationService } from '../../services/presentationService';
import { downloadCsv } from '../../services/csvExportService';
import { sound } from '../../services/soundService';
import { alertService } from '../../services/alertService';

interface PresentationTabProps {
  selectedClass: string;
  activeRoomCode?: string;
}

const MCQ_BAR_COLORS: Record<string, { bg: string; fill: string; text: string; border: string }> = {
  A: { bg: 'bg-rose-50', fill: 'bg-rose-500', text: 'text-rose-700', border: 'border-rose-200' },
  B: { bg: 'bg-sky-50', fill: 'bg-sky-500', text: 'text-sky-700', border: 'border-sky-200' },
  C: { bg: 'bg-amber-50', fill: 'bg-amber-500', text: 'text-amber-700', border: 'border-amber-200' },
  D: { bg: 'bg-emerald-50', fill: 'bg-emerald-500', text: 'text-emerald-700', border: 'border-emerald-200' },
};

export const PresentationTab: React.FC<PresentationTabProps> = ({
  selectedClass,
  activeRoomCode,
}) => {
  const [roomCode, setRoomCode] = useState<string>(activeRoomCode || '');
  const [session, setSession] = useState<PresentationSession | null>(null);
  const [slides, setSlides] = useState<PresentationSlide[]>([]);
  const [participants, setParticipants] = useState<PresentationParticipant[]>([]);
  const [responses, setResponses] = useState<PresentationResponse[]>([]);

  const [isCreatingRoom, setIsCreatingRoom] = useState(false);
  const [isDeletingSlides, setIsDeletingSlides] = useState(false);
  const [isClearingBoard, setIsClearingBoard] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ done: number; total: number } | null>(null);
  const [draftType, setDraftType] = useState<'mcq' | 'short_answer'>('mcq');
  const [draftPrompt, setDraftPrompt] = useState('');
  const [draftChoiceLabels, setDraftChoiceLabels] = useState<Record<string, string>>({
    A: '',
    B: '',
    C: '',
    D: '',
  });
  const [draftCorrectOption, setDraftCorrectOption] = useState<string | null>(null);
  const [draftTimerSec, setDraftTimerSec] = useState<number>(0);
  const [isSavingQuestion, setIsSavingQuestion] = useState(false);
  const [justSavedSlide, setJustSavedSlide] = useState<number | null>(null);
  const [showQrModal, setShowQrModal] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isPresenting, setIsPresenting] = useState(false);
  const [showCircularMenu, setShowCircularMenu] = useState(false);
  const [circularMenuTab, setCircularMenuTab] = useState<'room' | 'students'>('room');
  const [showResponsesCard, setShowResponsesCard] = useState(false);
  const [isDockCollapsed, setIsDockCollapsed] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [showMcqResponders, setShowMcqResponders] = useState(true);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const timerEndedBeepedRef = useRef<number | null>(null);
  const autoCreatedClassRef = useRef<string | null>(null);
  const wasFullscreenRef = useRef(false);
  const stopPresentingRef = useRef<() => void>(() => {});

  // Sync roomCode from activeRoomCode per classroom or auto-create one on first open
  useEffect(() => {
    if (activeRoomCode) {
      setRoomCode(activeRoomCode);
      return;
    }

    if (autoCreatedClassRef.current === selectedClass) return;
    autoCreatedClassRef.current = selectedClass;

    let cancelled = false;
    setIsCreatingRoom(true);
    presentationService
      .createSession(selectedClass, `สื่อการสอนห้อง ${selectedClass}`)
      .then((created) => {
        if (!cancelled) {
          setRoomCode(created.roomCode);
          setSession(created);
        }
      })
      .catch((err) => {
        console.warn('Auto-create presentation session error:', err);
      })
      .finally(() => {
        if (!cancelled) setIsCreatingRoom(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedClass, activeRoomCode]);

  // Real-time Firestore subscriptions for active room
  useEffect(() => {
    if (!roomCode) {
      setSession(null);
      setSlides([]);
      setParticipants([]);
      setResponses([]);
      return;
    }

    const unsubSession = presentationService.subscribeSession(roomCode, setSession);
    const unsubSlides = presentationService.subscribeSlides(roomCode, setSlides);
    const unsubParts = presentationService.subscribeParticipants(roomCode, setParticipants);
    const unsubResp = presentationService.subscribeResponses(roomCode, setResponses);

    return () => {
      unsubSession();
      unsubSlides();
      unsubParts();
      unsubResp();
    };
  }, [roomCode]);

  const currentSlideNum = session?.currentSlide || 1;
  const totalSlides = session?.totalSlides || slides.length;
  const currentSlideObj = slides.find((s) => s.index === currentSlideNum) || slides[0] || null;
  const savedQuestionForSlide: SlideQuestionConfig | null =
    session?.slideQuestions?.[String(currentSlideNum)] || null;

  // Keep per-slide draft question builder synced when switching slides or loading saved config
  useEffect(() => {
    const saved = session?.slideQuestions?.[String(currentSlideNum)];
    if (saved) {
      setDraftType(saved.type);
      setDraftPrompt(saved.prompt || '');
      setDraftChoiceLabels({
        A: saved.mcqChoiceLabels?.A || '',
        B: saved.mcqChoiceLabels?.B || '',
        C: saved.mcqChoiceLabels?.C || '',
        D: saved.mcqChoiceLabels?.D || '',
      });
      setDraftCorrectOption(saved.mcqCorrectOption || null);
      setDraftTimerSec(saved.timerSec || 0);
    } else {
      setDraftType('mcq');
      setDraftPrompt('');
      setDraftChoiceLabels({ A: '', B: '', C: '', D: '' });
      setDraftCorrectOption(null);
      setDraftTimerSec(0);
    }
  }, [
    currentSlideNum,
    session?.slideQuestions?.[String(currentSlideNum)]?.type,
    session?.slideQuestions?.[String(currentSlideNum)]?.prompt,
    session?.slideQuestions?.[String(currentSlideNum)]?.timerSec,
    session?.slideQuestions?.[String(currentSlideNum)]?.mcqCorrectOption,
    JSON.stringify(session?.slideQuestions?.[String(currentSlideNum)]?.mcqChoiceLabels || {}),
  ]);

  // Countdown timer ticker
  useEffect(() => {
    if (!session?.timerEndAt) return;
    setNowMs(Date.now());
    const id = setInterval(() => {
      const t = Date.now();
      setNowMs(t);
      if (session.timerEndAt && t >= session.timerEndAt && timerEndedBeepedRef.current !== session.timerEndAt) {
        timerEndedBeepedRef.current = session.timerEndAt;
        sound.playWarning();
      }
    }, 500);
    return () => clearInterval(id);
  }, [session?.timerEndAt]);

  // Lock page scroll while presenting fullscreen
  useEffect(() => {
    if (!isPresenting) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isPresenting]);

  // Sync browser native fullscreen exit (ESC) with stopPresenting
  useEffect(() => {
    const onFsChange = () => {
      const docAny = document as Document & { webkitFullscreenElement?: Element | null };
      const fsEl = document.fullscreenElement || docAny.webkitFullscreenElement;
      if (fsEl) {
        wasFullscreenRef.current = true;
      } else if (wasFullscreenRef.current && isPresenting) {
        stopPresentingRef.current();
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, [isPresenting]);

  // Keyboard navigation (ArrowLeft / ArrowRight / Space / Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (e.key === 'Escape' && isPresenting) {
        e.preventDefault();
        stopPresenting();
        return;
      }

      if (!session || totalSlides === 0) return;

      if (e.key === 'ArrowRight' || (e.key === ' ' && isPresenting)) {
        e.preventDefault();
        handleChangeSlide(Math.min(totalSlides, currentSlideNum + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleChangeSlide(Math.max(1, currentSlideNum - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const studentJoinUrl = useMemo(() => {
    if (typeof window === 'undefined') {
      return `https://krunmootuang.web.app/?role=student&tab=present&room=${roomCode}`;
    }
    return `${window.location.origin}/?role=student&tab=present&room=${roomCode}`;
  }, [roomCode]);

  const slideResponses = useMemo(
    () => responses.filter((r) => r.slideIndex === currentSlideNum),
    [responses, currentSlideNum]
  );

  const mcqStats = useMemo(() => {
    const options = session?.mcqOptions || ['A', 'B', 'C', 'D'];
    const counts: Record<string, number> = {};
    options.forEach((opt) => (counts[opt] = 0));
    const mcqList = slideResponses.filter((r) => r.type === 'mcq');
    mcqList.forEach((r) => {
      if (counts[r.answer] !== undefined) counts[r.answer]++;
    });
    return { options, counts, total: mcqList.length, list: mcqList };
  }, [slideResponses, session?.mcqOptions]);

  const shortAnswerList = useMemo(
    () => slideResponses.filter((r) => r.type === 'short_answer'),
    [slideResponses]
  );

  const remainingTimerSec = session?.timerEndAt
    ? Math.max(0, Math.ceil((session.timerEndAt - nowMs) / 1000))
    : 0;

  const formatClock = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // --- Handlers ---
  const handleCreateNewRoom = async () => {
    sound.playCoin();
    setIsCreatingRoom(true);
    try {
      const created = await presentationService.createSession(
        selectedClass,
        `สื่อการสอนห้อง ${selectedClass}`
      );
      setRoomCode(created.roomCode);
      setSession(created);
      alertService.showSuccess('สร้างห้องนำเสนอใหม่แล้ว!', `รหัสห้อง: ${created.roomCode}`);
    } catch (err) {
      console.error(err);
      alertService.showError('สร้างห้องไม่สำเร็จ', 'กรุณาตรวจสอบการเชื่อมต่ออินเทอร์เน็ต');
    } finally {
      setIsCreatingRoom(false);
    }
  };

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0 || !roomCode) return;

    try {
      setUploadProgress({ done: 0, total: 1 });
      const pdfFile = files.find(
        (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
      );

      let renderedSlides: PresentationSlide[];
      let deckTitle = '';

      if (pdfFile) {
        deckTitle = pdfFile.name.replace(/\.pdf$/i, '');
        renderedSlides = await presentationService.renderPdfToSlides(pdfFile, (done, total) => {
          setUploadProgress({ done, total });
        });
      } else {
        deckTitle = `สไลด์รูปภาพ (${files.length} หน้า)`;
        renderedSlides = await presentationService.renderImageFilesToSlides(files, (done, total) => {
          setUploadProgress({ done, total });
        });
      }

      if (renderedSlides.length === 0) {
        alertService.showWarning('ไม่พบหน้าสไลด์', 'ไฟล์ที่เลือกไม่มีหน้าสำหรับแสดงผล');
        return;
      }

      await presentationService.saveSlides(roomCode, renderedSlides, deckTitle);
      sound.playCoin();
      alertService.showSuccess(
        'อัปโหลดสไลด์สำเร็จ! 📊',
        `แปลงและซิงค์ ${renderedSlides.length} สไลด์ขึ้น Cloud แล้ว`
      );
    } catch (err) {
      console.error('Upload slides error:', err);
      alertService.showError(
        'ไม่สามารถอ่านไฟล์ได้',
        'กรุณาลองเลือกไฟล์ .pdf หรือไฟล์รูปภาพใหม่อีกครั้ง'
      );
    } finally {
      setUploadProgress(null);
      if (e.target) e.target.value = '';
    }
  };

  const startPresenting = () => {
    sound.playCoin();
    setShowCircularMenu(false);
    setShowResponsesCard(false);
    setIsDockCollapsed(false);
    setIsPresenting(true);
    setSession((prev) => (prev ? { ...prev, isPresenting: true } : prev));
    if (roomCode) {
      presentationService
        .updateSession(roomCode, {
          isPresenting: true,
          currentSlide: currentSlideNum,
        })
        .catch(() => {});
    }
    const el = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    if (req) {
      Promise.resolve(req.call(el)).catch(() => {});
    }
  };

  const stopPresenting = () => {
    sound.playTap();
    wasFullscreenRef.current = false;
    setIsPresenting(false);
    setShowCircularMenu(false);
    setShowResponsesCard(false);
    setSession((prev) =>
      prev ? { ...prev, isPresenting: false, isQuestionOpen: false, activeTool: 'none' } : prev
    );
    if (roomCode) {
      presentationService
        .updateSession(roomCode, {
          isPresenting: false,
          isQuestionOpen: false,
          activeTool: 'none',
        })
        .catch(() => {});
    }
    const docAny = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    if (document.fullscreenElement || docAny.webkitFullscreenElement) {
      const exitFn = document.exitFullscreen || docAny.webkitExitFullscreen;
      Promise.resolve(exitFn?.call(document)).catch(() => {});
    }
  };

  stopPresentingRef.current = stopPresenting;

  const handleChangeSlide = async (nextSlide: number) => {
    if (!roomCode || totalSlides === 0) return;
    const clamped = Math.min(totalSlides, Math.max(1, nextSlide));
    if (clamped === currentSlideNum) return;
    sound.playTick();
    setShowResponsesCard(false);
    setSession((prev) =>
      prev
        ? {
            ...prev,
            currentSlide: clamped,
            activeTool: 'none',
            isQuestionOpen: false,
            pickedParticipantId: null,
            pickedParticipantName: null,
          }
        : prev
    );
    await presentationService.updateSession(roomCode, {
      currentSlide: clamped,
      activeTool: 'none',
      isQuestionOpen: false,
      pickedParticipantId: null,
      pickedParticipantName: null,
    });
  };

  const handleDeleteSlide = async (slideIndex: number) => {
    if (!roomCode || isDeletingSlides) return;
    const confirmed = await alertService.confirmDelete({
      title: `ลบสไลด์หน้า #${slideIndex}?`,
      text: 'ระบบจะลบภาพสไลด์หน้านี้ออกจากฐานข้อมูล Firestore ทันทีเพื่อประหยัดพื้นที่',
      confirmText: 'ใช่, ลบสไลด์นี้',
    });
    if (!confirmed) return;

    setIsDeletingSlides(true);
    sound.playTap();
    try {
      await presentationService.deleteSlide(roomCode, slideIndex);
      alertService.showSuccess(`ลบสไลด์ #${slideIndex} แล้ว`);
    } catch (err) {
      console.error('Delete slide error:', err);
      alertService.showError('ลบสไลด์ไม่สำเร็จ', 'กรุณาลองใหม่อีกครั้ง');
    } finally {
      setIsDeletingSlides(false);
    }
  };

  const handleDeleteAllSlides = async () => {
    if (!roomCode || slides.length === 0 || isDeletingSlides) return;
    const confirmed = await alertService.confirmDelete({
      title: `ลบสไลด์ทั้งหมด (${slides.length} หน้า)?`,
      text: 'ข้อมูลภาพสไลด์ทั้งหมดในห้องนี้จะถูกลบออกจากฐานข้อมูลเพื่อคืนพื้นที่ (คำตอบและดาวของนักเรียนจะยังเก็บไว้สำหรับ Export CSV)',
      confirmText: 'ใช่, ลบสไลด์ทั้งหมด!',
    });
    if (!confirmed) return;

    setIsDeletingSlides(true);
    sound.playWarning();
    try {
      await presentationService.deleteAllSlides(roomCode);
      stopPresenting();
      alertService.showSuccess('ลบสไลด์ทั้งหมดเรียบร้อยแล้ว 🗑️', 'คืนพื้นที่ฐานข้อมูลเรียบร้อยครับ');
    } catch (err) {
      console.error('Delete all slides error:', err);
      alertService.showError('ลบสไลด์ทั้งหมดไม่สำเร็จ', 'กรุณาลองใหม่อีกครั้ง');
    } finally {
      setIsDeletingSlides(false);
    }
  };

  const handleSaveSlideQuestion = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!roomCode || !session || isSavingQuestion) return;
    setIsSavingQuestion(true);
    sound.playTap();
    try {
      const cleanedLabels: Record<string, string> = {};
      (['A', 'B', 'C', 'D'] as const).forEach((k) => {
        const val = (draftChoiceLabels[k] || '').trim();
        if (val) cleanedLabels[k] = val;
      });
      const cfg: SlideQuestionConfig = {
        type: draftType,
        prompt: draftPrompt.trim(),
        mcqOptions: ['A', 'B', 'C', 'D'],
        ...(draftType === 'mcq' ? { mcqChoiceLabels: cleanedLabels, mcqCorrectOption: draftCorrectOption || null } : {}),
        ...(draftTimerSec > 0 ? { timerSec: draftTimerSec } : {}),
      };
      await presentationService.saveSlideQuestion(
        roomCode,
        currentSlideNum,
        session.slideQuestions,
        cfg
      );
      setSession((prev) =>
        prev
          ? {
              ...prev,
              slideQuestions: {
                ...(prev.slideQuestions || {}),
                [String(currentSlideNum)]: cfg,
              },
            }
          : prev
      );
      setJustSavedSlide(currentSlideNum);
      setTimeout(() => setJustSavedSlide(null), 2000);
      sound.playCoin();
    } catch (err) {
      console.error('Save slide question error:', err);
      alertService.showError('บันทึกคำถามไม่สำเร็จ', 'กรุณาลองใหม่อีกครั้ง');
    } finally {
      setIsSavingQuestion(false);
    }
  };

  const handleDeleteSlideQuestion = async () => {
    if (!roomCode || !session || isSavingQuestion) return;
    setIsSavingQuestion(true);
    sound.playTap();
    try {
      await presentationService.saveSlideQuestion(
        roomCode,
        currentSlideNum,
        session.slideQuestions,
        null
      );
      setSession((prev) => {
        if (!prev) return prev;
        const nextMap = { ...(prev.slideQuestions || {}) };
        delete nextMap[String(currentSlideNum)];
        return { ...prev, slideQuestions: nextMap };
      });
      setDraftPrompt('');
      setDraftChoiceLabels({ A: '', B: '', C: '', D: '' });
      setDraftCorrectOption(null);
      setDraftTimerSec(0);
    } catch (err) {
      console.error('Delete slide question error:', err);
    } finally {
      setIsSavingQuestion(false);
    }
  };

  const handleLaunchSavedQuestion = async () => {
    if (!roomCode || !session) return;
    const saved = savedQuestionForSlide;
    if (!saved) {
      await handleToggleTool(draftType);
      return;
    }
    sound.playCoin();
    setShowResponsesCard(true);
    const patch: Partial<PresentationSession> = {
      activeTool: saved.type,
      isQuestionOpen: true,
      questionPrompt: saved.prompt || '',
      mcqOptions: saved.mcqOptions || ['A', 'B', 'C', 'D'],
      mcqChoiceLabels: saved.type === 'mcq' ? saved.mcqChoiceLabels || {} : {},
      mcqCorrectOption: saved.type === 'mcq' ? saved.mcqCorrectOption || null : null,
      ...(saved.timerSec && saved.timerSec > 0
        ? {
            timerEndAt: Date.now() + saved.timerSec * 1000,
            timerDurationSec: saved.timerSec,
          }
        : {}),
    };
    setSession((prev) => (prev ? { ...prev, ...patch } : prev));
    await presentationService.updateSession(roomCode, patch);
  };

  const handleToggleTool = async (mode: 'mcq' | 'short_answer') => {
    if (!roomCode || !session) return;
    sound.playTap();
    const isSameOpen = session.activeTool === mode && session.isQuestionOpen;
    if (isSameOpen) {
      setSession((prev) => (prev ? { ...prev, isQuestionOpen: false } : prev));
      await presentationService.updateSession(roomCode, {
        isQuestionOpen: false,
      });
    } else {
      const useSaved = savedQuestionForSlide?.type === mode ? savedQuestionForSlide : null;
      const promptToUse = useSaved ? useSaved.prompt : draftPrompt.trim();
      const cleanedDraftLabels: Record<string, string> = {};
      (['A', 'B', 'C', 'D'] as const).forEach((k) => {
        const val = (draftChoiceLabels[k] || '').trim();
        if (val) cleanedDraftLabels[k] = val;
      });
      const labelsToUse = useSaved ? useSaved.mcqChoiceLabels || {} : cleanedDraftLabels;
      const correctToUse = useSaved ? useSaved.mcqCorrectOption || null : draftCorrectOption || null;

      setShowResponsesCard(true);
      const patch: Partial<PresentationSession> = {
        activeTool: mode,
        isQuestionOpen: true,
        questionPrompt: promptToUse,
        mcqOptions: ['A', 'B', 'C', 'D'],
        mcqChoiceLabels: mode === 'mcq' ? labelsToUse : {},
        mcqCorrectOption: mode === 'mcq' ? correctToUse : null,
      };
      setSession((prev) => (prev ? { ...prev, ...patch } : prev));
      await presentationService.updateSession(roomCode, patch);
    }
  };

  const handleAwardCorrectResponders = async () => {
    if (!roomCode || !session?.mcqCorrectOption) return;
    const targets = mcqStats.list.filter(
      (r) => r.answer === session.mcqCorrectOption && r.starsAwarded === 0
    );
    if (targets.length === 0) return;
    sound.playCoin();
    await Promise.all(targets.map((r) => presentationService.awardStar(roomCode, r.participantId, r.id)));
  };

  const handleCloseTool = async () => {
    if (!roomCode) return;
    sound.playTap();
    setShowResponsesCard(false);
    setSession((prev) => (prev ? { ...prev, activeTool: 'none', isQuestionOpen: false } : prev));
    await presentationService.updateSession(roomCode, {
      activeTool: 'none',
      isQuestionOpen: false,
    });
  };

  const handleRandomPick = async () => {
    if (!roomCode) return;
    if (participants.length === 0) {
      alertService.showWarning(
        'ยังไม่มีนักเรียนในห้อง',
        'ให้นักเรียนสแกน QR Code หรือกรอกรหัส 6 หลักเข้าห้องก่อนสุ่มชื่อครับ'
      );
      return;
    }
    const chosen = participants[Math.floor(Math.random() * participants.length)];
    sound.playHatch();
    confetti({ particleCount: 90, spread: 70, origin: { y: 0.55 } });
    await presentationService.updateSession(roomCode, {
      pickedParticipantId: chosen.id,
      pickedParticipantName: `เลขที่ ${chosen.studentNumber} ${chosen.name}`,
    });
  };

  const handleStartTimer = async (seconds: number) => {
    if (!roomCode) return;
    sound.playTap();
    const endAt = Date.now() + seconds * 1000;
    timerEndedBeepedRef.current = null;
    await presentationService.updateSession(roomCode, {
      timerEndAt: endAt,
      timerDurationSec: seconds,
    });
  };

  const handleAddTimerSeconds = async (extraSec: number) => {
    if (!roomCode || !session) return;
    sound.playTap();
    const base = session.timerEndAt && session.timerEndAt > Date.now() ? session.timerEndAt : Date.now();
    await presentationService.updateSession(roomCode, {
      timerEndAt: base + extraSec * 1000,
    });
  };

  const handleStopTimer = async () => {
    if (!roomCode) return;
    sound.playTap();
    await presentationService.updateSession(roomCode, { timerEndAt: null });
  };

  const handleAwardStar = async (participantId: string, responseId?: string) => {
    if (!roomCode) return;
    sound.playCoin();
    await presentationService.awardStar(roomCode, participantId, responseId);
  };

  const handleResetStars = async () => {
    if (!roomCode || isClearingBoard || (participants.length === 0 && responses.length === 0)) return;
    const confirmed = await alertService.confirmDelete({
      title: 'รีเซ็ตคะแนนดาวสะสมทั้งหมดเป็น 0?',
      text: 'รายชื่อนักเรียนในห้องจะยังอยู่ แต่ดาวสะสมของทุกคนจะกลับเป็น 0 ดาว',
      confirmText: 'ใช่, รีเซ็ตดาวเป็น 0',
    });
    if (!confirmed) return;

    setIsClearingBoard(true);
    sound.playTap();
    try {
      await presentationService.resetStars(roomCode);
      sound.playCoin();
      alertService.showSuccess('รีเซ็ตดาวสะสมทั้งหมดเป็น 0 เรียบร้อยครับ');
    } catch (err) {
      console.error('Reset stars error:', err);
      alertService.showError('รีเซ็ตดาวไม่สำเร็จ', 'กรุณาลองใหม่อีกครั้ง');
    } finally {
      setIsClearingBoard(false);
    }
  };

  const handleClearLeaderboard = async () => {
    if (!roomCode || isClearingBoard || (participants.length === 0 && responses.length === 0)) return;
    const confirmed = await alertService.confirmDelete({
      title: 'เคลียร์กระดานดาวสะสมและรายชื่อทั้งหมด?',
      text: 'ระบบจะลบรายชื่อนักเรียน ดาวสะสม และคำตอบทั้งหมดในห้องนี้ออกเพื่อเริ่มรอบใหม่',
      confirmText: 'ใช่, เคลียร์ออกทั้งหมด',
    });
    if (!confirmed) return;

    setIsClearingBoard(true);
    sound.playWarning();
    try {
      await presentationService.clearLeaderboard(roomCode);
      setParticipants([]);
      setResponses([]);
      alertService.showSuccess('เคลียร์กระดานดาวสะสมเรียบร้อยแล้ว 🗑️');
    } catch (err: unknown) {
      console.error('Clear leaderboard error:', err);
      const code = (err as { code?: string })?.code || '';
      if (code.includes('permission-denied')) {
        alertService.showError(
          'ยังไม่ได้อัปเดตสิทธิ์ลบข้อมูลใน Firebase',
          'กรุณารันคำสั่ง firebase deploy --only firestore:rules ก่อนใช้งานปุ่มเคลียร์กระดานครับ'
        );
      } else {
        alertService.showError('เคลียร์กระดานไม่สำเร็จ', 'กรุณาลองใหม่อีกครั้ง');
      }
    } finally {
      setIsClearingBoard(false);
    }
  };

  const handleCopyCode = async () => {
    if (!roomCode) return;
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCopyJoinUrl = async () => {
    try {
      await navigator.clipboard.writeText(studentJoinUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleExportCsv = () => {
    sound.playCoin();
    const starMap = new Map<string, number>();
    participants.forEach((p) => starMap.set(p.id, p.stars));

    const headers = [
      'รหัสห้อง',
      'ห้องเรียน',
      'สไลด์ที่',
      'เลขที่',
      'ชื่อนักเรียน',
      'ประเภทกิจกรรม',
      'คำตอบที่ส่ง',
      'ดาวที่ได้จากข้อนี้',
      'ดาวสะสมรวม',
      'เวลาที่ส่ง',
    ];

    const rows: (string | number)[][] = responses.map((r) => [
      roomCode,
      selectedClass,
      r.slideIndex,
      r.studentNumber,
      r.studentName,
      r.type === 'mcq' ? 'ปรนัย (A/B/C/D)' : 'อัตนัย (พิมพ์ตอบ)',
      r.answer,
      r.starsAwarded,
      starMap.get(r.participantId) ?? r.starsAwarded,
      new Date(r.submittedAt).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    ]);

    // Include participants who joined & earned stars even if they did not submit typed responses
    const respondedIds = new Set(responses.map((r) => r.participantId));
    participants.forEach((p) => {
      if (!respondedIds.has(p.id)) {
        rows.push([
          roomCode,
          selectedClass,
          '-',
          p.studentNumber,
          p.name,
          'เข้าร่วมห้อง',
          '-',
          0,
          p.stars,
          new Date(p.joinedAt).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }),
        ]);
      }
    });

    downloadCsv(`ผลโต้ตอบสไลด์_${selectedClass}_${roomCode}.csv`, headers, rows);
  };

  const participantStarsMap = useMemo(() => {
    const map = new Map<string, number>();
    participants.forEach((p) => map.set(p.id, p.stars));
    return map;
  }, [participants]);

  return (
    <div className="space-y-5">
      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,application/pdf,image/*"
        multiple
        onChange={handleUploadFiles}
        className="hidden"
      />

      {/* Top Session Control Bar */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 shadow-sm border border-slate-200/80 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="bg-gradient-to-br from-indigo-600 via-violet-600 to-rose-500 text-white rounded-2xl px-4 py-2.5 shadow-md flex items-center gap-3">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-100">
                Room Code • ห้อง {selectedClass}
              </div>
              <div className="font-mono text-2xl font-black tracking-widest leading-none mt-0.5">
                {isCreatingRoom ? '......' : roomCode || '------'}
              </div>
            </div>
            <button
              type="button"
              onClick={handleCopyCode}
              className="p-2 rounded-xl bg-white/15 hover:bg-white/25 transition-colors"
              title="คัดลอกรหัส 6 หลัก"
            >
              {copiedCode ? <Check className="w-4 h-4 text-emerald-300" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowQrModal(true)}
            disabled={!roomCode}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-sm transition-all cursor-pointer"
          >
            <QrCode className="w-4 h-4 text-amber-400" />
            <span>QR เข้าห้อง</span>
          </button>

          <button
            type="button"
            onClick={handleCreateNewRoom}
            disabled={isCreatingRoom}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold border border-slate-200 transition-colors cursor-pointer"
            title="สุ่มสร้างรหัสห้อง 6 หลักใหม่"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isCreatingRoom ? 'animate-spin' : ''}`} />
            <span>สร้างรหัสใหม่</span>
          </button>

          <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
            <Users className="w-4 h-4 text-emerald-600" />
            <span>นักเรียนออนไลน์ {participants.length} คน</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={!roomCode || uploadProgress !== null}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-600 hover:from-rose-600 hover:to-pink-700 disabled:opacity-50 text-white text-xs font-bold shadow-sm transition-all cursor-pointer"
          >
            <FileUp className="w-4 h-4" />
            <span>อัปโหลดสไลด์ (.pdf / รูปภาพ)</span>
          </button>

          {slides.length > 0 && (
            <button
              type="button"
              onClick={handleDeleteAllSlides}
              disabled={isDeletingSlides}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-rose-50 hover:bg-rose-100 disabled:opacity-50 text-rose-700 text-xs font-bold border border-rose-200 transition-colors cursor-pointer"
              title="ลบไฟล์สไลด์ทั้งหมดเพื่อประหยัดพื้นที่ฐานข้อมูล"
            >
              <Trash2 className="w-4 h-4" />
              <span>ลบสไลด์ทั้งหมด</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!roomCode}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold border border-emerald-200 transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span>Export .CSV</span>
          </button>

          <button
            type="button"
            onClick={startPresenting}
            disabled={!roomCode || slides.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 disabled:opacity-40 text-white text-xs font-black shadow-md transition-all active:scale-95 cursor-pointer"
            title="เปิดโหมดนำเสนอเต็มจอ (Present Mode)"
          >
            <MonitorPlay className="w-4 h-4 text-amber-300" />
            <span>เริ่มนำเสนอ (Present)</span>
          </button>
        </div>
      </div>

      {/* Upload Progress Banner */}
      {uploadProgress && (
        <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-4 flex items-center justify-between gap-4">
          <div className="text-xs font-bold text-indigo-900">
            ⏳ กำลังแปลงไฟล์ PDF เป็นภาพสไลด์ ({uploadProgress.done} / {uploadProgress.total} หน้า)...
          </div>
          <div className="w-48 bg-indigo-200 h-2.5 rounded-full overflow-hidden">
            <div
              className="bg-indigo-600 h-full transition-all duration-300"
              style={{
                width: `${Math.round((uploadProgress.done / Math.max(1, uploadProgress.total)) * 100)}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* Prepare-Mode Per-Slide Question Builder + Quick Live Tools */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 shadow-sm border border-slate-200/80 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-xs font-black text-indigo-700 bg-indigo-50 px-3 py-1 rounded-full border border-indigo-200">
              <Sparkles className="w-3.5 h-3.5" />
              <span>ตั้งคำถามล่วงหน้า • สไลด์ที่ {totalSlides > 0 ? currentSlideNum : 1}</span>
            </span>
            {savedQuestionForSlide ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>
                  บันทึกไว้แล้ว ({savedQuestionForSlide.type === 'mcq' ? 'ปรนัย A-D' : 'อัตนัย'})
                </span>
              </span>
            ) : (
              <span className="text-[11px] text-slate-400">
                บันทึกคำถามประจำสไลด์ไว้ล่วงหน้า ตอนนำเสนอกดเปิดได้ทันทีใน 1 คลิก
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRandomPick}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 transition-all cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5 text-amber-600" />
              <span>สุ่มชื่อ</span>
            </button>

            {/* Quick Timer Controls */}
            <div className="flex items-center gap-1 bg-slate-50 px-2 py-1 rounded-xl border border-slate-200 text-xs">
              <Clock className="w-3.5 h-3.5 text-indigo-600" />
              {session?.timerEndAt ? (
                <>
                  <span
                    className={`font-mono font-black px-2 py-0.5 rounded-lg ${
                      remainingTimerSec === 0
                        ? 'bg-rose-600 text-white animate-pulse'
                        : 'bg-indigo-600 text-white'
                    }`}
                  >
                    {formatClock(remainingTimerSec)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleAddTimerSeconds(30)}
                    className="px-1.5 py-0.5 rounded-lg bg-white border border-slate-200 font-bold text-slate-700 cursor-pointer"
                  >
                    +30วิ
                  </button>
                  <button
                    type="button"
                    onClick={handleStopTimer}
                    className="px-2 py-0.5 rounded-lg bg-rose-100 text-rose-700 font-bold cursor-pointer"
                  >
                    ปิด
                  </button>
                </>
              ) : (
                [
                  { label: '30วิ', sec: 30 },
                  { label: '1นาที', sec: 60 },
                  { label: '2นาที', sec: 120 },
                ].map((preset) => (
                  <button
                    key={preset.sec}
                    type="button"
                    onClick={() => handleStartTimer(preset.sec)}
                    className="px-2 py-0.5 rounded-lg bg-white hover:bg-indigo-50 border border-slate-200 font-bold text-slate-600 hover:text-indigo-700 cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))
              )}
            </div>
          </div>
        </div>

        <form onSubmit={handleSaveSlideQuestion} className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-center">
          {/* Question Type Toggle */}
          <div className="lg:col-span-3 flex rounded-2xl bg-slate-100 p-1 gap-1">
            <button
              type="button"
              onClick={() => setDraftType('mcq')}
              className={`flex-1 py-2 px-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                draftType === 'mcq'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>ปรนัย A-D</span>
            </button>
            <button
              type="button"
              onClick={() => setDraftType('short_answer')}
              className={`flex-1 py-2 px-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                draftType === 'short_answer'
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <MessageSquareText className="w-3.5 h-3.5" />
              <span>อัตนัย</span>
            </button>
          </div>

          {/* Question Prompt Input */}
          <div className="lg:col-span-5">
            <input
              type="text"
              value={draftPrompt}
              onChange={(e) => setDraftPrompt(e.target.value)}
              placeholder={`พิมพ์คำถามสำหรับสไลด์ที่ ${totalSlides > 0 ? currentSlideNum : 1}...`}
              className="w-full text-xs px-3.5 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-indigo-400 outline-none font-medium"
            />
          </div>

          {/* Optional Timer Preset for This Slide */}
          <div className="lg:col-span-2">
            <select
              value={draftTimerSec}
              onChange={(e) => setDraftTimerSec(Number(e.target.value))}
              className="w-full text-xs px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-indigo-400 outline-none font-bold text-slate-700 cursor-pointer"
              title="ตั้งเวลาอัตโนมัติเมื่อกดเปิดคำถามนี้"
            >
              <option value={0}>⏱ ไม่จับเวลา</option>
              <option value={30}>⏱ 30 วินาที</option>
              <option value={60}>⏱ 1 นาที</option>
              <option value={120}>⏱ 2 นาที</option>
              <option value={180}>⏱ 3 นาที</option>
            </select>
          </div>

          {/* Save & Test-Open Actions */}
          <div className="lg:col-span-2 flex items-center gap-1.5">
            <button
              type="submit"
              disabled={!roomCode || isSavingQuestion}
              className="flex-1 py-2.5 px-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer"
            >
              {justSavedSlide === currentSlideNum ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>บันทึกแล้ว!</span>
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" />
                  <span>บันทึกคำถาม</span>
                </>
              )}
            </button>
            {savedQuestionForSlide && (
              <button
                type="button"
                onClick={handleDeleteSlideQuestion}
                disabled={isSavingQuestion}
                className="p-2.5 rounded-2xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 cursor-pointer"
                title="ลบคำถามที่บันทึกไว้ของสไลด์นี้"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* MCQ A-D Choice Text & Optional Correct Answer Builder */}
          {draftType === 'mcq' && (
            <div className="lg:col-span-12 pt-1 space-y-2">
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                <span className="font-bold text-slate-700">
                  ตัวเลือก A - D (ใส่ข้อความตัวเลือกให้นักเรียนเห็น หรือเว้นว่างได้หากแสดงบนสไลด์แล้ว)
                </span>
                {draftCorrectOption && (
                  <span className="font-black text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                    ✓ เฉลย: ข้อ {draftCorrectOption}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(['A', 'B', 'C', 'D'] as const).map((opt) => {
                  const style = MCQ_BAR_COLORS[opt] || MCQ_BAR_COLORS.A;
                  const isCorrect = draftCorrectOption === opt;
                  return (
                    <div
                      key={opt}
                      className={`flex items-center gap-1.5 p-1.5 rounded-2xl border transition-all ${
                        isCorrect
                          ? 'bg-emerald-50/70 border-emerald-400 ring-1 ring-emerald-300'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-xl ${style.fill} text-white font-black text-xs flex items-center justify-center shrink-0 shadow-sm`}
                      >
                        {opt}
                      </span>
                      <input
                        type="text"
                        value={draftChoiceLabels[opt] || ''}
                        onChange={(e) =>
                          setDraftChoiceLabels((prev) => ({ ...prev, [opt]: e.target.value }))
                        }
                        placeholder={`พิมพ์คำตอบตัวเลือก ${opt}...`}
                        className="flex-1 min-w-0 bg-white text-xs px-2.5 py-1.5 rounded-xl border border-slate-200 focus:border-indigo-400 outline-none font-medium"
                      />
                      <button
                        type="button"
                        onClick={() => setDraftCorrectOption((prev) => (prev === opt ? null : opt))}
                        className={`px-2.5 py-1.5 rounded-xl text-[11px] font-black shrink-0 transition-all cursor-pointer ${
                          isCorrect
                            ? 'bg-emerald-600 text-white shadow-sm'
                            : 'bg-white hover:bg-emerald-50 text-slate-500 hover:text-emerald-700 border border-slate-200'
                        }`}
                        title={`ตั้งข้อ ${opt} เป็นเฉลย`}
                      >
                        {isCorrect ? '✓ เฉลย' : 'เฉลย'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </form>

        {/* Quick Live Open/Close Row inside Prepare View */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold text-slate-500">เปิดใช้งานคำถามบนสไลด์นี้ทันที:</span>
            {savedQuestionForSlide && (
              <button
                type="button"
                onClick={
                  session?.activeTool === savedQuestionForSlide.type && session?.isQuestionOpen
                    ? () => handleToggleTool(savedQuestionForSlide.type)
                    : handleLaunchSavedQuestion
                }
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl font-black transition-all cursor-pointer ${
                  session?.activeTool === savedQuestionForSlide.type && session?.isQuestionOpen
                    ? 'bg-rose-600 text-white shadow animate-pulse'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm'
                }`}
              >
                {session?.activeTool === savedQuestionForSlide.type && session?.isQuestionOpen ? (
                  <>
                    <Square className="w-3 h-3" />
                    <span>ปิดรับคำตอบ</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3 h-3" />
                    <span>
                      เปิดคำถามที่บันทึกไว้ ({savedQuestionForSlide.type === 'mcq' ? 'A-D' : 'อัตนัย'})
                    </span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => handleToggleTool('mcq')}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl font-bold border cursor-pointer ${
                session?.activeTool === 'mcq' && session?.isQuestionOpen
                  ? 'bg-rose-600 text-white border-rose-700'
                  : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>{session?.activeTool === 'mcq' && session?.isQuestionOpen ? 'ปิดปรนัย' : 'เปิดปรนัย A-D'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleToggleTool('short_answer')}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl font-bold border cursor-pointer ${
                session?.activeTool === 'short_answer' && session?.isQuestionOpen
                  ? 'bg-sky-600 text-white border-sky-700'
                  : 'bg-sky-50 hover:bg-sky-100 text-sky-700 border-sky-200'
              }`}
            >
              <MessageSquareText className="w-3.5 h-3.5" />
              <span>
                {session?.activeTool === 'short_answer' && session?.isQuestionOpen ? 'ปิดอัตนัย' : 'เปิดอัตนัย'}
              </span>
            </button>
            {session?.activeTool !== 'none' && (
              <button
                type="button"
                onClick={handleCloseTool}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl font-bold bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
              >
                <X className="w-3 h-3" />
                <span>ซ่อนคำถาม</span>
              </button>
            )}
          </div>
          {!session?.isPresenting && (
            <span className="text-[11px] font-bold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-xl border border-amber-200">
              ℹ️ นักเรียนจะเห็นหน้า &ldquo;รอครูนำเสนอ&rdquo; จนกว่าคุณครูกดเริ่มนำเสนอ
            </span>
          )}
        </div>
      </div>

      {/* Highlight Picked Student Banner */}
      {session?.pickedParticipantName && (
        <div className="bg-gradient-to-r from-amber-400 via-orange-400 to-rose-500 text-slate-950 rounded-3xl p-4 shadow-lg flex flex-wrap items-center justify-between gap-3 animate-fadeIn">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/85 flex items-center justify-center text-2xl shadow">
              🎉
            </div>
            <div>
              <div className="text-[11px] font-black uppercase tracking-wider text-slate-900/80">
                ผู้โชคดีที่ถูกสุ่มชื่อขึ้นมาตอบ
              </div>
              <div className="text-lg sm:text-xl font-black text-slate-950">
                {session.pickedParticipantName}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {session.pickedParticipantId && (
              <button
                type="button"
                onClick={() => handleAwardStar(session.pickedParticipantId!)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-amber-50 text-amber-700 font-black text-xs shadow cursor-pointer"
              >
                <Star className="w-4 h-4 fill-amber-400 text-amber-500" />
                <span>
                  ให้ดาว +1 (มี {participantStarsMap.get(session.pickedParticipantId) ?? 0} ⭐)
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                presentationService.updateSession(roomCode, {
                  pickedParticipantId: null,
                  pickedParticipantName: null,
                })
              }
              className="p-2 rounded-xl bg-black/10 hover:bg-black/20 text-slate-900 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Presenter Workspace: Slide Thumbnails + Main Stage + Live Responses */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Slide Thumbnails Sidebar */}
        <div className="lg:col-span-3 bg-white rounded-3xl p-4 shadow-sm border border-slate-200/80 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-indigo-600" />
              <span>สไลด์ทั้งหมด ({slides.length})</span>
            </div>
            <div className="flex items-center gap-2">
              {slides.length > 0 && (
                <button
                  type="button"
                  onClick={handleDeleteAllSlides}
                  disabled={isDeletingSlides}
                  className="text-[11px] font-bold text-slate-500 hover:text-rose-600 flex items-center gap-0.5 cursor-pointer"
                  title="ลบสไลด์ทั้งหมด"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>ล้าง</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="text-[11px] font-bold text-rose-600 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                เปลี่ยนไฟล์
              </button>
            </div>
          </div>

          {slides.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400 border-2 border-dashed border-slate-200 rounded-2xl">
              ยังไม่มีสไลด์
              <br />
              กดปุ่มอัปโหลด PDF ด้านบน
            </div>
          ) : (
            <div className="flex lg:flex-col gap-2.5 overflow-x-auto lg:overflow-y-auto lg:max-h-[540px] pb-1 lg:pr-1">
              {slides.map((sl) => {
                const isActive = sl.index === currentSlideNum;
                const respCount = responses.filter((r) => r.slideIndex === sl.index).length;
                return (
                  <div
                    key={sl.index}
                    className={`group relative shrink-0 w-36 lg:w-full rounded-2xl p-1.5 border transition-all ${
                      isActive
                        ? 'border-rose-500 ring-2 ring-rose-200 bg-rose-50/40'
                        : 'border-slate-200 hover:border-slate-300 bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleChangeSlide(sl.index)}
                      className="w-full text-left cursor-pointer block"
                    >
                      <div className="relative aspect-video rounded-xl overflow-hidden bg-white border border-slate-200">
                        <img
                          src={sl.thumbUrl || sl.imageUrl}
                          alt={`สไลด์ ${sl.index}`}
                          className="w-full h-full object-contain"
                        />
                        <span
                          className={`absolute top-1 left-1 px-1.5 py-0.5 rounded-md text-[10px] font-black ${
                            isActive ? 'bg-rose-600 text-white' : 'bg-slate-900/75 text-white'
                          }`}
                        >
                          #{sl.index}
                        </span>
                        {session?.slideQuestions?.[String(sl.index)] && (
                          <span
                            className={`absolute bottom-1 left-1 px-1.5 py-0.5 rounded-md text-[9px] font-black text-white shadow ${
                              session.slideQuestions[String(sl.index)].type === 'mcq'
                                ? 'bg-rose-600'
                                : 'bg-sky-600'
                            }`}
                          >
                            {session.slideQuestions[String(sl.index)].type === 'mcq' ? '❓ A-D' : '✍️ อัตนัย'}
                          </span>
                        )}
                        {respCount > 0 && (
                          <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-md bg-emerald-600 text-white text-[9px] font-bold">
                            {respCount} ตอบ
                          </span>
                        )}
                      </div>
                    </button>
                    <button
                      type="button"
                      disabled={isDeletingSlides}
                      onClick={() => handleDeleteSlide(sl.index)}
                      className="absolute top-2.5 right-2.5 p-1 rounded-lg bg-white/95 hover:bg-rose-600 text-rose-600 hover:text-white border border-rose-200 shadow-sm opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-all cursor-pointer"
                      title={`ลบสไลด์หน้า #${sl.index}`}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Center/Right: Stage + Interactive Results */}
        <div className="lg:col-span-9 space-y-5">
          {/* Slide Stage & Controls */}
          <div className="bg-slate-900 rounded-3xl p-4 sm:p-5 shadow-xl border border-slate-800 space-y-4">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <div className="font-bold truncate">
                📊 {session?.title || `สื่อการสอนห้อง ${selectedClass}`}
              </div>
              <div className="font-mono bg-slate-800 px-3 py-1 rounded-full text-slate-200 shrink-0">
                หน้า {totalSlides > 0 ? currentSlideNum : 0} / {totalSlides}
              </div>
            </div>

            {currentSlideObj ? (
              <div className="relative bg-white rounded-2xl overflow-hidden shadow-inner flex items-center justify-center min-h-[260px] sm:min-h-[420px]">
                <img
                  src={currentSlideObj.imageUrl}
                  alt={`Slide ${currentSlideObj.index}`}
                  className="max-h-[62vh] w-auto object-contain mx-auto"
                />
              </div>
            ) : (
              <div className="rounded-2xl border-2 border-dashed border-slate-700 bg-slate-900/60 py-16 px-6 text-center space-y-4">
                <div className="w-16 h-16 rounded-2xl bg-slate-800 text-amber-400 flex items-center justify-center mx-auto text-3xl">
                  📑
                </div>
                <div>
                  <h3 className="text-white font-bold text-base">เริ่มต้นบทเรียนแบบ Interactive</h3>
                  <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                    อัปโหลดไฟล์นำเสนอ (.pdf) หรือรูปสไลด์ เพื่อฉายขึ้นหน้าจอให้นักเรียนดูและโต้ตอบคำถามแบบเรียลไทม์
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-600 hover:to-amber-600 text-white text-xs font-black shadow-lg cursor-pointer"
                >
                  <FileUp className="w-4 h-4" />
                  <span>เลือกไฟล์ .PDF หรือรูปภาพสไลด์</span>
                </button>
              </div>
            )}

            {/* Presenter Prev / Next / Present Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="button"
                disabled={currentSlideNum <= 1 || totalSlides === 0}
                onClick={() => handleChangeSlide(currentSlideNum - 1)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>ย้อนกลับ</span>
              </button>

              <div className="flex items-center gap-2">
                {totalSlides > 0 && (
                  <button
                    type="button"
                    onClick={startPresenting}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 text-xs font-black shadow-lg transition-all active:scale-95 cursor-pointer"
                  >
                    <MonitorPlay className="w-4 h-4" />
                    <span>เริ่มนำเสนอเต็มจอ (Present)</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                disabled={currentSlideNum >= totalSlides || totalSlides === 0}
                onClick={() => handleChangeSlide(currentSlideNum + 1)}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-bold shadow-md transition-colors cursor-pointer"
              >
                <span>สไลด์ถัดไป</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Live MCQ Real-time Bar Chart */}
          {session?.activeTool === 'mcq' && (
            <div className="bg-white rounded-3xl p-5 shadow-sm border border-rose-200/80 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700">
                      ปรนัย A / B / C / D
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                        session.isQuestionOpen
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {session.isQuestionOpen ? '● กำลังเปิดรับคำตอบ' : 'ปิดรับคำตอบแล้ว'}
                    </span>
                  </div>
                  <h3 className="text-base font-black text-slate-800 mt-1">
                    {session.questionPrompt || `ผลตอบคำถามสไลด์ที่ ${currentSlideNum}`}
                  </h3>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-slate-500">
                    ตอบแล้ว {mcqStats.total} / {participants.length} คน
                  </span>
                  {!session.isQuestionOpen &&
                    session.mcqCorrectOption &&
                    mcqStats.list.some(
                      (r) => r.answer === session.mcqCorrectOption && r.starsAwarded === 0
                    ) && (
                      <button
                        type="button"
                        onClick={handleAwardCorrectResponders}
                        className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black cursor-pointer shadow-sm"
                      >
                        ⭐ ให้ดาวคนตอบถูกทั้งหมด (+1)
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={() => setShowMcqResponders((v) => !v)}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    {showMcqResponders ? 'ซ่อนรายชื่อ' : 'ดูรายชื่อ + ให้ดาว'}
                  </button>
                </div>
              </div>

              {/* Vertical / Horizontal Real-time Bar Chart */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {mcqStats.options.map((opt) => {
                  const count = mcqStats.counts[opt] || 0;
                  const pct = mcqStats.total > 0 ? Math.round((count / mcqStats.total) * 100) : 0;
                  const style = MCQ_BAR_COLORS[opt] || MCQ_BAR_COLORS.A;
                  const choiceText = session.mcqChoiceLabels?.[opt];
                  const revealCorrect = !session.isQuestionOpen && session.mcqCorrectOption === opt;
                  return (
                    <div
                      key={opt}
                      className={`p-3.5 rounded-2xl border ${style.border} ${style.bg} space-y-2 ${
                        revealCorrect ? 'ring-2 ring-emerald-500' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs font-black">
                        <span className={`text-sm ${style.text} flex items-center gap-1.5 min-w-0`}>
                          <span className="truncate">
                            ตัวเลือก {opt}
                            {choiceText ? `: ${choiceText}` : ''}
                          </span>
                          {revealCorrect && (
                            <span className="shrink-0 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px]">
                              ✓ เฉลย
                            </span>
                          )}
                        </span>
                        <span className="text-slate-700 shrink-0">
                          {count} คน ({pct}%)
                        </span>
                      </div>
                      <div className="w-full h-3.5 bg-white/80 rounded-full overflow-hidden border border-white">
                        <div
                          className={`h-full ${style.fill} rounded-full transition-all duration-500`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {showMcqResponders && mcqStats.list.length > 0 && (
                <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                  {mcqStats.list.map((resp) => {
                    const isCorrect =
                      !session.isQuestionOpen &&
                      Boolean(session.mcqCorrectOption) &&
                      resp.answer === session.mcqCorrectOption;
                    const isWrong =
                      !session.isQuestionOpen &&
                      Boolean(session.mcqCorrectOption) &&
                      resp.answer !== session.mcqCorrectOption;
                    return (
                      <div
                        key={resp.id}
                        className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-xs ${
                          isCorrect
                            ? 'bg-emerald-50 border-emerald-300'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-800 truncate">
                            #{resp.studentNumber} {resp.studentName}
                          </div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                            <span>
                              ตอบ: <strong className="text-rose-600">{resp.answer}</strong>
                            </span>
                            {isCorrect && (
                              <span className="font-black text-emerald-700">✓ ถูก</span>
                            )}
                            {isWrong && <span className="font-bold text-slate-400">✗</span>}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleAwardStar(resp.participantId, resp.id)}
                          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-800 font-bold text-[11px] cursor-pointer"
                        >
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                          <span>+{resp.starsAwarded}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Live Short Answer Cards */}
          {session?.activeTool === 'short_answer' && (
            <div className="bg-white rounded-3xl p-5 shadow-sm border border-sky-200/80 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-700">
                      คำถามอัตนัย (ข้อความสด)
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                        session.isQuestionOpen
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {session.isQuestionOpen ? '● กำลังเปิดรับคำตอบ' : 'ปิดรับคำตอบแล้ว'}
                    </span>
                  </div>
                  <h3 className="text-base font-black text-slate-800 mt-1">
                    {session.questionPrompt || `คำตอบจากนักเรียน (สไลด์ที่ ${currentSlideNum})`}
                  </h3>
                </div>
                <span className="text-xs font-bold text-slate-500">
                  ส่งแล้ว {shortAnswerList.length} ข้อความ
                </span>
              </div>

              {shortAnswerList.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400 border-2 border-dashed border-slate-200 rounded-2xl">
                  รอคำตอบจากนักเรียน... เมื่อนักเรียนพิมพ์ส่ง ข้อความจะเด้งขึ้นมาที่นี่ทันที
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {shortAnswerList.map((resp) => (
                    <div
                      key={resp.id}
                      className="rounded-2xl p-4 bg-gradient-to-br from-sky-50/70 to-indigo-50/50 border border-sky-200 shadow-sm flex flex-col justify-between gap-3"
                    >
                      <p className="text-sm font-semibold text-slate-800 leading-relaxed break-words">
                        &ldquo;{resp.answer}&rdquo;
                      </p>

                      <div className="flex items-center justify-between pt-2 border-t border-sky-200/60 text-xs">
                        <div className="font-bold text-slate-700 truncate">
                          #{resp.studentNumber} {resp.studentName}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleAwardStar(resp.participantId, resp.id)}
                          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-800 font-black text-[11px] transition-transform active:scale-90 cursor-pointer"
                          title="ให้ 1 ดาวสำหรับคำตอบนี้"
                        >
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                          <span>ให้ดาว ({resp.starsAwarded})</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Online Students & Star Leaderboard */}
          <div className="bg-white rounded-3xl p-5 shadow-sm border border-slate-200/80 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-slate-800 flex items-center gap-2">
                  <Star className="w-4 h-4 fill-amber-400 text-amber-500" />
                  <span>รายชื่อนักเรียนในห้อง & กระดานดาวสะสม ({participants.length} คน)</span>
                </h3>
                <span className="text-[11px] text-slate-400">คลิก +1 เพื่อให้ดาวเสริมแรงได้ทันที</span>
              </div>

              {(participants.length > 0 || responses.length > 0) && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isClearingBoard}
                    onClick={handleResetStars}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 disabled:opacity-50 text-amber-800 border border-amber-200 text-xs font-bold transition-colors cursor-pointer"
                    title="รีเซ็ตคะแนนดาวของทุกคนเป็น 0 โดยคงรายชื่อไว้"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isClearingBoard ? 'animate-spin' : ''}`} />
                    <span>รีเซ็ตดาว (0)</span>
                  </button>
                  <button
                    type="button"
                    disabled={isClearingBoard}
                    onClick={handleClearLeaderboard}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 disabled:opacity-50 text-rose-700 border border-rose-200 text-xs font-bold transition-colors cursor-pointer"
                    title="เคลียร์รายชื่อนักเรียน ดาวสะสม และคำตอบทั้งหมดออก"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>เคลียร์กระดาน</span>
                  </button>
                </div>
              )}
            </div>

            {participants.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400 bg-slate-50 rounded-2xl border border-slate-100">
                ยังไม่มีนักเรียนเชื่อมต่อเข้าห้อง <strong>{roomCode}</strong> — กดปุ่ม &ldquo;QR เข้าห้อง&rdquo; ให้นักเรียนสแกนได้เลย
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {participants.map((p) => (
                  <div
                    key={p.id}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs"
                  >
                    <span className="font-black text-slate-600">#{p.studentNumber}</span>
                    <span className="font-bold text-slate-800">{p.name}</span>
                    <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-black text-[11px]">
                      ⭐ {p.stars}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleAwardStar(p.id)}
                      className="px-1.5 py-0.5 rounded-lg bg-amber-400 hover:bg-amber-500 text-slate-950 font-black text-[10px] cursor-pointer"
                      title={`ให้ดาว ${p.name} +1`}
                    >
                      +1
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* True Fullscreen Presentation Mode via Portal (fills 100vw x 100vh cleanly) */}
      {isPresenting &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[9999] w-screen h-screen bg-[#06080d] text-white overflow-hidden select-none">
            {/* Full-Viewport Edge-to-Edge Slide Canvas */}
            <div className="w-full h-full flex items-center justify-center">
              {currentSlideObj ? (
                <img
                  src={currentSlideObj.imageUrl}
                  alt={`Slide ${currentSlideObj.index}`}
                  className="w-full h-full object-contain"
                />
              ) : (
                <div className="text-slate-400 text-sm">ไม่มีสไลด์สำหรับแสดงผล</div>
              )}
            </div>

            {/* Subtle Left/Right Navigation Edges */}
            <button
              type="button"
              disabled={currentSlideNum <= 1}
              onClick={() => handleChangeSlide(currentSlideNum - 1)}
              className="hidden md:flex fixed left-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-slate-950/45 hover:bg-slate-900/85 disabled:opacity-15 backdrop-blur-md items-center justify-center text-white border border-white/15 transition-all opacity-40 hover:opacity-100 cursor-pointer z-20"
              title="ย้อนกลับ (←)"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
            <button
              type="button"
              disabled={currentSlideNum >= totalSlides}
              onClick={() => handleChangeSlide(currentSlideNum + 1)}
              className="hidden md:flex fixed right-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-slate-950/45 hover:bg-slate-900/85 disabled:opacity-15 backdrop-blur-md items-center justify-center text-white border border-white/15 transition-all opacity-40 hover:opacity-100 cursor-pointer z-20"
              title="สไลด์ถัดไป (→)"
            >
              <ChevronRight className="w-6 h-6" />
            </button>

            {/* Top-Left Subtle Status + Optional Running Timer */}
            <div className="fixed top-4 left-4 flex items-center gap-2 z-20">
              <div className="px-3 py-1.5 rounded-full bg-slate-950/60 backdrop-blur-xl border border-white/15 text-xs font-bold text-slate-200 flex items-center gap-2 shadow-lg">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>
                  สไลด์ {currentSlideNum} / {totalSlides}
                </span>
              </div>
              {session?.timerEndAt && (
                <div
                  className={`px-3 py-1.5 rounded-full backdrop-blur-xl border font-mono font-black text-xs flex items-center gap-1.5 shadow-lg ${
                    remainingTimerSec === 0
                      ? 'bg-rose-600/90 border-rose-400 text-white animate-pulse'
                      : 'bg-amber-400/95 border-amber-300 text-slate-950'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>{formatClock(remainingTimerSec)}</span>
                  <button
                    type="button"
                    onClick={() => handleAddTimerSeconds(30)}
                    className="ml-1 px-1.5 py-0.5 rounded-full bg-black/15 hover:bg-black/25 text-[10px] font-black cursor-pointer"
                  >
                    +30วิ
                  </button>
                  <button
                    type="button"
                    onClick={handleStopTimer}
                    className="p-0.5 rounded-full bg-black/15 hover:bg-black/25 cursor-pointer"
                    title="ปิดเวลา"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>

            {/* Top-Right Compact Circular Menu Button (รหัสห้อง / QR / รายชื่อนักเรียน) */}
            <div className="fixed top-4 right-4 z-40">
              <button
                type="button"
                onClick={() => setShowCircularMenu((v) => !v)}
                className="relative w-12 h-12 rounded-full bg-slate-950/70 hover:bg-slate-900/95 backdrop-blur-xl border border-white/20 text-white shadow-2xl flex items-center justify-center transition-all hover:scale-105 active:scale-95 cursor-pointer"
                title="เมนูห้องเรียน: ดูรหัสห้อง QR และรายชื่อนักเรียน"
              >
                {showCircularMenu ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
                <span className="absolute -top-1 -right-1 min-w-[22px] h-[22px] px-1 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-black flex items-center justify-center border-2 border-[#06080d] shadow">
                  {participants.length}
                </span>
              </button>

              {showCircularMenu && (
                <div className="absolute top-14 right-0 w-[min(92vw,340px)] max-h-[78vh] bg-white text-slate-900 border border-slate-200 rounded-3xl shadow-2xl overflow-hidden flex flex-col animate-fadeIn">
                  <div className="p-2 bg-slate-100 border-b border-slate-200 flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCircularMenuTab('room')}
                      className={`flex-1 py-2 px-3 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        circularMenuTab === 'room'
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'text-slate-600 hover:bg-white/80'
                      }`}
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>รหัสห้อง &amp; QR</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCircularMenuTab('students')}
                      className={`flex-1 py-2 px-3 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        circularMenuTab === 'students'
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'text-slate-600 hover:bg-white/80'
                      }`}
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>นักเรียน ({participants.length})</span>
                    </button>
                  </div>

                  {circularMenuTab === 'room' ? (
                    <div className="p-4 text-center space-y-3 overflow-y-auto bg-white">
                      <div>
                        <div className="text-[11px] font-bold text-slate-500">
                          รหัสห้องเรียน • {selectedClass}
                        </div>
                        <div className="mt-1 flex items-center justify-center gap-2">
                          <span className="font-mono text-3xl font-black tracking-[0.2em] text-indigo-700">
                            {roomCode}
                          </span>
                          <button
                            type="button"
                            onClick={handleCopyCode}
                            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                            title="คัดลอกรหัสห้อง"
                          >
                            {copiedCode ? (
                              <Check className="w-4 h-4 text-emerald-600" />
                            ) : (
                              <Copy className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      <div className="inline-block p-3 bg-slate-50 border border-slate-200 rounded-2xl shadow-sm">
                        <QRCodeSVG value={studentJoinUrl} size={148} />
                      </div>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={handleCopyJoinUrl}
                          className="flex-1 py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                        >
                          {copiedLink ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedLink ? 'คัดลอกแล้ว' : 'คัดลอกลิงก์'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowCircularMenu(false);
                            setShowQrModal(true);
                          }}
                          className="py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Maximize2 className="w-3.5 h-3.5" />
                          <span>ขยาย QR</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="p-3 space-y-2.5 overflow-y-auto max-h-[55vh] bg-white">
                      <div className="flex items-center justify-between gap-2 px-1">
                        <span className="text-[11px] font-bold text-slate-600">
                          ออนไลน์ {participants.length} คน
                        </span>
                        <div className="flex items-center gap-1.5">
                          {participants.length > 0 && (
                            <button
                              type="button"
                              disabled={isClearingBoard}
                              onClick={handleClearLeaderboard}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-rose-50 hover:bg-rose-100 disabled:opacity-50 text-rose-700 border border-rose-200 text-[11px] font-bold cursor-pointer"
                              title="เคลียร์กระดานดาวสะสมและรายชื่อ"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>เคลียร์</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={handleRandomPick}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 text-[11px] font-black cursor-pointer"
                          >
                            <Shuffle className="w-3 h-3" />
                            <span>สุ่มชื่อ</span>
                          </button>
                        </div>
                      </div>

                      {participants.length === 0 ? (
                        <div className="py-8 text-center text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-2xl">
                          ยังไม่มีนักเรียนเข้าห้อง {roomCode}
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          {participants.map((p) => (
                            <div
                              key={p.id}
                              className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-800"
                            >
                              <div className="min-w-0 flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                                <span className="font-mono text-slate-500 font-bold">
                                  #{p.studentNumber}
                                </span>
                                <span className="font-bold text-slate-900 truncate">{p.name}</span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className="text-[11px] font-black text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">
                                  ⭐ {p.stars}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleAwardStar(p.id)}
                                  className="px-2 py-0.5 rounded-lg bg-amber-400 hover:bg-amber-500 text-slate-950 font-black text-[10px] cursor-pointer"
                                  title="ให้ดาว +1"
                                >
                                  +1
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="p-2.5 bg-slate-50 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={stopPresenting}
                      className="w-full py-2 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                    >
                      <X className="w-4 h-4" />
                      <span>ออกจากการนำเสนอ (ESC)</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Picked Student Celebration Toast (Top Center) */}
            {session?.pickedParticipantName && (
              <div className="fixed top-4 left-1/2 -translate-x-1/2 z-30 bg-gradient-to-r from-amber-400 via-orange-400 to-rose-500 text-slate-950 rounded-full px-4 py-2 shadow-2xl flex items-center gap-3 animate-fadeIn">
                <span className="text-lg">🎉</span>
                <div className="text-xs sm:text-sm font-black">
                  สุ่มได้: {session.pickedParticipantName}
                </div>
                {session.pickedParticipantId && (
                  <button
                    type="button"
                    onClick={() => handleAwardStar(session.pickedParticipantId!)}
                    className="px-2.5 py-1 rounded-full bg-white hover:bg-amber-50 text-amber-700 font-black text-xs shadow cursor-pointer"
                  >
                    ⭐ +1
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    presentationService.updateSession(roomCode, {
                      pickedParticipantId: null,
                      pickedParticipantName: null,
                    })
                  }
                  className="p-1 rounded-full bg-black/15 hover:bg-black/25 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Floating Student Response Cards Overlay (การ์ดดูคำตอบนักเรียน) */}
            {showResponsesCard && (
              <div className="fixed inset-x-3 bottom-20 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 w-auto sm:w-[min(92vw,900px)] max-h-[72vh] bg-white text-slate-900 border border-slate-200 rounded-3xl shadow-2xl flex flex-col overflow-hidden z-30 animate-fadeIn">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`text-[11px] font-black px-2.5 py-0.5 rounded-full ${
                          session?.activeTool === 'short_answer'
                            ? 'bg-sky-100 text-sky-700 border border-sky-200'
                            : 'bg-rose-100 text-rose-700 border border-rose-200'
                        }`}
                      >
                        {session?.activeTool === 'short_answer'
                          ? '💬 คำตอบอัตนัย'
                          : '📊 คำตอบปรนัย A-D'}
                      </span>
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                          session?.isQuestionOpen
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {session?.isQuestionOpen ? '● กำลังเปิดรับคำตอบ' : 'ปิดรับคำตอบแล้ว'}
                      </span>
                      <span className="text-xs font-bold text-slate-600">
                        ตอบแล้ว {slideResponses.length} / {participants.length} คน
                      </span>
                    </div>
                    {(session?.questionPrompt || savedQuestionForSlide?.prompt) && (
                      <div className="text-sm font-black text-slate-900 mt-1 truncate">
                        {session?.questionPrompt || savedQuestionForSlide?.prompt}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                    {session?.activeTool === 'mcq' &&
                      !session.isQuestionOpen &&
                      session.mcqCorrectOption &&
                      mcqStats.list.some(
                        (r) => r.answer === session.mcqCorrectOption && r.starsAwarded === 0
                      ) && (
                        <button
                          type="button"
                          onClick={handleAwardCorrectResponders}
                          className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-black cursor-pointer shadow-sm"
                        >
                          ⭐ ให้ดาวคนตอบถูกทั้งหมด
                        </button>
                      )}
                    {session?.activeTool !== 'none' && (
                      <button
                        type="button"
                        onClick={() =>
                          handleToggleTool(
                            session?.activeTool === 'short_answer' ? 'short_answer' : 'mcq'
                          )
                        }
                        className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer ${
                          session?.isQuestionOpen
                            ? 'bg-rose-600 hover:bg-rose-700 text-white'
                            : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        }`}
                      >
                        {session?.isQuestionOpen ? '⏹ ปิดรับคำตอบ' : '▶ เปิดรับอีกครั้ง'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowResponsesCard(false)}
                      className="p-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 cursor-pointer"
                      title="ซ่อนการ์ดคำตอบ"
                    >
                      <ChevronDown className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="p-4 overflow-y-auto space-y-4 bg-white">
                  {session?.activeTool === 'mcq' && (
                    <>
                      {/* 4 Choice Summary Pills */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {mcqStats.options.map((opt) => {
                          const count = mcqStats.counts[opt] || 0;
                          const pct =
                            mcqStats.total > 0 ? Math.round((count / mcqStats.total) * 100) : 0;
                          const style = MCQ_BAR_COLORS[opt] || MCQ_BAR_COLORS.A;
                          const choiceText = session.mcqChoiceLabels?.[opt];
                          const revealCorrect =
                            !session.isQuestionOpen && session.mcqCorrectOption === opt;
                          return (
                            <div
                              key={opt}
                              className={`border rounded-2xl p-3 space-y-1.5 ${
                                revealCorrect
                                  ? 'bg-emerald-50 border-emerald-400 ring-2 ring-emerald-400'
                                  : `${style.bg} ${style.border}`
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1 text-xs font-black">
                                <span className={`${style.text} text-sm flex items-center gap-1 min-w-0`}>
                                  <span>{opt}</span>
                                  {revealCorrect && (
                                    <span className="px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px]">
                                      ✓ เฉลย
                                    </span>
                                  )}
                                </span>
                                <span className="text-slate-700 shrink-0">
                                  {count} ({pct}%)
                                </span>
                              </div>
                              {choiceText && (
                                <div className="text-[11px] text-slate-600 font-semibold truncate">
                                  {choiceText}
                                </div>
                              )}
                              <div className="h-2.5 bg-white rounded-full overflow-hidden border border-slate-200/70">
                                <div
                                  className={`h-full ${style.fill} transition-all duration-300`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Student MCQ Response Cards */}
                      {mcqStats.list.length === 0 ? (
                        <div className="py-6 text-center text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-300 rounded-2xl">
                          รอคำตอบจากนักเรียน... เมื่อนักเรียนเลือก A / B / C / D การ์ดคำตอบจะแสดงที่นี่ทันที
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                          {mcqStats.list.map((resp) => {
                            const style = MCQ_BAR_COLORS[resp.answer] || MCQ_BAR_COLORS.A;
                            const isCorrect =
                              !session.isQuestionOpen &&
                              Boolean(session.mcqCorrectOption) &&
                              resp.answer === session.mcqCorrectOption;
                            return (
                              <div
                                key={resp.id}
                                className={`rounded-2xl p-3 border flex flex-col justify-between gap-2.5 ${
                                  isCorrect
                                    ? 'bg-emerald-50 border-emerald-300'
                                    : 'bg-slate-50 border-slate-200'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5">
                                    <span
                                      className={`w-8 h-8 rounded-xl ${style.fill} text-white font-black text-sm flex items-center justify-center shadow`}
                                    >
                                      {resp.answer}
                                    </span>
                                    {isCorrect && (
                                      <span className="text-[10px] font-black text-emerald-700">
                                        ✓ ถูก
                                      </span>
                                    )}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleAwardStar(resp.participantId, resp.id)}
                                    className="px-2 py-1 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-800 font-black text-[11px] cursor-pointer"
                                  >
                                    ⭐ +{resp.starsAwarded}
                                  </button>
                                </div>
                                <div className="text-xs font-bold text-slate-800 truncate">
                                  #{resp.studentNumber} {resp.studentName}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}

                  {session?.activeTool === 'short_answer' && (
                    <>
                      {shortAnswerList.length === 0 ? (
                        <div className="py-8 text-center text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-300 rounded-2xl">
                          รอคำตอบจากนักเรียน... เมื่อนักเรียนส่งข้อความ การ์ดคำตอบจะเด้งขึ้นมาที่นี่ทันที
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                          {shortAnswerList.map((resp) => (
                            <div
                              key={resp.id}
                              className="rounded-2xl p-3.5 bg-sky-50/70 border border-sky-200 flex flex-col justify-between gap-3"
                            >
                              <p className="text-sm font-semibold text-slate-900 leading-relaxed break-words">
                                &ldquo;{resp.answer}&rdquo;
                              </p>
                              <div className="flex items-center justify-between pt-2 border-t border-sky-200/70 text-xs">
                                <span className="font-bold text-slate-700 truncate">
                                  #{resp.studentNumber} {resp.studentName}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleAwardStar(resp.participantId, resp.id)}
                                  className="shrink-0 px-2.5 py-1 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-800 font-black text-[11px] cursor-pointer"
                                >
                                  ⭐ ให้ดาว ({resp.starsAwarded})
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}

                  {session?.activeTool === 'none' && (
                    <div className="py-6 text-center text-xs text-slate-600 space-y-2 bg-slate-50 rounded-2xl border border-slate-200">
                      <div>ยังไม่ได้เปิดคำถามบนสไลด์นี้</div>
                      {savedQuestionForSlide && (
                        <button
                          type="button"
                          onClick={handleLaunchSavedQuestion}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>เปิดคำถามที่บันทึกไว้สำหรับสไลด์นี้</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Minimal Centered Floating Bottom Dock */}
            <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 max-w-[96vw]">
              {isDockCollapsed ? (
                <button
                  type="button"
                  onClick={() => setIsDockCollapsed(false)}
                  className="px-4 py-2 rounded-full bg-slate-950/75 hover:bg-slate-950/95 backdrop-blur-2xl border border-white/20 text-xs font-bold text-slate-200 shadow-2xl flex items-center gap-2 cursor-pointer"
                >
                  <span>
                    หน้า {currentSlideNum}/{totalSlides}
                  </span>
                  <span className="text-indigo-300">• แสดงเครื่องมือ</span>
                </button>
              ) : (
                <div className="px-2.5 py-1.5 rounded-full bg-slate-950/75 hover:bg-slate-950/95 backdrop-blur-2xl border border-white/15 shadow-2xl flex items-center gap-1 sm:gap-1.5 overflow-x-auto no-scrollbar">
                  <button
                    type="button"
                    disabled={currentSlideNum <= 1}
                    onClick={() => handleChangeSlide(currentSlideNum - 1)}
                    className="p-2 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30 cursor-pointer"
                    title="สไลด์ก่อนหน้า (←)"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="font-mono text-xs font-black px-2 text-slate-200 whitespace-nowrap">
                    {currentSlideNum}/{totalSlides}
                  </span>
                  <button
                    type="button"
                    disabled={currentSlideNum >= totalSlides}
                    onClick={() => handleChangeSlide(currentSlideNum + 1)}
                    className="p-2 rounded-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-30 cursor-pointer"
                    title="สไลด์ถัดไป (→)"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>

                  <div className="w-px h-5 bg-white/15 mx-0.5 shrink-0" />

                  {/* 1-Click Saved Question Launcher or Open/Close Toggle */}
                  {session?.isQuestionOpen ? (
                    <button
                      type="button"
                      onClick={() =>
                        handleToggleTool(
                          session.activeTool === 'short_answer' ? 'short_answer' : 'mcq'
                        )
                      }
                      className="px-3 py-1.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-black flex items-center gap-1 whitespace-nowrap animate-pulse cursor-pointer"
                    >
                      <Square className="w-3 h-3" />
                      <span>ปิดคำถาม</span>
                    </button>
                  ) : savedQuestionForSlide ? (
                    <button
                      type="button"
                      onClick={handleLaunchSavedQuestion}
                      className="px-3.5 py-1.5 rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 text-xs font-black flex items-center gap-1.5 whitespace-nowrap shadow-md cursor-pointer"
                    >
                      <Play className="w-3 h-3" />
                      <span>
                        เปิดคำถามสไลด์นี้ ({savedQuestionForSlide.type === 'mcq' ? 'A-D' : 'อัตนัย'})
                      </span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => handleToggleTool('mcq')}
                        className="px-2.5 py-1.5 rounded-full bg-white/10 hover:bg-rose-500/80 text-rose-200 hover:text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                      >
                        A-D
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleTool('short_answer')}
                        className="px-2.5 py-1.5 rounded-full bg-white/10 hover:bg-sky-500/80 text-sky-200 hover:text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                      >
                        อัตนัย
                      </button>
                    </>
                  )}

                  {/* Student Response Cards Toggle */}
                  <button
                    type="button"
                    onClick={() => setShowResponsesCard((v) => !v)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
                      showResponsesCard
                        ? 'bg-sky-500 text-slate-950 font-black'
                        : slideResponses.length > 0
                        ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40'
                        : 'bg-white/10 hover:bg-white/20 text-slate-200'
                    }`}
                  >
                    <ClipboardList className="w-3.5 h-3.5" />
                    <span>คำตอบ ({slideResponses.length})</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleRandomPick}
                    className="p-2 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer shrink-0"
                    title="สุ่มชื่อนักเรียน"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      session?.timerEndAt ? handleStopTimer() : handleStartTimer(60)
                    }
                    className={`p-2 rounded-full cursor-pointer shrink-0 ${
                      session?.timerEndAt
                        ? 'bg-rose-500/80 hover:bg-rose-500 text-white'
                        : 'bg-white/10 hover:bg-white/20 text-emerald-300'
                    }`}
                    title={session?.timerEndAt ? 'ปิดตัวจับเวลา' : 'จับเวลา 1 นาที'}
                  >
                    <Clock className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsDockCollapsed(true)}
                    className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-slate-300 cursor-pointer shrink-0"
                    title="ซ่อนแถบเครื่องมือชั่วคราว"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={stopPresenting}
                    className="p-2 rounded-full bg-rose-600/90 hover:bg-rose-500 text-white cursor-pointer shrink-0"
                    title="ออกจากการนำเสนอ (ESC)"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>,
          document.body
        )}

      {/* QR Code Modal for Student Join (via Portal so it renders above fullscreen) */}
      {showQrModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm animate-fadeIn">
            <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-slate-200 text-center space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-black text-slate-900 text-base">สแกนเข้าห้องเรียนสด</h3>
                <button
                  type="button"
                  onClick={() => setShowQrModal(false)}
                  className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 inline-block">
                <QRCodeSVG value={studentJoinUrl} size={200} />
              </div>

              <div>
                <div className="text-xs text-slate-500">รหัสห้องเรียน 6 หลัก (Room Code)</div>
                <div className="font-mono text-3xl font-black text-indigo-700 tracking-widest mt-1">
                  {roomCode}
                </div>
              </div>

              <button
                type="button"
                onClick={handleCopyJoinUrl}
                className="w-full py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copiedLink ? <CheckCircle2 className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copiedLink ? 'คัดลอกลิงก์แล้ว!' : 'คัดลอกลิงก์สำหรับนักเรียน'}</span>
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
