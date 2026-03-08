# Integration Guide: Backend Enquiry Handler

## Endpoint Setup
You have two available backends provided. Both handle enquiries securely, sanitize inputs, enforce rate-limits (10/hr/IP), and log to `logs/enquiries.log`.

1. **PHP Based (Recommended for typical Shared Hosts):** `/forms/enquiry.php`
2. **Node.js Based (Recommended if server supports Node daemons):** `/api/enquiry`

Use the appropriate endpoint corresponding to the server environment you deploy to.
**Ensure the BUSINESS_EMAIL environment variable is set to `info@findinghome.in` in production!** Also set up SPF/DKIM/DMARC correctly.

## Frontend Form Integration Requirements

All forms must send a `POST` request to the chosen endpoint, passing the fields below using either `application/json` or standard `application/x-www-form-urlencoded` format.

### Required Fields
- `name` (string)
- `email` (string) - Must be a valid email.
- `mobile` (string) - Digits only, between 10 to 12 length.
- `project` (string) - Slugs like `gulshan-one29`
- `consent` (boolean, or `'on'`, or `'true'`)

### Optional Fields
- `message` (string)
- UTM Strings: `utm_source`, `utm_medium`, `utm_campaign`
- Analytics: `landing_page`, `referrer`, `ga_client_id`

### Response Handling

**1. Normal Browser Form Submit (No JS)**
If the user simply submits the HTML `<form action="/forms/enquiry.php" method="POST">`, the server will redirect them to `/thank-you.html?project=slug` on success.

**2. AJAX/Fetch Submission**
If you send a POST request with `Accept: application/json` or via `fetch()`, the server returns JSON:
- **Success (200 OK):** `{"status":"ok", "message":"enquiry received", "id":"ENQ-..."}`
- **Validation Error (400 Bad Req):** `{"status":"error", "error":"field_name", "message":"reason"}`

### Example Form HTML
```html
<form action="/forms/enquiry.php" method="POST" id="enquiry-form">
  <!-- Required -->
  <input type="text" name="name" placeholder="Name" required>
  <input type="email" name="email" placeholder="Email" required>
  <input type="text" name="mobile" placeholder="Mobile" required pattern="\\d{10,12}">
  <input type="hidden" name="project" value="gulshan-one29">
  <label><input type="checkbox" name="consent" checked required> I agree to the terms</label>
  
  <!-- Optional Analytics / Message -->
  <textarea name="message" placeholder="Optional Message"></textarea>
  <input type="hidden" name="utm_source" value="google">
  <input type="hidden" name="landing_page" value="gulshan-one29">

  <button type="submit">Submit</button>
</form>
```
