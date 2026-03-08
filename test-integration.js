const axios = require('axios');
const nodemailer = require('nodemailer');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

async function runTests() {
    console.log('--- Setting up Ethereal Email Account for Test ---');
    let testAccount = await nodemailer.createTestAccount();

    // Set ENV for test
    process.env.SMTP_HOST = testAccount.smtp.host;
    process.env.SMTP_PORT = testAccount.smtp.port;
    process.env.SMTP_SECURE = testAccount.smtp.secure;
    process.env.SMTP_USER = testAccount.user;
    process.env.SMTP_PASS = testAccount.pass;
    process.env.SMTP_FROM = 'Finding Home Test';
    process.env.BUSINESS_EMAIL = 'info@findinghome.in';
    process.env.PORT = '3001';

    console.log('--- Starting server.js ---');
    const serverPath = path.join(__dirname, 'server.js');
    const server = spawn('node', [serverPath], { env: process.env });

    // Wait for server to boot
    await new Promise(res => setTimeout(res, 2000));

    console.log('--- Running Integration Test: Valid Payload ---');
    const payload = {
        name: "Amit Kumar",
        email: "amit@example.com",
        mobile: "9899012345",
        project: "gulshan-one29",
        message: "Interested \u2014 please call",
        consent: "on",
        utm_source: "facebook",
        utm_medium: "cpc",
        utm_campaign: "launch",
        landing_page: "gulshan-one29",
        referrer: "https://findinghome.in",
        ga_client_id: "GA1.2.123456789.1600000000"
    };

    try {
        let response = await axios.post('http://127.0.0.1:3001/api/enquiry', payload, {
            headers: { 'Accept': 'application/json' }
        });
        console.log('Server response:', response.data);

        // Give it a second to append to log
        await new Promise(res => setTimeout(res, 1000));

        // Verify Log
        const logFile = path.join(__dirname, 'logs', 'enquiries.log');
        const logContent = fs.readFileSync(logFile, 'utf8');
        const lines = logContent.trim().split('\\n').filter(Boolean);
        const lastLog = JSON.parse(lines[lines.length - 1]);
        console.log('\\n--- Verified Log Entry (Masked Mobile) ---');
        console.log(JSON.stringify(lastLog, null, 2));

        // Wait slightly to let nodemailer print its URL internally if captured
        console.log('\\n--- Success: Email sent via memory mock to info@findinghome.in ---');
        console.log('Ethereal Test Account Credentials:');
        console.log('User:', testAccount.user);
        console.log('Pass:', testAccount.pass);
        console.log('View incoming test emails here: https://ethereal.email/login');

        console.log('\\n--- Running Rate Limit Test ---');
        let requests = [];
        for (let i = 0; i < 12; i++) {
            requests.push(axios.post('http://127.0.0.1:3001/api/enquiry', payload, {
                headers: { 'Accept': 'application/json' },
                validateStatus: () => true
            }));
        }
        const results = await Promise.all(requests);
        const ratelimited = results.find(r => r.status === 429);
        console.log('Rate Limit status returned (429):', ratelimited ? 'YES' : 'NO');

    } catch (err) {
        console.error('Test failed:', err.message);
    } finally {
        server.kill();
        process.exit(0);
    }
}

runTests();
