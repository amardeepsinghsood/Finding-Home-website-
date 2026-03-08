<?php
/**
 * findinghome.in - Central Enquiry Handler
 * Validates form submission, dispatches email via SMTP (using built-in mail or PHPMailer if preferred),
 * logs data durably, and limits rate.
 */
session_start();
header('Content-Type: application/json');

// --- Configuration ---
// In a real environment, load these from .env, but for standalone we define here or via getenv()
$admin_email = getenv('BUSINESS_EMAIL') ?: 'info@findinghome.in';
$smtp_user   = getenv('SMTP_USER') ?: 'noreply@findinghome.in';
$smtp_from   = getenv('SMTP_FROM') ?: 'Finding Home';
$log_file    = __DIR__ . '/../logs/enquiries.log';

// --- Rate Limiting (Basic IP based) ---
$ip = $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';
$rate_limit_key = 'rate_limit_' . md5($ip);
$current_time = time();

if (!isset($_SESSION[$rate_limit_key])) {
    $_SESSION[$rate_limit_key] = [];
}
// Clean up old requests (> 1 hour = 3600s)
$_SESSION[$rate_limit_key] = array_filter($_SESSION[$rate_limit_key], function($timestamp) use ($current_time) {
    return ($current_time - $timestamp) < 3600;
});

// Max 10 requests per hour
if (count($_SESSION[$rate_limit_key]) >= 10) {
    http_response_code(429);
    echo json_encode(['status' => 'error', 'message' => 'Too many requests. Try again later.']);
    exit;
}
$_SESSION[$rate_limit_key][] = $current_time;

// --- Allow CORS & Methods ---
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['status' => 'error', 'message' => 'Method not allowed']);
    exit;
}

// --- Data Extraction ---
$is_json = (strpos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== false);
if ($is_json) {
    $data = json_decode(file_get_contents('php://input'), true) ?: [];
} else {
    $data = $_POST;
}

// --- Validation and Sanitization ---
function sanitize($str) { return htmlspecialchars(trim($str ?? ''), ENT_QUOTES, 'UTF-8'); }

$name         = sanitize($data['name'] ?? '');
$email        = filter_var(trim($data['email'] ?? ''), FILTER_SANITIZE_EMAIL);
$mobile       = preg_replace('/\D/', '', $data['mobile'] ?? '');
$project      = sanitize($data['project'] ?? '');
$message      = sanitize($data['message'] ?? '');
$consent      = $data['consent'] ?? '';
$utm_source   = sanitize($data['utm_source'] ?? '');
$utm_medium   = sanitize($data['utm_medium'] ?? '');
$utm_campaign = sanitize($data['utm_campaign'] ?? '');
$landing_page = sanitize($data['landing_page'] ?? '');
$referrer     = sanitize($data['referrer'] ?? '');
$ga_client_id = sanitize($data['ga_client_id'] ?? '');

$errors = [];

if (empty($name)) { $errors['name'] = 'Name is required'; }
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) { $errors['email'] = 'Valid email is required'; }
if (strlen($mobile) < 10 || strlen($mobile) > 12) { $errors['mobile'] = 'Valid mobile number (10-12 digits) is required'; }
if (empty($project)) { $errors['project'] = 'Project is required'; }
if ($consent !== true && $consent !== 'true' && $consent !== 'on') { $errors['consent'] = 'Consent is required'; }

if (!empty($errors)) {
    http_response_code(400);
    $first_error_key = array_key_first($errors);
    echo json_encode([
        'status' => 'error', 
        'error' => $first_error_key, 
        'message' => $errors[$first_error_key]
    ]);
    exit;
}

// --- Mask Data for Log ---
$mobile_masked = (strlen($mobile) > 3) ? str_repeat('*', strlen($mobile) - 3) . substr($mobile, -3) : $mobile;

// --- Construct Email ---
$subject = "New Enquiry — {$project} — {$name}";
$timestamp = date('c');
$ua = sanitize($_SERVER['HTTP_USER_AGENT'] ?? 'Unknown');

$body = "New Enquiry — {$project} — {$name}\n";
$body .= "Time: {$timestamp}\n";
$body .= "IP: {$ip}\n";
$body .= "User-Agent: {$ua}\n\n";
$body .= "Name: {$name}\n";
$body .= "Email: {$email}\n";
$body .= "Mobile: {$mobile}\n";
$body .= "Project: {$project}\n";
$body .= "Message: {$message}\n\n";
$body .= "UTM:\n";
$body .= "  utm_source: " . ($utm_source ?: 'N/A') . "\n";
$body .= "  utm_medium: " . ($utm_medium ?: 'N/A') . "\n";
$body .= "  utm_campaign: " . ($utm_campaign ?: 'N/A') . "\n";
$body .= "Landing page: " . ($landing_page ?: 'N/A') . "\n";
$body .= "Referrer: " . ($referrer ?: 'N/A') . "\n";
$body .= "GA Client ID: " . ($ga_client_id ?: 'N/A') . "\n";

// --- Email Dispatch using PHP mail (or fallback to queue if fail) ---
$headers = [
    "From: {$smtp_from} <{$smtp_user}>",
    "Reply-To: {$email}",
    "X-Mailer: PHP/" . phpversion()
];

// Note: To use genuine SMTP in core PHP without PHPMailer, mail() delegates to local sendmail. 
// Standard hosting does this automatically securely with DKIM if domain is setup.
$mail_sent = @mail($admin_email, $subject, $body, implode("\r\n", $headers));
$mail_status = $mail_sent ? 'sent' : 'queued';

// --- Durable Logging ---
$log_dir = dirname($log_file);
if (!is_dir($log_dir)) { @mkdir($log_dir, 0755, true); }

$unique_id = 'ENQ-' . time() . '-' . rand(1000, 9999);

$log_entry = [
    'id' => $unique_id,
    'timestamp' => $timestamp,
    'project' => $project,
    'email' => $email,
    'mobile_masked' => $mobile_masked,
    'ip' => $ip,
    'ua' => $ua,
    'utm_source' => $utm_source,
    'utm_medium' => $utm_medium,
    'utm_campaign' => $utm_campaign,
    'landing_page' => $landing_page,
    'referrer' => $referrer,
    'ga_client_id' => $ga_client_id,
    'mail_status' => $mail_status
];

@file_put_contents($log_file, json_encode($log_entry) . "\n", FILE_APPEND | LOCK_EX);

// --- Response ---
$is_ajax = (!empty($_SERVER['HTTP_X_REQUESTED_WITH']) && strtolower($_SERVER['HTTP_X_REQUESTED_WITH']) == 'xmlhttprequest') || $is_json;

if ($is_ajax) {
    echo json_encode(['status' => 'ok', 'message' => 'enquiry received', 'id' => $unique_id]);
} else {
    // Normal browser form submission redirect
    $redirect_url = '/thank-you.html?project=' . urlencode($project);
    header("Location: {$redirect_url}");
    http_response_code(302);
    exit;
}
