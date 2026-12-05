#!/usr/bin/env python3
"""Read PDF page references and verify required report structure."""
from pathlib import Path
import argparse
import json
import re
import pymupdf
from docx import Document

ROOT=Path(__file__).resolve().parent
parser=argparse.ArgumentParser(); parser.add_argument('--check',action='store_true'); args=parser.parse_args()
source=(ROOT/'BuildGrid_Blackbook.md').read_text()
lines=source.splitlines()
# Respect code blocks so shell comments are not mistaken for report headings.
headings=[]; code=False
for line in lines:
    if line.startswith('```'): code=not code
    elif not code and line.startswith('# '): headings.append(line[2:])
tables=[l for l in lines if re.match(r'Table [A-Z0-9]+\.\d+:',l)]
figures=[re.match(r'!\[(.*?)\]',l).group(1) for l in lines if l.startswith('![')]
norm=lambda s: re.sub(r'\s+',' ',s).strip()
pdf=pymupdf.open(ROOT/'BuildGrid_Blackbook.pdf')
texts=[p.get_text() for p in pdf]
chapter1=next(i for i,t in enumerate(texts) if norm('CHAPTER 1: INTRODUCTION TO THE TOPIC') in norm(t) and not 'TABLE OF CONTENTS' in t)
chapter2=next(i for i,t in enumerate(texts) if 'CHAPTER 2: REVIEW OF LITERATURE' in norm(t) and i>chapter1)
page_map={}
for heading in headings:
    for i,t in enumerate(texts):
        clean=re.sub(r'^BuildGrid \| Project report\s*','',t)
        clean=re.sub(r'^(?:\d+|[ivxlcdm]+)\s*\n','',clean)
        if norm(clean).startswith(norm(heading)):
            label=str(i-chapter1+1) if i>=chapter1 else re.match(r'[ivxlcdm]+',t).group(0)
            page_map[heading]=label
            break
for caption in tables+figures:
    for i in range(chapter1,len(texts)):
        if norm(caption) in norm(texts[i]):
            page_map[caption]=str(i-chapter1+1); break
required=[h for h in headings if h!='TITLE PAGE']+tables+figures
missing=[r for r in required if r not in page_map]
assert not missing,missing
abstract=source.split('# ABSTRACT\n')[1].split('\n# CERTIFICATE')[0]
words=len(abstract.split('Keywords:')[0].split())
assert 500<=words<=1000,words
assert chapter2-chapter1>=5,(chapter1,chapter2)
assert len(figures)==5 and len(tables)==8,(len(figures),len(tables))
assert '{{' not in ''.join(texts),'Unexpanded document index'
# All page text must remain within the printable page bounds.
for page in pdf:
    for b in page.get_text('blocks'):
        if b[6]==0:
            assert b[0]>=0 and b[1]>=0 and b[2]<=page.rect.width+1 and b[3]<=page.rect.height+1,(page.number,b[:4])
report=Document(ROOT/'BuildGrid_Blackbook.docx')
assert len(report.inline_shapes)==5
assert report.styles['Normal'].font.name=='Times New Roman'
assert report.styles['Normal'].font.size.pt==12
assert report.styles['Normal'].paragraph_format.line_spacing==2
path=ROOT/'pagination.json'
if args.check:
    assert json.loads(path.read_text())==page_map,'Pagination changed: rebuild the document and PDF with updated pagination.json'
    print('Pagination stable.')
else:
    path.write_text(json.dumps(page_map,indent=2)+'\n')
print(f'Validated {len(pdf)} pages; abstract {words} words; Chapter 1 {chapter2-chapter1} pages; {len(tables)} tables; {len(figures)} figures.')
