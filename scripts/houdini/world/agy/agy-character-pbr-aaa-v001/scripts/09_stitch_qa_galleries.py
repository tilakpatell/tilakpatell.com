import shutil
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(r"C:\Users\tilak\tatooine-master\work\agy-character-pbr-aaa-v001")
QA_PANELS = ROOT / "cycles_qa_panels"
STAGE = Path(r"C:\Users\tilak\.gemini\antigravity\brain\c83c8ab3-e165-4320-aef6-f4233a303113")

def load_font(sz: int, bold: bool = False):
    for p in ([r"C:\Windows\Fonts\segoeuib.ttf", r"C:\Windows\Fonts\arialbd.ttf"] if bold else [r"C:\Windows\Fonts\segoeui.ttf", r"C:\Windows\Fonts\arial.ttf"]):
        if Path(p).exists():
            return ImageFont.truetype(p, sz)
    return ImageFont.load_default()

def stitch_2400x1800(title: str, subtitle: str, specs: list[dict], out_name: str):
    W, H = 2400, 1800
    cols, rows = 4, 3
    pad, gap = 20, 12
    header_h = 84
    cap_h = 48
    pw = (W - pad * 2 - gap * (cols - 1)) // cols  # 581 -> exact fit 2400!
    ph = (H - header_h - pad * 2 - gap * (rows - 1) - rows * cap_h) // rows  # 500!

    canvas = Image.new("RGB", (W, H), (20, 16, 12))
    dr = ImageDraw.Draw(canvas)
    f_t = load_font(28, True)
    f_s = load_font(15, False)
    f_n = load_font(18, True)
    f_b = load_font(13, False)

    dr.rectangle([0, 0, W, 5], fill=(214, 152, 74))
    dr.text((pad, 15), title, fill=(246, 234, 210), font=f_t)
    dr.text((pad, 50), subtitle, fill=(196, 168, 130), font=f_s)
    dr.line([(pad, header_h - 5), (W - pad, header_h - 5)], fill=(78, 60, 40), width=2)

    for i, s in enumerate(specs):
        r, c = i // cols, i % cols
        x = pad + c * (pw + gap)
        y = header_h + pad + r * (ph + cap_h + gap)
        p = QA_PANELS / f"{s['id']}.png"
        if p.exists():
            im = Image.open(p).convert("RGB")
            # Center-crop/resize cleanly without distortion
            src_ratio = im.width / im.height
            dst_ratio = pw / ph
            if src_ratio > dst_ratio:
                nw = int(im.height * dst_ratio)
                x0 = (im.width - nw) // 2
                im = im.crop((x0, 0, x0 + nw, im.height))
            else:
                nh = int(im.width / dst_ratio)
                y0 = (im.height - nh) // 2
                im = im.crop((0, y0, im.width, y0 + nh))
            im = im.resize((pw, ph), Image.Resampling.LANCZOS)
            canvas.paste(im, (x, y))
        else:
            dr.rectangle([x, y, x + pw, y + ph], fill=(42, 28, 22))
            dr.text((x + 20, y + ph // 2), f"MISSING {s['id']}", fill=(255, 110, 80), font=f_n)
        dr.rectangle([x, y + ph, x + pw, y + ph + cap_h], fill=(32, 25, 19))
        dr.rectangle([x, y, x + pw - 1, y + ph + cap_h - 1], outline=(86, 66, 44), width=1)
        dr.rectangle([x, y + ph, x + 5, y + ph + cap_h], fill=(214, 152, 74))
        dr.text((x + 13, y + ph + 5), s["title"], fill=(246, 236, 214), font=f_n)
        dr.text((x + 13, y + ph + 26), s["badge"], fill=(198, 166, 122), font=f_b)

    out_l = ROOT / out_name
    canvas.save(out_l, optimize=True)
    STAGE.mkdir(parents=True, exist_ok=True)
    out_s = STAGE / out_name
    shutil.copy2(out_l, out_s)
    print(f"STITCHED {out_l} ({canvas.size[0]}x{canvas.size[1]}) -> {out_s}")

GAL48 = [
    {"id": "g48_01_anakin", "title": "Anakin Skywalker", "badge": "Fixed Eyes + Open Pose + Pore SSS"},
    {"id": "g48_02_lando", "title": "Lando Skiff Guard", "badge": "Real BF2017 Lando Head + Dark SSS"},
    {"id": "g48_03_chewie", "title": "Chewbacca Face & Fur", "badge": "Closed Muzzle + 4K Undercoat + Soft Fur"},
    {"id": "g48_04_rodian", "title": "Rodian / Greedo", "badge": "Un-Mashed Snout + Tucked Collar + SSS"},
    {"id": "g48_05_luke", "title": "Luke Farmboy", "badge": "Natural Steel-Blue Eyes + Forehead Hair"},
    {"id": "g48_06_han", "title": "Han Solo", "badge": "Symmetric Eyes + Hair Cards + SSS"},
    {"id": "g48_07_obiwan", "title": "Obi-Wan Kenobi", "badge": "Feathered Beard Cutout + Wet Eyes"},
    {"id": "g48_08_twilek", "title": "Twi'lek", "badge": "Teal-Blue SSS Lekku + Collar Seating"},
    {"id": "g48_09_quarren", "title": "Quarren / Squid Head", "badge": "Un-Mashed Tentacles + Collar Seating"},
    {"id": "g48_10_aqualish", "title": "Aqualish / Ponda Baba", "badge": "Un-Mashed Tusks/Eyes + Collar Seating"},
    {"id": "g48_11_towns_ac", "title": "Townsfolk A & C (NeDO)", "badge": "Fixed Hair Normal (No Face Streaks!)"},
    {"id": "g48_12_sullustan", "title": "Sullustan / Nien Nunb", "badge": "Un-Mashed Jowls + Wet Dark Eyes"},
]

GAL49 = [
    {"id": "g49_01_bith_hands", "title": "Bith Musician Hands", "badge": "Bith Hands (Fizzz Prop Lowered in Src)"},
    {"id": "g49_02_anakin_hands", "title": "Anakin Hands & Glove", "badge": "Natural Finger Length + Leather Grain"},
    {"id": "g49_03_luke_hands", "title": "Luke Hands & Wrists", "badge": "SSS Skin + Natural Phalanges"},
    {"id": "g49_04_obiwan_hands", "title": "Obi-Wan Hands & Sleeves", "badge": "SSS Skin + Wool Cuff Transition"},
    {"id": "g49_05_han_hands", "title": "Han Solo Hands", "badge": "Symmetric Grips + Clean Wrists"},
    {"id": "g49_06_lando_hands", "title": "Lando Skiff Hands", "badge": "Clean Wrists + Guard Gauntlet"},
    {"id": "g49_07_chewie_hands", "title": "Chewbacca Furry Hands", "badge": "Wookiee Palms + 4K Fur Cuff"},
    {"id": "g49_08_rodian_hands", "title": "Rodian Hands", "badge": "Clean Articulation + Collar Check"},
    {"id": "g49_09_town_a_hands", "title": "Townsfolk A Hands", "badge": "Clean Finger Proportions + SSS"},
    {"id": "g49_10_town_b_hands", "title": "Townsfolk B Hands", "badge": "Clean Wrist Fit + SSS"},
    {"id": "g49_11_town_c_hands", "title": "Townsfolk C Gloves", "badge": "Worn Leather Gloves + Crisp Fingers"},
    {"id": "g49_12_bossk_hands", "title": "Bossk Clawed Hands", "badge": "Trandoshan Scales + Claws"},
]

if __name__ == "__main__":
    stitch_2400x1800(
        "TATOOINE AAA FACE MACRO QA — REPAIRED HEADS, EYES, FUR & COLLARS (CYCLES AgX 64 spp)",
        "Grafted BF2017 Lando Head | Soft Multi-Tone Chewbacca Fur (64 Transparent Bounces) | Fixed Anakin Eyes | Un-Mashed Aliens | Clean Townsfolk Hair Normal",
        GAL48,
        "gal_48_fixed_faces_macro_cycles.png",
    )
    stitch_2400x1800(
        "TATOOINE AAA HANDS & WRISTS MACRO QA — FINGER ARTICULATION & GRIPS (CYCLES AgX 64 spp)",
        "Close-Up Verification Across Bith Musician, Heroes, Townsfolk A/B/C, Chewbacca, Rodian, Lando Skiff & Bossk",
        GAL49,
        "gal_49_fixed_hands_macro_cycles.png",
    )
