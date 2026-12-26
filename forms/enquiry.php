<?php
ini_set('display_errors', '0');
error_reporting(E_ALL);
header('Content-Type: application/json; charset=utf-8');

session_start();

register_shutdown_function(function () {
    $error = error_get_last();
    if ($error !== null && in_array($error['type'], [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR], true)) {
        if (!headers_sent()) {
            header('Content-Type: application/json; charset=utf-8');
            http_response_code(500);
        }
        echo json_encode([
            'success' => false,
            'message' => 'Something went wrong. Please call +91 98990 11033.'
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }
});

set_error_handler(function () {
    return true;
});

// ================= CONFIG =================
$admin_email = 'support@findinghome.in';
$reply_name   = 'Finding Home';
$reply_email  = 'support@findinghome.in';
$site_phone   = '+91 98990 11033';

// The reCAPTCHA secret is not kept in this repository. On the server, set the
// RECAPTCHA_SECRET_KEY environment variable, or create forms/secrets.php
// (ignored by git) that returns ['recaptcha_secret' => '...'].
$recaptcha_secret = getenv('RECAPTCHA_SECRET_KEY') ?: '';
if ($recaptcha_secret === '' && is_file(__DIR__ . '/secrets.php')) {
    $secrets = require __DIR__ . '/secrets.php';
    $recaptcha_secret = is_array($secrets) ? ($secrets['recaptcha_secret'] ?? '') : '';
}

function respond(bool $success, string $message, array $extra = []): void
{
    http_response_code($success ? 200 : 400);
    echo json_encode(array_merge([
        'success' => $success,
        'message' => $message,
    ], $extra), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function clean($val): string
{
    return htmlspecialchars(trim((string) $val), ENT_QUOTES, 'UTF-8');
}

function derivePageLabel(array $data): string
{
    $preferred = trim((string)($data['page_name'] ?? $data['project'] ?? $data['project_slug'] ?? ''));
    if ($preferred !== '') {
        return clean($preferred);
    }

    $landing = trim((string)($data['landing_page'] ?? ''));
    if ($landing !== '') {
        $path = parse_url($landing, PHP_URL_PATH);
        if (!is_string($path) || $path === '') {
            $path = $landing;
        }
        $path = trim($path, '/');
        if ($path === '' || strtolower($path) === 'index.html') {
            return 'Home';
        }
        $slug = preg_replace('/\.html?$/i', '', $path);
        $slug = str_replace(['-', '_'], ' ', $slug);
        return ucwords(trim($slug)) ?: 'Home';
    }

    return 'Home';
}

function normalizeSource(string $source): string
{
    $source = strtolower(trim($source));
    return $source === 'popup' ? 'popup' : 'normal';
}

function verifyRecaptcha(string $secret, string $response): bool
{
    if ($response === '') {
        return false;
    }

    $payload = http_build_query([
        'secret'   => $secret,
        'response' => $response,
    ]);

    $result = false;

    if (function_exists('curl_init')) {
        $ch = curl_init();
        curl_setopt_array($ch, [
            CURLOPT_URL => 'https://www.google.com/recaptcha/api/siteverify',
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $payload,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 15,
            CURLOPT_CONNECTTIMEOUT => 10,
        ]);
        $result = curl_exec($ch);
        curl_close($ch);
    } else {
        $context = stream_context_create([
            'http' => [
                'method'  => 'POST',
                'header'  => "Content-Type: application/x-www-form-urlencoded\r\n" .
                             "Content-Length: " . strlen($payload) . "\r\n",
                'content' => $payload,
                'timeout' => 15,
            ],
        ]);
        $result = @file_get_contents('https://www.google.com/recaptcha/api/siteverify', false, $context);
    }

    if (!$result) {
        return false;
    }

    $decoded = json_decode($result, true);
    return !empty($decoded['success']);
}

function saveLeadToLog(array $data): void
{
    $logFile = __DIR__ . '/submissions.log';
    $line = sprintf(
        "%s | %s | %s | %s | %s | %s | %s\n",
        date('c'),
        str_replace(["\r", "\n", "|"], ' ', $data['full_name'] ?? ''),
        str_replace(["\r", "\n", "|"], ' ', $data['phone'] ?? ''),
        str_replace(["\r", "\n", "|"], ' ', $data['email'] ?? ''),
        str_replace(["\r", "\n", "|"], ' ', $data['property_type'] ?? ''),
        str_replace(["\r", "\n", "|"], ' ', $data['budget'] ?? ''),
        str_replace(["\r", "\n", "|"], ' ', $data['call_time'] ?? '')
    );
    @file_put_contents($logFile, $line, FILE_APPEND | LOCK_EX);
}

function sendMailFallback(string $to, string $subject, string $html, string $fromEmail, string $fromName): bool
{
    $headers = [];
    $headers[] = 'MIME-Version: 1.0';
    $headers[] = 'Content-Type: text/html; charset=UTF-8';
    $headers[] = 'From: ' . sprintf('%s <%s>', $fromName, $fromEmail);
    $headers[] = 'Reply-To: ' . $fromEmail;
    $headers[] = 'X-Mailer: PHP/' . phpversion();

    return @mail($to, $subject, $html, implode("\r\n", $headers));
}

try {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        respond(false, 'Invalid request');
    }

    $data = $_POST;

    $recaptcha_response = trim((string)($data['g-recaptcha-response'] ?? ''));
    if (!verifyRecaptcha($recaptcha_secret, $recaptcha_response)) {
        respond(false, 'Please verify the captcha and try again.');
    }

    $name         = clean($data['full_name'] ?? $data['name'] ?? '');
    $phone        = preg_replace('/\D+/', '', (string)($data['phone'] ?? ''));
    $email        = filter_var((string)($data['email'] ?? ''), FILTER_SANITIZE_EMAIL);
    $propertyType = clean($data['property_type'] ?? $data['propertyType'] ?? '');
    $budget       = clean($data['budget'] ?? '');
    $callTime     = clean($data['call_time'] ?? $data['callTime'] ?? '');
    $formSource   = normalizeSource((string)($data['form_source'] ?? 'normal'));
    $pageLabel    = derivePageLabel($data);
    $message      = clean($data['message'] ?? '');

    if ($name === '') {
        respond(false, 'Name required');
    }

    if (strlen($phone) !== 10) {
        respond(false, 'Valid 10-digit phone number required');
    }

    if ($propertyType === '') {
        respond(false, 'Property type required');
    }

    if ($budget === '') {
        respond(false, 'Budget range required');
    }

    if ($callTime === '') {
        respond(false, 'Preferred call time required');
    }

    $subject = 'New Enquiry - Finding Home';
    $body = "
<h3>New Lead Received</h3>
<p><b>Source:</b> {$formSource} - {$pageLabel}</p>
<p><b>Name:</b> {$name}</p>
<p><b>Phone:</b> {$phone}</p>
<p><b>Property Type:</b> {$propertyType}</p>
<p><b>Budget:</b> {$budget}</p>
<p><b>Preferred Call Time:</b> {$callTime}</p>
<p><b>Message:</b> {$message}</p>
";

    saveLeadToLog($data);

    $mailSent = sendMailFallback($admin_email, $subject, $body, $reply_email, $reply_name);
    respond(true, $mailSent ? 'Enquiry submitted successfully' : 'Enquiry received successfully');
} catch (Throwable $e) {
    respond(false, 'Something went wrong. Please call +91 98990 11033.');
}
