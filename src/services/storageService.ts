import { Student, Assignment, Submission, AttendanceRecord, ExamSession, WordCloudItem, LivePoll, LineSettings, MascotType, Classroom } from '../types';
import { INITIAL_ATTENDANCE, INITIAL_EXAM, INITIAL_WORD_CLOUD, INITIAL_POLL } from '../mockData';
import { db } from '../firebase';
import { doc, getDoc, setDoc, onSnapshot, Unsubscribe } from 'firebase/firestore';

const STORAGE_KEYS = {
  CLASSROOMS: 'khunmoo_classrooms',
  STUDENTS: 'khunmoo_students',
  ASSIGNMENTS: 'khunmoo_assignments',
  SUBMISSIONS: 'khunmoo_submissions',
  ATTENDANCE: 'khunmoo_attendance',
  EXAM: 'khunmoo_exam',
  WORD_CLOUD: 'khunmoo_wordcloud',
  POLL: 'khunmoo_poll',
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
  onAssignmentsChange?: (assignments: Assignment[]) => void;
  onSubmissionsChange?: (submissions: Submission[]) => void;
  onAttendanceChange?: (attendance: AttendanceRecord) => void;
  onExamChange?: (exam: ExamSession) => void;
  onWordCloudChange?: (items: WordCloudItem[]) => void;
  onPollChange?: (poll: LivePoll) => void;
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
          loadedFromCloud[key] = true;
          if (snapshot.exists()) {
            const val = snapshot.data()?.data as T;
            if (val !== undefined) {
              const jsonStr = JSON.stringify(val);
              if (lastSavedJson[key] !== jsonStr) {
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
        },
        (error) => {
          loadedFromCloud[key] = true;
          console.warn(`Realtime sync listener warning (${key}):`, error);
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
    bindDoc('wordCloud', STORAGE_KEYS.WORD_CLOUD, INITIAL_WORD_CLOUD, callbacks.onWordCloudChange);
    bindDoc('poll', STORAGE_KEYS.POLL, INITIAL_POLL, callbacks.onPollChange);
    bindDoc('settings', STORAGE_KEYS.SETTINGS, defaultSettings, callbacks.onSettingsChange);

    return () => {
      unsubscribes.forEach((fn) => fn());
    };
  },

  // Add or update student directly in Firestore to prevent overwrite conflicts
  async addOrUpdateStudent(newStudent: Student): Promise<Student[]> {
    try {
      const docRef = doc(db, 'classroom_data', 'students');
      const snap = await getDoc(docRef);
      let list: Student[] = snap.exists() && snap.data()?.data ? snap.data().data : this.getStudents();

      const existingIdx = list.findIndex(
        (s) =>
          s.id === newStudent.id ||
          (s.lineUserId && newStudent.lineUserId && s.lineUserId === newStudent.lineUserId) ||
          (s.classroom === newStudent.classroom && s.studentNumber === newStudent.studentNumber) ||
          (s.classroom === newStudent.classroom && s.name.trim() === newStudent.name.trim())
      );

      if (existingIdx >= 0) {
        list[existingIdx] = { ...list[existingIdx], ...newStudent, id: list[existingIdx].id };
      } else {
        list.push(newStudent);
      }

      loadedFromCloud['students'] = true;
      this.saveStudents(list, true);
      return list;
    } catch (err) {
      console.warn('Error in addOrUpdateStudent, falling back to local:', err);
      const list = this.getStudents();
      const existingIdx = list.findIndex((s) => s.id === newStudent.id);
      if (existingIdx >= 0) {
        list[existingIdx] = newStudent;
      } else {
        list.push(newStudent);
      }
      this.saveStudents(list, true);
      return list;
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
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
    syncToFirestore('settings', settings, force);
  },

  getMascot(): MascotType {
    return 'pig';
  },

  saveMascot(_mascot: MascotType) {
    localStorage.setItem(STORAGE_KEYS.MASCOT, 'pig');
  },

  resetAll() {
    localStorage.clear();
    location.reload();
  }
};
