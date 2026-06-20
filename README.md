# BigQuery Release Notes Explorer & Twitter Composer

A modern, responsive, dark-mode-first web application that aggregates Google Cloud BigQuery release notes and makes them easy to search, filter, and share on X (formerly Twitter).

The application is built with **Python Flask** on the backend and plain vanilla **HTML5, CSS3, and JavaScript** on the frontend.

---

## ✨ Features

- **Granular Release Notes Parsing**: Automatically splits daily compound feed entries (which can combine Features, Announcements, and Issues) into individual, selectable cards.
- **Fast Search & Filters**: Search titles and descriptions instantly. Use filter chips to isolate specific categories:
  - 🚀 **Features**
  - 📢 **Announcements**
  - ⚠️ **Issues**
  - 🛑 **Deprecations**
- **5-Minute Server Cache**: Implements an in-memory server cache to minimize API requests to Google Cloud, speed up load times, and prevent rate limits.
- **Accurate Twitter/X Composer**:
  - Live character countdown out of 280.
  - Precise length mapping (counts all HTTP/HTTPS links as exactly 23 characters matching X's native URL wrapper).
  - SVG Progress Ring visualization.
  - Redirects drafts directly to X Web Composer via safe Web Intents.
- **Premium Aesthetics**: Styled with a deep space backdrop, custom glowing orbs, glassmorphism overlays, skeletons for loading status, and smooth transition animations.

---

## 🛠️ Tech Stack

- **Backend**: Python 3.11+, Flask 3.0+, BeautifulSoup 4 (HTML parser)
- **Frontend**: Vanilla HTML5, CSS3 (variables, transitions, backdrop filters), ES6+ JavaScript
- **Icons**: FontAwesome 6

---

## 🚀 Quick Start

### 1. Prerequisites
Ensure you have Python 3 installed on your machine.

### 2. Set Up the Project

Navigate to the project root and create a virtual environment:

```bash
# Create virtual environment
python3 -m venv venv

# Activate virtual environment (macOS / Linux)
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt
```

### 3. Run the Development Server

Start the Flask application:

```bash
python app.py
```

The application will start on:
👉 **[http://localhost:5001](http://localhost:5001)**

---

## 📂 Project Structure

- **[app.py](file:///Users/nareshjasotani/agy-cli-projects/bq-releases-notes/app.py)**: Flask entrypoint containing routes, caches, and XML parsers.
- **[requirements.txt](file:///Users/nareshjasotani/agy-cli-projects/bq-releases-notes/requirements.txt)**: List of Python package requirements.
- **[templates/index.html](file:///Users/nareshjasotani/agy-cli-projects/bq-releases-notes/templates/index.html)**: Front-end dashboard HTML template.
- **[static/css/style.css](file:///Users/nareshjasotani/agy-cli-projects/bq-releases-notes/static/css/style.css)**: Glassmorphic space-theme styling.
- **[static/js/app.js](file:///Users/nareshjasotani/agy-cli-projects/bq-releases-notes/static/js/app.js)**: Front-end controller (AJAX, filtering, modal state, and X character tracking).
- **[.gitignore](file:///Users/nareshjasotani/agy-cli-projects/bq-releases-notes/.gitignore)**: Standard file exclusions.
