"""GIMBOZ character sheet template.

Usage:  python make_sheet.py <token_id>

Expects panel images in sheet_template/<id>/ :
  turn.png    5-view turnaround      (FRONT, 3/4, SIDE, BACK, 3/4 BACK)
  detail.png  6 closeups             (body, skin macro, palm, hand back, toes, foot top)
  expr.png    8 head expressions
  traits.png  3 trait closeups       (eye, head markings, legs/feet)
Fetches token json + pfp from the public bucket, samples the palette from the pfp,
writes sheet_<id>.html and shoots GIMBOZ_<id>_sheet.png with puppeteer.
Prompts used to generate the panels live in prompts.json (same ones the site shows).
"""
import json, os, subprocess, sys, urllib.request
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
BASE = "https://storage.googleapis.com/gimboz-public/AjhoiwlksdnERUB"
FONT = "file:///C:/Users/honey/Pictures/ApeChurch_BrandKit/NohemiBold.ttf"

def fetch(tid):
    d = os.path.join(HERE, str(tid)); os.makedirs(d, exist_ok=True)
    jp, pp = os.path.join(d, "token.json"), os.path.join(d, "pfp.png")
    if not os.path.exists(jp):
        open(jp, "wb").write(urllib.request.urlopen(f"{BASE}/token/{tid}.json").read())
    if not os.path.exists(pp):
        open(pp, "wb").write(urllib.request.urlopen(f"{BASE}/3d/pfp/{tid}.png").read())
    return json.loads(open(jp, encoding="utf-8-sig").read()), d

def palette(pfp, n=8):
    im = Image.open(pfp).convert("RGB"); a = np.array(im).astype(int); h, w, _ = a.shape
    bg = a[10:60, 10:60].reshape(-1, 3).mean(0).astype(int)
    crop = a[int(h*.30):int(h*.95), int(w*.25):int(w*.75)].reshape(-1, 3)
    # drop backdrop pixels: same hue family as the corner colour
    hue = lambda v: np.arctan2(np.sqrt(3)*(v[...,1]-v[...,2]), 2*v[...,0]-v[...,1]-v[...,2])
    keep = crop[(np.abs(crop-bg).sum(1) > 90) & (np.abs(np.angle(np.exp(1j*(hue(crop)-hue(bg))))) > 0.35)]
    if len(keep) < 500: keep = crop
    q = Image.fromarray(keep.reshape(-1, 1, 3).astype("uint8")).quantize(colors=n, method=Image.Quantize.MEDIANCUT)
    p = q.getpalette()
    cols = ["#%02X%02X%02X" % tuple(p[i*3:i*3+3]) for _, i in sorted(q.getcolors(), reverse=True)]
    return cols, "#%02X%02X%02X" % tuple(bg)

def build(tid):
    j, d = fetch(tid)
    attrs = {a["trait_type"].upper(): str(a["value"]).upper() for a in j.get("attributes", [])}
    cols, bg = palette(os.path.join(d, "pfp.png"))
    name = j.get("name", f"GIMBOZ #{tid}")
    trait_li = "".join(f'<li><b>{k}</b><span>{v}</span></li>' for k, v in attrs.items())
    for k in ("CLOTHES", "HAT", "ACCESSORY", "FOOTWEAR"):
        if k not in attrs: trait_li += f'<li><b>{k}</b><span class="none">NONE</span></li>'
    sw = "".join(f'<div class="sw" style="background:{c}"><i>{c}</i></div>' for c in cols)
    prompts = json.load(open(os.path.join(HERE, "prompts.json"), encoding="utf-8"))
    has = {k: os.path.exists(os.path.join(d, k + "_c.png")) for k in ("turn", "detail", "expr", "traits")}

    html = f"""<!DOCTYPE html><html><head><meta charset="utf-8"><style>
@font-face{{font-family:'Nohemi';src:url('{FONT}');font-weight:700;}}
*{{margin:0;padding:0;box-sizing:border-box;}}
:root{{--g:#8DFF00;--ink:#050705;--panel:#0B0F0A;--edge:#2A3620;--mute:#8A9683;--bone:#E8EDE2;--amber:#D9B45B;}}
body{{width:2560px;background:var(--ink);color:var(--bone);font-family:'IBM Plex Mono','Consolas',monospace;padding:24px;}}
.sheet{{display:grid;grid-template-columns:380px 1fr;gap:14px;align-items:stretch;}}
.rows{{display:flex;flex-direction:column;gap:14px;}}
.box{{border:2px solid var(--g);border-radius:4px;background:var(--panel);position:relative;}}
.box>h2{{position:absolute;top:-1px;left:-1px;background:var(--g);color:#000;font-family:'Nohemi',sans-serif;font-size:19px;letter-spacing:1px;padding:5px 14px;border-radius:2px 0 4px 0;}}
.pad{{padding:42px 16px 16px;}}
.title{{font-family:'Nohemi',sans-serif;font-size:84px;color:var(--g);line-height:.86;letter-spacing:-1px;}}
.sub{{font-size:16px;color:var(--mute);letter-spacing:3px;margin:8px 0 14px;}}
.hr{{height:2px;background:var(--g);opacity:.5;margin:12px 0;}}
.stat{{display:flex;justify-content:space-between;font-size:15px;padding:5px 0;gap:14px;}}
.stat b{{color:var(--mute);font-weight:400;letter-spacing:1px;}}
.stat span{{text-align:right;}} .stat em{{font-style:normal;color:var(--g);}}
.traits li{{list-style:none;font-size:15px;padding:6px 0;border-bottom:1px dashed var(--edge);display:flex;justify-content:space-between;gap:12px;}}
.traits li b{{color:var(--mute);font-weight:400;letter-spacing:1px;}} .traits li span{{color:var(--g);}} .traits li .none{{color:var(--mute);}}
.pfpwrap{{border-radius:3px;overflow:hidden;border:1px solid var(--edge);}} .pfpwrap img{{width:100%;display:block;}}
.imgwrap{{background:#8C8C8C;border-radius:2px;overflow:hidden;}} .imgwrap img{{width:100%;display:block;}}
.caps{{display:flex;margin-top:8px;}} .caps span{{flex:1;text-align:center;font-size:12.5px;letter-spacing:2px;color:var(--mute);}}
.two{{display:grid;grid-template-columns:2fr 1fr;gap:14px;}}
.swatches{{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;}}
.sw{{height:64px;border-radius:3px;border:1px solid var(--edge);position:relative;}}
.sw i{{position:absolute;bottom:4px;left:0;right:0;text-align:center;font-size:10.5px;font-style:normal;color:#fff;text-shadow:0 1px 3px #000;letter-spacing:1px;}}
.rlab{{font-size:11px;letter-spacing:2px;color:var(--g);margin:12px 0 6px;}} .rlab:first-child{{margin-top:0;}}
.code{{background:#0F140C;border:1px solid var(--edge);border-radius:3px;padding:9px 10px;font-size:11.5px;line-height:1.6;color:var(--bone);}} .code .c{{color:var(--g);}}
.notes{{display:grid;grid-template-columns:1fr 1fr;gap:26px;}}
.notes h3{{font-family:'Nohemi',sans-serif;font-size:16px;color:var(--g);letter-spacing:2px;margin-bottom:9px;}}
.notes li{{list-style:none;font-size:14.5px;line-height:1.6;padding-left:15px;position:relative;margin-bottom:5px;}}
.notes li::before{{content:"\\25B8";position:absolute;left:0;color:var(--g);}} .notes .bad{{color:#FF6B5A;}} .notes .good{{color:var(--g);}}
.foot{{margin-top:14px;font-size:12.5px;color:var(--mute);letter-spacing:2px;display:flex;justify-content:space-between;}}
.missing{{background:#141A12;color:var(--amber);text-align:center;padding:40px;font-size:14px;letter-spacing:2px;}}
</style></head><body>
<div class="sheet">
 <div class="rows">
  <div class="box"><div class="pad" style="padding-top:20px">
   <div class="title">GIMBOZ</div><div class="sub">CHARACTER SHEET &middot; #{tid}</div><div class="hr"></div>
   <div class="stat"><b>TOKEN</b><span><em>#{tid}</em> / 4444</span></div>
   <div class="stat"><b>SPECIES</b><span>ANCIENT FROG</span></div>
   <div class="stat"><b>ORDER</b><span>SWAMP / APE CHURCH</span></div>
   <div class="stat"><b>BUILD</b><span>SQUAT, EGG-SHAPED</span></div>
   <div class="stat"><b>HEIGHT</b><span>SHORT / STOCKY</span></div>
   <div class="stat"><b>CHAIN</b><span>APECHAIN</span></div>
  </div></div>
  <div class="box"><h2>TOKEN ART &mdash; REFERENCE OF RECORD</h2><div class="pad"><div class="pfpwrap"><img src="{tid}/pfp.png"></div>
   <div class="caps" style="margin-top:6px"><span>/3d/pfp/{tid}.png</span></div></div></div>
  <div class="box"><h2>TRAITS (FROM METADATA)</h2><div class="pad"><ul class="traits">{trait_li}</ul></div></div>
  <div class="box"><h2>COLOR PALETTE</h2><div class="pad"><div class="swatches">{sw}</div>
   <div class="caps" style="margin-top:8px"><span>SAMPLED FROM TOKEN ART &middot; BG {bg}</span></div></div></div>
  <div class="box" style="flex:1"><h2>GENERATION RECIPE</h2><div class="pad">
   <p class="rlab">REFERENCE (attach, never describe)</p>
   <div class="code">token pfp&nbsp;&nbsp;<span class="c">/3d/pfp/{tid}.png</span></div>
   <p class="rlab">PROMPT TEMPLATE</p>
   <div class="code">"{prompts['template']}"</div>
   <p class="rlab">MODEL USED FOR THIS SHEET</p>
   <div class="code">{prompts['model']}</div>
  </div></div>
 </div>
 <div class="rows">
  <div class="box"><h2>TURNAROUND &mdash; FULL BODY REFERENCE</h2><div class="pad">
   {'<div class="imgwrap"><img src="'+str(tid)+'/turn_c.png"></div>' if has['turn'] else '<div class="missing">TURNAROUND NOT GENERATED</div>'}
   <div class="caps"><span>FRONT</span><span>3/4 VIEW</span><span>SIDE VIEW</span><span>BACK VIEW</span><span>3/4 BACK VIEW</span></div></div></div>
  <div class="box"><h2>DETAIL CLOSEUPS</h2><div class="pad">
   {'<div class="imgwrap"><img src="'+str(tid)+'/detail_c.png"></div>' if has['detail'] else '<div class="missing">DETAILS NOT GENERATED</div>'}
   <div class="caps"><span>BODY &mdash; FRONT</span><span>SKIN CLOSEUP</span><span>HAND &mdash; PALM</span><span>HAND &mdash; BACK</span><span>FEET &mdash; TOE VIEW</span><span>FEET &mdash; TOP VIEW</span></div></div></div>
  <div class="box"><h2>HEAD EXPRESSIONS &mdash; EMOTE CANON</h2><div class="pad">
   {'<div class="imgwrap"><img src="'+str(tid)+'/expr_c.png"></div>' if has['expr'] else '<div class="missing">EXPRESSIONS NOT GENERATED</div>'}
   <div class="caps"><span>DUMBFOUNDED</span><span>SMUG</span><span>JOVIAL</span><span>SAD</span><span>OH</span><span>ANGRY</span><span>TONGUE OUT</span><span>GRIN</span></div></div></div>
  <div class="box" style="flex:1"><h2>TRAIT BREAKDOWN</h2><div class="pad">
   <div class="two">
    <div>{'<div class="imgwrap"><img src="'+str(tid)+'/traits_c.png"></div>' if has['traits'] else '<div class="missing">TRAIT CLOSEUPS NOT GENERATED</div>'}
     <div class="caps"><span>EYES &mdash; {attrs.get('EYES','?')}</span><span>HEAD MARKINGS &mdash; {attrs.get('BODY','?')}</span><span>LEGS &mdash; {attrs.get('BODY','?')}</span></div></div>
    <div class="code" style="font-size:13px;line-height:1.7">
     <span class="c">BODY</span> {attrs.get('BODY','?')}<br>
     <span class="c">EYES</span> {attrs.get('EYES','?')}<br>
     <span class="c">BACKGROUND</span> {attrs.get('BACKGROUND','?')} ({bg})<br><br>
     Every value on this sheet is read from tokenURI({tid}) on the Gimboz contract. If a trait is not listed in the metadata, the character does not have it. Do not add clothes, hats or props that the metadata does not name.
    </div>
   </div></div></div>
 </div>
</div>
<div class="box" style="margin-top:14px"><h2>NOTES FOR PRODUCTION</h2><div class="pad"><div class="notes">
 <div><h3>ANATOMY LOCK</h3><ul>
  <li>Eyes sit <b>high and wide apart on top of the domed head</b>, not on the front of the face.</li>
  <li><b>No snout, no muzzle, no jaw.</b> The mouth is a single wide line spanning most of the face.</li>
  <li>Hands have <b>four blunt digits, no claws</b>. Body is one egg shape with no neck.</li>
  <li>Markings, spot colours and eye colour come from the token art. Keep them where the pfp puts them.</li>
  <li class="bad">Drift symptom: narrow head, forward-set small eyes, long jaw, visible teeth rows. That is a lizard, not a gimbo.</li>
 </ul></div>
 <div><h3>HOW TO PROMPT WITHOUT DRIFT</h3><ul>
  <li class="good">Identity lives in the <b>reference image</b>. Action lives in the prompt.</li>
  <li>Attach the token pfp as the reference on every generation. Once this sheet exists, attach the sheet too.</li>
  <li class="bad">Do not describe the anatomy in words. Long anatomy text overrides the reference and the model invents a new creature.</li>
  <li>Write only the delta: the pose, the expression, the framing.</li>
  <li>Big expressions drift hardest. Use the expression row above as the reference for anything extreme.</li>
 </ul></div>
</div><div class="foot"><span>APE CHURCH &middot; GIMBOZ &middot; {name}</span><span>CHARACTER SHEET TEMPLATE V1 &middot; gimboz-3d.vercel.app/sheet</span></div></div></div>
</body></html>"""
    out = os.path.join(HERE, f"sheet_{tid}.html"); open(out, "w", encoding="utf-8").write(html)
    png = os.path.join(HERE, f"GIMBOZ_{tid}_sheet.png")
    js = f"""const puppeteer=require('C:/Users/honey/AppData/Roaming/npm/node_modules/puppeteer');(async()=>{{const b=await puppeteer.launch({{headless:'new'}});const p=await b.newPage();
await p.setViewport({{width:2608,height:1600,deviceScaleFactor:1}});
await p.goto('file:///{out.replace(os.sep,'/')}',{{waitUntil:'networkidle0'}});await new Promise(r=>setTimeout(r,800));
await p.screenshot({{path:'{png.replace(os.sep,'/')}',fullPage:true}});await b.close();console.log('shot {png}');}})();"""
    sp = os.path.join(os.path.dirname(HERE), "_shoot_template.js"); open(sp, "w").write(js)
    subprocess.run(["node", sp], check=True, cwd="C:/Users/honey/Pictures/Gimboz_CharacterSheet")
    print("html", out); print("png", png)

if __name__ == "__main__":
    build(int(sys.argv[1]))
