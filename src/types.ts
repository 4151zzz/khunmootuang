export type MascotType = 'pig' | 'chicken';

export type UserRole = 'teacher' | 'student';

export interface Classroom {
  id: string;
  name: string;
  gradeLevel?: string;
  academicYear?: string;
  description?: string;
  lineGroupId?: string;
}

export interface Student {
  id: string;
  studentNumber: number;
  name: string;
  nickname: string;
  avatar: string;
  classroom: string;
  lineUserId?: string;
  exp: number;
  level: number;
  streakDays: number;
  unopenedEggs: number;
  pets: OwnedPet[];
  seatRow: number;
  seatCol: number;
}

export interface OwnedPet {
  id: string;
  petId: string;
  name: string;
  type: string;
  rarity: 'Common' | 'Rare' | 'Epic' | 'Legendary';
  level: number;
  imageUrl: string;
  description: string;
  obtainedAt: string;
}

export type SubmissionStatus = 'pending' | 'returned' | 'submitted_ontime' | 'submitted_late' | 'graded';

export interface Submission {
  id: string;
  assignmentId: string;
  studentId: string;
  submittedAt?: string;
  fileUrl?: string;
  fileUrls?: string[];
  fileNames?: string[];
  annotatedImageUrl?: string;
  status: SubmissionStatus;
  score?: number;
  maxScore: number;
  teacherComment?: string;
  returnReason?: string;
  returnedAt?: string;
  aiFeedback?: {
    strengths: string;
    suggestions: string;
    suggestedScore: number;
    criteriaReview: { criteria: string; passed: boolean; note: string }[];
  };
  peerLikes: number;
  peerComments: { id: string; studentName: string; text: string; time: string }[];
}

export interface Assignment {
  id: string;
  title: string;
  subject: string;
  classroom: string;
  description: string;
  dueDate: string;
  maxScore: number;
  rubrics: string[];
  createdAt: string;
  step: 1 | 2 | 3 | 4 | 5 | 6; // 1:มอบหมาย, 2:ทวงงาน, 3:ตรวจงาน, 4:แจ้งผล, 5:เข้าDrive, 6:ทำคะแนน
  reminderSentCount: number;
}

export type AttendanceStatus = 'present' | 'late' | 'leave' | 'absent';

export interface AttendanceRecord {
  id: string;
  date: string;
  classroom: string;
  records: {
    studentId: string;
    status: AttendanceStatus;
    checkInTime?: string;
  }[];
}

export interface ExamQuestion {
  id: number;
  question: string;
  options: string[];
  correctIndex: number;
}

export interface ExamLog {
  studentId: string;
  studentName: string;
  switchCount: number;
  lastBlurTime?: string;
  status: 'in_progress' | 'submitted' | 'flagged';
  score?: number;
  totalQuestions?: number;
  submittedAt?: string;
  answers?: Record<number, number>;
}

export interface ExamSession {
  id: string;
  title: string;
  subject: string;
  classroom: string;
  durationMinutes: number;
  description?: string;
  createdAt?: string;
  questions: ExamQuestion[];
  active: boolean;
  logs: ExamLog[];
}

export interface WordCloudItem {
  id: string;
  word: string;
  count: number;
  color: string;
}

export interface LivePoll {
  question: string;
  options: { label: string; count: number; color: string }[];
  totalVotes: number;
}

export interface LiveRoomConfig {
  activeMode: 'wordcloud' | 'poll';
  wordCloudQuestion: string;
  isOpen: boolean;
}

export interface ClassroomLiveRoomData {
  wordCloud: WordCloudItem[];
  poll: LivePoll;
  liveConfig: LiveRoomConfig;
}

export interface TeacherAccount {
  id: string;
  name: string;
  username: string;
  subject?: string;
  role?: string;
}

export interface LineSettings {
  channelAccessToken: string;
  channelSecret: string;
  liffId: string;
  webhookUrl: string;
  geminiApiKey: string;
  mascotImageUrl?: string;
  phpApiBaseUrl?: string;
  googleDriveScriptUrl?: string;
}

export type PresentationToolMode = 'none' | 'mcq' | 'short_answer';

export interface SlideQuestionConfig {
  type: 'mcq' | 'short_answer';
  prompt: string;
  mcqOptions?: string[];
  mcqChoiceLabels?: Record<string, string>;
  mcqCorrectOption?: string | null;
  timerSec?: number;
}

export interface PresentationSession {
  roomCode: string;
  classroom: string;
  title: string;
  totalSlides: number;
  currentSlide: number;
  activeTool: PresentationToolMode;
  questionPrompt: string;
  mcqOptions: string[];
  mcqChoiceLabels?: Record<string, string>;
  mcqCorrectOption?: string | null;
  isQuestionOpen: boolean;
  isPresenting?: boolean;
  slideQuestions?: Record<string, SlideQuestionConfig>;
  timerEndAt: number | null;
  timerDurationSec: number;
  pickedParticipantId?: string | null;
  pickedParticipantName?: string | null;
  isActive: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface PresentationSlide {
  index: number;
  imageUrl: string;
  thumbUrl: string;
  width: number;
  height: number;
}

export interface PresentationParticipant {
  id: string;
  studentNumber: number;
  name: string;
  classroom?: string;
  stars: number;
  joinedAt: number;
  lastSeenAt: number;
}

export interface PresentationResponse {
  id: string;
  slideIndex: number;
  participantId: string;
  studentName: string;
  studentNumber: number;
  type: 'mcq' | 'short_answer';
  answer: string;
  starsAwarded: number;
  submittedAt: number;
}
