import { Assignment, Student } from '../types';

export interface LinePushMessagePayload {
  to: string | string[];
  type: 'flex' | 'text';
  altText: string;
  contents?: Record<string, unknown>;
  text?: string;
  sentAt: string;
  status: 'delivered' | 'pending';
}

export const DEFAULT_MASCOT_URL = 'https://khunmootuang.vercel.app/khunmoo-mascot.png';

export function resolveMascotImageUrl(customUrl?: string): string {
  if (customUrl && customUrl.trim().startsWith('https://')) {
    return customUrl.trim();
  }
  if (typeof window !== 'undefined' && window.location.origin.startsWith('https://')) {
    return `${window.location.origin}/khunmoo-mascot.png`;
  }
  return DEFAULT_MASCOT_URL;
}

export const lineService = {
  // Generate authentic, rich LINE Flex Message (Bubble or Carousel if many students) for Homework Reminder (ทวงงาน)
  createAssignmentFlexBubble(
    assignment: Assignment,
    targetStudentName?: string,
    pendingStudents?: { studentNumber: number; name: string; nickname?: string }[],
    liffId: string = '',
    customMascotUrl?: string,
    submittedCount: number = 0,
    totalStudents: number = 0
  ): Record<string, unknown> {
    const mascotName = 'คุณหมูทวง V.2';
    const heroImageUrl = resolveMascotImageUrl(customMascotUrl);
    const baseAppUrl =
      typeof window !== 'undefined' && window.location.origin.startsWith('https://')
        ? window.location.origin
        : 'https://khunmootuang.vercel.app';

    const isRealLiff = Boolean(
      liffId &&
        liffId.trim() !== '' &&
        liffId.trim() !== '2001234567-AbCdEfGh' &&
        /^\d{6,15}-[a-zA-Z0-9_-]{4,20}$/.test(liffId.trim())
    );

    const submitUri = isRealLiff
      ? `https://liff.line.me/${liffId.trim()}?role=student&assignmentId=${encodeURIComponent(assignment.id)}&class=${encodeURIComponent(assignment.classroom || '')}`
      : `${baseAppUrl}/?role=student&assignmentId=${encodeURIComponent(assignment.id)}&class=${encodeURIComponent(assignment.classroom || '')}`;
    const detailUri = isRealLiff
      ? `https://liff.line.me/${liffId.trim()}?role=student&view=detail&id=${encodeURIComponent(assignment.id)}&class=${encodeURIComponent(assignment.classroom || '')}`
      : `${baseAppUrl}/?role=student&view=detail&id=${encodeURIComponent(assignment.id)}&class=${encodeURIComponent(assignment.classroom || '')}`;

    // Calculate progress bar percentage
    const total = totalStudents > 0 ? totalStudents : (pendingStudents ? pendingStudents.length + submittedCount : 1);
    const done = totalStudents > 0 ? Math.max(0, totalStudents - (pendingStudents?.length ?? 0)) : submittedCount;
    const progressPct = Math.min(100, Math.max(5, Math.round((done / Math.max(1, total)) * 100)));

    // Build student row helper for Flex Message
    const buildStudentRow = (s: { studentNumber: number; name: string; nickname?: string }, index: number) => ({
      type: 'box',
      layout: 'horizontal',
      paddingAll: '6px',
      paddingStart: '10px',
      paddingEnd: '10px',
      backgroundColor: index % 2 === 0 ? '#fff1f2' : '#ffffff',
      cornerRadius: '8px',
      alignItems: 'center',
      contents: [
        {
          type: 'box',
          layout: 'vertical',
          width: '44px',
          backgroundColor: '#e11d48',
          cornerRadius: '6px',
          paddingAll: '2px',
          alignItems: 'center',
          justifyContent: 'center',
          contents: [
            {
              type: 'text',
              text: `#${s.studentNumber}`,
              color: '#ffffff',
              size: 'xxs',
              weight: 'bold',
              align: 'center'
            }
          ]
        },
        {
          type: 'text',
          text: `${s.name}${s.nickname ? ` (${s.nickname})` : ''}`,
          size: 'xs',
          color: '#881337',
          weight: 'bold',
          margin: 'sm',
          flex: 1,
          wrap: true
        },
        {
          type: 'text',
          text: 'ค้างส่ง',
          size: 'xxs',
          color: '#e11d48',
          weight: 'bold',
          align: 'end',
          flex: 0
        }
      ]
    });

    // Build pending students section on the main bubble (up to 15 students on first card; if more, we also add continuation bubbles!)
    const firstPageStudents = pendingStudents ? pendingStudents.slice(0, 15) : [];
    const remainingStudents = pendingStudents ? pendingStudents.slice(15) : [];

    let pendingBox: Record<string, unknown> | null = null;
    if (targetStudentName) {
      pendingBox = {
        type: 'box',
        layout: 'vertical',
        margin: 'lg',
        paddingAll: '12px',
        backgroundColor: '#fff1f2',
        cornerRadius: '14px',
        borderColor: '#fda4af',
        borderWidth: '2px',
        contents: [
          {
            type: 'text',
            text: `🚨 แจ้งเตือนส่งงานด่วน!`,
            weight: 'bold',
            size: 'xs',
            color: '#be123c'
          },
          {
            type: 'text',
            text: `👤 ${targetStudentName}`,
            weight: 'bold',
            size: 'sm',
            color: '#e11d48',
            margin: 'xs',
            wrap: true
          },
          {
            type: 'text',
            text: 'ส่งงานวันนี้รับ +15 EXP และสุ่มไข่สัตว์เลี้ยง 1 ฟองทันที! 🐷🥚',
            size: 'xxs',
            color: '#9f1239',
            margin: 'xs',
            wrap: true
          }
        ]
      };
    } else if (pendingStudents !== undefined) {
      if (pendingStudents.length > 0) {
        const studentRowItems: Record<string, unknown>[] = firstPageStudents.map((s, idx) => buildStudentRow(s, idx));
        if (remainingStudents.length > 0) {
          studentRowItems.push({
            type: 'box',
            layout: 'horizontal',
            paddingAll: '6px',
            backgroundColor: '#ffe4e6',
            cornerRadius: '8px',
            justifyContent: 'center',
            alignItems: 'center',
            contents: [
              {
                type: 'text',
                text: `👉 ปัดขวาดูรายชื่อต่ออีก ${remainingStudents.length} คน`,
                size: 'xxs',
                weight: 'bold',
                color: '#be123c',
                align: 'center'
              }
            ]
          });
        }

        pendingBox = {
          type: 'box',
          layout: 'vertical',
          margin: 'lg',
          paddingAll: '12px',
          backgroundColor: '#fff5f7',
          cornerRadius: '14px',
          borderColor: '#fecdd3',
          borderWidth: '1px',
          spacing: 'xs',
          contents: [
            {
              type: 'box',
              layout: 'horizontal',
              alignItems: 'center',
              margin: 'none',
              contents: [
                {
                  type: 'text',
                  text: `🚨 รายชื่อคนยังไม่ส่ง (${pendingStudents.length} คน)`,
                  weight: 'bold',
                  size: 'xs',
                  color: '#e11d48',
                  flex: 1
                },
                {
                  type: 'text',
                  text: `ส่งแล้ว ${done}/${total}`,
                  size: 'xxs',
                  weight: 'bold',
                  color: '#059669',
                  align: 'end',
                  flex: 0
                }
              ]
            },
            // Progress Bar
            {
              type: 'box',
              layout: 'vertical',
              backgroundColor: '#ffe4e6',
              height: '6px',
              cornerRadius: '3px',
              margin: 'xs',
              contents: [
                {
                  type: 'box',
                  layout: 'vertical',
                  backgroundColor: '#10b981',
                  height: '6px',
                  width: `${progressPct}%`,
                  cornerRadius: '3px',
                  contents: []
                }
              ]
            },
            {
              type: 'box',
              layout: 'vertical',
              margin: 'sm',
              spacing: 'xs',
              contents: studentRowItems
            }
          ]
        };
      } else {
        pendingBox = {
          type: 'box',
          layout: 'vertical',
          margin: 'lg',
          paddingAll: '12px',
          backgroundColor: '#ecfdf5',
          cornerRadius: '14px',
          borderColor: '#6ee7b7',
          borderWidth: '1px',
          alignItems: 'center',
          contents: [
            {
              type: 'text',
              text: '🎉 ยอดเยี่ยม! ส่งงานครบทุกคนแล้ว 100%',
              weight: 'bold',
              size: 'xs',
              color: '#047857',
              align: 'center'
            }
          ]
        };
      }
    }

    const bodyContents: Record<string, unknown>[] = [
      // Subject & Classroom Badges
      {
        type: 'box',
        layout: 'horizontal',
        spacing: 'sm',
        alignItems: 'center',
        contents: [
          {
            type: 'box',
            layout: 'vertical',
            backgroundColor: '#ffe4e6',
            cornerRadius: '6px',
            paddingAll: '4px',
            paddingStart: '8px',
            paddingEnd: '8px',
            flex: 0,
            contents: [
              {
                type: 'text',
                text: `📚 ${assignment.subject || 'วิชาทั่วไป'}`,
                size: 'xxs',
                weight: 'bold',
                color: '#be123c'
              }
            ]
          },
          {
            type: 'box',
            layout: 'vertical',
            backgroundColor: '#f1f5f9',
            cornerRadius: '6px',
            paddingAll: '4px',
            paddingStart: '8px',
            paddingEnd: '8px',
            flex: 0,
            contents: [
              {
                type: 'text',
                text: `🏫 ห้อง ${assignment.classroom || 'ทั่วไป'}`,
                size: 'xxs',
                weight: 'bold',
                color: '#334155'
              }
            ]
          }
        ]
      },
      // Assignment Title
      {
        type: 'text',
        text: assignment.title,
        weight: 'bold',
        size: 'lg',
        wrap: true,
        color: '#0f172a',
        margin: 'md'
      },
      // Info Card (Due Date & Reward)
      {
        type: 'box',
        layout: 'vertical',
        margin: 'md',
        paddingAll: '12px',
        backgroundColor: '#f8fafc',
        cornerRadius: '12px',
        borderColor: '#e2e8f0',
        borderWidth: '1px',
        spacing: 'sm',
        contents: [
          {
            type: 'box',
            layout: 'horizontal',
            alignItems: 'center',
            contents: [
              {
                type: 'text',
                text: '⏰ กำหนดส่ง:',
                size: 'xs',
                color: '#64748b',
                flex: 3
              },
              {
                type: 'text',
                text: `${assignment.dueDate} น.`,
                size: 'xs',
                color: '#e11d48',
                weight: 'bold',
                flex: 5,
                wrap: true
              }
            ]
          },
          {
            type: 'box',
            layout: 'horizontal',
            alignItems: 'center',
            contents: [
              {
                type: 'text',
                text: '🎁 รางวัล:',
                size: 'xs',
                color: '#64748b',
                flex: 3
              },
              {
                type: 'text',
                text: `${assignment.maxScore} คะแนน (+15 EXP & 🥚 ไข่สุ่ม)`,
                size: 'xs',
                color: '#059669',
                weight: 'bold',
                flex: 5,
                wrap: true
              }
            ]
          }
        ]
      }
    ];

    if (pendingBox) {
      bodyContents.push(pendingBox);
    }

    if (assignment.description) {
      bodyContents.push(
        {
          type: 'separator',
          margin: 'lg'
        },
        {
          type: 'text',
          text: `💡 คำชี้แจง: ${assignment.description}`,
          size: 'xxs',
          color: '#64748b',
          wrap: true,
          margin: 'md'
        }
      );
    }

    const mainBubble: Record<string, unknown> = {
      type: 'bubble',
      size: 'mega',
      header: {
        type: 'box',
        layout: 'horizontal',
        backgroundColor: '#e11d48',
        paddingAll: '14px',
        alignItems: 'center',
        spacing: 'md',
        contents: [
          {
            type: 'box',
            layout: 'vertical',
            width: '46px',
            height: '46px',
            cornerRadius: '23px',
            borderColor: '#fda4af',
            borderWidth: '2px',
            backgroundColor: '#ffffff',
            contents: [
              {
                type: 'image',
                url: heroImageUrl,
                size: 'full',
                aspectMode: 'cover',
                aspectRatio: '1:1'
              }
            ]
          },
          {
            type: 'box',
            layout: 'vertical',
            flex: 1,
            contents: [
              {
                type: 'box',
                layout: 'horizontal',
                alignItems: 'center',
                contents: [
                  {
                    type: 'text',
                    text: `🐷 ${mascotName}`,
                    color: '#ffffff',
                    weight: 'bold',
                    size: 'md',
                    flex: 1
                  },
                  {
                    type: 'box',
                    layout: 'vertical',
                    backgroundColor: '#fbbf24',
                    cornerRadius: '8px',
                    paddingAll: '2px',
                    paddingStart: '6px',
                    paddingEnd: '6px',
                    flex: 0,
                    contents: [
                      {
                        type: 'text',
                        text: 'ทวงงานด่วน!',
                        color: '#78350f',
                        size: 'xxs',
                        weight: 'bold'
                      }
                    ]
                  }
                ]
              },
              {
                type: 'text',
                text: targetStudentName ? `ส่งถึง: ${targetStudentName}` : `ประกาศห้อง ${assignment.classroom || 'เรียนรวม'} • ส่งได้หลายไฟล์`,
                color: '#ffe4e6',
                size: 'xxs',
                margin: 'xs',
                wrap: true
              }
            ]
          }
        ]
      },
      hero: {
        type: 'box',
        layout: 'vertical',
        contents: [
          {
            type: 'image',
            url: heroImageUrl,
            size: 'full',
            aspectRatio: '20:10',
            aspectMode: 'cover',
            action: {
              type: 'uri',
              uri: submitUri
            }
          },
          {
            type: 'box',
            layout: 'horizontal',
            backgroundColor: '#0f172aCC',
            paddingAll: '6px',
            paddingStart: '12px',
            paddingEnd: '12px',
            position: 'absolute',
            offsetBottom: '0px',
            offsetStart: '0px',
            offsetEnd: '0px',
            alignItems: 'center',
            contents: [
              {
                type: 'text',
                text: '✨ แนบรูป/เอกสารได้หลายไฟล์พร้อมกัน!',
                color: '#fde68a',
                size: 'xxs',
                weight: 'bold',
                flex: 1
              },
              {
                type: 'text',
                text: `ค้างส่ง ${pendingStudents ? pendingStudents.length : 0} คน`,
                color: '#ffffff',
                size: 'xxs',
                weight: 'bold',
                align: 'end'
              }
            ]
          }
        ]
      },
      body: {
        type: 'box',
        layout: 'vertical',
        paddingAll: '16px',
        contents: bodyContents
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        spacing: 'sm',
        paddingAll: '14px',
        backgroundColor: '#f8fafc',
        contents: [
          {
            type: 'button',
            style: 'primary',
            height: 'sm',
            color: '#06C755',
            action: {
              type: 'uri',
              label: '🚀 กดส่งการบ้านทันที (แนบได้หลายไฟล์)',
              uri: submitUri
            }
          },
          {
            type: 'button',
            style: 'secondary',
            height: 'sm',
            action: {
              type: 'uri',
              label: '📖 ดูโจทย์และสถานะของฉัน',
              uri: detailUri
            }
          }
        ]
      }
    };

    // If there are more than 15 pending students, build additional bubbles in a Carousel so NO student is ever cut off!
    if (!targetStudentName && remainingStudents.length > 0) {
      const bubbles: Record<string, unknown>[] = [mainBubble];
      const chunkSize = 20;
      for (let i = 0; i < remainingStudents.length; i += chunkSize) {
        const chunk = remainingStudents.slice(i, i + chunkSize);
        const pageNum = Math.floor(i / chunkSize) + 2;
        bubbles.push({
          type: 'bubble',
          size: 'mega',
          header: {
            type: 'box',
            layout: 'horizontal',
            backgroundColor: '#be123c',
            paddingAll: '14px',
            alignItems: 'center',
            contents: [
              {
                type: 'text',
                text: `🐷 รายชื่อคนยังไม่ส่ง (หน้าที่ ${pageNum})`,
                color: '#ffffff',
                weight: 'bold',
                size: 'sm',
                flex: 1
              },
              {
                type: 'text',
                text: `ห้อง ${assignment.classroom}`,
                color: '#fecdd3',
                size: 'xxs',
                align: 'end'
              }
            ]
          },
          body: {
            type: 'box',
            layout: 'vertical',
            paddingAll: '14px',
            spacing: 'xs',
            contents: [
              {
                type: 'text',
                text: `งาน: ${assignment.title}`,
                size: 'xs',
                weight: 'bold',
                color: '#334155',
                margin: 'none',
                wrap: true
              },
              {
                type: 'separator',
                margin: 'sm'
              },
              {
                type: 'box',
                layout: 'vertical',
                margin: 'sm',
                spacing: 'xs',
                contents: chunk.map((s, idx) => buildStudentRow(s, idx))
              }
            ]
          },
          footer: {
            type: 'box',
            layout: 'vertical',
            paddingAll: '12px',
            contents: [
              {
                type: 'button',
                style: 'primary',
                height: 'sm',
                color: '#06C755',
                action: {
                  type: 'uri',
                  label: '🚀 ส่งการบ้านที่นี่',
                  uri: submitUri
                }
              }
            ]
          }
        });
      }

      return {
        type: 'carousel',
        contents: bubbles.slice(0, 10) // LINE allows up to 10 bubbles per carousel
      };
    }

    return mainBubble;
  },

  // Generate Grade Result Flex Bubble
  createGradeResultFlexBubble(
    studentName: string,
    assignmentTitle: string,
    score: number,
    maxScore: number,
    comment?: string,
    mascot: 'pig' | 'chicken' = 'pig',
    customMascotUrl?: string
  ) {
    const mascotEmoji = mascot === 'chicken' ? '🐔' : '🐷';
    const heroImageUrl = resolveMascotImageUrl(customMascotUrl);

    return {
      type: 'bubble',
      size: 'mega',
      header: {
        type: 'box',
        layout: 'horizontal',
        backgroundColor: '#059669',
        paddingAll: '14px',
        spacing: 'md',
        alignItems: 'center',
        contents: [
          {
            type: 'box',
            layout: 'vertical',
            width: '42px',
            height: '42px',
            cornerRadius: '21px',
            backgroundColor: '#ffffff',
            contents: [
              {
                type: 'image',
                url: heroImageUrl,
                size: 'full',
                aspectMode: 'cover',
                aspectRatio: '1:1'
              }
            ]
          },
          {
            type: 'box',
            layout: 'vertical',
            flex: 1,
            contents: [
              {
                type: 'text',
                text: `${mascotEmoji} ตรวจการบ้านเรียบร้อย!`,
                color: '#ffffff',
                weight: 'bold',
                size: 'md'
              },
              {
                type: 'text',
                text: `ผู้รับ: ${studentName}`,
                color: '#d1fae5',
                size: 'xs',
                margin: 'xs'
              }
            ]
          }
        ]
      },
      body: {
        type: 'box',
        layout: 'vertical',
        paddingAll: '18px',
        contents: [
          {
            type: 'text',
            text: assignmentTitle,
            weight: 'bold',
            size: 'md',
            wrap: true
          },
          {
            type: 'box',
            layout: 'vertical',
            margin: 'lg',
            alignItems: 'center',
            backgroundColor: '#ecfdf5',
            paddingAll: '14px',
            cornerRadius: '14px',
            contents: [
              {
                type: 'text',
                text: `${score} / ${maxScore} คะแนน`,
                size: 'xxl',
                weight: 'bold',
                color: '#059669'
              },
              {
                type: 'text',
                text: '🎉 ได้รับ +20 EXP & ไข่สุ่มสัตว์เลี้ยง 1 ฟอง!',
                size: 'xs',
                color: '#d97706',
                margin: 'sm',
                weight: 'bold'
              }
            ]
          },
          ...(comment
            ? [
                {
                  type: 'separator',
                  margin: 'lg'
                },
                {
                  type: 'text',
                  text: `💬 ข้อความจากครู: "${comment}"`,
                  size: 'xs',
                  color: '#334155',
                  style: 'italic',
                  margin: 'md',
                  wrap: true
                }
              ]
            : [])
        ]
      }
    };
  },

  // Send REAL message to LINE Official Account via Serverless API
  async sendPushNotification(
    targetStudents: Student[],
    flexBubble: Record<string, unknown>,
    channelAccessToken?: string,
    altText: string = '🐷 คุณหมูทวงแจ้งเตือนการบ้าน!',
    lineGroupId?: string,
    mentionAll: boolean = true
  ): Promise<{
    success: boolean;
    deliveredCount: number;
    timestamp: string;
    modeUsed?: string;
    error?: string;
  }> {
    const token = channelAccessToken?.trim() || '';
    if (!token) {
      return {
        success: false,
        deliveredCount: 0,
        timestamp: new Date().toLocaleTimeString('th-TH'),
        error: 'missing_token'
      };
    }

    // Determine valid LINE User IDs (must start with U and be 33 chars)
    const validUserIds = targetStudents
      .map((s) => s.lineUserId?.trim())
      .filter((id): id is string => Boolean(id && /^U[0-9a-f]{32}$/i.test(id)));

    let mode: 'push' | 'multicast' | 'broadcast' = 'broadcast';
    let to: string | string[] | undefined = undefined;
    const isGroupTarget = Boolean(lineGroupId && /^[CR][0-9a-f]{32}$/i.test(lineGroupId.trim()));

    if (lineGroupId && /^[CRU][0-9a-f]{32}$/i.test(lineGroupId.trim())) {
      mode = 'push';
      to = lineGroupId.trim();
    } else if (validUserIds.length === 1 && targetStudents.length === 1) {
      mode = 'push';
      to = validUserIds[0];
    } else if (validUserIds.length > 0 && validUserIds.length === targetStudents.length) {
      mode = 'multicast';
      to = validUserIds;
    } else {
      // Broadcast to all followers of the LINE OA so everyone (even those who haven't bound User ID yet) receives the card!
      mode = 'broadcast';
    }

    // Build LINE messages array (prepend textV2 @all mention when pushing to a LINE Group)
    const messages: Record<string, unknown>[] = [];
    if (isGroupTarget && mentionAll) {
      messages.push({
        type: 'textV2',
        text: `{everyone} ${altText}`,
        substitution: {
          everyone: {
            type: 'mention',
            mentionee: { type: 'all' },
          },
        },
      });
    }
    messages.push({
      type: 'flex',
      altText,
      contents: flexBubble,
    });

    // Prefer custom PHP Server proxy if configured in Settings, otherwise use Vercel serverless endpoint
    let phpBase = '';
    if (typeof window !== 'undefined') {
      try {
        const rawSettings = localStorage.getItem('khunmoo_settings');
        if (rawSettings) {
          const parsed = JSON.parse(rawSettings);
          if (typeof parsed?.phpApiBaseUrl === 'string' && parsed.phpApiBaseUrl.trim()) {
            phpBase = parsed.phpApiBaseUrl
              .trim()
              .replace(/\/(upload|line-push|line-webhook|index)\.php$/i, '')
              .replace(/\/+$/, '');
          }
        }
      } catch {
        // ignore storage parse errors
      }
    }

    const apiEndpoint = phpBase
      ? `${phpBase}/line-push.php`
      : typeof window !== 'undefined' && window.location.hostname.includes('vercel.app')
      ? '/api/line-push'
      : 'https://khunmootuang.vercel.app/api/line-push';

    try {
      const res = await fetch(apiEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          channelAccessToken: token,
          mode,
          to,
          altText,
          flexContents: flexBubble,
          messages,
        })
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        return {
          success: true,
          deliveredCount: targetStudents.length,
          timestamp: new Date().toLocaleTimeString('th-TH'),
          modeUsed: data.modeUsed || mode
        };
      } else {
        return {
          success: false,
          deliveredCount: 0,
          timestamp: new Date().toLocaleTimeString('th-TH'),
          error: data.error || data.message || `HTTP ${res.status}`
        };
      }
    } catch (err: any) {
      return {
        success: false,
        deliveredCount: 0,
        timestamp: new Date().toLocaleTimeString('th-TH'),
        error: err?.message || 'Network error'
      };
    }
  }
};
