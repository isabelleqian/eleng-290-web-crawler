import os
import sys
import json
import re
import time
from urllib.parse import urlparse, urljoin
from difflib import SequenceMatcher
from concurrent.futures import ThreadPoolExecutor, as_completed
import requests
from bs4 import BeautifulSoup

# Define Stop Words for token overlap
STOP_WORDS = {
    'a', 'an', 'the', 'and', 'or', 'of', 'in', 'on', 'at', 'to', 'for', 'with', 
    'by', 'as', 'is', 'are', 'was', 'were', 'it', 'its', 'from', 'that', 'this',
    'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did', 'but', 'if',
    'so', 'no', 'not', 'can', 'will', 'just', 'should', 'would', 'now'
}

BROWSER_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9',
    'Accept-Encoding': 'gzip, deflate, br',
    'Sec-Ch-Ua': '"Chromium";v="124", "Google Chrome";v="124", "Not-A.Brand";v="99"',
    'Sec-Ch-Ua-Mobile': '?0',
    'Sec-Ch-Ua-Platform': '"Windows"',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': 'none',
    'Sec-Fetch-User': '?1',
    'Upgrade-Insecure-Requests': '1',
    'Cache-Control': 'max-age=0'
}

def clean_text(s: str) -> str:
    if not s:
        return ""
    s = s.lower()
    s = re.sub(r'[\'\"’“”–—\-]', ' ', s)
    s = re.sub(r'[^a-z0-9\s]', '', s)
    return " ".join(s.split())

def title_similarity(t1: str, t2: str) -> float:
    c1 = clean_text(t1)
    c2 = clean_text(t2)
    if not c1 or not c2:
        return 0.0
    return SequenceMatcher(None, c1, c2).ratio()

def token_overlap(target_title: str, text: str) -> float:
    target_tokens = [w for w in clean_text(target_title).split() if w not in STOP_WORDS and len(w) > 2]
    if not target_tokens:
        return 0.0
    text_clean = clean_text(text)
    matched = [w for w in target_tokens if w in text_clean]
    return len(matched) / len(target_tokens)

def get_archived_reference(record: dict) -> dict:
    """Extract reference text from local disk archives."""
    adir = record.get('archive_dir')
    body_text = ""
    author = ""
    if adir and os.path.exists(adir):
        for fn in ['readable_article.txt', 'content.txt']:
            fp = os.path.join(adir, fn)
            if os.path.exists(fp):
                try:
                    raw = open(fp, 'r', encoding='utf-8', errors='ignore').read()
                    # Check author line
                    author_match = re.search(r'Author:\s*([^\n]+)', raw)
                    if author_match:
                        author = author_match.group(1).strip()
                    if 'ARTICLE BODY' in raw:
                        body_text = raw.split('ARTICLE BODY', 1)[1].strip()
                    else:
                        body_text = raw[:2000]
                    break
                except Exception:
                    pass

    if not body_text:
        summary = record.get('factual_summary', '')
        sp = record.get('supporting_passages', [])
        passages = " ".join([p.get('verbatim_text', '') if isinstance(p, dict) else str(p) for p in sp])
        body_text = (summary + " " + passages).strip()

    # Extract up to 3 distinctive phrases (8-15 words) for verification
    sentences = re.split(r'[.\n\r]+', body_text)
    phrases = []
    for s in sentences:
        s_clean = s.strip()
        words = s_clean.split()
        if 6 <= len(words) <= 20 and not any(k in s_clean.lower() for k in ['copyright', 'all rights reserved', 'http']):
            phrases.append(s_clean)
            if len(phrases) >= 3:
                break

    return {
        'author': author,
        'body_snippet': body_text[:600],
        'distinctive_phrases': phrases
    }

def is_generic_or_homepage_redirect(initial_url: str, final_url: str) -> bool:
    p_init = urlparse(initial_url)
    p_final = urlparse(final_url)
    
    # Path is empty, root, or generic news index
    path = p_final.path.rstrip('/').lower()
    if path in ('', '/', '/news', '/home', '/index.html', '/index.php', '/articles', '/blog'):
        # Only generic if initial path was longer
        if len(p_init.path.rstrip('/')) > len(path):
            return True
            
    # Domain changed to an error or parking page
    if any(k in p_final.netloc.lower() for k in ['godaddy', 'sedo', 'domainmarket', 'hugedomains']):
        return True
        
    return False

def validate_single_link(item: dict, timeout: int = 15) -> dict:
    source_id = item.get('source_id')
    db_title = item.get('title', '')
    db_pub = item.get('publisher') or item.get('source_publication', '')
    initial_url = item.get('url', '').strip()
    
    ref = get_archived_reference(item)
    
    result = {
        'source_id': source_id,
        'title': db_title,
        'publisher': db_pub,
        'initial_url': initial_url,
        'final_url': initial_url,
        'status_code': None,
        'is_redirected': False,
        'redirect_hops': 0,
        'redirect_chain': [],
        'classification': 'UNKNOWN',
        'page_title': '',
        'title_similarity': 0.0,
        'token_overlap': 0.0,
        'phrases_matched': 0,
        'error_detail': None,
        'checked_at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())
    }
    
    if not initial_url or not initial_url.startswith('http'):
        result['classification'] = 'INVALID_URL'
        result['error_detail'] = 'Missing or malformed URL'
        return result
        
    session = requests.Session()
    session.headers.update(BROWSER_HEADERS)
    
    try:
        response = session.get(initial_url, timeout=timeout, allow_redirects=True, verify=False)
        result['status_code'] = response.status_code
        result['final_url'] = response.url
        
        # Check redirect history
        if response.history:
            result['is_redirected'] = True
            result['redirect_hops'] = len(response.history)
            result['redirect_chain'] = [h.url for h in response.history] + [response.url]
            
        # Parse HTML
        soup = BeautifulSoup(response.content, 'html.parser')
        
        # Extract title candidates
        page_title = ""
        if soup.title and soup.title.string:
            page_title = soup.title.string.strip()
        if not page_title:
            og_title = soup.find('meta', property='og:title')
            if og_title and og_title.get('content'):
                page_title = og_title['content'].strip()
        if not page_title:
            h1 = soup.find('h1')
            if h1:
                page_title = h1.get_text().strip()
                
        result['page_title'] = page_title
        
        # Extract full visible body text
        for tag in soup(['script', 'style', 'nav', 'footer', 'header']):
            tag.decompose()
        visible_text = soup.get_text(separator=' ')
        visible_text_clean = clean_text(visible_text)
        
        # Calculate matching metrics
        sim = title_similarity(db_title, page_title)
        overlap = token_overlap(db_title, visible_text)
        result['title_similarity'] = round(sim, 3)
        result['token_overlap'] = round(overlap, 3)
        
        # Check distinctive phrases
        matched_phrases = 0
        for phrase in ref['distinctive_phrases']:
            clean_p = clean_text(phrase)
            if clean_p and clean_p in visible_text_clean:
                matched_phrases += 1
        result['phrases_matched'] = matched_phrases
        
        # Check for explicit 404 / soft 404 text
        is_404_text = any(k in page_title.lower() for k in ['404 not found', 'page not found', 'article not found', 'story not found']) or \
                      any(k in visible_text_clean for k in ['the page you requested cannot be found', 'this story is no longer available', 'page not found'])
                      
        # Check for Bot Protection / Cloudflare
        is_bot_block = response.status_code in (401, 403, 429) or \
                       any(k in page_title.lower() for k in ['just a moment...', 'attention required! | cloudflare', 'security check', 'robot or human'])
                       
        # CLASSIFICATION LOGIC
        if is_bot_block:
            result['classification'] = 'ACCESS_BLOCKED_403'
            result['error_detail'] = f'Bot challenge or HTTP {response.status_code}'
            
        elif response.status_code == 404 or is_404_text:
            result['classification'] = 'NOT_FOUND_404'
            result['error_detail'] = 'HTTP 404 or Soft-404 text detected'
            
        elif response.status_code >= 400:
            result['classification'] = f'HTTP_ERROR_{response.status_code}'
            result['error_detail'] = f'Server returned error code {response.status_code}'
            
        elif is_generic_or_homepage_redirect(initial_url, response.url):
            result['classification'] = 'REDIRECT_HOMEPAGE'
            result['error_detail'] = f'Redirected from article permalink to generic root: {response.url}'
            
        elif sim >= 0.50 or overlap >= 0.70 or matched_phrases >= 1:
            if result['is_redirected'] and not (initial_url.replace('http://', 'https://') == response.url):
                result['classification'] = 'HEALTHY_REDIRECT'
            else:
                result['classification'] = 'HEALTHY_DIRECT'
                
        else:
            # Low match score
            if sim < 0.25 and overlap < 0.40:
                result['classification'] = 'CONTENT_MISMATCH'
                result['error_detail'] = f'Page loaded 200 OK but content did not match (sim={sim}, overlap={overlap})'
            else:
                result['classification'] = 'PARTIAL_MATCH'
                result['error_detail'] = f'Partial content match (sim={sim}, overlap={overlap})'
                
    except requests.exceptions.Timeout:
        result['classification'] = 'TIMEOUT'
        result['error_detail'] = f'Request timed out after {timeout} seconds'
    except requests.exceptions.SSLError as e:
        result['classification'] = 'SSL_ERROR'
        result['error_detail'] = str(e)
    except requests.exceptions.ConnectionError as e:
        result['classification'] = 'CONNECTION_ERROR'
        result['error_detail'] = str(e)
    except Exception as e:
        result['classification'] = 'REQUEST_ERROR'
        result['error_detail'] = str(e)
        
    return result

def run_link_validator(corpus_path: str = 'docs/data/news_corpus_filtered.json', max_workers: int = 10, limit: int = None):
    # Disable SSL insecure warnings
    import urllib3
    urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)
    
    print(f"Loading corpus from {corpus_path}...")
    with open(corpus_path, 'r', encoding='utf-8') as f:
        corpus = json.load(f)
        
    if limit:
        corpus = corpus[:limit]
        print(f"Limiting audit to first {limit} records.")
        
    total = len(corpus)
    print(f"Starting automated link health audit across {total} records with {max_workers} threads...")
    start_time = time.time()
    
    results = []
    counts = {}
    
    with ThreadPoolExecutor(max_workers=max_workers) as executor:
        future_to_item = {executor.submit(validate_single_link, it): it for it in corpus}
        
        completed = 0
        for future in as_completed(future_to_item):
            completed += 1
            res = future.result()
            results.append(res)
            
            cls = res['classification']
            counts[cls] = counts.get(cls, 0) + 1
            
            # Progress report every 25 records
            if completed % 25 == 0 or completed == total:
                elapsed = time.time() - start_time
                rate = completed / elapsed if elapsed > 0 else 0
                print(f"[{completed:3d}/{total:3d}] ({rate:.1f} req/s) | Last: {res['source_id']} -> {cls}")
                
    elapsed = time.time() - start_time
    print(f"\nAudit completed in {elapsed:.1f} seconds.")
    print("==================================================")
    print("LINK HEALTH CLASSIFICATION BREAKDOWN:")
    for cls, count in sorted(counts.items(), key=lambda x: x[1], reverse=True):
        pct = (count / total) * 100
        print(f"  {cls:25}: {count:3d} ({pct:5.1f}%)")
    print("==================================================")
    
    # Save detailed JSON report
    os.makedirs('data/reports', exist_ok=True)
    json_out = 'data/reports/link_validation_report.json'
    with open(json_out, 'w', encoding='utf-8') as f:
        json.dump(results, f, indent=2)
    print(f"Detailed JSON report saved to {json_out}")
    
    # Generate Markdown summary
    md_out = 'data/reports/link_validation_summary.md'
    with open(md_out, 'w', encoding='utf-8') as f:
        f.write("# Automated Link Health & Redirect Validation Summary\n\n")
        f.write(f"- **Total Audited Records:** {total}\n")
        f.write(f"- **Execution Time:** {elapsed:.1f} seconds\n")
        f.write(f"- **Timestamp:** {time.strftime('%Y-%m-%d %H:%M:%SZ', time.gmtime())}\n\n")
        f.write("## 1. Classification Overview\n\n")
        f.write("| Classification | Count | Percentage | Description |\n")
        f.write("|:---|:---:|:---:|:---|\n")
        for cls, count in sorted(counts.items(), key=lambda x: x[1], reverse=True):
            pct = (count / total) * 100
            f.write(f"| `{cls}` | **{count}** | {pct:.1f}% | |\n")
            
        f.write("\n## 2. Records Requiring Investigation or Repair\n\n")
        f.write("| SID | Status | Title | Initial URL | Final URL | Issue Detail |\n")
        f.write("|:---|:---|:---|:---|:---|:---|\n")
        
        issue_classes = {'REDIRECT_HOMEPAGE', 'NOT_FOUND_404', 'CONTENT_MISMATCH', 'TIMEOUT', 'CONNECTION_ERROR', 'SSL_ERROR', 'ACCESS_BLOCKED_403'}
        issues = [r for r in results if r['classification'] in issue_classes or r['classification'].startswith('HTTP_ERROR')]
        for iss in sorted(issues, key=lambda x: x['classification']):
            f.write(f"| `{iss['source_id'][:12]}` | `{iss['classification']}` | {iss['title'][:40]} | [{iss['initial_url'][:35]}]({iss['initial_url']}) | [{iss['final_url'][:35]}]({iss['final_url']}) | {iss['error_detail']} |\n")
            
    print(f"Markdown summary report saved to {md_out}")
    return results

if __name__ == '__main__':
    limit = int(sys.argv[1]) if len(sys.argv) > 1 else None
    run_link_validator(limit=limit)
