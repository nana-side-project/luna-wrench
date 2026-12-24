"""The things lying round the rocket in the game: the pilot's props (props.py, unchanged), baked at the game's texture size.

    blender -b --factory-startup -P art/blender/game_props.py -- [out=dir] [res=1536] [spp=12]

Writes src/assets/models/props.glb with the roots Toolbox, BatteryCase, ToolMat, Dish and Debris.
"""
import os
import runpy
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
if '--' not in sys.argv:
    sys.argv.append('--')
if not any(a.startswith('out=') for a in sys.argv):
    sys.argv.append('out=' + os.path.join(HERE, '..', '..', 'src', 'assets', 'models'))
if not any(a.startswith('res=') for a in sys.argv):
    sys.argv.append('res=1536')
runpy.run_path(os.path.join(HERE, 'props.py'), run_name='__main__')
