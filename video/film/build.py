# Generates index.html for the Flexmywork explainer. Run: python3 build.py
# Scene times follow the narration (assets/vo/vo1..7.wav). Edit the copy and times here, then re-run.
import html
O, T, Y, INK, PAPER = '#ff5a1f', '#1fa59c', '#f2b705', '#14161a', '#f6f4ee'
TOTAL = 36

# narration: (file, start, duration)
VO = [(1, 0.6, 4.6), (2, 5.95, 4.25), (3, 10.95, 4.12), (4, 15.7, 2.36), (5, 19.5, 5.69), (6, 26.25, 2.04), (7, 29.5, 5.33)]
# captions: (text, start, end, dark background?) ; *word* = accent
CAPS = [
  ('Eight years of *work.*', 0.6, 5.7, True),
  ('Most of it, *gone.*', 5.95, 10.6, True),
  ('So I am building it. *For myself, first.*', 10.95, 15.4, False),
  ('*One minute* a day.', 15.7, 19.2, False),
  ('Real work. *Nothing invented.*', 19.5, 25.9, False),
  ('And what to *learn next.*', 26.25, 29.0, False),
]
CARDS = [  # text, year, colour, left, top
  ('Shipped the billing fix', '2019', O, 210, 170),
  ('Learned request signing', '2020', T, 1270, 150),
  ('Built the sales dashboard', '2021', Y, 120, 455),
  ('Unblocked a teammate', '2022', Y, 1400, 440),
  ('Automated the weekly report', '2023', O, 270, 720),
  ('Fixed the 2 a.m. outage', '2025', T, 1230, 730),
]
ROWS = [  # tag, colour, text, when
  ('SHIPPED', O, 'Billing retry fix, three days early', 'Mon'),
  ('LEARNED', T, 'How request signing really works', 'Tue'),
  ('HELPED', Y, 'Paired with Asha on her first deploy', 'Wed'),
  ('SHIPPED', O, 'Search index cache, 40% faster', 'Thu'),
]
ROW_Y = [338, 428, 518, 608]
JD = ['Payments experience', 'API security', 'Performance work']
JD_Y = [318, 378, 438]
MATCH = [0, 1, 3]  # which log row answers each job line
CV = ['Shipped billing fix early', 'Built request signing', 'Made search 40% faster']

MARK = ('<svg viewBox="0 0 32 32" fill="none"><rect width="32" height="32" rx="9" fill="%s"/>'
        '<path d="M7 9.4l2.3 2.3 4-4.6" stroke="#ff5a1f" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>'
        '<rect x="16.5" y="7.6" width="8.5" height="3.2" rx="1.6" fill="%s"/><rect x="7" y="14.4" width="18" height="3.2" rx="1.6" fill="%s"/>'
        '<rect x="7" y="21.2" width="12" height="3.2" rx="1.6" fill="%s"/></svg>')
mark = lambda bg, fg: MARK % (bg, fg, fg, fg)

def cap(i, text, s, e, dark):
    words = []
    acc = False
    for w in text.split(' '):
        if w.startswith('*'): acc = True
        cls = 'w acc' if acc else 'w'
        words.append(f'<span class="{cls}">{html.escape(w.strip("*"))}</span>')
        if w.endswith('*'): acc = False
    return (f'<div id="cap{i}" class="clip cap {"on-dark" if dark else "on-light"}" data-start="{s}" data-duration="{round(e - s, 2)}" '
            f'data-track-index="8" data-track-kind="captions"><div class="cap-in">{" ".join(words)}</div></div>')

cx, cy = 960, 470
lines = ''.join(f'<path class="ray" pathLength="1" d="M{cx} {cy} L{l + 190} {t + 45}"/>' for _, _, _, l, t in CARDS)
cards = ''.join(
    f'<div class="card c{i}" style="left:{l}px;top:{t}px"><i style="background:{c}"></i><div><b>{html.escape(tx)}</b><span>{y}</span></div></div>'
    for i, (tx, y, c, l, t) in enumerate(CARDS))
rows = ''.join(
    f'<div class="row r{i}" style="top:{ROW_Y[i] - 200}px"><em style="background:{c}">{tag}</em><div class="txt"><span>{html.escape(tx)}</span></div><small>{d}</small></div>'
    for i, (tag, c, tx, d) in enumerate(ROWS))
jd = ''.join(f'<div class="jl j{i}" style="top:{y - 200}px">{html.escape(t)}</div>' for i, (t, y) in enumerate(zip(JD, JD_Y)))
conns = ''.join(
    f'<path class="conn" pathLength="1" d="M1236 {JD_Y[i] + 14} C 1170 {JD_Y[i] + 14}, 1170 {ROW_Y[m] + 35}, 1096 {ROW_Y[m] + 35}"/>'
    for i, m in enumerate(MATCH))
cv = ''.join(f'<div class="cl v{i}"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7"/></svg><span>{html.escape(t)}</span></div>' for i, t in enumerate(CV))
have = ''.join(f'<span class="chip have">{t}</span>' for t in ['Payments', 'APIs', 'Performance'])
nxt = ''.join(f'<span class="chip next n{i}">+ {t}</span>' for i, t in enumerate(['RAG', 'MCP', 'AWS']))
audio = ''.join(f'<audio id="vo{n}" class="clip" src="assets/vo/vo{n}.wav" data-start="{s}" data-duration="{d}" data-track-index="{9 + (n % 2)}" data-volume="1"></audio>' for n, s, d in VO)
captions = ''.join(cap(i, *c) for i, c in enumerate(CAPS))

JS = r'''
const tl = gsap.timeline({ paused: true, defaults: { ease: "power3.out" } });
const words = (id, s, d) => { const w = document.querySelectorAll(id + " .w"); tl.fromTo(w, { opacity: 0.25, y: 10 }, { opacity: 1, y: 0, duration: 0.28, stagger: d / (w.length + 1) }, s); };

// ---------- scene 1: eight years of work (0 to 5.7) ----------
tl.fromTo("#me", { scale: 0.4, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.7, ease: "back.out(1.6)" }, 0.15)
  .fromTo(".ray", { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.6, stagger: 0.42, ease: "power2.out" }, 0.75)
  .fromTo(".card", { scale: 0.5, opacity: 0, y: 30 }, { scale: 1, opacity: 1, y: 0, duration: 0.55, stagger: 0.42, ease: "back.out(1.8)" }, 0.9)
  .to("#ring", { rotation: 200, duration: 10.4, ease: "none" }, 0.15);
document.querySelectorAll(".card").forEach((c, i) => tl.to(c, { y: i % 2 ? 14 : -14, duration: 2.6, ease: "sine.inOut", yoyo: true, repeat: 1 }, 1.5 + i * 0.42));
words("#cap0", 0.6, 3.0);

// ---------- scene 2: most of it, gone (5.7 to 10.6) ----------
tl.to(".card", { filter: "grayscale(1) blur(3px)", opacity: 0.16, scale: 0.9, duration: 1.1, stagger: { each: 0.12, from: "edges" }, ease: "power2.inOut" }, 6.0)
  .to(".ray", { opacity: 0, duration: 0.8 }, 6.0)
  .to("#me", { x: -330, duration: 0.9, ease: "power3.inOut" }, 6.9)
  .fromTo("#blank", { y: 520, rotation: 9, opacity: 0 }, { y: 0, rotation: 3, opacity: 1, duration: 0.9, ease: "power3.out" }, 7.0)
  .fromTo("#q", { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.45, ease: "back.out(2.4)" }, 7.9)
  .fromTo("#caret", { opacity: 1 }, { opacity: 0, duration: 0.01, repeat: 5, repeatDelay: 0.42, yoyo: true }, 7.9);
words("#cap1", 7.6, 1.6);

// ---------- scene 3: so I am building it (10.6 to 15.4) ----------
tl.fromTo("#paper", { clipPath: "circle(0% at 50% 44%)" }, { clipPath: "circle(120% at 50% 44%)", duration: 0.9, ease: "power3.inOut" }, 10.45)
  .fromTo("#lockmark", { scale: 0, rotation: -40 }, { scale: 1, rotation: 0, duration: 0.7, ease: "back.out(1.9)" }, 11.0)
  .fromTo("#lockword", { x: -40, opacity: 0 }, { x: 0, opacity: 1, duration: 0.6 }, 11.25)
  .to("#lockup", { y: -372, scale: 0.34, duration: 0.9, ease: "power3.inOut" }, 13.6)
  .fromTo("#win", { y: 900, x: 340 }, { y: 0, x: 340, duration: 1.0, ease: "power3.out" }, 13.7)
  .fromTo("#winhead > *", { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.4, stagger: 0.08 }, 14.4);
words("#cap2", 10.95, 3.2);

// ---------- scene 4: one minute a day (15.4 to 19.2) ----------
document.querySelectorAll(".row").forEach((r, i) => {
  const at = 15.5 + i * 0.85;
  const n = r.querySelector(".txt span").textContent.length;
  tl.fromTo(r, { opacity: 0, x: -24 }, { opacity: 1, x: 0, duration: 0.3 }, at)
    .fromTo(r.querySelector(".txt span"), { clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)", duration: 0.62, ease: "steps(" + n + ")" }, at + 0.12)
    .fromTo(r.querySelector("em"), { scale: 0 }, { scale: 1, duration: 0.3, ease: "back.out(2.6)" }, at + 0.05);
});
tl.fromTo("#clock", { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.5, ease: "back.out(1.8)" }, 15.6)
  .fromTo("#hand", { rotation: 0 }, { rotation: 360, duration: 3.0, ease: "none" }, 15.9)
  .to("#clock", { scale: 0, opacity: 0, duration: 0.35, ease: "power2.in" }, 19.0);
words("#cap3", 15.7, 1.6);

// ---------- scene 5: match the job with real work (19.2 to 25.9) ----------
tl.to("#win", { x: 0, duration: 0.8, ease: "power3.inOut" }, 19.15)
  .fromTo("#jd", { x: 760, opacity: 0 }, { x: 0, opacity: 1, duration: 0.8 }, 19.5)
  .fromTo(".jl", { opacity: 0, x: 24 }, { opacity: 1, x: 0, duration: 0.35, stagger: 0.16 }, 20.0);
[0, 1, 2].forEach((i) => {
  const at = 20.9 + i * 0.75, row = ".r" + MATCH[i];
  tl.fromTo(document.querySelectorAll(".conn")[i], { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.5, ease: "power2.inOut" }, at)
    .to(".j" + i, { backgroundColor: "rgba(255,90,31,0.22)", color: "#fff", duration: 0.25 }, at)
    .to(row, { boxShadow: "0 0 0 3px #ff5a1f", scale: 1.02, duration: 0.3, ease: "back.out(2)" }, at + 0.4)
    .fromTo(".v" + i, { opacity: 0, x: -30 }, { opacity: 1, x: 0, duration: 0.4 }, at + 0.65)
    .fromTo(".v" + i + " path", { strokeDashoffset: 30 }, { strokeDashoffset: 0, duration: 0.3, ease: "power2.out" }, at + 0.9);
});
tl.fromTo("#cv", { y: 520, opacity: 0 }, { y: 0, opacity: 1, duration: 0.7 }, 20.5)
  .fromTo("#stamp", { scale: 2.4, opacity: 0, rotation: -18 }, { scale: 1, opacity: 1, rotation: -8, duration: 0.35, ease: "power4.in" }, 24.0);
words("#cap4", 22.6, 2.0);

// ---------- scene 6: what to learn next (25.9 to 29.0) ----------
tl.to("#jd, #cv, .conn, #stamp", { opacity: 0, x: 60, duration: 0.45, ease: "power2.in" }, 25.75)
  .to(".row", { boxShadow: "0 0 0 0px #ff5a1f", scale: 1, duration: 0.3 }, 25.75)
  .fromTo("#next", { x: 120, opacity: 0 }, { x: 0, opacity: 1, duration: 0.6 }, 26.1)
  .fromTo(".chip.have", { scale: 0 }, { scale: 1, duration: 0.35, stagger: 0.1, ease: "back.out(2)" }, 26.3)
  .fromTo(".chip.next", { scale: 0, rotation: -8 }, { scale: 1, rotation: 0, duration: 0.45, stagger: 0.28, ease: "back.out(2.6)" }, 26.9);
words("#cap5", 26.25, 1.4);

// ---------- scene 7: you did the work, keep the proof (29.0 to 36) ----------
tl.fromTo("#night", { clipPath: "circle(0% at 50% 50%)" }, { clipPath: "circle(120% at 50% 50%)", duration: 0.9, ease: "power3.inOut" }, 28.85)
  .fromTo("#end1 .ch", { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.05, stagger: 0.055, ease: "none" }, 29.6)
  .fromTo("#end2 .ch", { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.05, stagger: 0.055, ease: "none" }, 30.75)
  .fromTo("#endmeta > *", { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.5, stagger: 0.18 }, 31.9)
  .fromTo("#endmark", { scale: 0 }, { scale: 1, duration: 0.6, ease: "back.out(2)" }, 31.7)
  .to("#endwrap", { scale: 1.04, duration: 4.0, ease: "none" }, 32.0);

window.__timelines["main"] = tl;
tl.seek(0);
'''.replace('MATCH[i]', str(MATCH) + '[i]')

split = lambda s: ''.join(f'<span class="ch">{"&nbsp;" if c == " " else c}</span>' for c in s)

page = f'''<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, height=1080" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      :root {{ --ground: {INK}; --ink: #ffffff; --font-display: "Outfit", sans-serif; }}
      * {{ margin: 0; padding: 0; box-sizing: border-box; }}
      html, body {{ margin: 0; width: 1920px; height: 1080px; overflow: hidden; background: var(--ground); }}
      #root {{ position: relative; width: 1920px; height: 1080px; font-family: "Inter", sans-serif; color: #fff; overflow: hidden; }}
      .clip {{ position: absolute; inset: 0; }}
      .mono {{ font-family: "JetBrains Mono", monospace; letter-spacing: 0.12em; text-transform: uppercase; }}

      /* backdrop */
      #sky {{ background:
        radial-gradient(900px 620px at 16% 12%, rgba(255,90,31,0.20), transparent 70%),
        radial-gradient(900px 700px at 88% 92%, rgba(31,165,156,0.20), transparent 70%), {INK}; }}
      #grid {{ position: absolute; inset: 0; opacity: 0.5; background-image: radial-gradient(rgba(255,255,255,0.10) 1.6px, transparent 1.7px); background-size: 48px 48px; }}

      /* scene 1 and 2 */
      #rays {{ position: absolute; inset: 0; width: 1920px; height: 1080px; }}
      .ray {{ stroke: rgba(255,255,255,0.34); stroke-width: 2.5; stroke-dasharray: 0.012 0.012; fill: none; }}
      #me {{ position: absolute; left: {cx - 150}px; top: {cy - 150}px; width: 300px; height: 300px; }}
      #ring {{ position: absolute; inset: 0; border-radius: 50%; background: conic-gradient({O}, {Y}, {T}, {O}); }}
      #face {{ position: absolute; inset: 12px; border-radius: 50%; background: #20242b; overflow: hidden; }}
      #q {{ position: absolute; left: 214px; top: -30px; width: 96px; height: 96px; border-radius: 50%; background: {O}; display: grid; place-items: center; font: 800 64px "Outfit"; }}
      .card {{ position: absolute; display: flex; align-items: center; gap: 18px; padding: 22px 28px; border-radius: 22px; background: rgba(255,255,255,0.07); border: 1.5px solid rgba(255,255,255,0.14); backdrop-filter: blur(6px); }}
      .card i {{ width: 30px; height: 30px; border-radius: 9px; flex: none; }}
      .card b {{ display: block; font: 600 30px "Inter"; white-space: nowrap; }}
      .card span {{ font: 500 28px "JetBrains Mono"; color: rgba(255,255,255,0.72); letter-spacing: 0.1em; }}
      #blank {{ position: absolute; left: 870px; top: 210px; width: 420px; height: 540px; border-radius: 18px; background: #fff; box-shadow: 0 40px 80px rgba(0,0,0,0.45); padding: 44px; color: {INK}; }}
      #blank h3 {{ font: 600 28px "JetBrains Mono"; letter-spacing: 0.16em; color: #5d616a; }}
      #blank .ln {{ height: 16px; border-radius: 8px; border: 2px dashed #d2cec3; margin-top: 34px; }}
      #caret {{ position: absolute; left: 44px; top: 96px; width: 16px; height: 34px; background: {O}; border-radius: 3px; }}

      /* scene 3 to 6 */
      #paper {{ background: {PAPER}; }}
      #lockup {{ position: absolute; left: 0; top: 380px; width: 1920px; display: flex; align-items: center; justify-content: center; gap: 36px; }}
      #lockmark {{ width: 176px; height: 176px; }}
      #lockword {{ font: 800 150px "Outfit"; letter-spacing: -0.04em; color: {INK}; }}
      #win {{ position: absolute; left: 120px; top: 200px; width: 1000px; height: 560px; border-radius: 30px; background: #fff; border: 2px solid #dedad0; box-shadow: 0 50px 90px -40px rgba(20,22,26,0.45); color: {INK}; }}
      #winhead {{ position: absolute; left: 40px; right: 40px; top: 34px; display: flex; align-items: center; gap: 16px; }}
      #winhead b {{ font: 700 34px "Outfit"; letter-spacing: -0.02em; }}
      #winhead small {{ margin-left: auto; font: 500 28px "JetBrains Mono"; letter-spacing: 0.1em; color: #5d616a; text-transform: uppercase; }}
      .row {{ position: absolute; left: 30px; right: 30px; height: 72px; display: flex; align-items: center; gap: 20px; padding: 0 22px; border-radius: 18px; background: {PAPER}; }}
      .row em {{ width: 30px; height: 30px; border-radius: 9px; flex: none; font-size: 0; }}
      .row .txt {{ font: 500 32px "Inter"; white-space: nowrap; }}
      .row .txt span {{ display: inline-block; }}
      .row small {{ margin-left: auto; font: 500 28px "JetBrains Mono"; color: #5d616a; text-transform: uppercase; }}
      #clock {{ position: absolute; left: 1508px; top: 300px; width: 360px; height: 360px; border-radius: 50%; background: #fff; border: 2px solid #dedad0; }}
      #clock b {{ position: absolute; left: 0; right: 0; top: 214px; text-align: center; font: 700 38px "Outfit"; color: {INK}; }}
      #hand {{ position: absolute; left: 174px; top: 50px; width: 12px; height: 132px; border-radius: 6px; background: {O}; transform-origin: 6px 130px; }}
      #clock i {{ position: absolute; left: 164px; top: 164px; width: 32px; height: 32px; border-radius: 50%; background: {INK}; }}
      #jd {{ position: absolute; left: 1240px; top: 200px; width: 560px; height: 310px; border-radius: 26px; background: {INK}; color: #fff; }}
      #jd h3, #cv h3, #next h3 {{ position: absolute; left: 36px; top: 30px; font: 600 28px "JetBrains Mono"; letter-spacing: 0.12em; color: #b9bec8; }}
      .jl {{ position: absolute; left: 30px; right: 30px; padding: 0 16px; height: 46px; line-height: 46px; border-radius: 12px; font: 500 30px/46px "Inter"; color: #e9e6de; }}
      #conns {{ position: absolute; inset: 0; width: 1920px; height: 1080px; }}
      .conn {{ stroke: {O}; stroke-width: 4; fill: none; stroke-linecap: round; stroke-dasharray: 1; }}
      #cv {{ position: absolute; left: 1240px; top: 540px; width: 560px; height: 290px; border-radius: 26px; background: #fff; border: 2px solid #dedad0; color: {INK}; padding: 84px 36px 0; }}
      #cv h3 {{ color: #5d616a; }}
      .cl {{ display: flex; align-items: center; gap: 12px; font: 500 28px "Inter"; margin-bottom: 18px; white-space: nowrap; letter-spacing: -0.01em; }}
      .cl svg {{ width: 30px; height: 30px; flex: none; }}
      .cl path {{ fill: none; stroke: #0f6b66; stroke-width: 3.4; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 30; }}
      #stamp {{ position: absolute; left: 1470px; top: 770px; padding: 12px 22px; border: 5px solid {O}; border-radius: 14px; color: #c2410c; border-color: #c2410c; font: 800 34px "Outfit"; letter-spacing: 0.06em; background: {PAPER}; }}
      #next {{ position: absolute; left: 1240px; top: 200px; width: 560px; height: 560px; border-radius: 26px; background: #fff; border: 2px solid #dedad0; color: {INK}; padding: 96px 36px 0; }}
      #next h3 {{ color: #5d616a; }}
      #next p {{ font: 600 28px "JetBrains Mono"; letter-spacing: 0.1em; color: #5d616a; margin: 6px 0 18px; text-transform: uppercase; }}
      .chips {{ display: flex; flex-wrap: wrap; gap: 14px; margin-bottom: 44px; }}
      .chip {{ font: 700 30px "Outfit"; padding: 12px 24px; border-radius: 99px; }}
      .chip.have {{ background: {INK}; color: #fff; }}
      .chip.next {{ border: 3.5px dashed #c2410c; color: #c2410c; }}

      /* scene 7 */
      #night {{ background:
        radial-gradient(900px 620px at 50% 0%, rgba(255,90,31,0.22), transparent 70%), {INK}; }}
      #endwrap {{ position: absolute; left: 0; top: 250px; width: 1920px; text-align: center; }}
      #end1, #end2 {{ font: 800 148px/1.04 "Outfit"; letter-spacing: -0.045em; white-space: nowrap; }}
      #end2 {{ color: {O}; }}
      .ch {{ display: inline-block; }}
      #endmeta {{ margin-top: 60px; display: flex; flex-direction: column; align-items: center; gap: 18px; }}
      #endmeta .mono {{ font-size: 30px; color: rgba(255,255,255,0.75); }}
      #endmeta b {{ font: 700 54px "Outfit"; letter-spacing: -0.02em; display: flex; align-items: center; gap: 20px; }}
      #endmark {{ width: 62px; height: 62px; display: inline-block; }}

      /* captions */
      .cap {{ inset: auto 0 86px 0; height: 96px; display: flex; justify-content: center; align-items: center; }}
      .cap-in {{ font: 700 60px "Outfit"; letter-spacing: -0.025em; }}
      .cap .w {{ display: inline-block; margin: 0 9px; }}
      .on-dark .w {{ color: #fff; }} .on-light .w {{ color: {INK}; }}
      .on-dark .w.acc {{ color: {O}; }} .on-light .w.acc {{ color: #c2410c; }}
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="{TOTAL}" data-width="1920" data-height="1080">

      <!-- scenes 1 and 2: the problem -->
      <div id="problem" class="clip" data-start="0" data-duration="11.4" data-track-index="0" data-track-kind="graphics">
        <div id="sky" class="fill" style="position:absolute;inset:0"></div>
        <div id="grid"></div>
        <svg id="rays" viewBox="0 0 1920 1080">{lines}</svg>
        {cards}
        <div id="blank"><h3>RÉSUMÉ</h3><div id="caret"></div><div class="ln" style="margin-top:86px"></div><div class="ln"></div><div class="ln" style="width:70%"></div><div class="ln"></div><div class="ln" style="width:55%"></div></div>
        <div id="me">
          <div id="ring"></div>
          <div id="face"><svg viewBox="0 0 276 276"><circle cx="138" cy="112" r="52" fill="#f2c9a0"/><path d="M86 104c0-34 22-54 52-54s52 20 52 54c-14-18-30-26-52-26s-38 8-52 26z" fill="{INK}"/><path d="M40 290c0-62 44-104 98-104s98 42 98 104z" fill="{O}"/></svg></div>
          <div id="q">?</div>
        </div>
      </div>

      <!-- scenes 3 to 6: the product -->
      <div id="product" class="clip" data-start="10.4" data-duration="19.4" data-track-index="1" data-track-kind="graphics">
        <div id="paper" style="position:absolute;inset:0">
          <div id="lockup"><div id="lockmark">{mark(INK, PAPER)}</div><div id="lockword">flexmywork</div></div>
          <div id="win">
            <div id="winhead"><b>Work log</b><small>This week</small></div>
            {rows}
          </div>
          <div id="clock"><div id="hand"></div><i></i><b>one minute</b></div>
          <svg id="conns" viewBox="0 0 1920 1080">{conns}</svg>
          <div id="jd"><h3>JOB DESCRIPTION</h3>{jd}</div>
          <div id="cv"><h3>RÉSUMÉ</h3>{cv}</div>
          <div id="stamp">REAL WORK</div>
          <div id="next"><h3>YOUR SKILLS</h3><p>Proven by your log</p><div class="chips">{have}</div><p>Learn next</p><div class="chips">{nxt}</div></div>
        </div>
      </div>

      <!-- scene 7: the line -->
      <div id="outro" class="clip" data-start="28.8" data-duration="7.2" data-track-index="2" data-track-kind="graphics">
        <div id="night" style="position:absolute;inset:0">
          <div id="endwrap">
            <div id="end1">{split("You did the work.")}</div>
            <div id="end2">{split("Keep the proof.")}</div>
            <div id="endmeta"><span class="mono">First launch · 1 January 2027</span><b><span id="endmark">{mark('#ffffff', INK)}</span>flexmywork.com</b></div>
          </div>
        </div>
      </div>

      {captions}
      {audio}
    </div>
    <script>{JS}</script>
  </body>
</html>
'''
open('index.html', 'w').write(page)
print('wrote index.html', len(page))
