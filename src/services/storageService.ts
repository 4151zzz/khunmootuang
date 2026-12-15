import { Student, Assignment, Submission, AttendanceRecord, ExamSession, ExamLog, WordCloudItem, LivePoll, LiveRoomConfig, ClassroomLiveRoomData, LineSettings, MascotType, Classroom } from '../types';
import { INITIAL_ATTENDANCE, INITIAL_EXAM, INITIAL_WORD_CLOUD, INITIAL_POLL, INITIAL_LIVE_CONFIG } from '../mockData';
import { db } from '../firebase';
import { doc, getDoc, setDoc, onSnapshot, runTransaction, Unsubscribe } from 'firebase/firestore';

const STORAGE_KEYS = {
  CLASSROOMS: 'khunmoo_classrooms',
  STUDENTS: 'khunmoo_students',
  ASSIGNMENTS: 'khunmoo_assignments',
  SUBMISSIONS: 'khunmoo_submissions',
  ATTENDANCE: 'khunmoo_attendance',
  EXAM: 'khunmoo_exam',
  EXAMS: 'khunmoo_exams',
  WORD_CLOUD: 'khunmoo_wordcloud',
  POLL: 'khunmoo_poll',
  LIVE_CONFIG: 'khunmoo_live_config',
  LIVE_ROOMS_BY_CLASS: 'khunmoo_live_rooms_by_class',
  SETTINGS: 'khunmoo_settings',
  MASCOT: 'khunmoo_mascot_theme',
};

// One-time cleanup of assignments & submissions in localStorage when version flag changes
if (typeof window !== 'undefined') {
  const CLEAN_ASG_FLAG = 'khunmoo_clean_assignments_v6';
  if (!localStorage.getItem(CLEAN_ASG_FLAG)) {
    localStorage.setItem(STORAGE_KEYS.ASSIGNMENTS, JSON.stringify([]));
    localStorage.setItem(STORAGE_KEYS.SUBMISSIONS, JSON.stringify([]));
    localStorage.setItem(CLEAN_ASG_FLAG, 'true');
  }
}

export const INITIAL_CLASSROOMS: Classroom[] = [
  { id: 'cls-1', name: 'ม.4/1', gradeLevel: 'ม.4', academicYear: '2569', description: 'ห้องเรียนเริ่มต้น' },
];

export const DEFAULT_ASSIGNMENT: Assignment = {
  id: 'asg-default',
  title: 'การบ้านแบบฝึกหัดประจำสัปดาห์',
  subject: 'ทั่วไป',
  classroom: 'ม.4/1',
  description: 'โปรดส่งงานการบ้านผ่านระบบคุณหมูทวงเพื่อสะสม EXP และฟักไข่สัตว์เลี้ยง (สามารถแนบรูปภาพหรือไฟล์ได้หลายไฟล์พร้อมกัน)',
  dueDate: 'วันนี้ 23:59',
  maxScore: 10,
  rubrics: ['ความถูกต้องครบถ้วน', 'ความตั้งใจ', 'การส่งตรงเวลา'],
  createdAt: '2026-10-20 08:00',
  step: 2,
  reminderSentCount: 1,
};

export const INITIAL_ASSIGNMENTS_SAFE: Assignment[] = [];
export const INITIAL_SUBMISSIONS_SAFE: Submission[] = [];

export const defaultSettings: LineSettings = {
  channelAccessToken: '',
  channelSecret: '',
  liffId: '',
  webhookUrl: '',
  geminiApiKey: '',
  phpApiBaseUrl: '',
  googleDriveScriptUrl:
    'https://script.google.com/macros/s/AKfycbw_1d7n2ffXr_XSz0E388UDJOQp4WNvaZEmJ7XNpjcuvyAnDv7ijBl220Dm1b5EBZ3tcg/exec',
};

// Clean undefined values for Firestore
function sanitizeForFirestore<T>(data: T): T {
  return JSON.parse(JSON.stringify(data));
}

// Cache of last saved JSON to prevent redundant Firestore writes and cycles
const lastSavedJson: Record<string, string> = {};

// Track which Firestore docs have finished their initial snapshot load
// This prevents a fresh mobile browser (with empty localStorage) from overwriting cloud data on startup!
const loadedFromCloud: Record<string, boolean> = {};

// Helper to push to Firestore
async function syncToFirestore(key: string, data: unknown, force = false) {
  try {
    if (!force && !loadedFromCloud[key]) {
      // Do not overwrite cloud with empty initial state before the first snapshot arrives
      return;
    }
    const jsonStr = JSON.stringify(data);
    if (lastSavedJson[key] === jsonStr) return;
    lastSavedJson[key] = jsonStr;

    const docRef = doc(db, 'classroom_data', key);
    await setDoc(docRef, { data: sanitizeForFirestore(data), updatedAt: Date.now() }, { merge: true });
  } catch (err) {
    console.warn(`Firestore sync error for ${key}:`, err);
  }
}

export interface RealtimeSyncCallbacks {
  onClassroomsChange?: (classrooms: Classroom[]) => void;
  onStudentsChange?: (students: Student[]) => void;
  onStudentsCloudReady?: () => void;
  onAssignmentsChange?: (assignments: Assignment[]) => void;
  onSubmissionsChange?: (submissions: Submission[]) => void;
  onAttendanceChange?: (attendance: AttendanceRecord) => void;
  onExamChange?: (exam: ExamSession) => void;
  onExamsChange?: (exams: ExamSession[]) => void;
  onWordCloudChange?: (items: WordCloudItem[]) => void;
  onPollChange?: (poll: LivePoll) => void;
  onLiveConfigChange?: (config: LiveRoomConfig) => void;
  onLiveRoomsByClassChange?: (rooms: Record<string, ClassroomLiveRoomData>) => void;
  onSettingsChange?: (settings: LineSettings) => void;
}

export const storageService = {
  // Real-time synchronization with Firebase Cloud Firestore
  initRealtimeSync(callbacks: RealtimeSyncCallbacks): Unsubscribe {
    const unsubscribes: Unsubscribe[] = [];

    const bindDoc = <T>(
      key: string,
      storageKey: string,
      fallbackValue: T,
      callback?: (data: T) => void
    ) => {
      if (!callback) return;

      const docRef = doc(db, 'classroom_data', key);
      const unsub = onSnapshot(
        docRef,
        (snapshot) => {
          const isFirstSnapshot = !loadedFromCloud[key];
          loadedFromCloud[key] = true;
          if (snapshot.exists()) {
            const val = snapshot.data()?.data as T;
            if (val !== undefined) {
              const jsonStr = JSON.stringify(val);
              if (isFirstSnapshot || lastSavedJson[key] !== jsonStr) {
                lastSavedJson[key] = jsonStr;
                localStorage.setItem(storageKey, jsonStr);
                callback(val);
              }
            }
          } else {
            // If doc does not exist in Firestore yet, seed it with current local value
            const currentLocal = localStorage.getItem(storageKey);
            if (currentLocal) {
              try {
                const parsed = JSON.parse(currentLocal);
                syncToFirestore(key, parsed, true);
                callback(parsed);
              } catch {
                syncToFirestore(key, fallbackValue, true);
                callback(fallbackValue);
              }
            } else {
              syncToFirestore(key, fallbackValue, true);
              callback(fallbackValue);
            }
          }
          if (key === 'students') {
            callbacks.onStudentsCloudReady?.();
          }
        },
        (error) => {
          loadedFromCloud[key] = true;
          console.warn(`Realtime sync listener warning (${key}):`, error);
          if (key === 'students') {
            callbacks.onStudentsCloudReady?.();
          }
        }
      );

      unsubscribes.push(unsub);
    };

    bindDoc('classrooms', STORAGE_KEYS.CLASSROOMS, INITIAL_CLASSROOMS, callbacks.onClassroomsChange);
    bindDoc('students', STORAGE_KEYS.STUDENTS, [], callbacks.onStudentsChange);
    bindDoc('assignments', STORAGE_KEYS.ASSIGNMENTS, INITIAL_ASSIGNMENTS_SAFE, callbacks.onAssignmentsChange);
    bindDoc('submissions', STORAGE_KEYS.SUBMISSIONS, INITIAL_SUBMISSIONS_SAFE, callbacks.onSubmissionsChange);
    bindDoc('attendance', STORAGE_KEYS.ATTENDANCE, INITIAL_ATTENDANCE, callbacks.onAttendanceChange);
    bindDoc('exam', STORAGE_KEYS.EXAM, INITIAL_EXAM, callbacks.onExamChange);
    bindDoc('exams', STORAGE_KEYS.EXAMS, [], callbacks.onExamsChange);
    bindDoc('wordCloud', STORAGE_KEYS.WORD_CLOUD, INITIAL_WORD_CLOUD, callbacks.onWordCloudChange);
    bindDoc('poll', STORAGE_KEYS.POLL, INITIAL_POLL, callbacks.onPollChange);
    bindDoc('liveConfig', STORAGE_KEYS.LIVE_CONFIG, INITIAL_LIVE_CONFIG, callbacks.onLiveConfigChange);
    bindDoc('liveRoomsByClass', STORAGE_KEYS.LIVE_ROOMS_BY_CLASS, {}, callbacks.onLiveRoomsByClassChange);
    bindDoc('settings', STORAGE_KEYS.SETTINGS, defaultSettings, callbacks.onSettingsChange);

    return () => {
      unsubscribes.forEach((fn) => fn());
    };
  },

  // Add or update student atomically in Firestore using runTransaction to prevent race-condition overwrites
  async addOrUpdateStudent(newStudent: Student): Promise<{ student: Student; students: Student[] }> {
    const docRef = doc(db, 'classroom_data', 'students');
    const cleanNew: Student = { ...newStudent };
    if (!cleanNew.lineUserId || !cleanNew.lineUserId.trim()) {
      delete cleanNew.lineUserId;
    }

    try {
      const result = await runTransaction(db, async (tx) => {
        const snap = await tx.get(docRef);
        const list: Student[] =
          snap.exists() && Array.isArray(snap.data()?.data)
            ? [...(snap.data().data as Student[])]
            : [...this.getStudents()];

        const cleanName = cleanNew.name.trim().toLowerCase();
        const existingIdx = list.findIndex(
          (s) =>
            s.id === cleanNew.id ||
            (s.classroom === cleanNew.classroom &&
              cleanName !== '' &&
              s.name.trim().toLowerCase() === cleanName)
        );

        let savedStudent: Student;
        if (existingIdx >= 0) {
          const prev = list[existingIdx];
          savedStudent = {
            ...prev,
            ...cleanNew,
            id: prev.id,
            // Never overwrite another LINE account unless newStudent explicitly carries a real LINE U... userId
            lineUserId: cleanNew.lineUserId?.startsWith('U')
              ? cleanNew.lineUserId
              : prev.lineUserId,
          };
          list[existingIdx] = savedStudent;
        } else {
          savedStudent = cleanNew;
          list.push(savedStudent);
        }

        // Ensure one real LINE userId ('U...') stays bound to at most one student record
        if (savedStudent.lineUserId && savedStudent.lineUserId.startsWith('U')) {
          const targetUid = savedStudent.lineUserId;
          for (let i = 0; i < list.length; i++) {
            if (list[i].id !== savedStudent.id && list[i].lineUserId === targetUid) {
              const stripped = { ...list[i] };
              delete stripped.lineUserId;
              list[i] = stripped;
            }
          }
        }

        tx.set(docRef, { data: sanitizeForFirestore(list), updatedAt: Date.now() }, { merge: true });
        return { student: savedStudent, students: list };
      });

      loadedFromCloud['students'] = true;
      const jsonStr = JSON.stringify(result.students);
      lastSavedJson['students'] = jsonStr;
      localStorage.setItem(STORAGE_KEYS.STUDENTS, jsonStr);
      return result;
    } catch (err) {
      console.warn('Error in addOrUpdateStudent transaction, falling back to local:', err);
      const list = [...this.getStudents()];
      const cleanName = cleanNew.name.trim().toLowerCase();
      const existingIdx = list.findIndex(
        (s) =>
          s.id === cleanNew.id ||
          (s.classroom === cleanNew.classroom &&
            cleanName !== '' &&
            s.name.trim().toLowerCase() === cleanName)
      );
      let savedStudent: Student;
      if (existingIdx >= 0) {
        savedStudent = { ...list[existingIdx], ...cleanNew, id: list[existingIdx].id };
        list[existingIdx] = savedStudent;
      } else {
        savedStudent = cleanNew;
        list.push(savedStudent);
      }
      this.saveStudents(list, true);
      return { student: savedStudent, students: list };
    }
  },

  // Add or update submission directly in Firestore (matches by assignmentId + studentId too!)
  async addOrUpdateSubmission(submission: Submission): Promise<Submission[]> {
    try {
      const docRef = doc(db, 'classroom_data', 'submissions');
      const snap = await getDoc(docRef);
      let list: Submission[] = snap.exists() && snap.data()?.data ? snap.data().data : this.getSubmissions();

      const idx = list.findIndex(
        (s) =>
          s.id === submission.id ||
          (s.assignmentId === submission.assignmentId && s.studentId === submission.studentId)
      );
      if (idx >= 0) {
        list[idx] = { ...list[idx], ...submission, id: list[idx].id };
      } else {
        list.push(submission);
      }

      loadedFromCloud['submissions'] = true;
      this.saveSubmissions(list, true);
      return list;
    } catch (err) {
      console.warn('Error in addOrUpdateSubmission, falling back to local:', err);
      const list = this.getSubmissions();
      const idx = list.findIndex(
        (s) =>
          s.id === submission.id ||
          (s.assignmentId === submission.assignmentId && s.studentId === submission.studentId)
      );
      if (idx >= 0) {
        list[idx] = submission;
      } else {
        list.push(submission);
      }
      this.saveSubmissions(list, true);
      return list;
    }
  },

  // Add classroom directly to Firestore & local storage
  async addClassroom(newClass: Classroom): Promise<Classroom[]> {
    try {
      const docRef = doc(db, 'classroom_data', 'classrooms');
      const snap = await getDoc(docRef);
      let list: Classroom[] = snap.exists() && snap.data()?.data ? snap.data().data : this.getClassrooms();

      if (!list.some((c) => c.id === newClass.id || c.name === newClass.name)) {
        list.push(newClass);
      }
      loadedFromCloud['classrooms'] = true;
      this.saveClassrooms(list, true);
      return list;
    } catch (err) {
      console.warn('Error in addClassroom, saving locally:', err);
      const list = this.getClassrooms();
      if (!list.some((c) => c.id === newClass.id || c.name === newClass.name)) {
        list.push(newClass);
      }
      this.saveClassrooms(list, true);
      return list;
    }
  },

  // Delete classroom
  async deleteClassroom(classId: string): Promise<Classroom[]> {
    const list = this.getClassrooms().filter((c) => c.id !== classId);
    this.saveClassrooms(list, true);
    return list;
  },

  // Delete student
  async deleteStudent(studentId: string): Promise<Student[]> {
    const list = this.getStudents().filter((s) => s.id !== studentId);
    this.saveStudents(list, true);
    return list;
  },

  getClassrooms(): Classroom[] {
    const raw = localStorage.getItem(STORAGE_KEYS.CLASSROOMS);
    if (!raw) {
      localStorage.setItem(STORAGE_KEYS.CLASSROOMS, JSON.stringify(INITIAL_CLASSROOMS));
      return INITIAL_CLASSROOMS;
    }
    try {
      return JSON.parse(raw);
    } catch {
      return INITIAL_CLASSROOMS;
    }
  },

  saveClassrooms(classrooms: Classroom[], force = false) {
    localStorage.setItem(STORAGE_KEYS.CLASSROOMS, JSON.stringify(classrooms));
    syncToFirestore('classrooms', classrooms, force);
  },

  getStudents(): Student[] {
    const raw = localStorage.getItem(STORAGE_KEYS.STUDENTS);
    if (!raw) {
      return [];
    }
    try {
      return JSON.parse(raw);
    } catch {
      return [];
    }
  },

  saveStudents(students: Student[], force = false) {
    localStorage.setItem(STORAGE_KEYS.STUDENTS, JSON.stringify(students));
    syncToFirestore('students', students, force);
  },

  cacheStudentsLocally(students: Student[]) {
    localStorage.setItem(STORAGE_KEYS.STUDENTS, JSON.stringify(students));
  },

  getAssignments(): Assignment[] {
    const raw = localStorage.getItem(STORAGE_KEYS.ASSIGNMENTS);
    if (!raw) {
      return [];
    }
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },

  saveAssignments(assignments: Assignment[], force = false) {
    localStorage.setItem(STORAGE_KEYS.ASSIGNMENTS, JSON.stringify(assignments));
    syncToFirestore('assignments', assignments, force);
  },

  getSubmissions(): Submission[] {
    const raw = localStorage.getItem(STORAGE_KEYS.SUBMISSIONS);
    if (!raw) {
      return INITIAL_SUBMISSIONS_SAFE;
    }
    try {
      return JSON.parse(raw);
    } catch {
      return INITIAL_SUBMISSIONS_SAFE;
    }
  },

  saveSubmissions(submissions: Submission[], force = false) {
    localStorage.setItem(STORAGE_KEYS.SUBMISSIONS, JSON.stringify(submissions));
    syncToFirestore('submissions', submissions, force);
  },

  getAttendance(): AttendanceRecord {
    const raw = localStorage.getItem(STORAGE_KEYS.ATTENDANCE);
    if (!raw) {
      return INITIAL_ATTENDANCE;
    }
    try {
      return JSON.parse(raw);
    } catch {
      return INITIAL_ATTENDANCE;
    }
  },

  saveAttendance(attendance: AttendanceRecord, force = false) {
    localStorage.setItem(STORAGE_KEYS.ATTENDANCE, JSON.stringify(attendance));
    syncToFirestore('attendance', attendance, force);
  },

  getExam(): ExamSession {
    const raw = localStorage.getItem(STORAGE_KEYS.EXAM);
    if (!raw) {
      return INITIAL_EXAM;
    }
    try {
      return JSON.parse(raw);
    } catch {
      return INITIAL_EXAM;
    }
  },

  saveExam(exam: ExamSession, force = false) {
    localStorage.setItem(STORAGE_KEYS.EXAM, JSON.stringify(exam));
    syncToFirestore('exam', exam, force);
  },

  getExams(): ExamSession[] {
    const raw = localStorage.getItem(STORAGE_KEYS.EXAMS);
    if (!raw) {
      return [];
    }
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },

  saveExams(exams: ExamSession[], force = false) {
    if (force) {
      loadedFromCloud['exams'] = true;
    }
    localStorage.setItem(STORAGE_KEYS.EXAMS, JSON.stringify(exams));
    syncToFirestore('exams', exams, force);
  },

  // Atomic transaction to update or insert a student's exam log without overwriting concurrent students
  async updateExamLog(examId: string, log: ExamLog): Promise<ExamSession[]> {
    const mergeLog = (list: ExamSession[]): ExamSession[] => {
      return list.map((ex) => {
        if (ex.id !== examId) return ex;
        const existingIdx = ex.logs.findIndex((l) => l.studentId === log.studentId);
        const nextLogs =
          existingIdx >= 0
            ? ex.logs.map((l, idx) => (idx === existingIdx ? { ...l, ...log } : l))
            : [...ex.logs, log];
        return { ...ex, logs: nextLogs };
      });
    };

    try {
      const docRef = doc(db, 'classroom_data', 'exams');
      const nextList = await runTransaction(db, async (tx) => {
        const snap = await tx.get(docRef);
        const current: ExamSession[] =
          snap.exists() && Array.isArray(snap.data()?.data)
            ? snap.data().data
            : this.getExams();
        const updated = mergeLog(current);
        tx.set(docRef, { data: sanitizeForFirestore(updated), updatedAt: Date.now() }, { merge: true });
        return updated;
      });
      const jsonStr = JSON.stringify(nextList);
      lastSavedJson['exams'] = jsonStr;
      localStorage.setItem(STORAGE_KEYS.EXAMS, jsonStr);
      return nextList;
    } catch (err) {
      console.warn('updateExamLog transaction fallback:', err);
      const updated = mergeLog(this.getExams());
      this.saveExams(updated, true);
      return updated;
    }
  },

  getWordCloud(): WordCloudItem[] {
    const raw = localStorage.getItem(STORAGE_KEYS.WORD_CLOUD);
    if (!raw) {
      return INITIAL_WORD_CLOUD;
    }
    try {
      return JSON.parse(raw);
    } catch {
      return INITIAL_WORD_CLOUD;
    }
  },

  saveWordCloud(items: WordCloudItem[], force = false) {
    localStorage.setItem(STORAGE_KEYS.WORD_CLOUD, JSON.stringify(items));
    syncToFirestore('wordCloud', items, force);
  },

  getPoll(): LivePoll {
    const raw = localStorage.getItem(STORAGE_KEYS.POLL);
    if (!raw) {
      return INITIAL_POLL;
    }
    try {
      return JSON.parse(raw);
    } catch {
      return INITIAL_POLL;
    }
  },

  savePoll(poll: LivePoll, force = false) {
    localStorage.setItem(STORAGE_KEYS.POLL, JSON.stringify(poll));
    syncToFirestore('poll', poll, force);
  },

  getLiveConfig(): LiveRoomConfig {
    const raw = localStorage.getItem(STORAGE_KEYS.LIVE_CONFIG);
    if (!raw) {
      localStorage.setItem(STORAGE_KEYS.LIVE_CONFIG, JSON.stringify(INITIAL_LIVE_CONFIG));
      return INITIAL_LIVE_CONFIG;
    }
    try {
      return { ...INITIAL_LIVE_CONFIG, ...JSON.parse(raw) };
    } catch {
      return INITIAL_LIVE_CONFIG;
    }
  },

  saveLiveConfig(config: LiveRoomConfig) {
    localStorage.setItem(STORAGE_KEYS.LIVE_CONFIG, JSON.stringify(config));
    syncToFirestore('liveConfig', config);
  },

  createDefaultLiveRoomData(): ClassroomLiveRoomData {
    return {
      wordCloud: [],
      poll: {
        question: INITIAL_POLL.question,
        options: INITIAL_POLL.options.map((o) => ({ ...o, count: 0 })),
        totalVotes: 0,
      },
      liveConfig: { ...INITIAL_LIVE_CONFIG },
    };
  },

  getLiveRoomsByClass(): Record<string, ClassroomLiveRoomData> {
    const raw = localStorage.getItem(STORAGE_KEYS.LIVE_ROOMS_BY_CLASS);
    if (!raw) {
      return {};
    }
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  },

  saveLiveRoomsByClass(rooms: Record<string, ClassroomLiveRoomData>, force = false) {
    if (force) {
      loadedFromCloud['liveRoomsByClass'] = true;
    }
    localStorage.setItem(STORAGE_KEYS.LIVE_ROOMS_BY_CLASS, JSON.stringify(rooms));
    syncToFirestore('liveRoomsByClass', rooms, force);
  },

  async submitClassLiveWord(
    classroomName: string,
    rawWord: string,
    seedRoom?: ClassroomLiveRoomData
  ): Promise<Record<string, ClassroomLiveRoomData>> {
    const cleanWord = rawWord.trim();
    const roomKey = classroomName.trim() || 'ทั่วไป';
    if (!cleanWord) return this.getLiveRoomsByClass();

    const vibrantColors = ['#f43f5e', '#0ea5e9', '#ec4899', '#10b981', '#8b5cf6', '#f59e0b', '#06b6d4', '#84cc16'];
    const mergeIntoRooms = (rooms: Record<string, ClassroomLiveRoomData>): Record<string, ClassroomLiveRoomData> => {
      const base = rooms[roomKey] || seedRoom || this.createDefaultLiveRoomData();
      const idx = base.wordCloud.findIndex((w) => w.word.toLowerCase() === cleanWord.toLowerCase());
      const nextWords =
        idx >= 0
          ? base.wordCloud.map((w, i) => (i === idx ? { ...w, count: w.count + 1 } : w))
          : [
              ...base.wordCloud,
              {
                id: `word-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                word: cleanWord,
                count: 1,
                color: vibrantColors[Math.floor(Math.random() * vibrantColors.length)],
              },
            ];
      return {
        ...rooms,
        [roomKey]: {
          ...base,
          wordCloud: nextWords,
        },
      };
    };

    try {
      const docRef = doc(db, 'classroom_data', 'liveRoomsByClass');
      const nextRooms = await runTransaction(db, async (tx) => {
        const snap = await tx.get(docRef);
        const current =
          snap.exists() && snap.data()?.data && typeof snap.data()?.data === 'object'
            ? (snap.data().data as Record<string, ClassroomLiveRoomData>)
            : this.getLiveRoomsByClass();
        const updated = mergeIntoRooms(current);
        tx.set(docRef, { data: sanitizeForFirestore(updated), updatedAt: Date.now() }, { merge: true });
        return updated;
      });
      const jsonStr = JSON.stringify(nextRooms);
      lastSavedJson['liveRoomsByClass'] = jsonStr;
      loadedFromCloud['liveRoomsByClass'] = true;
      localStorage.setItem(STORAGE_KEYS.LIVE_ROOMS_BY_CLASS, jsonStr);
      return nextRooms;
    } catch (err) {
      console.warn('submitClassLiveWord transaction fallback:', err);
      const updated = mergeIntoRooms(this.getLiveRoomsByClass());
      this.saveLiveRoomsByClass(updated, true);
      return updated;
    }
  },

  async voteClassLivePoll(
    classroomName: string,
    optionIndex: number,
    seedRoom?: ClassroomLiveRoomData
  ): Promise<Record<string, ClassroomLiveRoomData>> {
    const roomKey = classroomName.trim() || 'ทั่วไป';
    const applyVoteToRooms = (rooms: Record<string, ClassroomLiveRoomData>): Record<string, ClassroomLiveRoomData> => {
      const base = rooms[roomKey] || seedRoom || this.createDefaultLiveRoomData();
      if (optionIndex < 0 || optionIndex >= base.poll.options.length) return rooms;
      const options = base.poll.options.map((opt, idx) =>
        idx === optionIndex ? { ...opt, count: opt.count + 1 } : opt
      );
      return {
        ...rooms,
        [roomKey]: {
          ...base,
          poll: {
            ...base.poll,
            options,
            totalVotes: base.poll.totalVotes + 1,
          },
        },
      };
    };

    try {
      const docRef = doc(db, 'classroom_data', 'liveRoomsByClass');
      const nextRooms = await runTransaction(db, async (tx) => {
        const snap = await tx.get(docRef);
        const current =
          snap.exists() && snap.data()?.data && typeof snap.data()?.data === 'object'
            ? (snap.data().data as Record<string, ClassroomLiveRoomData>)
            : this.getLiveRoomsByClass();
        const updated = applyVoteToRooms(current);
        tx.set(docRef, { data: sanitizeForFirestore(updated), updatedAt: Date.now() }, { merge: true });
        return updated;
      });
      const jsonStr = JSON.stringify(nextRooms);
      lastSavedJson['liveRoomsByClass'] = jsonStr;
      loadedFromCloud['liveRoomsByClass'] = true;
      localStorage.setItem(STORAGE_KEYS.LIVE_ROOMS_BY_CLASS, jsonStr);
      return nextRooms;
    } catch (err) {
      console.warn('voteClassLivePoll transaction fallback:', err);
      const updated = applyVoteToRooms(this.getLiveRoomsByClass());
      this.saveLiveRoomsByClass(updated, true);
      return updated;
    }
  },

  // Atomic transaction to submit a word to the live WordCloud without overwriting concurrent submissions
  async submitLiveWord(rawWord: string): Promise<WordCloudItem[]> {
    const cleanWord = rawWord.trim();
    if (!cleanWord) return this.getWordCloud();

    const vibrantColors = ['#f43f5e', '#0ea5e9', '#ec4899', '#10b981', '#8b5cf6', '#f59e0b', '#06b6d4', '#84cc16'];
    const mergeWord = (list: WordCloudItem[]): WordCloudItem[] => {
      const idx = list.findIndex((w) => w.word.toLowerCase() === cleanWord.toLowerCase());
      if (idx >= 0) {
        return list.map((w, i) => (i === idx ? { ...w, count: w.count + 1 } : w));
      }
      return [
        ...list,
        {
          id: `word-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          word: cleanWord,
          count: 1,
          color: vibrantColors[Math.floor(Math.random() * vibrantColors.length)],
        },
      ];
    };

    try {
      const docRef = doc(db, 'classroom_data', 'wordCloud');
      const nextList = await runTransaction(db, async (tx) => {
        const snap = await tx.get(docRef);
        const current: WordCloudItem[] = snap.exists() && Array.isArray(snap.data()?.data)
          ? snap.data().data
          : this.getWordCloud();
        const updated = mergeWord(current);
        tx.set(docRef, { data: sanitizeForFirestore(updated), updatedAt: Date.now() }, { merge: true });
        return updated;
      });
      const jsonStr = JSON.stringify(nextList);
      lastSavedJson['wordCloud'] = jsonStr;
      localStorage.setItem(STORAGE_KEYS.WORD_CLOUD, jsonStr);
      return nextList;
    } catch (err) {
      console.warn('submitLiveWord transaction fallback:', err);
      const updated = mergeWord(this.getWordCloud());
      this.saveWordCloud(updated);
      return updated;
    }
  },

  // Atomic transaction to cast a vote on the live Poll without losing concurrent votes
  async voteLivePoll(optionIndex: number): Promise<LivePoll> {
    const applyVote = (current: LivePoll): LivePoll => {
      if (optionIndex < 0 || optionIndex >= current.options.length) return current;
      const options = current.options.map((opt, idx) =>
        idx === optionIndex ? { ...opt, count: opt.count + 1 } : opt
      );
      return {
        ...current,
        options,
        totalVotes: current.totalVotes + 1,
      };
    };

    try {
      const docRef = doc(db, 'classroom_data', 'poll');
      const nextPoll = await runTransaction(db, async (tx) => {
        const snap = await tx.get(docRef);
        const current: LivePoll = snap.exists() && snap.data()?.data
          ? snap.data().data
          : this.getPoll();
        const updated = applyVote(current);
        tx.set(docRef, { data: sanitizeForFirestore(updated), updatedAt: Date.now() }, { merge: true });
        return updated;
      });
      const jsonStr = JSON.stringify(nextPoll);
      lastSavedJson['poll'] = jsonStr;
      localStorage.setItem(STORAGE_KEYS.POLL, jsonStr);
      return nextPoll;
    } catch (err) {
      console.warn('voteLivePoll transaction fallback:', err);
      const updated = applyVote(this.getPoll());
      this.savePoll(updated);
      return updated;
    }
  },

  getSettings(): LineSettings {
    const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    if (!raw) {
      return defaultSettings;
    }
    try {
      return { ...defaultSettings, ...JSON.parse(raw) };
    } catch {
      return defaultSettings;
    }
  },

  saveSettings(settings: LineSettings, force = false) {
    if (force) {
      loadedFromCloud['settings'] = true;
    }
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
    syncToFirestore('settings', settings, force);
  },

  async saveSettingsAsync(settings: LineSettings): Promise<{ ok: boolean; error?: string }> {
    loadedFromCloud['settings'] = true;
    const sanitized = sanitizeForFirestore(settings);
    const jsonStr = JSON.stringify(sanitized);
    lastSavedJson['settings'] = jsonStr;
    localStorage.setItem(STORAGE_KEYS.SETTINGS, jsonStr);
    try {
      const docRef = doc(db, 'classroom_data', 'settings');
      await setDoc(docRef, { data: sanitized, updatedAt: Date.now() }, { merge: true });
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn('Firestore saveSettingsAsync error:', err);
      return { ok: false, error: msg };
    }
  },

  getMascot(): MascotType {
    return 'pig';
  },

  saveMascot(_mascot: MascotType) {
    localStorage.setItem(STORAGE_KEYS.MASCOT, 'pig');
  },

  async uploadFileToPhp(file: File, phpApiBaseUrl?: string): Promise<string | null> {
    const base = phpApiBaseUrl
      ?.trim()
      .replace(/\/(upload|line-push|line-webhook|index)\.php$/i, '')
      .replace(/\/+$/, '');
    if (!base) return null;

    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch(`${base}/upload.php`, {
        method: 'POST',
        body: formData,
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (data?.success && typeof data.url === 'string' && data.url) {
        return data.url;
      }
      return null;
    } catch (err) {
      console.warn('PHP upload failed, falling back to local compression:', err);
      return null;
    }
  },

  async deleteFilesFromPhp(urls: string[], phpApiBaseUrl?: string): Promise<void> {
    const base = phpApiBaseUrl
      ?.trim()
      .replace(/\/(upload|line-push|line-webhook|delete|index)\.php$/i, '')
      .replace(/\/+$/, '');
    if (!base || urls.length === 0) return;

    const phpUrls = urls.filter((u) => typeof u === 'string' && u.includes('/uploads/'));
    if (phpUrls.length === 0) return;

    try {
      await fetch(`${base}/delete.php`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ urls: phpUrls }),
      });
    } catch (err) {
      console.warn('PHP deleteFilesFromPhp warning:', err);
    }
  },

  async uploadFileToGoogleDrive(file: File, scriptUrl?: string): Promise<string | null> {
    const cleanUrl = scriptUrl?.trim();
    if (!cleanUrl) return null;

    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = reader.result as string;
          const commaIdx = result.indexOf(',');
          resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
        };
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });

      const res = await fetch(cleanUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          base64,
          mimeType: file.type || 'image/jpeg',
          filename: file.name || `homework_${Date.now()}.jpg`,
        }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (data?.success && typeof data.url === 'string' && data.url) {
        return data.url;
      }
      return null;
    } catch (err) {
      console.warn('Google Drive upload failed, falling back:', err);
      return null;
    }
  },

  resetAll() {
    localStorage.clear();
    location.reload();
  }
};
