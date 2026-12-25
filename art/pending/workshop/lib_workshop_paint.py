"""Surfaces of Yui's workshop: extra kinds for the paint shader of lib_hard.py / lib_game.py (see those for kinds 0..37)."""
import lib_hard as LH
from lib_game import game_paint, patch

NAMES = '''PLANK BEAM POSTW BENCH WOOD FLOORW CREAMP SAGE OCHRE OCHREB RUSTP CORR CHECK TIN ENAMEL STOVE JARG SOIL
MUSTARD NAVY RUSTC OAT CURTAIN SKYC SKYP PALEC TAPE PAPER CARD INK CRAY_O CRAY_B CRAY_Y CRAY_G CRAY_K
SKIN HAIR GLOVE OLDCOAT BOOT NAVYB LEAF POTATO CUT BURNT GROUND CONE HEAP HOUSE RAG
BAT1 BAT2 BAT3 BAT4 BAT5 BAT6 ASH TROUSER GLOVEH'''.split()
KIND = {n: 40 + i for i, n in enumerate(NAMES)}
globals().update(KIND)
__all__ = NAMES + ['paint_shader', 'KIND']

FLAT = {  # colour, roughness, extra code
    'TAPE': ('0.58, 0.50, 0.35', 0.8, 'ht += 0.0006 * (sin(lu * 800) + sin(lv * 800));'),
    'PAPER': ('0.62, 0.52, 0.36', 0.93, 'base *= 1 + 0.18 * pn(pr * 30); ht += 0.002 * fabs(pn(p * 24)); { float e = min(min(lu, w - lu), min(lv, h - lv)); base *= 0.80 + 0.20 * ss(0.0, 0.03, e + 0.02 * pn(pr * 25)); }'),
    'CARD': ('0.56, 0.44, 0.27', 0.9, 'base *= 1 + 0.15 * pn(pr * 40);'),
    'INK': ('0.030, 0.025, 0.027', 0.9, ''),
    'CRAY_O': ('0.60, 0.155, 0.018', 0.9, 'WAX'), 'CRAY_B': ('0.10, 0.22, 0.36', 0.9, 'WAX'), 'CRAY_Y': ('0.66, 0.40, 0.06', 0.9, 'WAX'),
    'CRAY_G': ('0.42, 0.40, 0.36', 0.9, 'WAX'), 'CRAY_K': ('0.055, 0.060, 0.095', 0.9, 'WAX'),
    'SOIL': ('0.045, 0.028, 0.017', 0.95, 'ht += 0.006 * pn(p * 90);'),
    'JARG': ('0.20, 0.215, 0.20', 0.12, ''),
    'LEAF': ('0.105, 0.215, 0.040', 0.55, 'base *= 0.75 + 0.6 * rnd; { float vn = fabs(sin(lu * 260 + lv * 90)); base *= 0.88 + 0.12 * vn; }'),
    'POTATO': ('0.33, 0.195, 0.085', 0.85, 'base *= 1 + 0.5 * pn(p * 70); base = mix(base, color(0.10, 0.055, 0.025), ss(0.45, 0.6, pn(p * 130)));'),
    'CUT': ('0.74, 0.60, 0.30', 0.5, 'base *= 1 + 0.10 * pn(p * 160);'),
    'BURNT': ('0.011, 0.010, 0.010', 0.95, 'base *= 1 + 0.5 * pn(p * 45); ht += 0.0010 * pn(p * 120);'),
    'ASH': ('0.085, 0.080, 0.077', 0.96, 'base = mix(base, color(0.020, 0.018, 0.018), 0.60 * ss(-0.10, 0.35, pn(p * 130) + 0.5 * pn(p * 300))); ht += 0.0010 * pn(p * 110);'),
    'BOOT': ('0.075, 0.048, 0.030', 0.7, ''),
    'GROUND': ('0.095, 0.080, 0.062', 0.95, 'base *= 1 + 0.6 * pn(p * 0.35) + 0.3 * pn(p * 1.6);'),
    'CONE': ('0.42, 0.40, 0.37', 0.7, 'base = mix(base, color(0.45, 0.15, 0.03), ss(0.0, 0.02, sin(p[2] * 1.7 + 0.6) - 0.72)); base *= 1 + 0.5 * pn(p * vector(0.9, 0.9, 0.3));'),
    'HEAP': ('0.13, 0.105, 0.082', 0.85, 'base = mix(base, color(0.24, 0.095, 0.035), ss(-0.05, 0.2, pn(p * 1.1))); base = mix(base, color(0.24, 0.23, 0.21), 0.6 * ss(0.25, 0.3, pn(p * 2.3 + 7))); ht += 0.05 * pn(p * 4);'),
    'HOUSE': ('0.22, 0.175, 0.13', 0.9, ''),
}
CLOTHS = {'MUSTARD': '0.45, 0.235, 0.050', 'NAVY': '0.050, 0.070, 0.135', 'RUSTC': '0.34, 0.095, 0.035', 'OAT': '0.44, 0.36, 0.235', 'CURTAIN': '0.150, 0.190, 0.172', 'TROUSER': '0.100, 0.085, 0.070',
          'SKYC': '0.235, 0.520, 0.735', 'SKYP': '0.40, 0.62, 0.72', 'PALEC': '0.60, 0.53, 0.40', 'GLOVE': '0.105, 0.056, 0.030', 'GLOVEH': '0.215, 0.130, 0.070', 'OLDCOAT': '0.105, 0.078, 0.047', 'RAG': '0.40, 0.33, 0.26', 'NAVYB': '0.115, 0.145, 0.215'}
PAINTS = {'CREAMP': ('0.58, 0.505, 0.37', '0.20, 0.185, 0.165'), 'SAGE': ('0.175, 0.215, 0.140', '0.22, 0.20, 0.18'), 'OCHRE': ('0.45, 0.225, 0.045', '0.22, 0.20, 0.18'),
          'RUSTP': ('0.33, 0.085, 0.030', '0.20, 0.18, 0.16'), 'ENAMEL': ('0.62, 0.58, 0.48', '0.03, 0.03, 0.035'), 'STOVE': ('0.060, 0.052, 0.047', '0.20, 0.10, 0.05'),
          'BAT1': ('0.46, 0.070, 0.030', '0.3, 0.28, 0.25'), 'BAT2': ('0.060, 0.170, 0.110', '0.3, 0.28, 0.25'), 'BAT3': ('0.60, 0.375, 0.055', '0.3, 0.28, 0.25'),
          'BAT4': ('0.050, 0.110, 0.230', '0.3, 0.28, 0.25'), 'BAT5': ('0.62, 0.56, 0.44', '0.1, 0.1, 0.1'), 'BAT6': ('0.060, 0.055, 0.055', '0.35, 0.30, 0.22')}
WOODS = {'PLANK': ('0.180, 0.108, 0.060', '0.235, 0.180, 0.125', 1), 'BEAM': ('0.120, 0.070, 0.038', '0.175, 0.125, 0.082', 0), 'POSTW': ('0.42, 0.285, 0.160', '0.36, 0.265, 0.170', 0),
         'BENCH': ('0.250, 0.140, 0.066', '0.205, 0.125, 0.070', 0), 'WOOD': ('0.270, 0.135, 0.055', '0.30, 0.165, 0.075', 0), 'FLOORW': ('0.150, 0.092, 0.054', '0.200, 0.135, 0.085', 0), 'OCHREB': ('0.255, 0.170, 0.095', '0.265, 0.180, 0.105', 0)}


def table(places):
    s = ''
    for n, (c, r, code) in FLAT.items():
        code = code.replace('WAX', 'base = mix(base, color(0.60, 0.50, 0.35), 0.75 * ss(0.0, 0.18, pn(p * 260) + 0.4 * pn(p * 60) - 0.05));')
        s += f'  else if (kind == {KIND[n]}) {{ base = color({c}); rough = {r}; wear = {0.3 if n in ("BOOT", "JARG") else 0}; {code} }}\n'
    for n, c in CLOTHS.items():
        s += f'''  else if (kind == {KIND[n]}) {{ base = color({c}); rough = 0.92; wear = 0.1; base *= 1 + 0.10 * pn(point(lu * 160, lv * 9, rnd)) + 0.10 * pn(point(lu * 9, lv * 160, rnd));
    if (w > 90) ht += 0.010 * pn(p * vector(13, 13, 5)) + 0.004 * pn(p * 34);   // folds of clothes
    if (w < 5) {{ float e = min(min(lu, w - lu), min(lv, h - lv)), al = (min(lu, w - lu) < min(lv, h - lv)) ? lv : lu;
      float st = (1 - ss(0.0016, 0.0028, fabs(e - 0.012))) * ss(0.35, 0.45, fabs(al / 0.022 - floor(al / 0.022) - 0.5) * 2); base = mix(base, color(0.62, 0.55, 0.42), st); ht += 0.002 * st; }} }}\n'''
    for n, (c, u) in PAINTS.items():
        s += f'  else if (kind == {KIND[n]}) {{ base = color({c}); rough = {0.30 if n == "ENAMEL" else 0.52}; paint = 1; under = color({u}); }}\n'
    for n, (a, b, remnants) in WOODS.items():
        s += f'''  else if (kind == {KIND[n]}) {{ float ga = w > h ? lv : lu, gl = w > h ? lu : lv, gw = w > h ? h : w, gh = w > h ? w : h;
    float wv = pn(point(ga * 9, gl * 1.3, rnd * 19)), gr = pn(point(ga * 55 + 2.4 * wv, gl * 1.7, rnd * 30)), fi = pn(point(ga * 190 + 3 * wv, gl * 4, rnd * 41));
    base = mix(color({a}), color({b}), clamp(cn(rnd * 77.3) + 0.35 * pn(point(gl * 1.1, ga * 3, rnd * 7)), 0, 1)) * (0.80 + 0.40 * cn(rnd * 53.7)) * (1 + 0.42 * gr + 0.22 * fi); rough = 0.78; wear = 0.5; ht += 0.0011 * gr + 0.0006 * fi;
    if (gh > 2.3 && gh < 2.9 && gw < 0.32 && kind == 40) base *= 1 - 0.34 * exp(-gl / 0.20) - 0.38 * exp(-(gh - gl) / 0.22);   // wall boards: floor and roof shade their ends
    float ck = ss(0.50, 0.58, pn(point(ga * 34 + wv, gl * 0.8, rnd * 50))); base *= 1 - 0.65 * ck; ht -= 0.0025 * ck;
    if ({remnants} && cn(rnd * 31.1 + 5) > 0.55) {{ float pf = fbm(point(ga * 15 + rnd * 30, gl * 1.5, rnd * 17), 6) + 0.16 * gr + 0.14 * fi - 0.03; float on = ss(0.02, 0.05, pf); base = mix(base, (cn(rnd * 12.7) > 0.5 ? color(0.46, 0.41, 0.30) : color(0.17, 0.205, 0.135)) * (0.85 + 0.3 * gr), on * 0.85); ht += 0.0008 * on; }}
    if (gh > 0.8 && gh < 9 && gw < 0.32) {{ float nx = min(fabs(ga - gw * 0.22), fabs(ga - gw * 0.78)), ny = min(fabs(gl - 0.07), fabs(gh - 0.07 - gl)); float nd = hypot(nx, ny); base = mix(base, color(0.045, 0.030, 0.022), 1 - ss(0.0035, 0.005, nd));
      float str = (1 - ss(0.002, 0.007, nx)) * (gl < 0.07 ? 1 - ss(0.0, 0.07, 0.07 - gl) : (gl > gh - 0.16 && gl < gh - 0.07) ? 1 - ss(0.0, 0.09, gh - 0.07 - gl) : 0); base *= 1 - 0.5 * str; }} }}\n'''
    s += f'''  else if (kind == {KIND['CORR']}) {{ base = color(0.33, 0.315, 0.29) * (1 + 0.10 * pn(p * 9)); metal = 0.55; rough = 0.50; wear = 0.4; ht += 0.0085 * sin(lu * 6.28318 / 0.076);
    float ru = fbm(point(pr[0] * 0.75, pr[1] * 0.75, pr[2] * 0.45) + 3, 4) + 0.28 * (1 - ss(0.0, 0.22, min(lv, h - lv))) + 0.05 * sin(lu * 6.28318 / 0.076); float on = ss(-0.02, 0.30, ru);
    base = mix(base, mix(color(0.255, 0.140, 0.075), color(0.165, 0.092, 0.055), ss(-0.2, 0.3, pn(p * 7))), 0.80 * on); metal *= 1 - on; rough = mix(rough, 0.9, on); }}
  else if (kind == {KIND['CHECK']}) {{ base = color(0.175, 0.165, 0.15); metal = 0.6; rough = 0.45; wear = 0.7; float q = 0.045; float a = lu / q, b = lv / q; float od = mod(floor(a) + floor(b), 2); float fx = a - floor(a) - 0.5, fy = b - floor(b) - 0.5; if (od > 0.5) {{ float t = fx; fx = fy; fy = t; }}
    float dm = 1 - ss(0.7, 1.0, hypot(fx / 0.40, fy / 0.11)); ht += 0.0024 * dm; base *= 0.85 + 0.45 * dm; }}
  else if (kind == {KIND['TIN']}) {{ base = color(0.44, 0.41, 0.36); metal = 0.8; rough = 0.42; wear = 0.4; float ru = ss(0.05, 0.2, fbm(p * 11, 5)); base = mix(base, color(0.25, 0.10, 0.04), ru); metal *= 1 - ru; rough += 0.4 * ru; }}
  else if (kind == {KIND['HAIR']}) {{ float a = atan2(p[0] - {places['HAIR'][0]}, p[1] - {places['HAIR'][1]}); float st = pn(point(a * 22, p[2] * 3.5, 1)) + 0.6 * pn(point(a * 60, p[2] * 5, 4)); base = color(0.060, 0.034, 0.021) * (1 + 0.8 * st); rough = 0.52; wear = 0; ht += 0.004 * st; }}
  else if (kind == {KIND['SKIN']}) {{ base = color(0.62, 0.345, 0.215); rough = 0.58; wear = 0; base *= 1 + 0.06 * pn(p * 60);\n{places['SKIN']}  }}\n'''
    return s


def paint_shader(places=None):
    """Patches UBER_OSL in memory. places: {{'HAIR': (x, y) axis of the head, 'SKIN': OSL lines with nails and knuckles}} at bake time."""
    places = places or {'HAIR': (0, 0), 'SKIN': ''}
    game_paint(ground=-60.0, core=(-2, -1))
    lo, hi = 40, 40 + len(NAMES)
    soft = [KIND[n] for n in list(FLAT) + list(CLOTHS) + ['SKIN', 'HAIR']]
    big = '(kind == 0 || kind == 1 || %s)' % ' || '.join(f'kind == {KIND[n]}' for n in PAINTS)
    is_soft = '(%s)' % ' || '.join(f'kind == {k}' for k in soft)
    patch('float fbm(', 'float pn(point q) { return (float)noise("perlin", q); }\nfloat cn(float x) { return (float)cellnoise(x); }\nfloat fbm(')
    patch('int fresh = kind >= 30;', 'int fresh = kind >= 30 && kind < 40;')
    patch('  color clean0 = base;', table(places).lstrip().replace('else if', 'if', 1) + '  color clean0 = base;')
    patch('  } else if (kind != 10 && kind != 11 && kind != 6) {', f'  }} else if (kind != 10 && kind != 11 && kind != 6 && !{is_soft}) {{')
    patch('int clean = Deep > 0 && (kind == 0 || kind == 1);', f'int clean = Deep > 0 && {big};')
    patch('  float cav = 1 - AOS;', f'  float ind = {big} ? 0.30 : 1;   // no rain and no exhaust in here\n  float cav = 1 - AOS;')
    patch('stm * (Deep > 0 ? 0.42 : 0.62)', 'stm * ind * (Deep > 0 ? 0.42 : 0.62)')
    patch('s2m * (clean ? 0.55 : 0.40)', 's2m * ind * (clean ? 0.55 : 0.40)')
    patch('rivGrime * 0.75', 'rivGrime * 0.75 * ind')
    patch('under * 0.75, lg * 0.75', 'under * 0.75, lg * 0.75 * ind')
    patch('base = mix(base, base * 1.12 + 0.045, ss(0.05, 0.25, -pa) * 0.6);', 'base = mix(base, base * 1.12 + 0.045, ss(0.05, 0.25, -pa) * 0.6 * ind);')
    patch('clamp(cav * 1.5 + nM * 0.5, 0, 1);', f'clamp(cav * 1.5 + nM * 0.5 * ind, 0, 1) * ({is_soft} ? 0.30 : 1);')
    patch('(kind == 0 ? 0.09 : 0.05)', '(kind == 1 ? 0.05 : 0.10)')
    patch('color(0.27, 0.245, 0.215), du)', f'color(0.27, 0.225, 0.175), du * ({is_soft} ? 0.10 : 0.40))')   # house dust, not regolith
