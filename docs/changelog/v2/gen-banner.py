#!/usr/bin/env python3
"""Builds banner.html (the « LunaVerse ENT V2 » changelog banner) with inline Papicons.

Render to PNG with:
  python3 docs/changelog/v2/gen-banner.py && \
  ~/.cache/ms-playwright/chromium-*/chrome-linux/chrome --headless --hide-scrollbars \
    --window-size=2000,1390 --screenshot=docs/changelog/v2/banner.png docs/changelog/v2/banner.html
"""
import json
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
SRC = HERE.parents[2] / "src/components/icons/Papicon.tsx"

ICONS = {
    m.group(1): (m.group(2), json.loads(m.group(3)))
    for m in re.finditer(r'"([a-z-]+)": \{ viewBox: "([^"]+)", inner: ("(?:[^"\\]|\\.)*")', SRC.read_text())
}


def ico(name: str, size: int = 24, color: str = "currentColor") -> str:
    vb, inner = ICONS[name]
    return f'<svg width="{size}" height="{size}" viewBox="{vb}" fill="{color}" style="color:{color};flex-shrink:0">{inner}</svg>'


def phone(screen: str) -> str:
    return f"""
    <div class="phone"><div class="screen">
      <div class="status"><span>09:41</span><i class="island"></i><span class="bars"><i class="sig"></i><i class="bat"></i></span></div>
      {screen}
    </div></div>"""


def tile(icon, color, title, sub):
    return f"""<div class="tile"><span class="ti" style="background:{color}22;color:{color}">{ico(icon, 26, color)}</span>
      <div><b>{title}</b><small>{sub}</small></div></div>"""


def row(icon, color, title, sub, right="", rcolor="#e8e8ee"):
    return f"""<div class="row"><span class="ti" style="background:{color}22">{ico(icon, 24, color)}</span>
      <div class="grow"><b>{title}</b><small>{sub}</small></div><span class="amt" style="color:{rcolor}">{right}</span></div>"""


def badge(text, tone):
    c = {"pos": "#7ee0a8", "neg": "#ff8a8a", "warn": "#FEE75C", "acc": "#8f9bff", "neu": "#c9cad3"}[tone]
    return f'<span class="badge" style="color:{c};background:{c}1f">{text}</span>'


home = phone(f"""
  <div class="hello"><img src="logo-256.png" class="ava"><b>Bonjour, Lucas 👋</b>
    <span class="round">{ico('palette', 22, '#e8e8ee')}</span><span class="round">{ico('gears', 22, '#e8e8ee')}</span></div>
  <div class="money"><small>Solde</small><b>12 480,00 €</b><span>{ico('arrow-right-up', 18, '#7ee0a8')} +350 € cette semaine</span></div>
  <div class="grid2">
    {tile('calendar', '#8f9bff', 'Cours', '3 samedi')}
    {tile('tasks', '#ff9be0', 'Devoirs', '4 à rendre')}
    {tile('cutlery', '#7ee0a8', 'Cantine', 'Menu du jour')}
    {tile('text-bubble', '#ffc46b', 'Messages', '15 non lus')}
  </div>""")

bank = phone(f"""
  <div class="h">Banque</div>
  <div class="money"><small>Compte courant</small><b>12 480,00 €</b><span>{ico('piggy-bank', 18, '#c9cad3')} Épargne · 3 200 €</span></div>
  <div class="list">
    {row('star', '#7ee0a8', 'Salaire Professeur', "Aujourd'hui", '+350,00 €', '#7ee0a8')}
    {row('card', '#ff9be0', 'Boutique', 'Hier', '−45,00 €')}
    {row('home', '#8f9bff', 'Loyer Maison', '5 déc.', '−120,00 €')}
    {row('pillar', '#ffc46b', 'Impôts', '1er déc.', '−80,00 €')}
  </div>""")

social = phone(f"""
  <div class="h">Réseau</div>
  <div class="post">
    <div class="ph"><img src="logo-256.png" class="ava sm"><div><b>Direction</b><small>il y a 5 min</small></div>{badge('Annonce', 'acc')}</div>
    <p>Soirée de fin de trimestre <b>samedi 19 h</b> dans la cour. Tenue correcte exigée ✨</p>
    <div class="acts"><span>{ico('heart', 20, '#ff8a8a')} 42</span><span>{ico('text-bubble', 20, '#c9cad3')} 12</span><span>{ico('bookmark', 20, '#c9cad3')}</span></div>
  </div>
  <div class="post">
    <div class="ph"><span class="ava sm letter">M</span><div><b>Maya Laurent</b><small>il y a 1 h</small></div></div>
    <p>Qui a un résumé du cours de SES ? 🙏</p>
  </div>""")

admin = phone(f"""
  <div class="h">Inscriptions</div>
  <div class="tabs"><span class="on">En attente · 3</span><span>Acceptées</span><span>Refusées</span></div>
  <div class="card">
    <div class="ph"><div class="grow"><b>Lina MOREAU</b><small class="mono">4821 0938 7712</small></div>{badge('En attente', 'warn')}</div>
    <div class="kv"><div><small>Naissance</small><b>12/03/2009</b></div><div><small>Spécialités</small><b>SES, Maths</b></div></div>
    <div class="btns"><span class="ghost">Refuser</span><span class="primary">{ico('check', 18, '#fff')} Accepter</span></div>
  </div>
  <div class="card slim"><div class="ph"><div class="grow"><b>Noah PETIT</b><small>Reçue hier</small></div>{badge('Acceptée', 'pos')}</div></div>""")

edt = phone(f"""
  <div class="h">Samedi 13 déc.</div>
  <div class="list">
    {row('graduation-hat', '#8f9bff', 'Mathématiques', 'Salle 204 · M. Dubois', '12:00')}
    {row('newspaper', '#ff9be0', 'Histoire-Géo', 'Salle 108', '14:00')}
    {row('cutlery', '#7ee0a8', 'Cantine', 'Poulet rôti · tarte', '16:00')}
    {row('walk', '#ffc46b', 'EPS', 'Gymnase', '17:30')}
  </div>
  <div class="card slim"><div class="ph">{ico('alert-triangle', 22, '#FEE75C')}<div class="grow"><b>Cours remplacé</b><small>Anglais → Mme Leroy</small></div></div></div>""")

PANELS = [
    ("#0a1590", "#8f9bff", "Nouvelle interface", "sombre, fluide et animée",
     "Une toute nouvelle coque : barre latérale, onglets en bas sur téléphone, cartes et transitions repensées.", home),
    ("#3b0a6e", "#e3a8ff", "Toutes les pages", "redessinées une par une",
     "Emploi du temps, devoirs, cantine, absences, boutique, maison, casino… tout parle le même langage.", edt),
    ("#5c0a3a", "#ff9be0", "Banque", "plus claire et plus lisible",
     "Solde en grand, opérations triées, montants signés en couleur.", bank),
    ("#00445a", "#7ee8ff", "Réseau et Messagerie", "plus larges",
     "Le fil prend toute la largeur, la rédaction reste à portée de main.", social),
    ("#5a1010", "#ff8a8a", "Administration", "entièrement repensée",
     "Les 20 pages du staff : inscriptions, entretiens, finances, annonces… plus rapides à traiter.", admin),
]

panels_html = "".join(f"""
<section style="background:{bg}">
  <h2>{w} <em style="color:{hl}">{h}</em></h2>
  <p>{p}</p>
  {ph}
</section>""" for bg, hl, w, h, p, ph in PANELS)

HTML = f"""<!doctype html><html lang="fr"><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=SN+Pro:wght@400;500;600;700;800;900&display=block" rel="stylesheet">
<style>
*{{box-sizing:border-box;margin:0;padding:0}}
body{{width:2000px;height:1390px;font-family:'SN Pro',system-ui,sans-serif;color:#fff;display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(2,1fr);overflow:hidden;background:#000}}
section{{position:relative;overflow:hidden;padding:44px 46px 0}}
h2{{font-size:42px;line-height:1.08;font-weight:800;letter-spacing:-.02em}}
h2 em{{font-style:normal;font-weight:700}}
section>p{{margin-top:14px;font-size:23px;line-height:1.3;font-weight:500;opacity:.92;max-width:560px}}
.hero{{background:linear-gradient(150deg,#000044 0%,#0a1590 60%,#3346ff 130%);display:flex;flex-direction:column;align-items:center;text-align:center;padding-top:52px}}
.brand{{display:flex;align-items:center;gap:16px;font-size:42px;font-weight:800;letter-spacing:-.02em}}
.brand img{{width:60px;height:60px;border-radius:16px;box-shadow:0 0 0 2px #ffffff22}}
.hero h1{{margin-top:26px;font-size:76px;line-height:.98;font-weight:900;letter-spacing:-.035em}}
.hero h1 span{{display:block;font-weight:500;font-size:68px}}
.v2{{position:relative;margin-top:2px;font-size:300px;line-height:.9;font-weight:900;letter-spacing:-.06em;background:linear-gradient(180deg,#fff 10%,#9aa6ff 100%);-webkit-background-clip:text;color:transparent}}
.mirror{{font-size:300px;line-height:.9;font-weight:900;letter-spacing:-.06em;transform:scaleY(-1);margin-top:-8px;background:linear-gradient(0deg,#9aa6ff66 0%,transparent 40%);-webkit-background-clip:text;color:transparent;-webkit-mask:repeating-linear-gradient(0deg,#000 0 26px,transparent 26px 40px);height:120px;overflow:hidden}}
.phone{{position:absolute;left:50%;transform:translateX(-50%);top:262px;width:540px;height:720px;border-radius:84px;background:linear-gradient(145deg,#9a9aa6,#3c3c46);padding:12px;box-shadow:0 30px 80px #0008}}
.screen{{height:100%;border-radius:72px;background:#0b0b10;padding:22px 30px;overflow:hidden}}
.status{{display:flex;align-items:center;justify-content:space-between;font-weight:600;font-size:21px;padding:4px 16px 18px;color:#e8e8ee}}
.island{{width:150px;height:44px;border-radius:30px;background:#000;display:block}}
.bars{{display:flex;align-items:center;gap:8px}}
.sig{{width:26px;height:14px;background:linear-gradient(90deg,#e8e8ee 0 22%,transparent 22% 26%,#e8e8ee 26% 48%,transparent 48% 52%,#e8e8ee 52% 74%,transparent 74% 78%,#e8e8ee 78%);clip-path:polygon(0 100%,100% 0,100% 100%);display:block}}
.bat{{width:30px;height:15px;border-radius:5px;background:#e8e8ee;display:block}}
.hello{{display:flex;align-items:center;gap:12px;font-size:22px;margin-bottom:16px}}
.hello b{{flex:1}}
.ava{{width:44px;height:44px;border-radius:50%;object-fit:cover}}
.ava.sm{{width:38px;height:38px}}
.letter{{display:flex;align-items:center;justify-content:center;background:#1f1f29;color:#c9cad3;font-weight:700}}
.round{{width:46px;height:46px;border-radius:50%;background:#1c1c25;display:flex;align-items:center;justify-content:center}}
.money{{border-radius:24px;padding:20px 22px;background:linear-gradient(135deg,#000044 0%,#0a1590 55%,#3346ff 100%);margin-bottom:14px}}
.money small{{display:block;font-size:16px;opacity:.7}}
.money b{{display:block;font-size:40px;font-weight:800;letter-spacing:-.02em;margin:2px 0 6px}}
.money span{{display:flex;align-items:center;gap:6px;font-size:16px;color:#c9cad3}}
.grid2{{display:grid;grid-template-columns:1fr 1fr;gap:10px}}
.tile{{display:flex;align-items:center;gap:12px;background:#1c1c25;border-radius:20px;padding:14px}}
.ti{{width:46px;height:46px;border-radius:14px;display:flex;align-items:center;justify-content:center;flex-shrink:0}}
.tile b,.row b,.ph b{{display:block;font-size:18px;font-weight:700;color:#e8e8ee}}
.tile small,.row small,.ph small{{display:block;font-size:15px;color:#8b8c99;margin-top:1px}}
.h{{font-size:34px;font-weight:800;letter-spacing:-.02em;margin:0 4px 14px}}
.list{{background:#1c1c25;border-radius:22px;padding:6px}}
.row{{display:flex;align-items:center;gap:12px;padding:10px}}
.grow{{flex:1;min-width:0}}
.amt{{font-size:18px;font-weight:700;font-variant-numeric:tabular-nums}}
.post,.card{{background:#1c1c25;border-radius:22px;padding:18px;margin-bottom:10px}}
.card.slim{{padding:14px 18px;margin-top:10px}}
.ph{{display:flex;align-items:center;gap:12px}}
.post p{{font-size:19px;line-height:1.4;color:#c9cad3;margin:12px 0}}
.post p b{{color:#fff}}
.acts{{display:flex;gap:22px;font-size:17px;color:#c9cad3}}
.acts span{{display:flex;align-items:center;gap:6px}}
.badge{{font-size:14px;font-weight:700;padding:4px 10px;border-radius:9px;white-space:nowrap}}
.tabs{{display:flex;gap:6px;margin-bottom:12px}}
.tabs span{{font-size:16px;font-weight:600;padding:9px 14px;border-radius:12px;background:#1c1c25;color:#8b8c99}}
.tabs .on{{background:#3346ff;color:#fff}}
.mono{{font-family:ui-monospace,monospace}}
.kv{{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:14px 0}}
.kv small{{display:block;font-size:14px;color:#8b8c99}}
.kv b{{font-size:17px}}
.btns{{display:flex;gap:10px;border-top:1px solid #26262f;padding-top:14px}}
.btns span{{flex:1;display:flex;align-items:center;justify-content:center;gap:6px;height:48px;border-radius:14px;font-weight:700;font-size:17px}}
.ghost{{background:#24242e;color:#e8e8ee}}
.primary{{background:#3346ff}}
</style></head><body>
<section class="hero">
  <div class="brand"><img src="logo-256.png" alt="">LunaVerse ENT</div>
  <h1>Quoi de neuf<span>dans la</span></h1>
  <div class="v2">V2</div>
  <div class="mirror" aria-hidden="true">V2</div>
</section>
{panels_html}
</body></html>"""

(HERE / "banner.html").write_text(HTML)
print("wrote", HERE / "banner.html", "with", len(ICONS), "icons available")
