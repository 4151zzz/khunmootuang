<?php
require_once __DIR__ . '/config.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'error' => 'Method not allowed'], 405);
}

$allowedExts = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'pdf'];
$subFolder = date('Y-m');
$targetDir = UPLOAD_DIR . '/' . $subFolder;

if (!is_dir($targetDir) && !mkdir($targetDir, 0755, true)) {
    jsonResponse(['success' => false, 'error' => 'Failed to create upload directory'], 500);
}

// Case 1: Standard multipart/form-data file upload
if (!empty($_FILES['file'])) {
    $file = $_FILES['file'];
    if ($file['error'] !== UPLOAD_ERR_OK) {
        jsonResponse(['success' => false, 'error' => 'Upload error code: ' . $file['error']], 400);
    }
    if ($file['size'] > MAX_UPLOAD_BYTES) {
        jsonResponse(['success' => false, 'error' => 'File exceeds 15MB limit'], 413);
    }

    $ext = strtolower(pathinfo($file['name'], PATHINFO_EXTENSION));
    if (!in_array($ext, $allowedExts, true)) {
        jsonResponse(['success' => false, 'error' => 'Unsupported file type'], 400);
    }

    $safeName = 'hw_' . date('Ymd_His') . '_' . bin2hex(random_bytes(5)) . '.' . $ext;
    $destPath = $targetDir . '/' . $safeName;

    if (!move_uploaded_file($file['tmp_name'], $destPath)) {
        jsonResponse(['success' => false, 'error' => 'Failed to save uploaded file'], 500);
    }

    $publicUrl = getBaseUrl() . '/uploads/' . $subFolder . '/' . $safeName;
    jsonResponse([
        'success' => true,
        'url' => $publicUrl,
        'filename' => $safeName,
    ]);
}

// Case 2: JSON base64 dataUrl upload
$raw = file_get_contents('php://input');
$body = json_decode($raw, true);

if (!empty($body['dataUrl']) && preg_match('/^data:([^;]+);base64,(.+)$/', $body['dataUrl'], $matches)) {
    $mime = strtolower($matches[1]);
    $binary = base64_decode($matches[2], true);

    if ($binary === false) {
        jsonResponse(['success' => false, 'error' => 'Invalid base64 data'], 400);
    }
    if (strlen($binary) > MAX_UPLOAD_BYTES) {
        jsonResponse(['success' => false, 'error' => 'File exceeds 15MB limit'], 413);
    }

    $mimeMap = [
        'image/jpeg' => 'jpg',
        'image/jpg' => 'jpg',
        'image/png' => 'png',
        'image/gif' => 'gif',
        'image/webp' => 'webp',
        'application/pdf' => 'pdf',
    ];
    $ext = $mimeMap[$mime] ?? 'jpg';
    $safeName = 'hw_' . date('Ymd_His') . '_' . bin2hex(random_bytes(5)) . '.' . $ext;
    $destPath = $targetDir . '/' . $safeName;

    if (file_put_contents($destPath, $binary) === false) {
        jsonResponse(['success' => false, 'error' => 'Failed to save file'], 500);
    }

    $publicUrl = getBaseUrl() . '/uploads/' . $subFolder . '/' . $safeName;
    jsonResponse([
        'success' => true,
        'url' => $publicUrl,
        'filename' => $safeName,
    ]);
}

jsonResponse(['success' => false, 'error' => 'No file provided'], 400);
