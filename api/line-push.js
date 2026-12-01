export default async function handler(req, res) {
  // Enable CORS so both krunmootuang.web.app and khunmootuang.vercel.app can call this API
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    const {
      channelAccessToken,
      mode, // 'broadcast' | 'push' | 'multicast'
      to,   // string (groupId / userId) or string[] (userIds)
      altText,
      flexContents,
      textFallback
    } = req.body || {};

    const token = (channelAccessToken || process.env.LINE_CHANNEL_ACCESS_TOKEN || '').trim();
    if (!token) {
      return res.status(400).json({
        success: false,
        error: 'missing_token',
        message: 'ยังไม่ได้ตั้งค่า LINE Channel Access Token ในเมนูตั้งค่า ⚙️'
      });
    }

    const messages = [];
    if (flexContents) {
      messages.push({
        type: 'flex',
        altText: altText || '🐷 คุณหมูทวงแจ้งเตือนการบ้าน!',
        contents: flexContents
      });
    } else if (textFallback) {
      messages.push({
        type: 'text',
        text: textFallback
      });
    } else {
      return res.status(400).json({
        success: false,
        error: 'missing_message',
        message: 'ไม่พบเนื้อหาข้อความที่จะส่ง'
      });
    }

    // Decide which LINE Messaging API endpoint to call:
    // 1. If 'to' is an array of valid LINE userIds (U...), use multicast (or push if 1)
    // 2. If 'to' is a single valid ID (U... / C... / R...), use push
    // 3. Otherwise (or if mode === 'broadcast'), use broadcast so every follower of the LINE OA receives the card!
    let endpoint = 'https://api.line.me/v2/bot/message/broadcast';
    let bodyPayload = { messages };

    if (mode === 'push' && typeof to === 'string' && to.trim().length > 10) {
      endpoint = 'https://api.line.me/v2/bot/message/push';
      bodyPayload = { to: to.trim(), messages };
    } else if (mode === 'multicast' && Array.isArray(to) && to.length > 0) {
      const validIds = to.filter((id) => typeof id === 'string' && /^U[0-9a-f]{32}$/i.test(id.trim()));
      if (validIds.length > 0) {
        endpoint = 'https://api.line.me/v2/bot/message/multicast';
        bodyPayload = { to: validIds, messages };
      }
    }

    const lineRes = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(bodyPayload)
    });

    const data = await lineRes.json().catch(() => ({}));

    if (!lineRes.ok) {
      // If multicast/push failed due to invalid userId, automatically fallback to broadcast so the teacher still gets the message!
      if (endpoint !== 'https://api.line.me/v2/bot/message/broadcast') {
        const fallbackRes = await fetch('https://api.line.me/v2/bot/message/broadcast', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ messages })
        });
        const fallbackData = await fallbackRes.json().catch(() => ({}));
        if (fallbackRes.ok) {
          return res.status(200).json({
            success: true,
            modeUsed: 'broadcast_fallback',
            message: 'ส่งการ์ดผ่าน LINE Broadcast เข้าบัญชี LINE OA สำเร็จ!'
          });
        }
        return res.status(fallbackRes.status).json({
          success: false,
          error: fallbackData?.message || data?.message || 'LINE API Error',
          details: fallbackData
        });
      }

      return res.status(lineRes.status).json({
        success: false,
        error: data?.message || 'LINE API Error',
        details: data
      });
    }

    return res.status(200).json({
      success: true,
      modeUsed: endpoint.split('/').pop(),
      data
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: err.message || 'Internal Server Error'
    });
  }
}
