import os
import ssl
import urllib.request
import xml.etree.ElementTree as ET
import re
from datetime import datetime
from flask import Flask, jsonify, render_template, request
from bs4 import BeautifulSoup

app = Flask(__name__)

# Cache for parsed release notes
CACHE_TIMEOUT_SECONDS = 300  # 5 minutes
cache = {
    "data": None,
    "last_fetched": None
}

def clean_html_text(html_content):
    """
    Cleans HTML content and extracts plain text for Twitter share pre-composition.
    """
    if not html_content:
        return ""
    # Parse HTML using BeautifulSoup
    soup = BeautifulSoup(html_content, 'html.parser')
    
    # Replace links with text + URL or just text to save space.
    # For Twitter, we want to maintain the readable text.
    for a in soup.find_all('a'):
        # If link is self-contained or short, we keep the text
        link_text = a.get_text()
        a.replace_with(link_text)
        
    text = soup.get_text(separator=' ')
    # Normalize whitespace
    text = re.sub(r'\s+', ' ', text).strip()
    return text

def parse_release_notes_feed():
    """
    Fetches the BigQuery Release Notes RSS/Atom feed and parses it.
    Splits the HTML content of entries into individual, granular updates.
    """
    url = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
    context = ssl._create_unverified_context()
    
    try:
        req = urllib.request.Request(
            url, 
            headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}
        )
        with urllib.request.urlopen(req, context=context) as response:
            xml_data = response.read()
    except Exception as e:
        print(f"Error fetching RSS feed: {e}")
        raise e

    try:
        root = ET.fromstring(xml_data)
    except Exception as e:
        print(f"Error parsing XML data: {e}")
        raise e

    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    
    parsed_entries = []
    
    for entry in root.findall('atom:entry', ns):
        title_date = entry.find('atom:title', ns)
        updated_time = entry.find('atom:updated', ns)
        entry_id = entry.find('atom:id', ns)
        link = entry.find('atom:link[@rel="alternate"]', ns)
        if link is None:
            link = entry.find('atom:link', ns)
            
        content_elem = entry.find('atom:content', ns)
        
        date_str = title_date.text if title_date is not None else 'Unknown Date'
        updated_str = updated_time.text if updated_time is not None else ''
        id_str = entry_id.text if entry_id is not None else ''
        link_str = link.attrib.get('href', 'https://cloud.google.com/bigquery/docs/release-notes') if link is not None else 'https://cloud.google.com/bigquery/docs/release-notes'
        html_content = content_elem.text if content_elem is not None else ''
        
        # Split html_content into granular updates based on H3 tags
        soup = BeautifulSoup(html_content, 'html.parser')
        
        updates = []
        current_type = "Update"
        current_paragraphs = []
        
        # Group siblings between H3 headers
        for child in soup.children:
            if child.name == 'h3':
                # If we have accumulated paragraphs for the previous type, save it
                if current_paragraphs:
                    u_html = "".join(str(p) for p in current_paragraphs)
                    plain_desc = clean_html_text(u_html)
                    updates.append({
                        "type": current_type,
                        "html": u_html,
                        "description": plain_desc
                    })
                    current_paragraphs = []
                current_type = child.get_text(strip=True)
            elif child.name in ['p', 'ul', 'ol', 'pre', 'div']:
                current_paragraphs.append(child)
            elif isinstance(child, str) and child.strip():
                # Raw text wrap
                p_wrap = BeautifulSoup(f"<p>{child.strip()}</p>", 'html.parser')
                current_paragraphs.append(p_wrap)
                
        # Append the final group
        if current_paragraphs or current_type:
            u_html = "".join(str(p) for p in current_paragraphs)
            plain_desc = clean_html_text(u_html)
            updates.append({
                "type": current_type,
                "html": u_html,
                "description": plain_desc
            })
            
        # Format the date nicely for presentation
        # Input date is like "June 17, 2026"
        parsed_entries.append({
            "date": date_str,
            "updated": updated_str,
            "id": id_str,
            "link": link_str,
            "updates": updates
        })
        
    return parsed_entries

@app.route('/')
def index():
    """Serves the main application page."""
    return render_template('index.html')

@app.route('/api/release-notes')
def get_release_notes():
    """
    API endpoint that returns parsed release notes.
    Supports '?force=true' to bypass the cache.
    """
    force_refresh = request.args.get('force', 'false').lower() == 'true'
    now = datetime.now()
    
    # Return cache if valid
    if not force_refresh and cache["data"] is not None and cache["last_fetched"] is not None:
        elapsed = (now - cache["last_fetched"]).total_seconds()
        if elapsed < CACHE_TIMEOUT_SECONDS:
            return jsonify({
                "status": "success",
                "source": "cache",
                "last_fetched": cache["last_fetched"].isoformat(),
                "data": cache["data"]
            })
            
    try:
        entries = parse_release_notes_feed()
        cache["data"] = entries
        cache["last_fetched"] = now
        return jsonify({
            "status": "success",
            "source": "network",
            "last_fetched": now.isoformat(),
            "data": entries
        })
    except Exception as e:
        # Fallback to cache if request fails, otherwise return error
        if cache["data"] is not None:
            return jsonify({
                "status": "warning",
                "message": f"Failed to fetch updates, loaded from cache: {str(e)}",
                "source": "cache_fallback",
                "last_fetched": cache["last_fetched"].isoformat(),
                "data": cache["data"]
            })
        return jsonify({
            "status": "error",
            "message": f"Failed to fetch release notes: {str(e)}"
        }), 500

if __name__ == '__main__':
    # Run application on local dev port
    app.run(host='0.0.0.0', port=5001, debug=True)
