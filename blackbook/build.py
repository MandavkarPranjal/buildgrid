#!/usr/bin/env python3
"""Build the report and original diagrams. See README.md for PDF pagination."""
from pathlib import Path
import json
import re
import subprocess
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.section import WD_SECTION_START
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
ASSETS = ROOT / 'assets'
ASSETS.mkdir(exist_ok=True)
BASE = '''digraph G { graph [bgcolor="white", pad="0.25", nodesep="0.35", ranksep="0.5", dpi=180]; node [shape=box, style="rounded,filled", fillcolor="#f3f5f7", color="#46576a", fontname="Liberation Sans", fontsize=13, margin="0.15,0.12"]; edge [color="#46576a", fontname="Liberation Sans", fontsize=10]; %s }'''
DIAGRAMS = {
'architecture': '''rankdir=TB;
b [label="Team browser"]; w [label="Next.js web :3000"]; a [label="Hono API :3001"]; d [label="PostgreSQL\\nrecords and queue",shape=cylinder]; k [label="Bun worker"]; g [label="GitHub API"]; p [label="Daytona API"]; s [label="Sandbox: Git + Bun\\nrepository commands"]; f [label="Local artifact storage",shape=folder];
b -> w [label="private ingress"]; w -> a [label="same-origin proxy"]; a -> d; a -> g; k -> d; k -> g; k -> p; p -> s; k -> f; a -> f [label="authorized download"]; {rank=same; a;k;}''',
'entities': '''rankdir=TB;
u [label="users"]; p [label="projects"]; m [label="project_members"]; r [label="repositories"]; c [label="pipelines"]; b [label="builds\\nSHA + config snapshot"]; a [label="build_attempts"]; t [label="build_steps"]; l [label="build_logs"]; f [label="artifacts"];
u -> p [label="1 : many (owner)"]; u -> m [label="1 : many"]; p -> m [label="1 : many"]; p -> r [label="1 : 0..1"]; p -> c [label="1 : 0..1"]; p -> b [label="1 : many"]; b -> a [label="1 : many"]; a -> t [label="1 : many"]; b -> l [label="1 : many"]; b -> f [label="1 : many"]; {rank=same; r;c;m;}''',
'dataflow': '''rankdir=TB;
u [label="User",shape=ellipse]; p1 [label="1. Authenticate and authorize"]; p2 [label="2. Resolve SHA and admit build"]; p3 [label="3. Claim and execute in sandbox"]; p4 [label="4. Serve authorized results"]; d1 [label="Projects + pipelines",shape=cylinder]; d2 [label="Build queue",shape=cylinder]; d3 [label="Steps + logs",shape=cylinder]; d4 [label="Artifact metadata + files",shape=cylinder];
u -> p1 [label="credentials / request"]; p1 -> d1 [label="configuration"]; p1 -> p2 [label="authorized trigger"]; d1 -> p2 [label="approved inputs"]; p2 -> d2 [label="snapshot"]; d2 -> p3 [label="job"]; p3 -> d3 [label="outcomes"]; p3 -> d4 [label="files + checksums"]; d3 -> p4; d4 -> p4; p4 -> u [label="logs / downloads / analytics"];''',
'states': '''rankdir=TB;
q [label="QUEUED"]; p [label="PROVISIONING"]; r [label="RUNNING"]; c [label="COLLECTING"]; s [label="SUCCESS",fillcolor="#e3eee5"]; f [label="FAILED",fillcolor="#f5e9e9"]; x [label="CANCELLED"]; t [label="TIMED_OUT"];
q -> p; p -> r; r -> c; c -> s; q -> x; p -> f; r -> f; c -> f; p -> x; r -> x; c -> x; p -> t; r -> t; c -> t; {rank=same; s;f;x;t;}'''
}
for name, body in DIAGRAMS.items():
    src = ASSETS / f'{name}.dot'
    src.write_text(BASE % body)
    subprocess.run(['dot','-Tpng',str(src),'-o',str(ASSETS/f'{name}.png')], check=True)

# Original sequence diagram, kept readable at print size.
im = Image.new('RGB',(1550,1380),'white'); dr = ImageDraw.Draw(im)
fontpath='/usr/share/fonts/liberation/LiberationSans-Regular.ttf'
ft=ImageFont.truetype(fontpath,26); small=ImageFont.truetype(fontpath,23)
xs=[130,450,770,1090,1410]; names=['Developer','API','PostgreSQL','Worker','Daytona']
for x,n in zip(xs,names):
    dr.rounded_rectangle((x-105,20,x+105,90),radius=10,fill='#f3f5f7',outline='#46576a',width=2)
    dr.text((x,55),n,font=ft,fill='#17212b',anchor='mm')
    for y in range(100,1340,22): dr.line((x,y,x,y+11),fill='#9ba6b0',width=2)
messages=[(0,1,'1  Trigger build'),(1,2,'2  Store SHA + config; enqueue'),(3,2,'3  Claim job transactionally'),(3,4,'4  Create sandbox'),(3,2,'5  Persist sandbox identity'),(3,4,'6  Verify Bun; checkout SHA'),(3,4,'7  Run ordered steps'),(3,2,'8  Persist output and outcomes'),(0,1,'9  Open authorized event stream'),(1,2,'10  Read log cursor'),(1,0,'11  Deliver persisted log events'),(3,4,'12  Collect files; delete sandbox'),(3,2,'13  Persist terminal result')]
for i,(a,b,label) in enumerate(messages):
    y=160+i*90; x1,x2=xs[a],xs[b]
    dr.line((x1,y,x2,y),fill='#33485b',width=3)
    sign=1 if x2>x1 else -1
    dr.polygon([(x2,y),(x2-sign*14,y-8),(x2-sign*14,y+8)],fill='#33485b')
    dr.text(((x1+x2)//2,y-19),label,font=small,fill='#17212b',anchor='ms')
im.save(ASSETS/'sequence.png')

lines=(ROOT/'BuildGrid_Blackbook.md').read_text().splitlines()
page_map=json.loads((ROOT/'pagination.json').read_text()) if (ROOT/'pagination.json').exists() else {}
headings=[]
inside_code=False
for line in lines:
    if line.startswith('```'): inside_code=not inside_code
    elif not inside_code and line.startswith('# '): headings.append(line[2:])
tables=[l for l in lines if re.match(r'Table [A-Z0-9]+\.\d+:',l)]
figures=[re.match(r'!\[(.*?)\]',l).group(1) for l in lines if l.startswith('![')]
doc=Document(); sec=doc.sections[0]
sec.page_width=Inches(8.27); sec.page_height=Inches(11.69)
sec.top_margin=sec.bottom_margin=Inches(1)
sec.left_margin=Inches(1.25); sec.right_margin=Inches(1)
sec.header_distance=sec.footer_distance=Inches(.45)
sec.different_first_page_header_footer=True
for style in ['Normal','Body Text','List Bullet','Heading 1','Heading 2','Heading 3','Caption']:
    s=doc.styles[style]; s.font.name='Times New Roman'; s.font.size=Pt(12)
    s.font.color.rgb=RGBColor(0,0,0)
    s.paragraph_format.line_spacing=2
    s.paragraph_format.space_after=Pt(0)
    s.paragraph_format.widow_control=True
for sty in ['Heading 1','Heading 2']:
    doc.styles[sty].font.bold=True
    doc.styles[sty].font.size=Pt(14 if sty=='Heading 1' else 12)
    doc.styles[sty].paragraph_format.space_before=Pt(12)
    doc.styles[sty].paragraph_format.space_after=Pt(6)
doc.styles['Caption'].font.italic=True

def numbering(section,fmt,start):
    pg=OxmlElement('w:pgNumType'); pg.set(qn('w:fmt'),fmt); pg.set(qn('w:start'),str(start)); section._sectPr.append(pg)
def footer(section):
    section.footer.is_linked_to_previous=False
    p=section.footer.paragraphs[0]; p.alignment=WD_ALIGN_PARAGRAPH.CENTER
    r=p.add_run(); fld=OxmlElement('w:fldSimple'); fld.set(qn('w:instr'),'PAGE'); r._r.addnext(fld)
numbering(sec,'lowerRoman',1); footer(sec)

def text_runs(p,text):
    for i,part in enumerate(text.split('**')):
        r=p.add_run(part); r.bold=(i%2==1)

def index_entries(entries):
    for title in entries:
        p=doc.add_paragraph(); p.paragraph_format.line_spacing=1.5
        p.paragraph_format.space_after=Pt(6)
        p.add_run(title+'  ')
        p.add_run(page_map.get(title,'—')).bold=True

in_title=False; first=True; body=False; code=False; title_count=0; i=0
while i<len(lines):
    l=lines[i].strip(); i+=1
    if not l: continue
    if l.startswith('```'):
        code=not code; continue
    if code:
        p=doc.add_paragraph(); p.paragraph_format.line_spacing=1
        p.paragraph_format.keep_with_next=i<len(lines) and not lines[i].startswith('```')
        r=p.add_run(l); r.font.name='Courier New'; r.font.size=Pt(9)
        continue
    if l.startswith('# '):
        title=l[2:]; in_title=title=='TITLE PAGE'
        if title.startswith('CHAPTER 1:'):
            sec=doc.add_section(WD_SECTION_START.NEW_PAGE)
            sec.different_first_page_header_footer=False
            numbering(sec,'decimal',1); footer(sec); body=True
            sec.header.is_linked_to_previous=False
            hp=sec.header.paragraphs[0]; hp.alignment=WD_ALIGN_PARAGRAPH.RIGHT
            rr=hp.add_run('BuildGrid | Project report'); rr.font.name='Times New Roman'; rr.font.size=Pt(9)
        elif not first: doc.add_page_break()
        first=False
        if not in_title: doc.add_heading(title,level=1)
        continue
    if l=='{{TOC}}':
        index_entries([h for h in headings if h not in ['TITLE PAGE','TABLE OF CONTENTS']]); continue
    if l=='{{TABLES}}': index_entries(tables); continue
    if l=='{{FIGURES}}': index_entries(figures); continue
    if l.startswith('## '): doc.add_heading(l[3:],level=2); continue
    if l.startswith('!['):
        m=re.match(r'!\[(.*?)\]\((.*?)\)',l); path=ROOT/m.group(2)
        pic=Image.open(path); w,h=pic.size
        width=min(6.0,5.6*w/h)
        p=doc.add_paragraph(); p.alignment=WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.keep_with_next=True
        p.add_run().add_picture(str(path),width=Inches(width))
        p=doc.add_paragraph(m.group(1),'Caption'); p.alignment=WD_ALIGN_PARAGRAPH.CENTER
        continue
    if l.startswith('Table '):
        p=doc.add_paragraph(l,'Caption'); p.paragraph_format.keep_with_next=True; continue
    if l.startswith('|'):
        block=[l]
        while i<len(lines) and lines[i].strip().startswith('|'):
            block.append(lines[i].strip()); i+=1
        rows=[[c.strip() for c in row.strip('|').split('|')] for row in block if not re.match(r'^\|[ :\-\|]+\|$',row)]
        table=doc.add_table(rows=0,cols=len(rows[0])); table.style='Table Grid'
        for idx,row in enumerate(rows):
            cells=table.add_row().cells
            for cell,val in zip(cells,row):
                p=cell.paragraphs[0]; p.paragraph_format.line_spacing=1.15; p.paragraph_format.space_after=Pt(5); p.paragraph_format.space_before=Pt(5)
                r=p.add_run(val); r.font.size=Pt(10); r.bold=idx==0
                if idx==0:
                    sh=OxmlElement('w:shd'); sh.set(qn('w:fill'),'E9EDF1'); cell._tc.get_or_add_tcPr().append(sh)
            trpr=table.rows[-1]._tr.get_or_add_trPr()
            cant=OxmlElement('w:cantSplit'); trpr.append(cant)
            if idx==0: trpr.append(OxmlElement('w:tblHeader'))
        doc.add_paragraph().paragraph_format.line_spacing=1
        continue
    p=doc.add_paragraph(style='List Bullet' if l.startswith('- ') else 'Normal')
    text_runs(p,l[2:] if l.startswith('- ') else l)
    if in_title:
        p.alignment=WD_ALIGN_PARAGRAPH.CENTER; p.paragraph_format.line_spacing=1.25; p.paragraph_format.space_after=Pt(10)
        for r in p.runs: r.font.size=Pt(14)
        if l.startswith('BuildGrid:') or l.startswith('AMITY') or l=='PROJECT REPORT':
            for r in p.runs: r.bold=True
    else:
        p.alignment=WD_ALIGN_PARAGRAPH.JUSTIFY
        p.paragraph_format.space_after=Pt(0)
        if l.startswith('**Finding'): p.paragraph_format.keep_together=True
props=doc.core_properties
props.title='BuildGrid: Private continuous integration for small teams using isolated cloud sandboxes'
props.subject='Academic project blackbook following the supplied Amity University Online format'
props.author='[STUDENT\'S FULL NAME]'
props.keywords='BuildGrid, continuous integration, Bun, PostgreSQL, Daytona'
doc.save(ROOT/'BuildGrid_Blackbook.docx')
print('Generated',ROOT/'BuildGrid_Blackbook.docx')
