"""A stand-in look for the land lane's tile, until surfaces publishes how
its materials are laid on the land: a flat colour per mask, mixed by the
mask primvars land.usd carries (rock, talus, gravel, sand, pavement,
varnish). It shows where each surface lies, not what it looks like.

    python masklook.py [--master C:\\Users\\tilak\\tatooine-master] [--place mouth]

writes stage/standin/look_<place>.usda: a MaterialX material in
/World/Looks/standin_masks_<place>, bound to /World/Land/<place>.
"""
import argparse
import os

# linear albedo, roughly as measured on photographs of southern Tunisia; a stand-in only
COLOURS = [            # later rows are laid over earlier ones by their mask
    ('base', (0.42, 0.29, 0.19)),
    ('sand', (0.50, 0.36, 0.23)),
    ('gravel', (0.34, 0.25, 0.17)),
    ('pavement', (0.28, 0.20, 0.13)),
    ('talus', (0.36, 0.25, 0.17)),
    ('rock', (0.40, 0.27, 0.17)),
    ('varnish', (0.12, 0.08, 0.06)),
]


def look_usda(place):
    m = f'/World/Looks/standin_masks_{place}'
    lines = ['#usda 1.0', '(', '    metersPerUnit = 1', '    upAxis = "Y"', ')', '',
             'over "World"', '{', '    def Scope "Looks"', '    {',
             f'        def Material "standin_masks_{place}"', '        {',
             f'            token outputs:mtlx:surface.connect = <{m}/surface.outputs:out>', '']
    prev = None
    for name, (r, g, b) in COLOURS:
        if prev is None:
            lines += [f'            def Shader "c_{name}"', '            {',
                      '                uniform token info:id = "ND_constant_color3"',
                      f'                color3f inputs:value = ({r}, {g}, {b})',
                      '                color3f outputs:out', '            }']
            prev = f'{m}/c_{name}.outputs:out'
            continue
        lines += [f'            def Shader "w_{name}"', '            {',
                  '                uniform token info:id = "ND_geompropvalue_float"',
                  f'                string inputs:geomprop = "{name}"',
                  '                float inputs:default = 0',
                  '                float outputs:out', '            }',
                  f'            def Shader "mix_{name}"', '            {',
                  '                uniform token info:id = "ND_mix_color3"',
                  f'                color3f inputs:bg.connect = <{prev}>',
                  f'                color3f inputs:fg = ({r}, {g}, {b})',
                  f'                float inputs:mix.connect = <{m}/w_{name}.outputs:out>',
                  '                color3f outputs:out', '            }']
        prev = f'{m}/mix_{name}.outputs:out'
    lines += ['            def Shader "surface"', '            {',
              '                uniform token info:id = "ND_standard_surface_surfaceshader"',
              f'                color3f inputs:base_color.connect = <{prev}>',
              '                float inputs:base = 1',
              '                float inputs:specular = 0.3',
              '                float inputs:specular_roughness = 0.85',
              '                token outputs:out', '            }',
              '        }', '    }', '',
              '    over "Land"', '    {',
              f'        over "{place}" (', '            prepend apiSchemas = ["MaterialBindingAPI"]', '        )', '        {',
              f'            rel material:binding = <{m}>', '        }', '    }', '}', '']
    return '\n'.join(lines)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('--master', default=r'C:\Users\tilak\tatooine-master')
    ap.add_argument('--place', default='mouth')
    a = ap.parse_args(argv)
    p = os.path.join(a.master, 'stage', 'standin', f'look_{a.place}.usda')
    with open(p + '.new', 'w', newline='\n') as f:
        f.write(look_usda(a.place))
    os.replace(p + '.new', p)
    print(p)


if __name__ == '__main__':
    main()
