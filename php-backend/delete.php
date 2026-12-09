<?php
require_once __DIR__ . '/config.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'error' => 'Method not allowed'], 405);
}

$raw = file_get_contents('php://input');
$body = json_decode($raw, true);

$urls = $body['urls'] ?? [];
if (!is_array($urls) || count($urls) === 0) {
    jsonResponse(['success' => true, 'deleted' => [], 'skipped' => []]);
}

$baseUploadReal = realpath(UPLOAD_DIR);
$deleted = [];
$skipped = [];

foreach ($urls as $url) {
    if (!is_string($url) || $url === '') {
        continue;
    }

    // Extract relative path after /uploads/
    $pos = strpos($url, '/uploads/');
    if ($pos === false) {
        $skipped[] = $url;
        continue;
    }

    $relPath = substr($url, $pos + strlen('/uploads/'));
    // Strip query string if any
    $relPath = strtok($relPath, '?');

    if (!$relPath || strpos($relPath, '..') !== false) {
        $skipped[] = $url;
        continue;
    }

    if ($baseUploadReal === false) {
        $skipped[] = $url;
        continue;
    }

    $fullPath = realpath($baseUploadReal . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $relPath));
    if ($fullPath === false || strpos($fullPath, $baseUploadReal) !== 0 || !is_file($fullPath)) {
        $skipped[] = $url;
        continue;
    }

    if (@unlink($fullPath)) {
        $deleted[] = $url;
    } else {
        $skipped[] = $url;
    }
}

jsonResponse([
    'success' => true,
    'deleted' => $deleted,
    'skipped' => $skipped,
]);
