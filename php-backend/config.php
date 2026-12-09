<?php
// Shared configuration & CORS headers for KhunMooTuang PHP Backend

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

// Upload settings
define('UPLOAD_DIR', __DIR__ . '/uploads');
define('MAX_UPLOAD_BYTES', 15 * 1024 * 1024); // 15 MB

// Teacher accounts storage & Admin PIN for index.php management
define('TEACHER_DATA_DIR', __DIR__ . '/data');
define('TEACHER_DATA_FILE', TEACHER_DATA_DIR . '/teachers.json');
define('TEACHER_ADMIN_PIN', getenv('TEACHER_ADMIN_PIN') ?: '426655');

function loadTeachers(): array
{
    if (!is_file(TEACHER_DATA_FILE)) {
        return [];
    }
    $raw = @file_get_contents(TEACHER_DATA_FILE);
    $decoded = json_decode((string) $raw, true);
    return is_array($decoded) ? $decoded : [];
}

function saveTeachers(array $teachers): bool
{
    if (!is_dir(TEACHER_DATA_DIR) && !mkdir(TEACHER_DATA_DIR, 0755, true)) {
        return false;
    }
    return file_put_contents(
        TEACHER_DATA_FILE,
        json_encode(array_values($teachers), JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT)
    ) !== false;
}

// Optional fallback LINE OA credentials (used by line-webhook.php; line-push.php receives token from frontend)
define('LINE_CHANNEL_ACCESS_TOKEN', '39xxjcAfWD0Kbr6hNWr2k88aJBpwFHtG/BHtaNFVKNmqen2FSDry4/Ussz0kknHzrwS8O7AQVZwYJrZfoPKgmQ7zJ7xKRsFbUiXAzMhbWWSI7QDDyxEC7OImCyTJ9tuqK7Oe5lgo5Tj/SHq/5qUYNAdB04t89/1O/w1cDnyilFU=');
define('LINE_CHANNEL_SECRET', '89335330c55e7b7bf24e382bd1e3270c');

function jsonResponse($data, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function getBaseUrl(): string
{
    $isHttps =
        (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ||
        (isset($_SERVER['HTTP_X_FORWARDED_PROTO']) && $_SERVER['HTTP_X_FORWARDED_PROTO'] === 'https') ||
        (isset($_SERVER['SERVER_PORT']) && (int) $_SERVER['SERVER_PORT'] === 443);

    $scheme = $isHttps ? 'https' : 'http';
    $host = $_SERVER['HTTP_HOST'] ?? 'localhost';
    $scriptDir = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '')), '/');

    return $scheme . '://' . $host . ($scriptDir === '' || $scriptDir === '.' ? '' : $scriptDir);
}
