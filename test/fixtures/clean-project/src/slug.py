def slugify(title):
    # strip characters that break URLs
    cleaned = ''.join(c for c in title.lower() if c.isalnum() or c in ' -_')
    return '-'.join(cleaned.split())
