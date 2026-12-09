<?php
require_once __DIR__ . '/config.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    echo 'OK';
    exit;
}

$raw = file_get_contents('php://input');

// Verify LINE signature if LINE_CHANNEL_SECRET is configured
if (LINE_CHANNEL_SECRET !== '') {
    $signature = $_SERVER['HTTP_X_LINE_SIGNATURE'] ?? '';
    $hash = base64_encode(hash_hmac('sha256', $raw, LINE_CHANNEL_SECRET, true));
    if (!hash_equals($hash, $signature)) {
        http_response_code(403);
        echo 'Invalid signature';
        exit;
    }
}

$body = json_decode($raw, true);
$events = $body['events'] ?? [];

function logWebhook(string $msg): void {
    if (!is_dir(TEACHER_DATA_DIR)) {
        @mkdir(TEACHER_DATA_DIR, 0755, true);
    }
    @file_put_contents(
        TEACHER_DATA_DIR . '/webhook.log',
        '[' . date('Y-m-d H:i:s') . '] ' . $msg . "\n",
        FILE_APPEND
    );
}

function replyLineMessage(string $replyToken, string $text): void {
    if (LINE_CHANNEL_ACCESS_TOKEN === '' || $replyToken === '') {
        logWebhook('Skip reply: missing LINE_CHANNEL_ACCESS_TOKEN or replyToken');
        return;
    }

    $payload = [
        'replyToken' => $replyToken,
        'messages' => [
            ['type' => 'text', 'text' => $text],
        ],
    ];

    $ch = curl_init('https://api.line.me/v2/bot/message/reply');
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER => [
            'Content-Type: application/json',
            'Authorization: Bearer ' . LINE_CHANNEL_ACCESS_TOKEN,
        ],
        CURLOPT_POSTFIELDS => json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
        CURLOPT_TIMEOUT => 15,
    ]);
    $resp = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $err = curl_error($ch);
    curl_close($ch);

    if ($code < 200 || $code >= 300) {
        logWebhook("LINE Reply HTTP {$code} err={$err} resp={$resp}");
    }
}

foreach ($events as $event) {
    $type = $event['type'] ?? '';
    $replyToken = $event['replyToken'] ?? '';
    $source = $event['source'] ?? [];
    $userId = $source['userId'] ?? '';
    $groupId = $source['groupId'] ?? ($source['roomId'] ?? '');

    logWebhook("event={$type} groupId={$groupId} userId={$userId}");

    if ($type === 'follow' && $userId !== '') {
        replyLineMessage(
            $replyToken,
            "สวัสดีครับ! ยินดีต้อนรับสู่ห้องเรียนคุณหมูทวง 🐷✨\nรหัส LINE ของคุณคือ: {$userId}\n\nแตะปุ่มที่เมนูด้านล่างเพื่อเข้าห้องเรียนและส่งการบ้านได้เลย!"
        );
    } elseif ($type === 'join' && $groupId !== '') {
        replyLineMessage(
            $replyToken,
            "🐷 สวัสดีครับทุกคน! คุณหมูทวงเข้าร่วมกลุ่มห้องเรียนเรียบร้อยแล้ว ✨\n\n📌 รหัสกลุ่ม (LINE Group ID):\n{$groupId}"
        );
    } elseif ($type === 'message' && ($event['message']['type'] ?? '') === 'text') {
        $text = trim((string)($event['message']['text'] ?? ''));

        if (stripos($text, 'รหัสกลุ่ม') !== false || stripos($text, 'groupid') !== false) {
            if ($groupId !== '') {
                replyLineMessage(
                    $replyToken,
                    "📍 รหัสกลุ่มนี้คือ:\n{$groupId}\n\n(นำรหัสนี้ไปบันทึกในหน้าเว็บของคุณครู เพื่อยิงแจ้งเตือนเข้ากลุ่มได้เลยครับ)"
                );
            } else {
                replyLineMessage(
                    $replyToken,
                    "⚠️ คำสั่ง \"รหัสกลุ่ม\" ต้องพิมพ์ในห้องกลุ่ม LINE ที่มีคุณหมูทวงอยู่ด้วยนะครับ\n\n(ตอนนี้เป็นแชทส่วนตัว รหัส User ID ของคุณคือ:\n{$userId})"
                );
            }
        } elseif (stripos($text, 'ส่งงาน') !== false || stripos($text, 'การบ้าน') !== false) {
            replyLineMessage(
                $replyToken,
                'กดที่ปุ่มเมนูด้านล่าง หรือคลิกที่ลิงก์ LIFF เพื่อดูการบ้านที่ต้องส่งได้เลยครับ 🚀'
            );
        }
    }
}

http_response_code(200);
echo 'OK';
