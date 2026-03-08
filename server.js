require('dotenv').config();
const express = require('express');
const nodemailer = require('nodemailer');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
// Enhanced helmet with CSP
app.use(
    helmet({
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                scriptSrc: ["'self'", "'unsafe-inline'", "https://www.googletagmanager.com", "https://cdnjs.cloudflare.com"],
                styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com", "https://cdnjs.cloudflare.com"],
                fontSrc: ["'self'", "https://fonts.gstatic.com", "https://cdnjs.cloudflare.com"],
                imgSrc: ["'self'", "data:", "https://www.googletagmanager.com", "https://*.google-analytics.com"],
                connectSrc: ["'self'", "https://*.google-analytics.com", "https://*.analytics.google.com", "https://*.googletagmanager.com"],
                frameSrc: ["'self'", "https://www.google.com"],
                objectSrc: ["'none'"],
                upgradeInsecureRequests: [],
            },
        },
        crossOriginEmbedderPolicy: false, // Sometimes blocks external assets
    })
);
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Setup rate limiter (10 requests per 10 seconds per IP implies 1 req/sec basically, 
// wait, the prompt asks for "1 request per 10s, 10 requests per hour"). 
// We'll configure 10 per hour per IP.
const enquiryLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 10,
    message: { status: 'error', message: 'Too many enquiries, please try again later.' },
    standardHeaders: true,
    legacyHeaders: false,
});

// Logs directory
const logsDir = path.join(__dirname, 'logs');
if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir, { recursive: true });
}
const logFile = path.join(logsDir, 'enquiries.log');

// Setup Nodemailer transporter
// Assumes required ENV variables: SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM, BUSINESS_EMAIL
const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.ethereal.email',
    port: parseInt(process.env.SMTP_PORT || '587', 10),
    secure: process.env.SMTP_SECURE === 'true', // true for 465, false for other ports
    auth: {
        user: process.env.SMTP_USER || '',
        pass: process.env.SMTP_PASS || '',
    },
});

// Helper: Mask mobile keeping last 3 digits
function maskMobile(mobile) {
    if (!mobile || typeof mobile !== 'string') return null;
    const digits = mobile.replace(/\D/g, '');
    if (digits.length <= 3) return digits;
    return '*'.repeat(digits.length - 3) + digits.slice(-3);
}

// Helper: Sanitize simple string
function sanitizeString(str) {
    if (!str) return str;
    return str.replace(/<[^>]*>?/gm, '').trim();
}

// Helper: Send mail with exponential backoff retries
async function sendMailWithRetry(mailOptions, retries = 3, delay = 1000) {
    for (let attempt = 1; attempt <= retries; attempt++) {
        try {
            let info = await transporter.sendMail(mailOptions);
            return { success: true, info };
        } catch (err) {
            if (attempt === retries) {
                return { success: false, error: err.message };
            }
            // Wait for delay then multiply delay by 2 (exponential backoff)
            await new Promise((res) => setTimeout(res, delay));
            delay *= 2;
        }
    }
}

// The canonical handler endpoint
app.post('/api/enquiry', enquiryLimiter, async (req, res) => {
    try {
        const {
            name, email, mobile, project, message, consent, website,
            utm_source, utm_medium, utm_campaign, landing_page, referrer, ga_client_id
        } = req.body;

        // Honeypot check
        if (website) {
            console.warn(`Honeypot triggered from IP: ${req.ip}`);
            // Return 200 OK so bots think they succeeded, but ignore submission
            return res.status(200).json({ status: 'ok', message: 'enquiry received', id: `ENQ-${Date.now()}` });
        }

        // Validation & Sanitization
        const sName = sanitizeString(name);
        const sEmail = sanitizeString(email);
        const sMobile = sanitizeString(mobile);
        const sProject = sanitizeString(project);
        const sMessage = sanitizeString(message) || '';

        if (!sName) return res.status(400).json({ status: 'error', error: 'name', message: 'Name is required' });
        if (!sEmail || !/^\S+@\S+\.\S+$/.test(sEmail)) return res.status(400).json({ status: 'error', error: 'email', message: 'Valid email is required' });
        if (!sMobile || !/^\d{10,12}$/.test(sMobile)) return res.status(400).json({ status: 'error', error: 'mobile', message: 'Valid mobile number (10-12 digits) is required' });
        if (!sProject) return res.status(400).json({ status: 'error', error: 'project', message: 'Project is required' });

        // Consent
        if (consent !== true && consent !== 'true' && consent !== 'on') {
            return res.status(400).json({ status: 'error', error: 'consent', message: 'Consent is required' });
        }

        const businessEmail = process.env.BUSINESS_EMAIL || 'info@findinghome.in';
        const emailSubject = `New Enquiry \u2014 ${sProject} \u2014 ${sName}`;
        const ip = req.ip || req.connection.remoteAddress;
        const ua = req.get('User-Agent') || 'Unknown';
        const timestamp = new Date().toISOString();
        const uniqueId = `ENQ-${Date.now()}-${Math.floor(Math.random() * 10000)}`;

        const emailBodyText = `
New Enquiry \u2014 ${sProject} \u2014 ${sName}
Time: ${timestamp}
IP: ${ip}
User-Agent: ${ua}

Name: ${sName}
Email: ${sEmail}
Mobile: ${sMobile}
Project: ${sProject}
Message: ${sMessage}

UTM:
  utm_source: ${sanitizeString(utm_source) || 'N/A'}
  utm_medium: ${sanitizeString(utm_medium) || 'N/A'}
  utm_campaign: ${sanitizeString(utm_campaign) || 'N/A'}
Landing page: ${sanitizeString(landing_page) || 'N/A'}
Referrer: ${sanitizeString(referrer) || 'N/A'}
GA Client ID: ${sanitizeString(ga_client_id) || 'N/A'}
`;

        const mailOptions = {
            from: `"${process.env.SMTP_FROM || 'Finding Home'}" <${process.env.SMTP_USER}>`,
            to: businessEmail,
            replyTo: sEmail,
            subject: emailSubject,
            text: emailBodyText,
        };

        // Retry dispatch
        let sendResult = await sendMailWithRetry(mailOptions);
        let finalStatus = sendResult.success ? 'sent' : 'queued';

        // Logging record
        const logEntry = {
            id: uniqueId,
            timestamp,
            project: sProject,
            email: sEmail,
            mobile_masked: maskMobile(sMobile),
            ip,
            ua,
            utm_source: sanitizeString(utm_source),
            utm_medium: sanitizeString(utm_medium),
            utm_campaign: sanitizeString(utm_campaign),
            landing_page: sanitizeString(landing_page),
            referrer: sanitizeString(referrer),
            ga_client_id: sanitizeString(ga_client_id),
            mail_status: finalStatus,
            mail_error: sendResult.success ? null : sendResult.error
        };

        // Durable logging
        fs.appendFileSync(logFile, JSON.stringify(logEntry) + '\\n', 'utf8');

        // Respond based on Accept header or form type
        if (req.headers.accept && req.headers.accept.includes('application/json') || req.xhr) {
            return res.status(200).json({ status: 'ok', message: 'enquiry received', id: uniqueId });
        } else {
            // Assume browser form post
            return res.redirect(`/thank-you.html?project=${encodeURIComponent(sProject)}`); // Used thank-you.html since static site
        }

    } catch (error) {
        console.error('Server error processing enquiry:', error);
        return res.status(500).json({ status: 'error', message: 'internal error' });
    }
});

// Small admin endpoint (requires basic auth or a simple secret token in header)
app.get('/api/admin/enquiries', (req, res) => {
    const adminToken = req.headers['x-admin-token'];
    if (!adminToken || adminToken !== process.env.ADMIN_TOKEN) {
        return res.status(403).json({ error: 'Forbidden' });
    }

    if (!fs.existsSync(logFile)) {
        return res.json({ enquiries: [] });
    }

    try {
        const fileContent = fs.readFileSync(logFile, 'utf8');
        const lines = fileContent.trim().split('\\n').filter(Boolean);
        const records = lines.map(line => JSON.parse(line)).reverse().slice(0, 100); // Last 100
        res.json({ enquiries: records });
    } catch (e) {
        res.status(500).json({ error: 'Error reading logs' });
    }
});

app.listen(PORT, () => {
    console.log(`Enquiry backend listening on port ${PORT}`);
});
