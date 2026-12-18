# Flattens supabase/functions/import-program/index.ts for typing into the Supabase dashboard editor when the file
# cannot be pasted: comments removed and every top-level statement on one line. The dashboard editor auto-closes a
# bracket typed at a line end and then leaves that closer behind once the real one is typed on a later line, while a
# closer typed on the same line overtypes it, so one statement per line comes out exact. The one exception is a
# bracket inside a string with no partner in that string, which leaves its closer at the very end of the file; delete
# whatever trails the last statement. Run: python3 supabase/flatten_for_editor.py supabase/functions/import-program/index.ts /tmp/flat.ts
import sys, re
src = open(sys.argv[1], encoding='utf-8').read()

def strip_comments(s):
    out = []; i = 0; n = len(s); last_sig = ''
    while i < n:
        c = s[i]
        if c in '\'"`':
            q = c; j = i + 1
            while j < n and s[j] != q:
                if s[j] == '\\': j += 1
                j += 1
            out.append(s[i:j + 1]); i = j + 1; last_sig = q; continue
        if c == '/' and i + 1 < n and s[i + 1] == '/':
            j = s.find('\n', i); i = n if j < 0 else j; continue
        if c == '/' and i + 1 < n and s[i + 1] == '*':
            j = s.find('*/', i + 2); i = n if j < 0 else j + 2; continue
        if c == '/' and last_sig in '(,=:[!&|?{};+' or (c == '/' and last_sig == ''):
            j = i + 1; cls = False
            while j < n and (s[j] != '/' or cls):
                if s[j] == '\\': j += 1
                elif s[j] == '[': cls = True
                elif s[j] == ']': cls = False
                j += 1
            j += 1
            while j < n and s[j].isalpha(): j += 1
            out.append(s[i:j]); i = j; last_sig = '/'; continue
        out.append(c)
        if not c.isspace(): last_sig = c
        i += 1
    return ''.join(out)

code = strip_comments(src)
lines = [l.rstrip() for l in code.split('\n')]
out = []; depth = 0; cur = ''
def scan(line):
    d = 0; i = 0; n = len(line)
    while i < n:
        c = line[i]
        if c in '\'"`':
            q = c; i += 1
            while i < n and line[i] != q:
                if line[i] == '\\': i += 1
                i += 1
        elif c in '([{': d += 1
        elif c in ')]}': d -= 1
        i += 1
    return d
for l in lines:
    if not l.strip():
        if depth == 0 and cur == '': out.append('')
        continue
    piece = l if cur == '' else l.strip()
    cur = piece if cur == '' else cur + ' ' + piece
    depth += scan(l)
    if depth <= 0:
        out.append(cur); cur = ''; depth = 0
if cur: out.append(cur)
joined = []
for l in out:
    if joined and re.search(r'(=>|\+|=|\|\||&&|,|\?|:)$', joined[-1]) and l.strip(): joined[-1] = joined[-1] + ' ' + l.strip()
    else: joined.append(l)
out = joined
text = '\n'.join(out).strip() + '\n'
text = re.sub(r'\n{3,}', '\n\n', text)
open(sys.argv[2], 'w', encoding='utf-8').write(text)
print(len(text), 'chars,', text.count('\n'), 'lines, longest', max(len(x) for x in out))
