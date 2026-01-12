# Job Autofill Chrome Extension

Chrome extension that automatically fills job application forms and uploads your saved CV with a single click.

Designed to save time when applying for jobs by reducing repetitive manual form filling.

---

## ✨ Features

- **Persistent CV storage**  
  Select your resume once (PDF / DOC / DOCX) and save it locally in the browser.  
  No need to reselect the file every time.

- **Floating autofill button**  
  A floating button appears on job application pages.  
  Clicking it automatically fills common form fields.

- **Smart field detection**  
  Automatically fills:
  - First name
  - Last name
  - Email
  - Phone number
  - ID / National ID (where applicable)

- **Automatic CV upload**  
  Injects the saved CV file into file upload fields and triggers the required events so modern frameworks (React / Angular / Vue) detect the upload.

- **Works on most job application sites**  
  Designed to work across multiple platforms, not limited to a specific company or ATS.

---

## 🧠 How It Works

- Resume files are stored **locally** using `chrome.storage.local`
- CV upload is injected via `DataTransfer` and simulated `input` / `change` events
- The floating button triggers the autofill logic directly from the page context (required for file uploads)

No data is sent to external servers.

---

## 📦 Installation (Developer Mode)

1. Download or clone this repository
2. Extract the folder
3. Open Chrome and go to:
   ```
   chrome://extensions
   ```
4. Enable **Developer mode**
5. Click **Load unpacked**
6. Select the extracted project folder

---

## 🧾 How to Use

1. Click the extension icon
2. Fill in your personal details
3. Select your CV file and click **Save**
4. Go to any job application page
5. Click the floating **"Fill Form"** button
6. Fields and CV upload will be filled automatically

---

## ⚠️ Known Limitations

- Some websites use **custom upload components** (Dropzone, Shadow DOM, iframe-based uploads)
- Upload fields inside **closed Shadow DOM** cannot be accessed
- Some ATS platforms validate uploads server-side and may require manual confirmation

These are browser security limitations.

---

## 🔐 Privacy & Security

- All data is stored **locally in your browser**
- No tracking
- No analytics
- No external API calls
- No data leaves your device

---

## 🛠 Tech Stack

- JavaScript
- Chrome Extensions API (Manifest V3)
- Content Scripts
- `chrome.storage.local`

---

## 📄 License

MIT License
