<?php
require_once __DIR__ . '/config.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'error' => 'Method not allowed'], 405);
}

$raw = file_get_contents('php://input');
$body = json_decode($raw, true);
if (!is_array($body)) {
    jsonResponse(['success' => false, 'error' => 'Invalid JSON body'], 400);
}

$token = trim((string)($body['channelAccessToken'] ?? LINE_CHANNEL_ACCESS_TOKEN));
$mode = $body['mode'] ?? 'broadcast';
$to = $body['to'] ?? null;
$altText = $body['altText'] ?? '🐷 คุณหมูทวงแจ้งเตือนการบ้าน';
$flexContents = $body['flexContents'] ?? null;
$messages = $body['messages'] ?? null;

if ($token === '') {
    jsonResponse(['success' => false, 'error' => 'Missing LINE Channel Access Token'], 400);
}

if (!$messages && $flexContents) {
    $messages = [
        [
            'type' => 'flex',
            'altText' => $altText,
            'contents' => $flexContents,
        ],
    ];
}

if (!$messages || !is_array($messages)) {
    jsonResponse(['success' => false, 'error' => 'Missing messages or flexContents'], 400);
}

if ($mode === 'multicast' && is_array($to) && count($to) > 0) {
    $endpoint = 'https://api.line.me/v2/bot/message/multicast';
    $payload = ['to' => array_values($to), 'messages' => $messages];
    $modeUsed = 'multicast';
} elseif ($mode === 'push' && !empty($to)) {
    $endpoint = 'https://api.line.me/v2/bot/message/push';
    $payload = ['to' => is_array($to) ? $to[0] : $to, 'messages' => $messages];
    $modeUsed = 'push';
} else {
    $endpoint = 'https://api.line.me/v2/bot/message/broadcast';
    $payload = ['messages' => $messages];
    $modeUsed = 'broadcast';
}

$ch = curl_init($endpoint);
curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HTTPHEADER => [
        'Content-Type: application/json',
        'Authorization: Bearer ' . $token,
    ],
    CURLOPT_POSTFIELDS => json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
    CURLOPT_TIMEOUT => 20,
]);

$response = curl_exec($ch);
$httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
$curlErr = curl_error($ch);
curl_close($ch);

if ($curlErr) {
    jsonResponse(['success' => false, 'error' => 'cURL error: ' . $curlErr], 502);
}

$decoded = json_decode((string)$response, true);
if ($httpCode >= 200 && $httpCode < 300) {
    jsonResponse(['success' => true, 'modeUsed' => $modeUsed]);
}

jsonResponse([
    'success' => false,
    'error' => $decoded['message'] ?? ('LINE API HTTP ' . $httpCode),
    'details' => $decoded,
], $httpCode ?: 500);
