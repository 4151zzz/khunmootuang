import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  onSnapshot,
  setDoc,
  Unsubscribe,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  PresentationParticipant,
  PresentationResponse,
  PresentationSession,
  PresentationSlide,
  SlideQuestionConfig,
} from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

const SESSIONS_COLLECTION = 'presentation_sessions';
const ACTIVE_ROOMS_DOC = doc(db, 'classroom_data', 'activePresentationByClass');
const MAX_SLIDE_DATAURL_CHARS = 320_000;

const slideMemoryCache = new Map<string, PresentationSlide>();

function clearRoomSlideCache(roomCode: string) {
  const prefix = `${roomCode.trim()}_`;
  for (const key of Array.from(slideMemoryCache.keys())) {
    if (key.startsWith(prefix)) {
      slideMemoryCache.delete(key);
    }
  }
}

function sanitizeForFirestore<T>(data: T): T {
  return JSON.parse(JSON.stringify(data));
}

function encodeCanvasToJpegUnderLimit(canvas: HTMLCanvasElement, maxChars: number): string {
  const qualities = [0.76, 0.64, 0.52, 0.4];
  let url = canvas.toDataURL('image/jpeg', qualities[0]);
  for (let i = 1; i < qualities.length && url.length > maxChars; i++) {
    url = canvas.toDataURL('image/jpeg', qualities[i]);
  }
  return url;
}

function makeThumbnailDataUrl(sourceCanvas: HTMLCanvasElement, maxWidth = 240): string {
  const scale = Math.min(1, maxWidth / Math.max(sourceCanvas.width, 1));
  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = Math.max(1, Math.round(sourceCanvas.width * scale));
  thumbCanvas.height = Math.max(1, Math.round(sourceCanvas.height * scale));
  const ctx = thumbCanvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, thumbCanvas.width, thumbCanvas.height);
    ctx.drawImage(sourceCanvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
  }
  return thumbCanvas.toDataURL('image/jpeg', 0.62);
}

export const presentationService = {
  generateRoomCode(): string {
    return String(Math.floor(100000 + Math.random() * 900000));
  },

  async createSession(classroom: string, title = 'สไลด์การสอนแบบโต้ตอบ'): Promise<PresentationSession> {
    let roomCode = this.generateRoomCode();
    for (let attempt = 0; attempt < 5; attempt++) {
      const existing = await getDoc(doc(db, SESSIONS_COLLECTION, roomCode));
      if (!existing.exists()) break;
      roomCode = this.generateRoomCode();
    }

    const now = Date.now();
    const session: PresentationSession = {
      roomCode,
      classroom,
      title,
      totalSlides: 0,
      currentSlide: 1,
      activeTool: 'none',
      questionPrompt: '',
      mcqOptions: ['A', 'B', 'C', 'D'],
      mcqChoiceLabels: {},
      mcqCorrectOption: null,
      isQuestionOpen: false,
      isPresenting: false,
      slideQuestions: {},
      timerEndAt: null,
      timerDurationSec: 60,
      pickedParticipantId: null,
      pickedParticipantName: null,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };

    await setDoc(doc(db, SESSIONS_COLLECTION, roomCode), sanitizeForFirestore(session));
    await this.setActiveRoomForClass(classroom, roomCode);
    return session;
  },

  async setActiveRoomForClass(classroom: string, roomCode: string): Promise<void> {
    try {
      const snap = await getDoc(ACTIVE_ROOMS_DOC);
      const current =
        snap.exists() && snap.data()?.data && typeof snap.data()?.data === 'object'
          ? (snap.data().data as Record<string, string>)
          : {};
      const next = { ...current, [classroom]: roomCode };
      await setDoc(ACTIVE_ROOMS_DOC, { data: next, updatedAt: Date.now() }, { merge: true });
    } catch (err) {
      console.warn('setActiveRoomForClass warning:', err);
    }
  },

  subscribeActiveRoomsByClass(callback: (rooms: Record<string, string>) => void): Unsubscribe {
    return onSnapshot(
      ACTIVE_ROOMS_DOC,
      (snap) => {
        if (snap.exists() && snap.data()?.data && typeof snap.data()?.data === 'object') {
          callback(snap.data().data as Record<string, string>);
        } else {
          callback({});
        }
      },
      (err) => console.warn('subscribeActiveRoomsByClass warning:', err)
    );
  },

  subscribeSession(roomCode: string, callback: (session: PresentationSession | null) => void): Unsubscribe {
    const clean = roomCode.trim();
    if (!clean) {
      callback(null);
      return () => {};
    }
    return onSnapshot(
      doc(db, SESSIONS_COLLECTION, clean),
      (snap) => {
        callback(snap.exists() ? (snap.data() as PresentationSession) : null);
      },
      (err) => {
        console.warn('subscribeSession warning:', err);
        callback(null);
      }
    );
  },

  subscribeSlides(roomCode: string, callback: (slides: PresentationSlide[]) => void): Unsubscribe {
    const clean = roomCode.trim();
    if (!clean) {
      callback([]);
      return () => {};
    }
    return onSnapshot(
      collection(db, SESSIONS_COLLECTION, clean, 'slides'),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as PresentationSlide)
          .sort((a, b) => a.index - b.index);
        list.forEach((s) => slideMemoryCache.set(`${clean}_${s.index}`, s));
        callback(list);
      },
      (err) => console.warn('subscribeSlides warning:', err)
    );
  },

  async getSlide(roomCode: string, slideIndex: number): Promise<PresentationSlide | null> {
    const clean = roomCode.trim();
    if (!clean || slideIndex < 1) return null;
    const cacheKey = `${clean}_${slideIndex}`;
    const cached = slideMemoryCache.get(cacheKey);
    if (cached) return cached;

    const snap = await getDoc(doc(db, SESSIONS_COLLECTION, clean, 'slides', String(slideIndex)));
    if (!snap.exists()) return null;
    const slide = snap.data() as PresentationSlide;
    slideMemoryCache.set(cacheKey, slide);
    return slide;
  },

  subscribeParticipants(
    roomCode: string,
    callback: (participants: PresentationParticipant[]) => void
  ): Unsubscribe {
    const clean = roomCode.trim();
    if (!clean) {
      callback([]);
      return () => {};
    }
    return onSnapshot(
      collection(db, SESSIONS_COLLECTION, clean, 'participants'),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as PresentationParticipant)
          .sort((a, b) => b.stars - a.stars || a.studentNumber - b.studentNumber);
        callback(list);
      },
      (err) => console.warn('subscribeParticipants warning:', err)
    );
  },

  subscribeResponses(
    roomCode: string,
    callback: (responses: PresentationResponse[]) => void
  ): Unsubscribe {
    const clean = roomCode.trim();
    if (!clean) {
      callback([]);
      return () => {};
    }
    return onSnapshot(
      collection(db, SESSIONS_COLLECTION, clean, 'responses'),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as PresentationResponse)
          .sort((a, b) => b.submittedAt - a.submittedAt);
        callback(list);
      },
      (err) => console.warn('subscribeResponses warning:', err)
    );
  },

  async renderPdfToSlides(
    file: File,
    onProgress?: (done: number, total: number) => void
  ): Promise<PresentationSlide[]> {
    const buffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
    const total = pdf.numPages;
    const slides: PresentationSlide[] = [];

    for (let pageNum = 1; pageNum <= total; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const baseViewport = page.getViewport({ scale: 1 });
      const targetMaxWidth = 1080;
      const scale = Math.min(2, Math.max(0.8, targetMaxWidth / Math.max(baseViewport.width, 1)));
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvasContext: ctx, viewport, canvas }).promise;

      const imageUrl = encodeCanvasToJpegUnderLimit(canvas, MAX_SLIDE_DATAURL_CHARS);
      const thumbUrl = makeThumbnailDataUrl(canvas, 240);

      slides.push({
        index: pageNum,
        imageUrl,
        thumbUrl,
        width: canvas.width,
        height: canvas.height,
      });

      onProgress?.(pageNum, total);
    }

    return slides;
  },

  async renderImageFilesToSlides(
    files: File[],
    onProgress?: (done: number, total: number) => void
  ): Promise<PresentationSlide[]> {
    const total = files.length;
    const slides: PresentationSlide[] = [];

    for (let i = 0; i < total; i++) {
      const file = files[i];
      const slide = await new Promise<PresentationSlide>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (ev) => {
          const img = new Image();
          img.onload = () => {
            const maxW = 1080;
            const scale = Math.min(1, maxW / Math.max(img.width, 1));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(img.width * scale));
            canvas.height = Math.max(1, Math.round(img.height * scale));
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, canvas.width, canvas.height);
              ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            }
            resolve({
              index: i + 1,
              imageUrl: encodeCanvasToJpegUnderLimit(canvas, MAX_SLIDE_DATAURL_CHARS),
              thumbUrl: makeThumbnailDataUrl(canvas, 240),
              width: canvas.width,
              height: canvas.height,
            });
          };
          img.onerror = () => reject(new Error(`ไม่สามารถอ่านรูปภาพ ${file.name}`));
          img.src = ev.target?.result as string;
        };
        reader.onerror = () => reject(new Error(`ไม่สามารถโหลดไฟล์ ${file.name}`));
        reader.readAsDataURL(file);
      });

      slides.push(slide);
      onProgress?.(i + 1, total);
    }

    return slides;
  },

  async saveSlides(roomCode: string, slides: PresentationSlide[], title?: string): Promise<void> {
    const clean = roomCode.trim();
    clearRoomSlideCache(clean);
    const slidesCol = collection(db, SESSIONS_COLLECTION, clean, 'slides');
    const existingSnap = await getDocs(slidesCol);

    // Clear stale slides with index > slides.length
    const deleteTasks: Promise<void>[] = [];
    existingSnap.docs.forEach((d) => {
      const idx = Number(d.id);
      if (idx > slides.length) {
        slideMemoryCache.delete(`${clean}_${idx}`);
        deleteTasks.push(deleteDoc(d.ref));
      }
    });
    if (deleteTasks.length > 0) {
      await Promise.all(deleteTasks);
    }

    // Batch write up to 20 slides per Firestore batch
    const chunkSize = 20;
    for (let i = 0; i < slides.length; i += chunkSize) {
      const batch = writeBatch(db);
      const slice = slides.slice(i, i + chunkSize);
      slice.forEach((slide) => {
        slideMemoryCache.set(`${clean}_${slide.index}`, slide);
        batch.set(doc(db, SESSIONS_COLLECTION, clean, 'slides', String(slide.index)), sanitizeForFirestore(slide));
      });
      await batch.commit();
    }

    await updateDoc(doc(db, SESSIONS_COLLECTION, clean), {
      totalSlides: slides.length,
      currentSlide: 1,
      activeTool: 'none',
      isQuestionOpen: false,
      isPresenting: false,
      slideQuestions: {},
      timerEndAt: null,
      pickedParticipantId: null,
      pickedParticipantName: null,
      ...(title ? { title } : {}),
      updatedAt: Date.now(),
    });
  },

  async updateSession(roomCode: string, patch: Partial<PresentationSession>): Promise<void> {
    const clean = roomCode.trim();
    if (!clean) return;
    const payload = sanitizeForFirestore({ ...patch, updatedAt: Date.now() });
    const sessionRef = doc(db, SESSIONS_COLLECTION, clean);
    await updateDoc(sessionRef, payload).catch(async () => {
      await setDoc(sessionRef, payload, { merge: true });
    });
  },

  async deleteSlide(roomCode: string, slideIndexToRemove: number): Promise<void> {
    const clean = roomCode.trim();
    if (!clean) return;
    const slidesCol = collection(db, SESSIONS_COLLECTION, clean, 'slides');
    const snap = await getDocs(slidesCol);
    const remaining = snap.docs
      .map((d) => d.data() as PresentationSlide)
      .filter((s) => s.index !== slideIndexToRemove)
      .sort((a, b) => a.index - b.index)
      .map((s, idx) => ({ ...s, index: idx + 1 }));

    clearRoomSlideCache(clean);

    // Delete docs whose index exceeds new length (or delete all and rewrite cleanly when short)
    const trailingDeletes: Promise<void>[] = [];
    snap.docs.forEach((d) => {
      const idx = Number(d.id);
      if (idx > remaining.length) {
        trailingDeletes.push(deleteDoc(d.ref));
      }
    });
    if (trailingDeletes.length > 0) {
      await Promise.all(trailingDeletes);
    }

    const chunkSize = 20;
    for (let i = 0; i < remaining.length; i += chunkSize) {
      const batch = writeBatch(db);
      remaining.slice(i, i + chunkSize).forEach((slide) => {
        slideMemoryCache.set(`${clean}_${slide.index}`, slide);
        batch.set(doc(db, SESSIONS_COLLECTION, clean, 'slides', String(slide.index)), sanitizeForFirestore(slide));
      });
      await batch.commit();
    }

    const sessionRef = doc(db, SESSIONS_COLLECTION, clean);
    const sessionSnap = await getDoc(sessionRef);
    const curSlide = sessionSnap.exists() ? Number(sessionSnap.data()?.currentSlide || 1) : 1;
    const rawQuestions =
      (sessionSnap.exists()
        ? (sessionSnap.data()?.slideQuestions as Record<string, SlideQuestionConfig> | undefined)
        : undefined) || {};
    const nextSlideQuestions: Record<string, SlideQuestionConfig> = {};
    Object.entries(rawQuestions).forEach(([key, cfg]) => {
      const idxNum = Number(key);
      if (!Number.isFinite(idxNum) || idxNum === slideIndexToRemove) return;
      const shiftedKey = idxNum > slideIndexToRemove ? String(idxNum - 1) : String(idxNum);
      nextSlideQuestions[shiftedKey] = cfg;
    });

    const nextCurrent =
      remaining.length === 0
        ? 1
        : curSlide > remaining.length
        ? remaining.length
        : curSlide;

    await updateDoc(sessionRef, {
      totalSlides: remaining.length,
      currentSlide: nextCurrent,
      slideQuestions: nextSlideQuestions,
      ...(remaining.length === 0
        ? { activeTool: 'none', isQuestionOpen: false, isPresenting: false, timerEndAt: null }
        : {}),
      updatedAt: Date.now(),
    });
  },

  async saveSlideQuestion(
    roomCode: string,
    slideIndex: number,
    currentMap: Record<string, SlideQuestionConfig> | undefined,
    config: SlideQuestionConfig | null
  ): Promise<void> {
    const clean = roomCode.trim();
    if (!clean || slideIndex < 1) return;
    const next: Record<string, SlideQuestionConfig> = { ...(currentMap || {}) };
    if (config === null) {
      delete next[String(slideIndex)];
    } else {
      next[String(slideIndex)] = config;
    }
    await this.updateSession(clean, { slideQuestions: next });
  },

  async deleteAllSlides(roomCode: string): Promise<void> {
    const clean = roomCode.trim();
    if (!clean) return;
    clearRoomSlideCache(clean);
    const slidesCol = collection(db, SESSIONS_COLLECTION, clean, 'slides');
    const snap = await getDocs(slidesCol);

    const chunkSize = 20;
    for (let i = 0; i < snap.docs.length; i += chunkSize) {
      const batch = writeBatch(db);
      snap.docs.slice(i, i + chunkSize).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }

    await updateDoc(doc(db, SESSIONS_COLLECTION, clean), {
      totalSlides: 0,
      currentSlide: 1,
      activeTool: 'none',
      isQuestionOpen: false,
      isPresenting: false,
      slideQuestions: {},
      timerEndAt: null,
      pickedParticipantId: null,
      pickedParticipantName: null,
      updatedAt: Date.now(),
    });
  },

  async joinSession(
    roomCode: string,
    participant: { id: string; name: string; studentNumber: number; classroom?: string }
  ): Promise<{ ok: boolean; session?: PresentationSession; error?: string }> {
    const clean = roomCode.trim();
    if (!/^\d{6}$/.test(clean)) {
      return { ok: false, error: 'กรุณากรอกรหัสห้องเรียน 6 หลักให้ถูกต้อง' };
    }

    const sessionSnap = await getDoc(doc(db, SESSIONS_COLLECTION, clean));
    if (!sessionSnap.exists()) {
      return { ok: false, error: `ไม่พบห้องนำเสนอหมายเลข ${clean}` };
    }

    const session = sessionSnap.data() as PresentationSession;
    const partRef = doc(db, SESSIONS_COLLECTION, clean, 'participants', participant.id);
    const existingPart = await getDoc(partRef);
    const existingStars = existingPart.exists() ? Number(existingPart.data()?.stars || 0) : 0;
    const now = Date.now();

    const payload: PresentationParticipant = {
      id: participant.id,
      name: participant.name.trim(),
      studentNumber: participant.studentNumber,
      classroom: participant.classroom || session.classroom,
      stars: existingStars,
      joinedAt: existingPart.exists() ? Number(existingPart.data()?.joinedAt || now) : now,
      lastSeenAt: now,
    };

    await setDoc(partRef, sanitizeForFirestore(payload), { merge: true });
    return { ok: true, session };
  },

  async submitResponse(
    roomCode: string,
    slideIndex: number,
    participant: { id: string; name: string; studentNumber: number },
    type: 'mcq' | 'short_answer',
    answer: string
  ): Promise<void> {
    const clean = roomCode.trim();
    const responseId = `${slideIndex}_${participant.id}`;
    const resRef = doc(db, SESSIONS_COLLECTION, clean, 'responses', responseId);
    const existing = await getDoc(resRef);
    const starsAwarded = existing.exists() ? Number(existing.data()?.starsAwarded || 0) : 0;

    const payload: PresentationResponse = {
      id: responseId,
      slideIndex,
      participantId: participant.id,
      studentName: participant.name,
      studentNumber: participant.studentNumber,
      type,
      answer: answer.trim(),
      starsAwarded,
      submittedAt: Date.now(),
    };

    await setDoc(resRef, sanitizeForFirestore(payload), { merge: true });
    await updateDoc(doc(db, SESSIONS_COLLECTION, clean, 'participants', participant.id), {
      lastSeenAt: Date.now(),
    }).catch(() => {});
  },

  async awardStar(roomCode: string, participantId: string, responseId?: string): Promise<void> {
    const clean = roomCode.trim();
    const partRef = doc(db, SESSIONS_COLLECTION, clean, 'participants', participantId);
    await updateDoc(partRef, { stars: increment(1) }).catch(async () => {
      await setDoc(partRef, { id: participantId, stars: 1 }, { merge: true });
    });

    if (responseId) {
      const resRef = doc(db, SESSIONS_COLLECTION, clean, 'responses', responseId);
      await updateDoc(resRef, { starsAwarded: increment(1) }).catch(() => {});
    }
  },

  async resetStars(roomCode: string): Promise<void> {
    const clean = roomCode.trim();
    if (!clean) return;
    const [partSnap, respSnap] = await Promise.all([
      getDocs(collection(db, SESSIONS_COLLECTION, clean, 'participants')),
      getDocs(collection(db, SESSIONS_COLLECTION, clean, 'responses')),
    ]);

    const chunkSize = 20;
    for (let i = 0; i < partSnap.docs.length; i += chunkSize) {
      const batch = writeBatch(db);
      partSnap.docs.slice(i, i + chunkSize).forEach((d) => batch.update(d.ref, { stars: 0 }));
      await batch.commit();
    }
    for (let i = 0; i < respSnap.docs.length; i += chunkSize) {
      const batch = writeBatch(db);
      respSnap.docs.slice(i, i + chunkSize).forEach((d) => batch.update(d.ref, { starsAwarded: 0 }));
      await batch.commit();
    }
  },

  async clearLeaderboard(roomCode: string): Promise<void> {
    const clean = roomCode.trim();
    if (!clean) return;
    const [partSnap, respSnap] = await Promise.all([
      getDocs(collection(db, SESSIONS_COLLECTION, clean, 'participants')),
      getDocs(collection(db, SESSIONS_COLLECTION, clean, 'responses')),
    ]);

    const chunkSize = 20;
    for (let i = 0; i < partSnap.docs.length; i += chunkSize) {
      const batch = writeBatch(db);
      partSnap.docs.slice(i, i + chunkSize).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
    for (let i = 0; i < respSnap.docs.length; i += chunkSize) {
      const batch = writeBatch(db);
      respSnap.docs.slice(i, i + chunkSize).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }

    await updateDoc(doc(db, SESSIONS_COLLECTION, clean), {
      pickedParticipantId: null,
      pickedParticipantName: null,
      updatedAt: Date.now(),
    }).catch(() => {});
  },
};
